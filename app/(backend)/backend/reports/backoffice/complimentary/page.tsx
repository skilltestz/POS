'use client'

import { useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Td, SortableTh } from '../../_components/ReportShell'
import { enqueueReport } from '@/lib/report-queue'
import {
  todayRange, fmt, fmtDate, toISO,
  useTableSort, useReportPage,
} from '../../_components/report-utils'

interface RawStaff {
  staff_name: string
  role: string
  agency_id: string | null
  agencies: { agency_code: string | null; first_name: string | null; last_name: string | null } | null
}

interface RawItem {
  id: string
  qty: number
  unit_price: number
  subtotal: number
  net_amount: number
  service_id: string | null
  sku_name: string | null
  display_name: string | null
  bundle_code: string | null
  category_name: string | null
  group_name: string | null
  type_name: string | null
  transaction_item_staff: RawStaff[]
}

interface RawPayment {
  is_complimentary: boolean | null
  complimentary_type_name: string | null
}

interface RawTx {
  id: string
  created_at: string | null
  transaction_no: string
  contract_no: string | null
  receipt_no: string | null
  created_by_username: string | null
  approved_by_username: string | null
  members: { member_code: string | null } | null
  transaction_payments: RawPayment[]
  transaction_items: RawItem[]
}

interface CompRow {
  key: string
  created_at: string | null
  transaction_no: string
  receipt_no: string | null
  member_code: string | null
  staff_name: string
  category_name: string | null
  group_name: string | null
  type_name: string | null
  bundle_code: string | null
  service_id: string | null
  service_name: string | null
  qty: number
  unit_price: number
  sub_total: number
  comp_type: string
  keyed_by: string | null
  approved_by: string | null
}

export default function ComplimentaryReportPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<CompRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const [approverFilter, setApproverFilter] = useState('')
  const [keyedByFilter, setKeyedByFilter] = useState('')
  const [compTypeFilter, setCompTypeFilter] = useState('')

  const approverOptions = useMemo(
    () => [...new Set(rows.map(r => r.approved_by).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'th')),
    [rows],
  )
  const keyedByOptions = useMemo(
    () => [...new Set(rows.map(r => r.keyed_by).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'th')),
    [rows],
  )
  const compTypeOptions = useMemo(
    () => [...new Set(rows.map(r => r.comp_type))].sort((a, b) => a.localeCompare(b, 'th')),
    [rows],
  )

  const filtered = useMemo(() => {
    return rows.filter(r => {
      if (approverFilter && r.approved_by !== approverFilter) return false
      if (keyedByFilter && r.keyed_by !== keyedByFilter) return false
      if (compTypeFilter && r.comp_type !== compTypeFilter) return false
      return true
    })
  }, [rows, approverFilter, keyedByFilter, compTypeFilter])

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(filtered, 'created_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      let query = supabase
        .from('transactions')
        .select(`
          id, created_at, transaction_no, contract_no, receipt_no,
          created_by_username, approved_by_username,
          members(member_code),
          transaction_payments(is_complimentary, complimentary_type_name),
          transaction_items(
            id, qty, unit_price, subtotal, net_amount,
            service_id, sku_name, display_name, bundle_code,
            category_name, group_name, type_name,
            transaction_item_staff(staff_name, role, agency_id, agencies(agency_code, first_name, last_name))
          )
        `)
        .eq('status', 'confirmed')
        .like('contract_no', 'CP%')
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })

      if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

      const { data, error } = await query
      if (error) { handleDbError(error, 'ดึงรายงาน Complimentary'); return }

      const out: CompRow[] = []
      for (const tx of (data ?? []) as unknown as RawTx[]) {
        const compPayment = tx.transaction_payments?.find(p => p.is_complimentary)
        const compType = compPayment?.complimentary_type_name ?? '—'

        for (const item of tx.transaction_items ?? []) {
          const salesStaff = (item.transaction_item_staff ?? []).filter(s => s.role === 'sales')
          const staffName = salesStaff.length === 0
            ? '—'
            : [...new Set(salesStaff.map(s => {
                if (s.agencies) {
                  return s.agencies.agency_code ?? [s.agencies.first_name, s.agencies.last_name].filter(Boolean).join(' ')
                }
                return s.staff_name
              }))].join(', ')

          out.push({
            key: `${item.id}`,
            created_at: tx.created_at,
            transaction_no: tx.contract_no ?? tx.transaction_no,
            receipt_no: tx.receipt_no,
            member_code: tx.members?.member_code ?? null,
            staff_name: staffName,
            category_name: item.category_name ?? null,
            group_name: item.group_name ?? null,
            type_name: item.type_name ?? null,
            bundle_code: item.bundle_code ?? null,
            service_id: item.service_id ?? null,
            service_name: item.display_name ?? item.sku_name ?? null,
            qty: Number(item.qty),
            unit_price: Number(item.unit_price),
            sub_total: Number(item.subtotal),
            comp_type: compType,
            keyed_by: tx.created_by_username,
            approved_by: tx.approved_by_username,
          })
        }
      }
      setRows(out)
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = searchFiltered.map(r => ({
        'วันที่คีย์': fmtDate(r.created_at),
        'เลขที่ธุรกรรม': r.transaction_no,
        'เลขที่ใบเสร็จ': r.receipt_no ?? '',
        'รหัสสมาชิก': r.member_code ?? '',
        'พนักงานขาย/Agency': r.staff_name,
        'Category': r.category_name ?? '',
        'Group': r.group_name ?? '',
        'Type': r.type_name ?? '',
        'Bundle Code': r.bundle_code ?? '',
        'Service ID': r.service_id ?? '',
        'Service Name': r.service_name ?? '',
        'จำนวน': r.qty,
        'ราคา/หน่วย': r.unit_price,
        'ยอดรวม': r.sub_total,
        'ประเภท Complimentary': r.comp_type,
        'ผู้คีย์ขาย': r.keyed_by ?? '',
        'ผู้อนุมัติ': r.approved_by ?? '',
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Complimentary')
      XLSX.writeFile(wb, `complimentary_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const totalSubTotal = searchFiltered.reduce((s, r) => s + r.sub_total, 0)

  const th = (key: keyof CompRow, label: string) => (
    <SortableTh active={sortKey === key} dir={sortDir} onClick={() => toggleSort(key)}>{label}</SortableTh>
  )

  return (
    <ReportShell
      title="รายงาน Complimentary"
      description="ธุรกรรม CP — สินค้า/บริการที่ให้ฟรี"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching}
      onExport={handleExport}
      exporting={exporting}
      rowCount={searchFiltered.length}
      searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
      filters={
        <>
          <select value={approverFilter} onChange={e => setApproverFilter(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
            <option value="">ผู้อนุมัติทั้งหมด</option>
            {approverOptions.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={keyedByFilter} onChange={e => setKeyedByFilter(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
            <option value="">ผู้คีย์ขายทั้งหมด</option>
            {keyedByOptions.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={compTypeFilter} onChange={e => setCompTypeFilter(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
            <option value="">ประเภท Comp ทั้งหมด</option>
            {compTypeOptions.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </>
      }
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            {th('created_at', 'วันที่คีย์')}
            {th('transaction_no', 'เลขที่ธุรกรรม')}
            <SortableTh active={false}>เลขที่ใบเสร็จ</SortableTh>
            {th('member_code', 'รหัสสมาชิก')}
            {th('staff_name', 'พนักงานขาย/Agency')}
            {th('category_name', 'Category')}
            {th('group_name', 'Group')}
            {th('type_name', 'Type')}
            {th('bundle_code', 'Bundle Code')}
            {th('service_id', 'Service ID')}
            {th('service_name', 'Service Name')}
            {th('qty', 'จำนวน')}
            {th('unit_price', 'ราคา/หน่วย')}
            {th('sub_total', 'ยอดรวม')}
            {th('comp_type', 'ประเภท Comp')}
            {th('keyed_by', 'ผู้คีย์ขาย')}
            {th('approved_by', 'ผู้อนุมัติ')}
          </tr>
        </thead>
        <tbody>
          {paged.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.transaction_no}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td mono>{r.member_code ?? '—'}</Td>
              <Td>{r.staff_name}</Td>
              <Td>{r.category_name ?? '—'}</Td>
              <Td>{r.group_name ?? '—'}</Td>
              <Td>{r.type_name ?? '—'}</Td>
              <Td mono>{r.bundle_code ?? '—'}</Td>
              <Td mono>{r.service_id ?? '—'}</Td>
              <Td>{r.service_name ?? '—'}</Td>
              <Td right>{r.qty}</Td>
              <Td right>{fmt(r.unit_price)}</Td>
              <Td right>{fmt(r.sub_total)}</Td>
              <Td>{r.comp_type}</Td>
              <Td>{r.keyed_by ?? '—'}</Td>
              <Td>{r.approved_by ?? '—'}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(totalSubTotal)}</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
