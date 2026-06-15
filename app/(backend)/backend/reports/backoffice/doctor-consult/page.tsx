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

interface ConsultRow {
  key: string
  datetime: string | null
  contractNo: string      // contract_no (CC/CP prefix)
  receiptNo: string
  doctor: string
  doctorGroup: string
  skuKind: string
  categoryName: string
  groupName: string
  typeName: string
  bundleCode: string | null
  serviceId: string
  netAmount: number       // item.net_amount × doctor_share_pct (doctor's portion)
  consultRate: string
  consultAmount: number   // netAmount × category_rate  (or flat ฿ if unit=baht)
}

interface GroupRate { doctor_group_id: string; category_id: string; consult_value: number; consult_unit: string }
interface GroupDefault { id: string; name: string; consult_pct: number; consult_unit: string }

// ── Helpers ───────────────────────────────────────────────────────────────────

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

/**
 * Resolve consult rate for a doctor-group + category combination.
 * - Checks doctor_group_category_rates (special rate) first, falls back to doctor_groups default.
 * - unit 'pct' / 'percent' / '%' → compute = base × val/100
 * - unit 'baht' / '฿' / anything else → compute = flat val (ignores base)
 */
function getConsultRate(
  groupId: string | null, catId: string | null,
  rates: GroupRate[], groups: GroupDefault[],
): { compute: (base: number) => number; label: string } {
  const group = groups.find(g => g.id === groupId) ?? null
  const special = groupId && catId ? rates.find(r => r.doctor_group_id === groupId && r.category_id === catId) : null
  const val = Number(special ? special.consult_value : (group?.consult_pct ?? 0))
  const unit = (special ? special.consult_unit : (group?.consult_unit ?? 'pct')) ?? ''
  const pct = isPct(unit)
  const label = val ? `${val}${pct ? '%' : '฿'}${special ? ' (พิเศษ)' : ''}` : '—'
  const compute = (base: number) => pct ? r2(base * val / 100) : r2(val)
  return { compute, label }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DoctorConsultPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<ConsultRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [doctorFilter, setDoctorFilter] = useState('all')

  const handleSearch = async () => {
    if (searching) return
    setSearching(true); setDoctorFilter('all')
    try { await enqueueReport(async () => {
      const sb = createClient()

      // Rate tables
      const [{ data: gr }, { data: gd }] = await Promise.all([
        sb.from('doctor_group_category_rates').select('doctor_group_id, category_id, consult_value, consult_unit'),
        sb.from('doctor_groups').select('id, name, consult_pct, consult_unit').eq('is_active', true),
      ])
      const rates = (gr ?? []) as GroupRate[]
      const groups = (gd ?? []) as GroupDefault[]

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (sb as any).from('transactions').select(`
        id, created_at, transaction_no, contract_no, receipt_no, total,
        transaction_consult(staff_id, staff_name, share_pct),
        transaction_payments(channel_type, sub_type, amount, is_complimentary),
        transaction_items(sku_id, service_id, sku_name, sku_kind,
          category_name, group_name, type_name, bundle_code, net_amount)
      `)
        .eq('status', 'confirmed')
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })
      if (selectedBranchId) q = q.eq('branch_id', selectedBranchId)

      const { data, error } = await q
      if (error) { handleDbError(error, 'ดึง Consult'); return }

      type TxRow = {
        id: string; created_at: string | null; transaction_no: string
        contract_no: string | null; receipt_no: string | null; total: number | null
        transaction_consult: { staff_id: string | null; staff_name: string; share_pct: number }[]
        transaction_payments: { channel_type: string; sub_type: string | null; amount: number | null; is_complimentary: boolean | null }[]
        transaction_items: {
          sku_id: string | null; service_id: string | null; sku_name: string | null; sku_kind: string | null
          category_name: string | null; group_name: string | null; type_name: string | null
          bundle_code: string | null; net_amount: number | null
        }[]
      }

      // Batch-resolve doctor → group_id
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
      const out: ConsultRow[] = []

      for (const tx of (data ?? []) as TxRow[]) {
        const docs = (tx.transaction_consult ?? []).filter(d => d.share_pct)
        const items = tx.transaction_items ?? []
        if (!docs.length || !items.length) continue

        // Wave 11: exclude the Wallet-Convert portion from the consult base.
        // Convert money already counted consult on the original contract — don't pay it twice.
        const convertWalletPaid = (tx.transaction_payments ?? [])
          .filter(p => p.channel_type === 'wallet' && (p.sub_type ?? '') === 'convert' && !p.is_complimentary)
          .reduce((s, p) => s + (p.amount ?? 0), 0)
        const txTotal = Number(tx.total ?? 0)
        const convertFraction = txTotal > 0 ? Math.min(1, convertWalletPaid / txTotal) : 0

        for (const doc of docs) {
          const groupId = doc.staff_id ? (staffGroupMap.get(doc.staff_id) ?? null) : null
          const groupName = groupId ? (groupNameMap.get(groupId) ?? '—') : '—'
          const shareFraction = Number(doc.share_pct) / 100  // e.g. 50% → 0.5

          for (const item of items) {
            const rawItemNet = Number(item.net_amount ?? 0)
            if (rawItemNet === 0) continue

            // Strip the proportional Wallet-Convert portion from this item's net
            const itemNet = rawItemNet * (1 - convertFraction)

            // net_amount shown = doctor's share of this item (after convert exclusion)
            const netAmount = r2(itemNet * shareFraction)
            const catId = item.sku_id ? (skuCatMap.get(item.sku_id) ?? null) : null
            const { compute, label } = getConsultRate(groupId, catId, rates, groups)

            out.push({
              key: `c-${tx.id}-${doc.staff_id ?? doc.staff_name}-${item.service_id ?? item.sku_id}`,
              datetime: tx.created_at,
              contractNo: tx.contract_no ?? tx.transaction_no,
              receiptNo: tx.receipt_no ?? '—',
              doctor: doc.staff_name,
              doctorGroup: groupName,
              skuKind: item.sku_kind ?? '—',
              categoryName: item.category_name ?? '—',
              groupName: item.group_name ?? '—',
              typeName: item.type_name ?? '—',
              bundleCode: item.bundle_code ?? null,
              serviceId: item.service_id ?? '—',
              netAmount,
              consultRate: label,
              consultAmount: compute(netAmount),
            })
          }
        }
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
  const totalConsult = r2(searchFiltered.reduce((s, r) => s + r.consultAmount, 0))

  const handleExport = () => {
    setExporting(true)
    try {
      const ws = XLSX.utils.json_to_sheet(searchFiltered.map(r => ({
        'วันที่ เวลา': fmtDatetime(r.datetime), 'Contract No.': r.contractNo, 'Receipt No.': r.receiptNo,
        'ชื่อแพทย์': r.doctor, 'Doctor Group': r.doctorGroup,
        'SKU Kind': r.skuKind, 'Category': r.categoryName, 'Group': r.groupName, 'Type': r.typeName,
        'Bundle Code': r.bundleCode ?? '', 'Service ID': r.serviceId,
        'Net Amount (สัดส่วนหมอ)': r.netAmount, '%/฿ Consult': r.consultRate, 'Consult ฿': r.consultAmount,
      })))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Consult')
      XLSX.writeFile(wb, `doctor_consult_${dateFrom}_${dateTo}.xlsx`)
    } finally { setExporting(false) }
  }

  return (
    <ReportShell
      title="ค่ามือแพทย์ (Consult)"
      description="Consult = ค่าปรึกษาตอนขาย (POS) · Net Amount แสดงสัดส่วนของหมอตาม %Share · Consult ฿ = Net × %Rate"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={searchFiltered.length} searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
    >
      {/* Doctor filter */}
      {searched && rows.length > 0 && (
        <div className="mb-3 flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-500 font-medium">กรองหมอ:</span>
          {doctors.map(d => (
            <button key={d} onClick={() => setDoctorFilter(d)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                doctorFilter === d ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'
              }`}>{d === 'all' ? 'ทั้งหมด' : d}</button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <SortableTh active={sortKey === 'datetime'} dir={sortDir} onClick={() => toggleSort('datetime')}>วันที่ เวลา</SortableTh>
              <SortableTh active={sortKey === 'contractNo'} dir={sortDir} onClick={() => toggleSort('contractNo')}>Contract No.</SortableTh>
              <Th>Receipt No.</Th>
              <SortableTh active={sortKey === 'doctor'} dir={sortDir} onClick={() => toggleSort('doctor')}>ชื่อแพทย์</SortableTh>
              <SortableTh active={sortKey === 'doctorGroup'} dir={sortDir} onClick={() => toggleSort('doctorGroup')}>Doctor Group</SortableTh>
              <Th>SKU Kind</Th>
              <SortableTh active={sortKey === 'categoryName'} dir={sortDir} onClick={() => toggleSort('categoryName')}>Category</SortableTh>
              <Th>Group</Th>
              <Th>Type</Th>
              <Th>Bundle Code</Th>
              <Th>Service ID</Th>
              <SortableTh active={sortKey === 'netAmount'} dir={sortDir} onClick={() => toggleSort('netAmount')}>Net Amount</SortableTh>
              <Th>%/฿ Consult</Th>
              <SortableTh active={sortKey === 'consultAmount'} dir={sortDir} onClick={() => toggleSort('consultAmount')}>Consult ฿</SortableTh>
            </tr>
          </thead>
          <tbody>
            {paged.map(r => (
              <tr key={r.key} className="border-b border-gray-50 hover:bg-blue-50/30">
                <Td>{fmtDatetime(r.datetime)}</Td>
                <Td mono>{r.contractNo}</Td>
                <Td mono>{r.receiptNo}</Td>
                <Td><span className="font-medium text-gray-800">{r.doctor}</span></Td>
                <Td>{r.doctorGroup}</Td>
                <Td><span className="text-gray-400 text-[10px]">{r.skuKind}</span></Td>
                <Td>{r.categoryName}</Td>
                <Td>{r.groupName !== '—' ? r.groupName : <span className="text-gray-300">—</span>}</Td>
                <Td>{r.typeName !== '—' ? r.typeName : <span className="text-gray-300">—</span>}</Td>
                <Td mono>{r.bundleCode ?? <span className="text-gray-300">—</span>}</Td>
                <Td mono>{r.serviceId}</Td>
                <Td right>{fmt(r.netAmount)}</Td>
                <Td><span className="text-blue-600 font-medium">{r.consultRate}</span></Td>
                <Td right><span className="font-semibold text-blue-700">{fmt(r.consultAmount)}</span></Td>
              </tr>
            ))}
            {searched && searchFiltered.length === 0 && (
              <tr><td colSpan={14} className="text-center py-8 text-gray-400 text-sm">ไม่พบข้อมูล</td></tr>
            )}
          </tbody>
          {searched && searchFiltered.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-blue-200 bg-blue-50 font-bold text-xs">
                <td colSpan={13} className="px-3 py-2 text-right text-blue-700">รวม Consult ทั้งหมด</td>
                <td className="px-3 py-2 text-right text-blue-700">{fmt(totalConsult)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </ReportShell>
  )
}
