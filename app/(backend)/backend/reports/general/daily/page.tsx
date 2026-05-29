'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, toISO } from '../../_components/report-utils'

interface Row {
  date: string
  total_txns: number
  approved_txns: number
  pending_txns: number
  gross_amount: number
  discount: number
  net_amount: number
}

interface RawTxn {
  created_at: string | null
  status: string | null
  discount: number
  transaction_payments: Array<{ amount: number }>
}

function toDateBKK(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}

function fmtDisplayDate(dateStr: string): string {
  if (dateStr === '—') return '—'
  const [y, m, d] = dateStr.split('-')
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
  return `${Number(d)} ${months[Number(m) - 1]} ${Number(y) + 543}`
}

export default function GeneralDailyPage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [branchName, setBranchName] = useState<string>('')
  const [branchId, setBranchId] = useState<string | null>(null)

  useEffect(() => {
    const loadBranch = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data , error: __dbErr } = await supabase
        .from('users')
        .select('default_branch_id, branches(name, code)')
        .eq('id', user.id)
        .single()
      if (handleDbError(__dbErr, 'ดึงรายงาน')) return
      if (data) {
        setBranchId(data.default_branch_id ?? null)
        const b = data.branches as { name: string; code: string } | null
        setBranchName(b ? `[${b.code}] ${b.name}` : 'ไม่ระบุสาขา')
      }
    }
    loadBranch()
  }, [])

  const handleSearch = async () => {
    if (!branchId) { setSearched(true); setRows([]); return }
    setSearching(true)
    setSearched(true)
    const supabase = createClient()

    const { data, error: __e5 } = await supabase
      .from('transactions')
      .select(`created_at, status, discount, transaction_payments(amount)`)
      .eq('branch_id', branchId)
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: true })

    if (handleDbError(__e5, 'ดึงรายงาน')) return
    const map: Record<string, Row> = {}
    for (const t of (data ?? []) as unknown as RawTxn[]) {
      const date = toDateBKK(t.created_at)
      if (!map[date]) map[date] = {
        date, total_txns: 0, approved_txns: 0, pending_txns: 0,
        gross_amount: 0, discount: 0, net_amount: 0,
      }
      const paid = t.transaction_payments.reduce((s, p) => s + p.amount, 0)
      map[date].total_txns += 1
      if (t.status === 'approved') map[date].approved_txns += 1
      if (t.status === 'pending') map[date].pending_txns += 1
      map[date].gross_amount += paid + (t.discount ?? 0)
      map[date].discount += t.discount ?? 0
      map[date].net_amount += paid
    }
    setRows(Object.values(map).sort((a, b) => a.date.localeCompare(b.date)))
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'วันที่': fmtDisplayDate(r.date),
      'สาขา': branchName,
      'รายการทั้งหมด': r.total_txns,
      'อนุมัติ': r.approved_txns,
      'รออนุมัติ': r.pending_txns,
      'ยอดก่อนส่วนลด (฿)': r.gross_amount,
      'ส่วนลด (฿)': r.discount,
      'ยอดสุทธิ (฿)': r.net_amount,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'ยอดขาย-รายวัน-สาขาฉัน')
    XLSX.writeFile(wb, `ยอดขาย_รายวัน_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const grand = {
    txns: rows.reduce((s, r) => s + r.total_txns, 0),
    approved: rows.reduce((s, r) => s + r.approved_txns, 0),
    gross: rows.reduce((s, r) => s + r.gross_amount, 0),
    discount: rows.reduce((s, r) => s + r.discount, 0),
    net: rows.reduce((s, r) => s + r.net_amount, 0),
  }

  return (
    <ReportShell
      title="สรุปยอดขายรายวัน"
      description={branchName ? `เฉพาะสาขา: ${branchName}` : 'กำลังโหลดสาขา...'}
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={rows.length} searched={searched}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <Th>วันที่</Th>
            <Th>รายการทั้งหมด</Th>
            <Th>อนุมัติ</Th>
            <Th>รออนุมัติ</Th>
            <Th>ยอดก่อนส่วนลด</Th>
            <Th>ส่วนลด</Th>
            <Th>ยอดสุทธิ</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(r => (
            <tr key={r.date} className="hover:bg-gray-50 transition-colors">
              <Td><span className="font-semibold text-gray-800">{fmtDisplayDate(r.date)}</span></Td>
              <Td right>{r.total_txns}</Td>
              <Td right>
                <span className="text-emerald-700 font-semibold">{r.approved_txns}</span>
                {r.total_txns > 0 && (
                  <span className="text-gray-400 text-[10px] ml-1">
                    ({Math.round((r.approved_txns / r.total_txns) * 100)}%)
                  </span>
                )}
              </Td>
              <Td right>
                {r.pending_txns > 0
                  ? <span className="text-amber-600">{r.pending_txns}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right>฿{fmt(r.gross_amount)}</Td>
              <Td right>
                {r.discount > 0
                  ? <span className="text-red-500">-฿{fmt(r.discount)}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right><span className="font-bold text-indigo-700">฿{fmt(r.net_amount)}</span></Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-gray-200 bg-gray-50">
          <tr>
            <td className="px-3 py-2 text-xs font-semibold text-gray-500">รวม {rows.length} วัน</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">{grand.txns}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-emerald-700">{grand.approved}</td>
            <td />
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums">฿{fmt(grand.gross)}</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-red-500">
              {grand.discount > 0 ? `-฿${fmt(grand.discount)}` : '—'}
            </td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">฿{fmt(grand.net)}</td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
