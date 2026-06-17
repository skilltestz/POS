'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import { downloadExcel } from '@/lib/excel'
import { enqueueReport } from '@/lib/report-queue'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmt, fmtDate, toISO, paymentLevels, useTableSort, useReportPage } from '../../_components/report-utils'

interface RawPayment {
  id: string
  channel_type: string | null
  channel_name: string | null
  sub_type: string | null
  amount: number
}

interface RawTx {
  id: string
  created_at: string | null
  transaction_no: string
  contract_no: string | null
  branches: { code: string | null; name: string | null } | null
  transaction_payments: RawPayment[]
}

interface PaymentRow {
  key: string
  created_at: string | null
  branch: string
  transaction_no: string
  category: string
  group: string
  type: string
  amount: number
}

export default function DailyPaymentReportPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<PaymentRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      let query = supabase
        .from('transactions')
        .select(`
          id, created_at, transaction_no, contract_no,
          branches(code, name),
          transaction_payments(id, channel_type, channel_name, sub_type, amount)
        `)
        .eq('status', 'confirmed')
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })

      if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

      const { data, error } = await query
      if (error) { handleDbError(error, 'ดึงรายงานรับชำระเงิน'); return }

      const out: PaymentRow[] = []
      for (const tx of (data ?? []) as unknown as RawTx[]) {
        const branch = tx.branches?.code ?? tx.branches?.name ?? '—'
        for (const p of tx.transaction_payments ?? []) {
          const lv = paymentLevels(p)
          out.push({
            key: p.id,
            created_at: tx.created_at,
            branch,
            transaction_no: tx.contract_no ?? tx.transaction_no,
            category: lv.category,
            group: lv.group,
            type: lv.type,
            amount: Math.round(Number(p.amount) * 100) / 100,
          })
        }
      }
      setRows(out)
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const exportData = searchFiltered.map(r => ({
        'วันที่คีย์': fmtDate(r.created_at),
        'สาขาต้นทาง': r.branch,
        'เลขที่ธุรกรรม': r.transaction_no,
        'ช่องทาง (Category)': r.category,
        'กลุ่ม (Group)': r.group,
        'รูปแบบ (Type)': r.type,
        'จำนวนเงิน': Number(r.amount),
      }))
      await downloadExcel(`daily_payment_${dateFrom}_${dateTo}.xlsx`, 'รับชำระเงิน', exportData.length ? [Object.keys(exportData[0]), ...exportData.map(r => Object.values(r))] : [])
    } finally {
      setExporting(false)
    }
  }

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'created_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)
  const total = searchFiltered.reduce((s, r) => s + r.amount, 0)

  return (
    <ReportShell
      title="สรุปยอดรับชำระเงินรายวัน"
      description="แตกยอดรายบรรทัดวิธีชำระ แยกช่องทาง 3 ระดับ (Category / Group / Type) ตามสาขาที่คีย์บิล"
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
            <SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>วันที่คีย์</SortableTh>
            <SortableTh active={sortKey === 'branch'} dir={sortDir} onClick={() => toggleSort('branch')}>สาขาต้นทาง</SortableTh>
            <SortableTh active={sortKey === 'transaction_no'} dir={sortDir} onClick={() => toggleSort('transaction_no')}>เลขที่ธุรกรรม</SortableTh>
            <SortableTh active={sortKey === 'category'} dir={sortDir} onClick={() => toggleSort('category')}>Category</SortableTh>
            <Th>Group</Th>
            <Th>Type</Th>
            <SortableTh active={sortKey === 'amount'} dir={sortDir} onClick={() => toggleSort('amount')}>จำนวนเงิน</SortableTh>
          </tr>
        </thead>
        <tbody>
          {paged.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.branch}</Td>
              <Td mono>{r.transaction_no}</Td>
              <Td>{r.category || '—'}</Td>
              <Td>{r.group || '—'}</Td>
              <Td>{r.type || '—'}</Td>
              <Td right>{fmt(r.amount)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
