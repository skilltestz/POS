'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { enqueueReport } from '@/lib/report-queue'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmt, fmtDate, toISO, useTableSort, useReportPage } from '../../_components/report-utils'

interface RawVoidTx {
  id: string
  transaction_no: string
  contract_no: string | null
  receipt_no: string | null
  total: number | null
  voided_at: string | null
  void_reason: string | null
  voided_by_username: string | null
  users: { full_name: string | null } | null
}

interface VoidRow {
  key: string
  voided_at: string | null
  transaction_no: string
  receipt_no: string | null
  total: number
  void_reason: string | null
  voided_by_username: string | null
  full_name: string | null
}

export default function ReceiptVoidHistoryPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<VoidRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'voided_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      let query = supabase
        .from('transactions')
        .select('id, transaction_no, contract_no, receipt_no, total, voided_at, void_reason, voided_by_username, users!voided_by(full_name)')
        .eq('status', 'void')
        .gte('voided_at', toISO(dateFrom))
        .lte('voided_at', toISO(dateTo, true))
        .order('voided_at', { ascending: false })

      if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

      const { data, error } = await query
      if (error) { handleDbError(error, 'ดึงรายงานการยกเลิกใบเสร็จ'); return }

      const out: VoidRow[] = ((data ?? []) as unknown as RawVoidTx[]).map(tx => ({
        key: tx.id,
        voided_at: tx.voided_at,
        transaction_no: tx.contract_no ?? tx.transaction_no,
        receipt_no: tx.receipt_no,
        total: Number(tx.total ?? 0),
        void_reason: tx.void_reason,
        voided_by_username: tx.voided_by_username,
        full_name: tx.users?.full_name ?? null,
      }))
      setRows(out)
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = searchFiltered.map(r => ({
        'วันที่/เวลายกเลิก': fmtDate(r.voided_at),
        'เลขที่ธุรกรรม': r.transaction_no,
        'เลขที่ใบเสร็จ': r.receipt_no ?? '',
        'ยอดสุทธิ': r.total,
        'เหตุผล': r.void_reason ?? '',
        'ผู้ยกเลิก (username)': r.voided_by_username ?? '',
        'ชื่อ-นามสกุล': r.full_name ?? '',
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'ยกเลิกใบเสร็จ')
      XLSX.writeFile(wb, `receipt_void_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const total = searchFiltered.reduce((s, r) => s + r.total, 0)

  return (
    <ReportShell
      title="ประวัติการยกเลิกใบเสร็จ"
      description="รายการใบเสร็จที่ถูก Void พร้อมเหตุผลและผู้ดำเนินการ"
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
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <SortableTh active={sortKey === 'voided_at'} dir={sortDir} onClick={() => toggleSort('voided_at')}>วันที่/เวลายกเลิก</SortableTh>
            <SortableTh active={sortKey === 'transaction_no'} dir={sortDir} onClick={() => toggleSort('transaction_no')}>เลขที่ธุรกรรม</SortableTh>
            <Th>เลขที่ใบเสร็จ</Th>
            <SortableTh active={sortKey === 'total'} dir={sortDir} onClick={() => toggleSort('total')}>ยอดสุทธิ</SortableTh>
            <Th>เหตุผล</Th>
            <SortableTh active={sortKey === 'voided_by_username'} dir={sortDir} onClick={() => toggleSort('voided_by_username')}>ผู้ยกเลิก</SortableTh>
            <Th>ชื่อ-นามสกุล</Th>
          </tr>
        </thead>
        <tbody>
          {paged.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.voided_at)}</Td>
              <Td mono>{r.transaction_no}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td right>{fmt(r.total)}</Td>
              <Td>{r.void_reason ?? '—'}</Td>
              <Td mono>{r.voided_by_username ?? '—'}</Td>
              <Td>{r.full_name ?? '—'}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
