'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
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

export default function GeneralDailyPaymentReportPage() {
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [branchId, setBranchId] = useState<string | null>(null)
  const [branchReady, setBranchReady] = useState(false)
  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<PaymentRow[]>([])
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
    if (!branchId) { handleDbError({ message: 'ยังไม่ได้ตั้งสาขาให้ผู้ใช้' }, 'ดึงรายงานรับชำระเงิน'); return }
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          id, created_at, transaction_no, contract_no,
          branches(code, name),
          transaction_payments(id, channel_type, channel_name, sub_type, amount)
        `)
        .eq('status', 'confirmed')
        .eq('branch_id', branchId)
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })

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
            transaction_no: tx.transaction_no,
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

  const handleExport = () => {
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
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'รับชำระเงิน')
      XLSX.writeFile(wb, `daily_payment_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'created_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)
  const total = searchFiltered.reduce((s, r) => s + r.amount, 0)

  return (
    <ReportShell
      title="รับชำระเงินรายวัน"
      description="แตกยอดรายบรรทัดวิธีชำระ แยกช่องทาง 3 ระดับ (ล็อคเฉพาะสาขาที่สังกัด)"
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
