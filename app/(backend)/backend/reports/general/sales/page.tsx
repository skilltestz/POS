'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'

interface Row {
  id: string
  created_at: string | null
  contract_no: string | null
  receipt_no: string | null
  status: string | null
  member_name: string
  member_code: string
  branch_name: string
  total_amount: number
  items_summary: string
}

interface RawTxn {
  id: string
  created_at: string | null
  contract_no: string | null
  receipt_no: string | null
  status: string | null
  members: { first_name: string; last_name: string; member_code: string } | null
  branches: { name: string; code: string } | null
  transaction_items: Array<{ sku_name: string; qty: number }>
  transaction_payments: Array<{ amount: number }>
}

function StatusBadge({ status }: { status: string | null }) {
  const map: Record<string, { label: string; cls: string }> = {
    approved: { label: 'อนุมัติ', cls: 'bg-emerald-100 text-emerald-700' },
    pending: { label: 'รออนุมัติ', cls: 'bg-amber-100 text-amber-700' },
    rejected: { label: 'ปฏิเสธ', cls: 'bg-red-100 text-red-600' },
  }
  const s = map[status ?? ''] ?? { label: status ?? '—', cls: 'bg-gray-100 text-gray-500' }
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.cls}`}>{s.label}</span>
}

export default function GeneralSalesPage() {
  const [userId, setUserId] = useState<string | null>(null)
  const { handleDbError } = useAlert()
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  useEffect(() => {
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (user) setUserId(user.id)
    })
  }, [])

  const handleSearch = async () => {
    if (!userId) return
    setSearching(true)
    setSearched(true)
    const supabase = createClient()
    const { data, error: __dbErr } = await supabase
      .from('transactions')
      .select(`
        id, created_at, contract_no, receipt_no, status,
        members(first_name, last_name, member_code),
        branches(name, code),
        transaction_items(sku_name, qty),
        transaction_payments(amount)
      `)
      .eq('created_by', userId)
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })

    if (handleDbError(__dbErr, 'ดึงรายงาน')) return
    const mapped: Row[] = ((data ?? []) as unknown as RawTxn[]).map((t: RawTxn) => ({
      id: t.id,
      created_at: t.created_at,
      contract_no: t.contract_no,
      receipt_no: t.receipt_no,
      status: t.status,
      member_name: t.members ? `${t.members.first_name} ${t.members.last_name}` : '—',
      member_code: t.members?.member_code ?? '—',
      branch_name: t.branches?.name ?? '—',
      total_amount: t.transaction_payments.reduce((s, p) => s + p.amount, 0),
      items_summary: t.transaction_items.map(i => `${i.sku_name} x${i.qty}`).join(', '),
    }))
    setRows(mapped)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'วันที่': fmtDate(r.created_at), 'Contract No': r.contract_no ?? '',
      'Receipt No': r.receipt_no ?? '', 'สถานะ': r.status ?? '',
      'สมาชิก': r.member_name, 'รหัสสมาชิก': r.member_code,
      'สาขา': r.branch_name, 'ยอดรวม (฿)': r.total_amount, 'รายการ': r.items_summary,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'General-รายการขาย')
    XLSX.writeFile(wb, `General_รายการขาย_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  return (
    <ReportShell
      title="รายการขาย (ของฉัน)" description="เห็นเฉพาะรายการที่ตัวเองสร้าง"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={rows.length} searched={searched}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <Th>วันที่</Th><Th>Contract No</Th><Th>Receipt No</Th>
            <Th>สถานะ</Th><Th>สมาชิก</Th><Th>สาขา</Th><Th>รายการ</Th><Th>ยอดรวม</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(r => (
            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.contract_no ?? '—'}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td><StatusBadge status={r.status} /></Td>
              <Td>
                <span className="font-medium">{r.member_name}</span>
                <span className="ml-1.5 text-[10px] text-gray-400 font-mono">{r.member_code}</span>
              </Td>
              <Td>{r.branch_name}</Td>
              <Td><span className="block max-w-[220px] truncate text-gray-600">{r.items_summary || '—'}</span></Td>
              <Td right>฿{fmt(r.total_amount)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t bg-gray-50">
          <tr>
            <td colSpan={7} className="px-3 py-2 text-xs font-semibold text-gray-500">รวม {rows.length} รายการ</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">
              ฿{fmt(rows.reduce((s, r) => s + r.total_amount, 0))}
            </td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
