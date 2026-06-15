'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { enqueueReport } from '@/lib/report-queue'
import { todayRange, fmt, toISO, useTableSort, useReportPage } from '../../_components/report-utils'

interface DfRow {
  key: string
  datetime: string | null
  txNo: string
  receiptNo: string
  joNo: string
  doctor: string
  doctorGroup: string
  skuName: string
  skuKind: string
  categoryName: string
  serviceId: string
  netAmount: number
  dfRate: string
  dfAmount: number
}

interface GroupRate { doctor_group_id: string; category_id: string; df_value: number; df_unit: string }
interface GroupDefault { id: string; name: string; df_pct: number; df_unit: string }

const r2 = (n: number) => Math.round(n * 100) / 100
const isPct = (u: string) => ['pct', 'percent', '%'].includes((u ?? '').toLowerCase())

function fmtDatetime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function getDfRate(
  groupId: string | null, catId: string | null,
  rates: GroupRate[], groups: GroupDefault[],
): { compute: (base: number) => number; label: string } {
  const group = groups.find(g => g.id === groupId) ?? null
  const special = groupId && catId ? rates.find(r => r.doctor_group_id === groupId && r.category_id === catId) : null
  const val = Number(special ? special.df_value : (group?.df_pct ?? 0))
  const unit = (special ? special.df_unit : (group?.df_unit ?? 'pct')) ?? ''
  const pct = isPct(unit)
  const label = val ? `${val}${pct ? '%' : '฿'}${special ? ' (พิเศษ)' : ''}` : '—'
  const compute = (base: number) => pct ? r2(base * val / 100) : r2(val)
  return { compute, label }
}

export default function DoctorDfPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<DfRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [doctorFilter, setDoctorFilter] = useState('all')

  const handleSearch = async () => {
    if (searching) return
    setSearching(true); setDoctorFilter('all')
    try { await enqueueReport(async () => {
      const sb = createClient()
      const [{ data: gr }, { data: gd }] = await Promise.all([
        sb.from('doctor_group_category_rates').select('doctor_group_id, category_id, df_value, df_unit'),
        sb.from('doctor_groups').select('id, name, df_pct, df_unit').eq('is_active', true),
      ])
      const rates = (gr ?? []) as GroupRate[]
      const groups = (gd ?? []) as GroupDefault[]

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (sb as any).from('job_orders').select('id, job_order_no, confirmed_at')
        .eq('status', 'finish').gte('confirmed_at', toISO(dateFrom)).lte('confirmed_at', toISO(dateTo, true))
      if (selectedBranchId) q = q.eq('branch_id', selectedBranchId)
      const { data: jos, error: joErr } = await q
      if (joErr) { handleDbError(joErr, 'ดึง Job Order'); return }
      if (!jos?.length) { setRows([]); setSearched(true); return }

      type JoRow = { id: string; job_order_no: string; confirmed_at: string | null }
      const joMap = new Map((jos as JoRow[]).map(j => [j.id, j]))
      const joIds = (jos as JoRow[]).map(j => j.id)

      const { data: tasks, error: tErr } = await sb.from('job_order_item_tasks')
        .select('id, job_order_id, job_order_item_id, staff_id').in('job_order_id', joIds).eq('staff_role', 'doctor')
      if (tErr) { handleDbError(tErr, 'ดึง DF Tasks'); return }
      if (!tasks?.length) { setRows([]); setSearched(true); return }

      type TaskRow = { id: string; job_order_id: string; job_order_item_id: string | null; staff_id: string | null }
      const joItemIds = [...new Set((tasks as TaskRow[]).map(t => t.job_order_item_id).filter(Boolean))] as string[]
      const { data: joItems } = await sb.from('job_order_items').select('id, service_balance_id, qty_used').in('id', joItemIds)
      type JI = { id: string; service_balance_id: string | null; qty_used: number }
      const joItemMap = new Map((joItems ?? [] as JI[]).map(i => [i.id, i]))

      const sbIds = [...new Set((joItems ?? []).map((i: JI) => i.service_balance_id).filter(Boolean))] as string[]
      const { data: bals } = await sb.from('service_balance').select('id, sku_id, transaction_id, unit_value').in('id', sbIds)
      type Bal = { id: string; sku_id: string | null; transaction_id: string | null; unit_value: number | null }
      const balMap = new Map((bals ?? [] as Bal[]).map(b => [b.id, b]))

      const txIds = [...new Set((bals ?? []).map((b: Bal) => b.transaction_id).filter(Boolean))] as string[]
      const txRefMap = new Map<string, { transaction_no: string; receipt_no: string | null }>()
      if (txIds.length > 0) {
        const { data: txRows } = await sb.from('transactions').select('id, transaction_no, receipt_no').in('id', txIds)
        ;(txRows ?? []).forEach((t: { id: string; transaction_no: string; receipt_no: string | null }) => txRefMap.set(t.id, t))
      }

      const skuIds = [...new Set((bals ?? []).map((b: Bal) => b.sku_id).filter(Boolean))] as string[]
      type SkuInfo = { id: string; service_id: string | null; name: string; sku_kind: string; category_id: string | null }
      const skuMap = new Map<string, SkuInfo>()
      if (skuIds.length > 0) {
        const { data: sk } = await sb.from('skus').select('id, service_id, name, sku_kind, category_id').in('id', skuIds)
        ;(sk ?? []).forEach((s: SkuInfo) => skuMap.set(s.id, s))
      }

      const catIds = [...new Set([...skuMap.values()].map(s => s.category_id).filter(Boolean))] as string[]
      const catNameMap = new Map<string, string>()
      if (catIds.length > 0) {
        const { data: catRows } = await sb.from('sku_categories').select('id, name').in('id', catIds)
        ;(catRows ?? []).forEach((c: { id: string; name: string }) => catNameMap.set(c.id, c.name))
      }

      const docIds = [...new Set((tasks as TaskRow[]).map(t => t.staff_id).filter(Boolean))] as string[]
      const docMap = new Map<string, { name: string; doctor_group_id: string | null }>()
      if (docIds.length > 0) {
        const { data: dr } = await sb.from('clinic_staff').select('id, name, doctor_group_id').in('id', docIds)
        ;(dr ?? []).forEach((s: { id: string; name: string; doctor_group_id: string | null }) => docMap.set(s.id, s))
      }
      const groupNameMap = new Map(groups.map(g => [g.id, g.name]))

      const out: DfRow[] = []
      for (const task of tasks as TaskRow[]) {
        const jo = joMap.get(task.job_order_id)
        const joItem = task.job_order_item_id ? joItemMap.get(task.job_order_item_id) : null
        const bal = joItem?.service_balance_id ? balMap.get(joItem.service_balance_id) : null
        const txRef = bal?.transaction_id ? txRefMap.get(bal.transaction_id) : null
        const sku = bal?.sku_id ? skuMap.get(bal.sku_id) : null
        const doc = task.staff_id ? docMap.get(task.staff_id) : null
        const groupId = doc?.doctor_group_id ?? null
        const catId = sku?.category_id ?? null
        const netAmount = r2(Number(bal?.unit_value ?? 0) * Number(joItem?.qty_used ?? 0))
        if (netAmount === 0) continue
        const { compute, label } = getDfRate(groupId, catId, rates, groups)
        out.push({
          key: `d-${task.id}`, datetime: jo?.confirmed_at ?? null,
          txNo: txRef?.transaction_no ?? '—', receiptNo: txRef?.receipt_no ?? '—',
          joNo: jo?.job_order_no ?? '—', doctor: doc?.name ?? '—',
          doctorGroup: groupId ? (groupNameMap.get(groupId) ?? '—') : '—',
          skuName: sku?.name ?? '—', skuKind: sku?.sku_kind ?? 'service',
          categoryName: catId ? (catNameMap.get(catId) ?? '—') : '—',
          serviceId: sku?.service_id ?? '—', netAmount,
          dfRate: label, dfAmount: compute(netAmount),
        })
      }
      out.sort((a, b) => (b.datetime ?? '').localeCompare(a.datetime ?? ''))
      setRows(out)
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const doctors = ['all', ...new Set(rows.map(r => r.doctor))]
  const displayed = doctorFilter === 'all' ? rows : rows.filter(r => r.doctor === doctorFilter)
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(displayed, 'datetime', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)
  const totalDf = r2(searchFiltered.reduce((s, r) => s + r.dfAmount, 0))

  const handleExport = () => {
    setExporting(true)
    try {
      const ws = XLSX.utils.json_to_sheet(searchFiltered.map(r => ({
        'วันที่ เวลา': fmtDatetime(r.datetime), 'Transaction No.': r.txNo, 'Receipt No.': r.receiptNo,
        'Job Order No.': r.joNo, 'ชื่อแพทย์': r.doctor, 'Doctor Group': r.doctorGroup,
        'บริการ': r.skuName, 'SKU Kind': r.skuKind, 'Category': r.categoryName,
        'Service ID': r.serviceId, 'Net Amount': r.netAmount, '%/฿ DF': r.dfRate, 'DF ฿': r.dfAmount,
      })))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'DF')
      XLSX.writeFile(wb, `doctor_df_${dateFrom}_${dateTo}.xlsx`)
    } finally { setExporting(false) }
  }

  return (
    <ReportShell
      title="ค่ามือแพทย์ (DF)"
      description="DF = ค่ามือตอนทำหัตถการ (Job Order) · คำนวณจาก unit_value × qty_used × df_rate ตาม Doctor Group"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={searchFiltered.length} searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
    >
      {searched && rows.length > 0 && (
        <div className="mb-3 flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-500 font-medium">กรองหมอ:</span>
          {doctors.map(d => (
            <button key={d} onClick={() => setDoctorFilter(d)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                doctorFilter === d ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-emerald-400'
              }`}>{d === 'all' ? 'ทั้งหมด' : d}</button>
          ))}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <SortableTh active={sortKey === 'datetime'} dir={sortDir} onClick={() => toggleSort('datetime')}>วันที่ เวลา</SortableTh>
              <SortableTh active={sortKey === 'txNo'} dir={sortDir} onClick={() => toggleSort('txNo')}>Transaction No.</SortableTh>
              <Th>Receipt No.</Th><Th>Job Order No.</Th>
              <SortableTh active={sortKey === 'doctor'} dir={sortDir} onClick={() => toggleSort('doctor')}>ชื่อแพทย์</SortableTh>
              <SortableTh active={sortKey === 'doctorGroup'} dir={sortDir} onClick={() => toggleSort('doctorGroup')}>Doctor Group</SortableTh>
              <Th>บริการ</Th><Th>SKU Kind</Th>
              <SortableTh active={sortKey === 'categoryName'} dir={sortDir} onClick={() => toggleSort('categoryName')}>Category</SortableTh>
              <Th>Service ID</Th>
              <SortableTh active={sortKey === 'netAmount'} dir={sortDir} onClick={() => toggleSort('netAmount')}>Net Amount</SortableTh>
              <Th>%/฿ DF</Th>
              <SortableTh active={sortKey === 'dfAmount'} dir={sortDir} onClick={() => toggleSort('dfAmount')}>DF ฿</SortableTh>
            </tr>
          </thead>
          <tbody>
            {paged.map(r => (
              <tr key={r.key} className="border-b border-gray-50 hover:bg-emerald-50/30">
                <Td>{fmtDatetime(r.datetime)}</Td>
                <Td mono>{r.txNo}</Td>
                <Td mono>{r.receiptNo}</Td>
                <Td mono>{r.joNo}</Td>
                <Td><span className="font-medium text-gray-800">{r.doctor}</span></Td>
                <Td>{r.doctorGroup}</Td>
                <Td>{r.skuName}</Td>
                <Td><span className="text-gray-400 text-[10px]">{r.skuKind}</span></Td>
                <Td>{r.categoryName}</Td>
                <Td mono>{r.serviceId}</Td>
                <Td right>{fmt(r.netAmount)}</Td>
                <Td><span className="text-emerald-600 font-medium">{r.dfRate}</span></Td>
                <Td right><span className="font-semibold text-emerald-700">{fmt(r.dfAmount)}</span></Td>
              </tr>
            ))}
            {searched && searchFiltered.length === 0 && (
              <tr><td colSpan={13} className="text-center py-8 text-gray-400 text-sm">ไม่พบข้อมูล</td></tr>
            )}
          </tbody>
          {searched && searchFiltered.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-emerald-200 bg-emerald-50 font-bold text-xs">
                <td colSpan={12} className="px-3 py-2 text-right text-emerald-700">รวม DF ทั้งหมด</td>
                <td className="px-3 py-2 text-right text-emerald-700">{fmt(totalDf)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </ReportShell>
  )
}
