'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, toISO } from '../../_components/report-utils'

interface Row {
  branch_name: string
  branch_code: string
  total_txns: number
  approved_txns: number
  total_amount: number
  avg_amount: number
}

interface RawTxn {
  status: string | null
  branches: { name: string; code: string } | null
  transaction_payments: Array<{ amount: number }>
}

export default function BackofficeSummaryPage() {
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
    const { data, error: __dbErr } = await supabase
      .from('transactions')
      .select(`status, branches(name, code), transaction_payments(amount)`)
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))

    if (handleDbError(__dbErr, 'ดึงรายงาน')) return
    const map: Record<string, Row> = {}
    for (const t of (data ?? []) as RawTxn[]) {
      const key = t.branches?.name ?? 'ไม่ระบุสาขา'
      if (!map[key]) map[key] = {
        branch_name: key, branch_code: t.branches?.code ?? '—',
        total_txns: 0, approved_txns: 0, total_amount: 0, avg_amount: 0,
      }
      map[key].total_txns += 1
      if (t.status === 'approved') map[key].approved_txns += 1
      map[key].total_amount += t.transaction_payments.reduce((s, p) => s + p.amount, 0)
    }
    const result = Object.values(map)
      .map(r => ({ ...r, avg_amount: r.total_txns > 0 ? r.total_amount / r.total_txns : 0 }))
      .sort((a, b) => b.total_amount - a.total_amount)
    setRows(result)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const grandTotal = rows.reduce((s, r) => s + r.total_amount, 0)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'สาขา': r.branch_name, 'รหัสสาขา': r.branch_code,
      'รายการทั้งหมด': r.total_txns, 'อนุมัติแล้ว': r.approved_txns,
      'ยอดรวม (฿)': r.total_amount, 'เฉลี่ยต่อรายการ (฿)': r.avg_amount,
      'สัดส่วน (%)': grandTotal > 0 ? +((r.total_amount / grandTotal) * 100).toFixed(2) : 0,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Backoffice-สรุปรายสาขา')
    XLSX.writeFile(wb, `Backoffice_สรุปรายสาขา_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const grandTotal = rows.reduce((s, r) => s + r.total_amount, 0)

  return (
    <ReportShell
      title="สรุปรายสาขา" description="ภาพรวมยอดขายทุกสาขา"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={rows.length} searched={searched}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <Th>สาขา</Th><Th>รหัส</Th><Th>รายการทั้งหมด</Th>
            <Th>อนุมัติแล้ว</Th><Th>ยอดรวม</Th><Th>เฉลี่ย/รายการ</Th><Th>สัดส่วน</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(r => (
            <tr key={r.branch_name} className="hover:bg-gray-50 transition-colors">
              <Td><span className="font-medium">{r.branch_name}</span></Td>
              <Td mono>{r.branch_code}</Td>
              <Td right>{r.total_txns}</Td>
              <Td right>
                <span className="text-emerald-700">{r.approved_txns}</span>
                <span className="text-gray-400"> / {r.total_txns}</span>
              </Td>
              <Td right>฿{fmt(r.total_amount)}</Td>
              <Td right>฿{fmt(r.avg_amount)}</Td>
              <Td right>
                <div className="flex items-center justify-end gap-2">
                  <div className="w-16 bg-gray-100 rounded-full h-1.5">
                    <div
                      className="bg-indigo-400 h-1.5 rounded-full"
                      style={{ width: grandTotal > 0 ? `${(r.total_amount / grandTotal) * 100}%` : '0%' }}
                    />
                  </div>
                  <span>{grandTotal > 0 ? `${((r.total_amount / grandTotal) * 100).toFixed(1)}%` : '—'}</span>
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t bg-gray-50">
          <tr>
            <td colSpan={2} className="px-3 py-2 text-xs font-semibold text-gray-500">รวมทั้งหมด</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">{rows.reduce((s, r) => s + r.total_txns, 0)}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-emerald-700">{rows.reduce((s, r) => s + r.approved_txns, 0)}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">฿{fmt(grandTotal)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
