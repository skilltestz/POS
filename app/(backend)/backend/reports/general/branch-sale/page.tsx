'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { enqueueReport } from '@/lib/report-queue'
import ReportShell, { Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmt, fmtDate, toISO, cashSum, useTableSort, useReportPage, type PaymentForRatio } from '../../_components/report-utils'

interface RawTx {
  id: string
  created_at: string | null
  transaction_no: string
  contract_no: string | null
  branch_id: string
  branches: { code: string | null; name: string | null } | null
  transaction_payments: PaymentForRatio[]
  transaction_branches: {
    branch_id: string
    branch_code: string | null
    branch_name: string | null
    share_pct: number
  }[]
}

interface BranchSaleRow {
  key: string
  created_at: string | null
  openBranch: string
  revenueBranch: string
  transaction_no: string
  value: number
}

export default function GeneralBranchSaleReportPage() {
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [branchId, setBranchId] = useState<string | null>(null)
  const [branchReady, setBranchReady] = useState(false)
  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<BranchSaleRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setBranchReady(true); return }
      const { data: profile } = await supabase
        .from('users').select('default_branch_id').eq('id', user.id).single()
      setBranchId(profile?.default_branch_id ?? null)
      setBranchReady(true)
    })
  }, [])

  const handleSearch = async () => {
    if (searching) return
    if (!branchId) { handleDbError({ message: 'ยังไม่ได้ตั้งสาขาให้ผู้ใช้' }, 'ดึงรายงานยอดขายสาขา'); return }
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          id, created_at, transaction_no, contract_no, branch_id,
          branches(code, name),
          transaction_payments(channel_type, is_complimentary, amount),
          transaction_branches(branch_id, branch_code, branch_name, share_pct)
        `)
        .in('status', ['confirmed', 'converted'])
        .eq('branch_id', branchId)
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })

      if (error) { handleDbError(error, 'ดึงรายงานยอดขายสาขา'); return }

      const out: BranchSaleRow[] = []
      for (const tx of (data ?? []) as unknown as RawTx[]) {
        const cash = cashSum(tx.transaction_payments ?? [])
        const openBranch = tx.branches?.code ?? tx.branches?.name ?? '—'
        for (const b of tx.transaction_branches ?? []) {
          out.push({
            key: `${tx.id}-${b.branch_id}`,
            created_at: tx.created_at,
            openBranch,
            revenueBranch: b.branch_code ?? b.branch_name ?? '—',
            transaction_no: tx.contract_no ?? tx.transaction_no,
            value: Math.round(cash * (Number(b.share_pct) / 100) * 100) / 100,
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
        'สาขาเปิดบิล': r.openBranch,
        'สาขายอดเข้า': r.revenueBranch,
        'เลขที่ธุรกรรม': r.transaction_no,
        'Performance เงินสด': Number(r.value),
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'ยอดขายสาขา')
      XLSX.writeFile(wb, `branch_sale_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'created_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)
  const total = searchFiltered.reduce((s, r) => s + r.value, 0)

  return (
    <ReportShell
      title="ยอดขายสาขา"
      description="Performance เงินสดที่เข้าสาขาของคุณตาม % Share (ล็อคเฉพาะสาขาที่สังกัด)"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching || !branchReady}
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
            <SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>วันที่คีย์</SortableTh>
            <SortableTh active={sortKey === 'openBranch'} dir={sortDir} onClick={() => toggleSort('openBranch')}>สาขาเปิดบิล</SortableTh>
            <SortableTh active={sortKey === 'revenueBranch'} dir={sortDir} onClick={() => toggleSort('revenueBranch')}>สาขายอดเข้า</SortableTh>
            <SortableTh active={sortKey === 'transaction_no'} dir={sortDir} onClick={() => toggleSort('transaction_no')}>เลขที่ธุรกรรม</SortableTh>
            <SortableTh active={sortKey === 'value'} dir={sortDir} onClick={() => toggleSort('value')}>Performance เงินสด</SortableTh>
          </tr>
        </thead>
        <tbody>
          {paged.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.openBranch}</Td>
              <Td mono>{r.revenueBranch}</Td>
              <Td mono>{r.transaction_no}</Td>
              <Td right>{fmt(r.value)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td>
            <Td>{''}</Td>
            <Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
