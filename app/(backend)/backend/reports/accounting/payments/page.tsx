'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'

interface Row {
  id: string
  approved_at: string | null
  contract_no: string | null
  receipt_no: string | null
  member_name: string
  branch_name: string
  total: number
  cash: number
  transfer: number
  card: number
  wallet: number
  comp: number
}

interface RawTxn {
  id: string
  approved_at: string | null
  contract_no: string | null
  receipt_no: string | null
  members: { first_name: string; last_name: string } | null
  branches: { name: string } | null
  transaction_payments: Array<{ amount: number; is_complimentary: boolean | null; channel_type: string | null }>
}

export default function AccountingPaymentsPage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = async () => {
    setSearching(true)
    setSearched(true)
    const supabase = createClient()
    const { data , error: __dbErr } = await supabase
      .from('transactions')
      .select(`
        id, approved_at, contract_no, receipt_no,
        members(first_name, last_name),
        branches(name),
        transaction_payments(amount, is_complimentary, channel_type)
      `)
      .eq('status', 'approved')
      .gte('approved_at', toISO(dateFrom))
      .lte('approved_at', toISO(dateTo, true))
      .order('approved_at', { ascending: false })

    const mapped: Row[] = ((data ?? []) as unknown as RawTxn[]).map((t: RawTxn) => {
      let cash = 0, transfer = 0, card = 0, wallet = 0, comp = 0
      for (const p of t.transaction_payments) {
        if (p.is_complimentary) { comp += p.amount; continue }
        if (p.channel_type === 'cash') cash += p.amount
        else if (p.channel_type === 'transfer') transfer += p.amount
        else if (p.channel_type === 'card') card += p.amount
        else if (p.channel_type === 'wallet') wallet += p.amount
      }
      return {
        id: t.id, approved_at: t.approved_at,
        contract_no: t.contract_no, receipt_no: t.receipt_no,
        member_name: t.members ? `${t.members.first_name} ${t.members.last_name}` : '—',
        branch_name: t.branches?.name ?? '—',
        total: t.transaction_payments.reduce((s, p) => s + p.amount, 0),
        cash, transfer, card, wallet, comp,
      }
    })
    setRows(mapped)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'วันที่อนุมัติ': fmtDate(r.approved_at), 'Contract No': r.contract_no ?? '',
      'Receipt No': r.receipt_no ?? '', 'สมาชิก': r.member_name, 'สาขา': r.branch_name,
      'ยอดรวม (฿)': r.total, 'เงินสด (฿)': r.cash, 'โอนเงิน (฿)': r.transfer,
      'บัตร (฿)': r.card, 'Wallet (฿)': r.wallet, 'Complimentary (฿)': r.comp,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Accounting-ยอดชำระ')
    XLSX.writeFile(wb, `Accounting_ยอดชำระ_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const sum = (key: keyof Row) => rows.reduce((s, r) => s + (r[key] as number), 0)

  return (
    <ReportShell
      title="สรุปยอดชำระ" description="รายการที่อนุมัติแล้ว แยกตามช่องทางชำระ"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={rows.length} searched={searched}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <Th>วันที่อนุมัติ</Th><Th>Contract No</Th><Th>Receipt No</Th>
            <Th>สมาชิก</Th><Th>สาขา</Th><Th>ยอดรวม</Th>
            <Th>เงินสด</Th><Th>โอนเงิน</Th><Th>บัตร</Th><Th>Wallet</Th><Th>Comp.</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(r => (
            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
              <Td>{fmtDate(r.approved_at)}</Td>
              <Td mono>{r.contract_no ?? '—'}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td><span className="font-medium">{r.member_name}</span></Td>
              <Td>{r.branch_name}</Td>
              <Td right><span className="font-semibold">฿{fmt(r.total)}</span></Td>
              <Td right>{r.cash > 0 ? `฿${fmt(r.cash)}` : '—'}</Td>
              <Td right>{r.transfer > 0 ? `฿${fmt(r.transfer)}` : '—'}</Td>
              <Td right>{r.card > 0 ? `฿${fmt(r.card)}` : '—'}</Td>
              <Td right>{r.wallet > 0 ? `฿${fmt(r.wallet)}` : '—'}</Td>
              <Td right>{r.comp > 0 ? `฿${fmt(r.comp)}` : '—'}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t bg-gray-50">
          <tr>
            <td colSpan={5} className="px-3 py-2 text-xs font-semibold text-gray-500">รวม {rows.length} รายการ</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">฿{fmt(sum('total'))}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(sum('cash'))}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(sum('transfer'))}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(sum('card'))}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(sum('wallet'))}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(sum('comp'))}</td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
