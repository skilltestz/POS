'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO, cashSum, type PaymentForRatio } from '../../_components/report-utils'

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

export default function BranchSaleReportPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = currentMonthRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<BranchSaleRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = async () => {
    setSearching(true)
    const supabase = createClient()
    let query = supabase
      .from('transactions')
      .select(`
        id, created_at, transaction_no, contract_no, branch_id,
        branches(code, name),
        transaction_payments(channel_type, is_complimentary, amount),
        transaction_branches(branch_id, branch_code, branch_name, share_pct)
      `)
      // Wave 11: keep converted contracts — branch cash for the period sold must not disappear
      .in('status', ['confirmed', 'converted'])
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })

    if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

    const { data, error } = await query
    if (error) { handleDbError(error, 'ดึงรายงานยอดขายสาขา'); setSearching(false); return }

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
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = rows.map(r => ({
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

  const total = rows.reduce((s, r) => s + r.value, 0)

  return (
    <ReportShell
      title="ยอดขายแยกตามสาขา"
      description="Performance เงินสดที่เข้าแต่ละสาขาตาม % Share (เฉพาะกลุ่ม Cash/Credit/Transfer)"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching}
      onExport={handleExport}
      exporting={exporting}
      rowCount={rows.length}
      searched={searched}
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <Th>วันที่คีย์</Th>
            <Th>สาขาเปิดบิล</Th>
            <Th>สาขายอดเข้า</Th>
            <Th>เลขที่ธุรกรรม</Th>
            <Th>Performance เงินสด</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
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
