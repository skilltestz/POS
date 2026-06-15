'use client'

import { useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { enqueueReport } from '@/lib/report-queue'
import {
  todayRange, fmt, fmtDate, toISO,
  cashRatio, itemPerformanceValue, type PaymentForRatio,
  useTableSort, useReportPage,
} from '../../_components/report-utils'

interface RawStaff {
  staff_name: string
  role: string
  share_pct: number
  share_amount: number | null
  agency_id: string | null
  agencies: { agency_code: string | null; first_name: string | null; last_name: string | null } | null
}

interface RawItem {
  id: string
  net_amount: number
  subtotal: number
  sku_id: string | null
  service_id: string | null
  sku_name: string | null
  display_name: string | null
  bundle_code: string | null
  category_name: string | null
  group_name: string | null
  type_name: string | null
  skus: { internal_id: string | null } | null
  transaction_item_staff: RawStaff[]
}

interface RawTx {
  id: string
  created_at: string | null
  transaction_no: string
  contract_no: string | null
  receipt_no: string | null
  members: { member_code: string | null } | null
  transaction_payments: PaymentForRatio[]
  transaction_items: RawItem[]
}

interface CounselorRow {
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
  value: number
}

export default function SaleCounselorReportPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<CounselorRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [staffFilter, setStaffFilter] = useState<string>('')

  const staffOptions = useMemo(
    () => [...new Set(rows.map(r => r.staff_name))].sort((a, b) => a.localeCompare(b, 'th')),
    [rows],
  )
  const filtered = useMemo(
    () => staffFilter ? rows.filter(r => r.staff_name === staffFilter) : rows,
    [rows, staffFilter],
  )
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(filtered, 'created_at', 'desc')
  const { paged, filtered: filteredPaged, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const handleSearch = async () => {
    setSearching(true)
    try { await enqueueReport(async () => {
    const supabase = createClient()
    let query = supabase
      .from('transactions')
      .select(`
        id, created_at, transaction_no, contract_no, receipt_no,
        members(member_code),
        transaction_payments(channel_type, is_complimentary, amount),
        transaction_items(
          id, net_amount, sku_id,
          service_id, sku_name, display_name,
          bundle_code, category_name, group_name, type_name,
          skus(internal_id),
          transaction_item_staff(
            staff_name, role, share_pct, agency_id,
            agencies(agency_code, first_name, last_name)
          )
        )
      `)
      // Wave 11: keep converted contracts — seller cash for the period sold must not disappear
      .in('status', ['confirmed', 'converted'])
      .like('contract_no', 'CC%')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })

    if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

    const { data, error } = await query
    if (error) { handleDbError(error, 'ดึงรายงานพนักงานขาย'); setSearching(false); return }

    const out: CounselorRow[] = []
    for (const tx of (data ?? []) as unknown as RawTx[]) {
      const ratio = cashRatio(tx.transaction_payments ?? [])
      for (const item of tx.transaction_items ?? []) {
        const itemPerf = itemPerformanceValue(item.net_amount, ratio)
        for (const s of item.transaction_item_staff ?? []) {
          if (s.role !== 'sales') continue
          const value = Math.round(itemPerf * (Number(s.share_pct) / 100) * 100) / 100
          const agencyName = s.agencies
            ? (s.agencies.agency_code ?? [s.agencies.first_name, s.agencies.last_name].filter(Boolean).join(' '))
            : null
          out.push({
            key: `${item.id}-${s.staff_name}-${s.agency_id ?? ''}`,
            created_at: tx.created_at,
            transaction_no: tx.contract_no ?? tx.transaction_no,
            receipt_no: tx.receipt_no,
            member_code: tx.members?.member_code ?? null,
            staff_name: s.agency_id ? (agencyName ?? s.staff_name) : s.staff_name,
            category_name: item.category_name ?? null,
            group_name: item.group_name ?? null,
            type_name: item.type_name ?? null,
            bundle_code: item.bundle_code ?? null,
            service_id: item.service_id ?? null,
            service_name: item.display_name ?? item.sku_name ?? null,
            value,
          })
        }
      }
    }
    setRows(out)
    setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = filtered.map(r => ({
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
        'Performance เงินสด': Number(r.value),
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'พนักงานขาย')
      XLSX.writeFile(wb, `sale_counselor_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const total = filtered.reduce((s, r) => s + r.value, 0)

  return (
    <ReportShell
      title="ผลงานพนักงานขาย/เซลล์"
      description="Performance เงินสดรายบรรทัดสินค้า × % Share ของเซลล์/Agency (รองรับยอดฟิกซ์)"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching}
      onExport={handleExport}
      exporting={exporting}
      rowCount={filteredPaged.length}
      searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
      filters={
        <select value={staffFilter} onChange={e => setStaffFilter(e.target.value)}
          className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
          <option value="">พนักงานขายทั้งหมด</option>
          {staffOptions.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      }
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>วันที่คีย์</SortableTh>
            <SortableTh active={sortKey === 'transaction_no'} dir={sortDir} onClick={() => toggleSort('transaction_no')}>เลขที่ธุรกรรม</SortableTh>
            <Th>เลขที่ใบเสร็จ</Th>
            <SortableTh active={sortKey === 'member_code'} dir={sortDir} onClick={() => toggleSort('member_code')}>รหัสสมาชิก</SortableTh>
            <SortableTh active={sortKey === 'staff_name'} dir={sortDir} onClick={() => toggleSort('staff_name')}>พนักงานขาย/Agency</SortableTh>
            <SortableTh active={sortKey === 'category_name'} dir={sortDir} onClick={() => toggleSort('category_name')}>Category</SortableTh>
            <Th>Group</Th>
            <Th>Type</Th>
            <Th>Bundle Code</Th>
            <Th>Service ID</Th>
            <SortableTh active={sortKey === 'service_name'} dir={sortDir} onClick={() => toggleSort('service_name')}>Service Name</SortableTh>
            <SortableTh active={sortKey === 'value'} dir={sortDir} onClick={() => toggleSort('value')}>Performance เงินสด</SortableTh>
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
              <Td right>{fmt(r.value)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
