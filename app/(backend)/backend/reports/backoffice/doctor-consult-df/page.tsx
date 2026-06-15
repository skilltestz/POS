'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { enqueueReport } from '@/lib/report-queue'
import { todayRange, fmt, toISO, useTableSort, useReportPage } from '../../_components/report-utils'

// ── Types ─────────────────────────────────────────────────────────────────────

interface DoctorRow {
  key: string
  kind: 'Consult' | 'DF'
  datetime: string | null       // ISO stored BKK-formatted on render
  txNo: string
  receiptNo: string
  joId: string | null           // null for Consult rows
  doctor: string
  doctorGroup: string
  skuName: string
  skuKind: string
  categoryName: string
  groupName: string
  typeName: string
  bundleCode: string | null     // null for DF (DF items are always individual services)
  serviceId: string
  netAmount: number             // item net (Consult) or unit_value×qty_used (DF)
  consultRate: string | null    // e.g. "5% (พิเศษ)" — null for DF rows
  consultAmount: number | null  // net × category_rate × doctor_share% — null for DF
  dfRate: string | null         // e.g. "15% (พิเศษ)" — null for Consult rows
  dfAmount: number | null       // net × df_rate — null for Consult rows
}

interface GroupRate {
  doctor_group_id: string
  category_id: string
  consult_value: number
  consult_unit: string
  df_value: number
  df_unit: string
}
interface GroupDefault {
  id: string
  name: string
  consult_pct: number
  consult_unit: string
  df_pct: number
  df_unit: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const r2 = (n: number) => Math.round(n * 100) / 100

function fmtBkk(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function getRateInfo(
  groupId: string | null,
  categoryId: string | null,
  type: 'consult' | 'df',
  rates: GroupRate[],
  groups: GroupDefault[],
): { rate: number; label: string } {
  const group = groups.find(g => g.id === groupId) ?? null
  const special = groupId && categoryId
    ? rates.find(r => r.doctor_group_id === groupId && r.category_id === categoryId)
    : null

  const val = Number(special
    ? (type === 'consult' ? special.consult_value : special.df_value)
    : (group ? (type === 'consult' ? group.consult_pct : group.df_pct) : 0))
  const unit = special
    ? (type === 'consult' ? special.consult_unit : special.df_unit)
    : (group ? (type === 'consult' ? group.consult_unit : group.df_unit) : 'percent')
  const suffix = unit === 'percent' ? '%' : '฿'
  const label = val ? `${val}${suffix}${special ? ' (พิเศษ)' : ''}` : '—'
  const rate = unit === 'percent' ? val / 100 : 0
  return { rate, label }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DoctorConsultDfPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<DoctorRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  type SB = ReturnType<typeof createClient>

  // ── Shared rate tables ──────────────────────────────────────────────────────
  const loadGroupTables = async (sb: SB) => {
    const [{ data: gr }, { data: gd }] = await Promise.all([
      sb.from('doctor_group_category_rates')
        .select('doctor_group_id, category_id, consult_value, consult_unit, df_value, df_unit'),
      sb.from('doctor_groups')
        .select('id, name, consult_pct, consult_unit, df_pct, df_unit')
        .eq('is_active', true),
    ])
    return { rates: (gr ?? []) as GroupRate[], groups: (gd ?? []) as GroupDefault[] }
  }

  // ── Consult rows ────────────────────────────────────────────────────────────
  const loadConsult = async (sb: SB, rates: GroupRate[], groups: GroupDefault[]): Promise<DoctorRow[]> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q = (sb as any).from('transactions').select(`
      id, created_at, transaction_no, receipt_no,
      transaction_consult(staff_id, staff_name, share_pct),
      transaction_items(sku_id, service_id, sku_name, sku_kind,
        category_name, group_name, type_name, bundle_code, net_amount)
    `)
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })
    if (selectedBranchId) q = q.eq('branch_id', selectedBranchId)

    const { data, error } = await q
    if (error) { handleDbError(error, 'ดึง Consult'); return [] }

    type TxRow = {
      id: string; created_at: string | null; transaction_no: string; receipt_no: string | null
      transaction_consult: { staff_id: string | null; staff_name: string; share_pct: number }[]
      transaction_items: {
        sku_id: string | null; service_id: string | null; sku_name: string | null; sku_kind: string | null
        category_name: string | null; group_name: string | null; type_name: string | null
        bundle_code: string | null; net_amount: number | null
      }[]
    }

    // Batch-resolve doctor_group_id for all consult staff
    const allStaffIds = [...new Set(
      (data ?? []).flatMap((tx: TxRow) => (tx.transaction_consult ?? []).map(c => c.staff_id).filter(Boolean))
    )] as string[]
    const staffGroupMap = new Map<string, string | null>()
    if (allStaffIds.length > 0) {
      const { data: sr } = await sb.from('clinic_staff').select('id, doctor_group_id').in('id', allStaffIds)
      ;(sr ?? []).forEach((s: { id: string; doctor_group_id: string | null }) => staffGroupMap.set(s.id, s.doctor_group_id))
    }

    // Batch-resolve sku → category_id for rate lookup
    const allSkuIds = [...new Set(
      (data ?? []).flatMap((tx: TxRow) => (tx.transaction_items ?? []).map(i => i.sku_id).filter(Boolean))
    )] as string[]
    const skuCatMap = new Map<string, string | null>()
    if (allSkuIds.length > 0) {
      const { data: sr } = await sb.from('skus').select('id, category_id').in('id', allSkuIds)
      ;(sr ?? []).forEach((s: { id: string; category_id: string | null }) => skuCatMap.set(s.id, s.category_id))
    }

    const groupNameMap = new Map(groups.map(g => [g.id, g.name]))
    const out: DoctorRow[] = []

    for (const tx of (data ?? []) as TxRow[]) {
      const docs = tx.transaction_consult ?? []
      const items = tx.transaction_items ?? []
      if (!docs.length || !items.length) continue

      for (const doc of docs) {
        if (!doc.share_pct) continue
        const groupId = doc.staff_id ? (staffGroupMap.get(doc.staff_id) ?? null) : null
        const groupName = groupId ? (groupNameMap.get(groupId) ?? '—') : '—'
        const sharePct = Number(doc.share_pct) / 100

        for (const item of items) {
          const net = Number(item.net_amount ?? 0)
          if (net === 0) continue
          const catId = item.sku_id ? (skuCatMap.get(item.sku_id) ?? null) : null
          const { rate, label } = getRateInfo(groupId, catId, 'consult', rates, groups)

          out.push({
            key: `c-${tx.id}-${doc.staff_id ?? doc.staff_name}-${item.service_id ?? item.sku_id}`,
            kind: 'Consult',
            datetime: tx.created_at,
            txNo: tx.transaction_no,
            receiptNo: tx.receipt_no ?? '—',
            joId: null,
            doctor: doc.staff_name,
            doctorGroup: groupName,
            skuName: item.sku_name ?? '—',
            skuKind: item.sku_kind ?? '—',
            categoryName: item.category_name ?? '—',
            groupName: item.group_name ?? '—',
            typeName: item.type_name ?? '—',
            bundleCode: item.bundle_code ?? null,
            serviceId: item.service_id ?? '—',
            netAmount: net,
            consultRate: label,
            consultAmount: r2(net * rate * sharePct),
            dfRate: null,
            dfAmount: null,
          })
        }
      }
    }
    return out
  }

  // ── DF rows ─────────────────────────────────────────────────────────────────
  const loadDf = async (sb: SB, rates: GroupRate[], groups: GroupDefault[]): Promise<DoctorRow[]> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q = (sb as any).from('job_orders')
      .select('id, job_order_no, created_at')
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
    if (selectedBranchId) q = q.eq('branch_id', selectedBranchId)

    const { data: jos, error: joErr } = await q
    if (joErr) { handleDbError(joErr, 'ดึง Job Order'); return [] }
    if (!jos?.length) return []

    type JoRow = { id: string; job_order_no: string; created_at: string | null }
    const joMap = new Map((jos as JoRow[]).map(j => [j.id, j]))
    const joIds = (jos as JoRow[]).map(j => j.id)

    const { data: tasks, error: tErr } = await sb.from('job_order_item_tasks')
      .select('id, job_order_id, job_order_item_id, staff_id, task_amount')
      .in('job_order_id', joIds).eq('staff_role', 'doctor')
    if (tErr) { handleDbError(tErr, 'ดึง DF Tasks'); return [] }
    if (!tasks?.length) return []

    type TaskRow = { id: string; job_order_id: string; job_order_item_id: string | null; staff_id: string | null; task_amount: number | null }

    const joItemIds = [...new Set((tasks as TaskRow[]).map(t => t.job_order_item_id).filter(Boolean))] as string[]
    const { data: joItems } = await sb.from('job_order_items')
      .select('id, service_balance_id, qty_used').in('id', joItemIds)
    type JoItemRow = { id: string; service_balance_id: string | null; qty_used: number }
    const joItemMap = new Map((joItems ?? [] as JoItemRow[]).map(i => [i.id, i]))

    const sbIds = [...new Set((joItems ?? []).map((i: JoItemRow) => i.service_balance_id).filter(Boolean))] as string[]
    const { data: bals } = await sb.from('service_balance')
      .select('id, sku_id, transaction_id, unit_value').in('id', sbIds)
    type BalRow = { id: string; sku_id: string | null; transaction_id: string | null; unit_value: number | null }
    const balMap = new Map((bals ?? [] as BalRow[]).map(b => [b.id, b]))

    const txIds = [...new Set((bals ?? []).map((b: BalRow) => b.transaction_id).filter(Boolean))] as string[]
    const txRefMap = new Map<string, { transaction_no: string; receipt_no: string | null }>()
    if (txIds.length > 0) {
      const { data: txRows } = await sb.from('transactions').select('id, transaction_no, receipt_no').in('id', txIds)
      ;(txRows ?? []).forEach((t: { id: string; transaction_no: string; receipt_no: string | null }) => txRefMap.set(t.id, t))
    }

    const skuIds = [...new Set((bals ?? []).map((b: BalRow) => b.sku_id).filter(Boolean))] as string[]
    type SkuRow = { id: string; service_id: string | null; name: string; sku_kind: string; category_id: string | null }
    const skuMap = new Map<string, SkuRow>()
    if (skuIds.length > 0) {
      const { data: skuRows } = await sb.from('skus').select('id, service_id, name, sku_kind, category_id').in('id', skuIds)
      ;(skuRows ?? []).forEach((s: SkuRow) => skuMap.set(s.id, s))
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
    const out: DoctorRow[] = []

    for (const task of tasks as TaskRow[]) {
      const jo = joMap.get(task.job_order_id)
      const joItem = task.job_order_item_id ? joItemMap.get(task.job_order_item_id) : null
      const bal = joItem?.service_balance_id ? balMap.get(joItem.service_balance_id) : null
      const txRef = bal?.transaction_id ? txRefMap.get(bal.transaction_id) : null
      const sku = bal?.sku_id ? skuMap.get(bal.sku_id) : null
      const doc = task.staff_id ? docMap.get(task.staff_id) : null
      const groupId = doc?.doctor_group_id ?? null

      const unitValue = Number(bal?.unit_value ?? 0)
      const qtyUsed = Number(joItem?.qty_used ?? 0)
      const netAmount = r2(unitValue * qtyUsed)
      if (netAmount === 0) continue

      const catId = sku?.category_id ?? null
      const { rate, label: dfLabel } = getRateInfo(groupId, catId, 'df', rates, groups)

      out.push({
        key: `d-${task.id}`,
        kind: 'DF',
        datetime: jo?.created_at ?? null,
        txNo: txRef?.transaction_no ?? '—',
        receiptNo: txRef?.receipt_no ?? '—',
        joId: task.job_order_id,
        doctor: doc?.name ?? '—',
        doctorGroup: groupId ? (groupNameMap.get(groupId) ?? '—') : '—',
        skuName: sku?.name ?? '—',
        skuKind: sku?.sku_kind ?? 'service',
        categoryName: catId ? (catNameMap.get(catId) ?? '—') : '—',
        groupName: '—',
        typeName: '—',
        bundleCode: null,
        serviceId: sku?.service_id ?? '—',
        netAmount,
        consultRate: null,
        consultAmount: null,
        dfRate: dfLabel,
        dfAmount: r2(netAmount * rate),
      })
    }
    return out
  }

  // ── Search ──────────────────────────────────────────────────────────────────
  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const sb = createClient()
      const { rates, groups } = await loadGroupTables(sb)
      const [cRows, dRows] = await Promise.all([loadConsult(sb, rates, groups), loadDf(sb, rates, groups)])
      setRows([...cRows, ...dRows].sort((a, b) => (b.datetime ?? '').localeCompare(a.datetime ?? '')))
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  // ── Export ──────────────────────────────────────────────────────────────────
  const handleExport = () => {
    setExporting(true)
    try {
      const ws = XLSX.utils.json_to_sheet(searchFiltered.map(r => ({
        'ประเภท': r.kind, 'วันที่เวลา': fmtBkk(r.datetime),
        'Transaction No.': r.txNo, 'Receipt No.': r.receiptNo, 'Job Order ID': r.joId ?? '',
        'ชื่อแพทย์': r.doctor, 'Doctor Group': r.doctorGroup,
        'บริการ': r.skuName, 'SKU Kind': r.skuKind, 'Category': r.categoryName,
        'Group': r.groupName, 'Type': r.typeName, 'Bundle Code': r.bundleCode ?? '',
        'Service ID': r.serviceId, 'Net Amount': r.netAmount,
        '%Consult': r.consultRate ?? '', 'Consult ฿': r.consultAmount ?? '',
        '%DF': r.dfRate ?? '', 'DF ฿': r.dfAmount ?? '',
      })))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Doctor Consult DF')
      XLSX.writeFile(wb, `doctor_consult_df_${dateFrom}_${dateTo}.xlsx`)
    } finally { setExporting(false) }
  }

  // ── Totals ───────────────────────────────────────────────────────────────────
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'datetime', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)
  const totalConsult = r2(searchFiltered.reduce((s, r) => s + (r.consultAmount ?? 0), 0))
  const totalDf = r2(searchFiltered.reduce((s, r) => s + (r.dfAmount ?? 0), 0))

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <ReportShell
      title="ผลงานและค่ามือแพทย์ (Consult & DF)"
      description="Consult = ค่าปรึกษาตอนขาย (POS) · DF = ค่ามือตอนทำหัตถการ (Job Order)"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={searchFiltered.length} searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <SortableTh active={sortKey === 'kind'} dir={sortDir} onClick={() => toggleSort('kind')}>ประเภท</SortableTh>
              <SortableTh active={sortKey === 'datetime'} dir={sortDir} onClick={() => toggleSort('datetime')}>วันที่เวลา (BKK)</SortableTh>
              <SortableTh active={sortKey === 'txNo'} dir={sortDir} onClick={() => toggleSort('txNo')}>Transaction No.</SortableTh>
              <Th>Receipt No.</Th>
              <Th>Job Order ID</Th>
              <SortableTh active={sortKey === 'doctor'} dir={sortDir} onClick={() => toggleSort('doctor')}>ชื่อแพทย์</SortableTh>
              <SortableTh active={sortKey === 'doctorGroup'} dir={sortDir} onClick={() => toggleSort('doctorGroup')}>Doctor Group</SortableTh>
              <Th>บริการ</Th>
              <Th>SKU Kind</Th>
              <SortableTh active={sortKey === 'categoryName'} dir={sortDir} onClick={() => toggleSort('categoryName')}>Category</SortableTh>
              <Th>Group</Th>
              <Th>Type</Th>
              <Th>Bundle Code</Th>
              <Th>Service ID</Th>
              <SortableTh active={sortKey === 'netAmount'} dir={sortDir} onClick={() => toggleSort('netAmount')}>Net Amount</SortableTh>
              <Th>%Consult</Th>
              <SortableTh active={sortKey === 'consultAmount'} dir={sortDir} onClick={() => toggleSort('consultAmount')}>Consult ฿</SortableTh>
              <Th>%DF</Th>
              <SortableTh active={sortKey === 'dfAmount'} dir={sortDir} onClick={() => toggleSort('dfAmount')}>DF ฿</SortableTh>
            </tr>
          </thead>
          <tbody>
            {paged.map(r => (
              <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
                <Td>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    r.kind === 'Consult' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>{r.kind}</span>
                </Td>
                <Td>{fmtBkk(r.datetime)}</Td>
                <Td mono>{r.txNo}</Td>
                <Td mono>{r.receiptNo}</Td>
                <Td mono>{r.joId ? r.joId.slice(0, 8) + '…' : '—'}</Td>
                <Td>{r.doctor}</Td>
                <Td>{r.doctorGroup}</Td>
                <Td>{r.skuName}</Td>
                <Td><span className="text-gray-400">{r.skuKind}</span></Td>
                <Td>{r.categoryName}</Td>
                <Td>{r.groupName !== '—' ? r.groupName : <span className="text-gray-300">—</span>}</Td>
                <Td>{r.typeName !== '—' ? r.typeName : <span className="text-gray-300">—</span>}</Td>
                <Td mono>{r.bundleCode ?? <span className="text-gray-300">—</span>}</Td>
                <Td mono>{r.serviceId}</Td>
                <Td right>{fmt(r.netAmount)}</Td>
                <Td>{r.consultRate ?? <span className="text-gray-300">—</span>}</Td>
                <Td right>
                  {r.consultAmount != null
                    ? <span className="font-semibold text-blue-700">{fmt(r.consultAmount)}</span>
                    : <span className="text-gray-300">—</span>}
                </Td>
                <Td>{r.dfRate ?? <span className="text-gray-300">—</span>}</Td>
                <Td right>
                  {r.dfAmount != null
                    ? <span className="font-semibold text-emerald-700">{fmt(r.dfAmount)}</span>
                    : <span className="text-gray-300">—</span>}
                </Td>
              </tr>
            ))}
          </tbody>
          {searched && (
            <tfoot className="text-xs font-bold">
              <tr className="border-t-2 border-gray-300 bg-gray-50">
                <td colSpan={16} className="px-3 py-2 text-right text-blue-700">รวม Consult</td>
                <td className="px-3 py-2 text-right text-blue-700">{fmt(totalConsult)}</td>
                <td colSpan={2} />
              </tr>
              <tr className="bg-gray-50">
                <td colSpan={18} className="px-3 py-2 text-right text-emerald-700">รวม DF</td>
                <td className="px-3 py-2 text-right text-emerald-700">{fmt(totalDf)}</td>
              </tr>
              <tr className="bg-indigo-50 border-t border-indigo-200">
                <td colSpan={18} className="px-3 py-2 text-right text-indigo-700">รวมทั้งหมด</td>
                <td className="px-3 py-2 text-right text-indigo-700">{fmt(r2(totalConsult + totalDf))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </ReportShell>
  )
}
