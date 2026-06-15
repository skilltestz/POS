'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { enqueueReport } from '@/lib/report-queue'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmt, fmtDate, toISO, useTableSort, useReportPage } from '../../_components/report-utils'

interface RawConvertTx {
  id: string
  transaction_no: string
  contract_no: string | null
  receipt_no: string | null
  total: number | null
  converted_at: string | null
  convert_remark: string | null
  converted_by_username: string | null
  members: { first_name: string | null; last_name: string | null } | null
}

interface ConvertRow {
  key: string
  converted_at: string | null
  transaction_no: string
  receipt_no: string | null
  member_name: string
  total: number
  convert_remark: string | null
  converted_by_username: string | null
}

export default function ConvertHistoryPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<ConvertRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'converted_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      // converted_by has no FK to users → use converted_by_username text column instead of embed
      let query = supabase
        .from('transactions')
        .select('id, transaction_no, contract_no, receipt_no, total, converted_at, convert_remark, converted_by_username, members(first_name, last_name)')
        .eq('status', 'converted')
        .gte('converted_at', toISO(dateFrom))
        .lte('converted_at', toISO(dateTo, true))
        .order('converted_at', { ascending: false })

      if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

      const { data, error } = await query
      if (error) { handleDbError(error, 'ดึงรายงานการ Convert'); return }

      const out: ConvertRow[] = ((data ?? []) as unknown as RawConvertTx[]).map(tx => ({
        key: tx.id,
        converted_at: tx.converted_at,
        transaction_no: tx.contract_no ?? tx.transaction_no,
        receipt_no: tx.receipt_no,
        member_name: [tx.members?.first_name, tx.members?.last_name].filter(Boolean).join(' ') || '—',
        total: Number(tx.total ?? 0),
        convert_remark: tx.convert_remark,
        converted_by_username: tx.converted_by_username,
      }))
      setRows(out)
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = searchFiltered.map(r => ({
        'วันที่/เวลา Convert': fmtDate(r.converted_at),
        'เลขที่ธุรกรรม (ต้นทาง)': r.transaction_no,
        'เลขที่ใบเสร็จ': r.receipt_no ?? '',
        'สมาชิก': r.member_name,
        'มูลค่าที่ Convert': r.total,
        'เหตุผล': r.convert_remark ?? '',
        'ผู้ดำเนินการ': r.converted_by_username ?? '',
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'ประวัติ Convert')
      XLSX.writeFile(wb, `convert_history_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const total = searchFiltered.reduce((s, r) => s + r.total, 0)

  return (
    <ReportShell
      title="ประวัติการ Convert"
      description="คอร์สที่ถูกแปลงเป็นวงเงิน Wallet พร้อมมูลค่า เหตุผล และผู้ดำเนินการ"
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
            <SortableTh active={sortKey === 'converted_at'} dir={sortDir} onClick={() => toggleSort('converted_at')}>วันที่/เวลา Convert</SortableTh>
            <SortableTh active={sortKey === 'transaction_no'} dir={sortDir} onClick={() => toggleSort('transaction_no')}>เลขที่ธุรกรรม</SortableTh>
            <Th>เลขที่ใบเสร็จ</Th>
            <SortableTh active={sortKey === 'member_name'} dir={sortDir} onClick={() => toggleSort('member_name')}>สมาชิก</SortableTh>
            <SortableTh active={sortKey === 'total'} dir={sortDir} onClick={() => toggleSort('total')}>มูลค่าที่ Convert</SortableTh>
            <Th>เหตุผล</Th>
            <SortableTh active={sortKey === 'converted_by_username'} dir={sortDir} onClick={() => toggleSort('converted_by_username')}>ผู้ดำเนินการ</SortableTh>
          </tr>
        </thead>
        <tbody>
          {paged.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.converted_at)}</Td>
              <Td mono>{r.transaction_no}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td>{r.member_name}</Td>
              <Td right>{fmt(r.total)}</Td>
              <Td>{r.convert_remark ?? '—'}</Td>
              <Td mono>{r.converted_by_username ?? '—'}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
            <Td>{''}</Td><Td>{''}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
