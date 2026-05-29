'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'

interface Row {
  txn_id: string
  created_at: string | null
  receipt_no: string | null
  status: string | null
  member_name: string
  member_code: string
  branch_name: string
  sku_name: string
  sku_kind: string | null
  qty: number
  unit: string | null
  unit_price: number
  item_discount: number
  subtotal: number
  net_amount: number
}

interface RawItem {
  id: string
  sku_name: string
  display_name: string | null
  sku_kind: string | null
  qty: number
  unit: string | null
  unit_price: number
  item_discount: number
  subtotal: number
  net_amount: number
  transactions: {
    id: string
    created_at: string | null
    receipt_no: string | null
    status: string | null
    discount: number
    members: { first_name: string; last_name: string; member_code: string } | null
    branches: { name: string } | null
  } | null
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

function KindBadge({ kind }: { kind: string | null }) {
  const map: Record<string, { label: string; cls: string }> = {
    service: { label: 'บริการ', cls: 'bg-violet-100 text-violet-700' },
    product: { label: 'สินค้า', cls: 'bg-blue-100 text-blue-700' },
    amount: { label: 'วงเงิน', cls: 'bg-orange-100 text-orange-700' },
  }
  const s = map[kind ?? ''] ?? { label: kind ?? '—', cls: 'bg-gray-100 text-gray-500' }
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.cls}`}>{s.label}</span>
}

export default function GeneralServicesPage() {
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
      .from('transaction_items')
      .select(`
        id, sku_name, display_name, sku_kind, qty, unit, unit_price,
        item_discount, subtotal, net_amount,
        transactions!inner(
          id, created_at, receipt_no, status, discount,
          members(first_name, last_name, member_code),
          branches(name)
        )
      `)
      .gte('transactions.created_at', toISO(dateFrom))
      .lte('transactions.created_at', toISO(dateTo, true))
      .order('id', { ascending: false })

    if (handleDbError(__dbErr, 'ดึงรายงาน')) return
    const mapped: Row[] = ((data ?? []) as unknown as RawItem[])
      .filter(i => i.transactions !== null)
      .map(i => ({
        txn_id: i.transactions!.id,
        created_at: i.transactions!.created_at,
        receipt_no: i.transactions!.receipt_no,
        status: i.transactions!.status,
        member_name: i.transactions!.members
          ? `${i.transactions!.members.first_name} ${i.transactions!.members.last_name}`
          : '—',
        member_code: i.transactions!.members?.member_code ?? '—',
        branch_name: i.transactions!.branches?.name ?? '—',
        sku_name: i.display_name ?? i.sku_name,
        sku_kind: i.sku_kind,
        qty: i.qty,
        unit: i.unit,
        unit_price: i.unit_price,
        item_discount: i.item_discount,
        subtotal: i.subtotal,
        net_amount: i.net_amount > 0 ? i.net_amount : i.subtotal,
      }))

    setRows(mapped)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'วันที่': fmtDate(r.created_at),
      'Receipt No': r.receipt_no ?? '',
      'สถานะ': r.status ?? '',
      'สมาชิก': r.member_name,
      'รหัสสมาชิก': r.member_code,
      'สาขา': r.branch_name,
      'บริการ/สินค้า': r.sku_name,
      'ประเภท': r.sku_kind ?? '',
      'จำนวน': r.qty,
      'หน่วย': r.unit ?? '',
      'ราคา/หน่วย (฿)': r.unit_price,
      'ส่วนลดรายการ (฿)': r.item_discount,
      'ยอดก่อนหัก (฿)': r.subtotal,
      'ยอดสุทธิ (฿)': r.net_amount,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'รายขาย-รายบริการ')
    XLSX.writeFile(wb, `รายขาย_รายบริการ_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const totalNet = rows.reduce((s, r) => s + r.net_amount, 0)
  const totalDiscount = rows.reduce((s, r) => s + r.item_discount, 0)

  return (
    <ReportShell
      title="ยอดขายรายบริการ" description="รายการบริการ/สินค้าต่อ Transaction ทุกสาขา"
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
            <Th>Receipt No</Th>
            <Th>สถานะ</Th>
            <Th>สมาชิก</Th>
            <Th>สาขา</Th>
            <Th>บริการ/สินค้า</Th>
            <Th>ประเภท</Th>
            <Th>จำนวน</Th>
            <Th>ราคา/หน่วย</Th>
            <Th>ส่วนลด</Th>
            <Th>ยอดสุทธิ</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map((r, idx) => (
            <tr key={`${r.txn_id}-${idx}`} className="hover:bg-gray-50 transition-colors">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td><StatusBadge status={r.status} /></Td>
              <Td>
                <span className="font-medium">{r.member_name}</span>
                <span className="ml-1.5 text-[10px] text-gray-400 font-mono">{r.member_code}</span>
              </Td>
              <Td>{r.branch_name}</Td>
              <Td>
                <span className="block max-w-[180px] truncate" title={r.sku_name}>{r.sku_name}</span>
              </Td>
              <Td><KindBadge kind={r.sku_kind} /></Td>
              <Td right>{r.qty}{r.unit ? ` ${r.unit}` : ''}</Td>
              <Td right>฿{fmt(r.unit_price)}</Td>
              <Td right>
                {r.item_discount > 0
                  ? <span className="text-red-500">-฿{fmt(r.item_discount)}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right><span className="font-semibold text-indigo-700">฿{fmt(r.net_amount)}</span></Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t bg-gray-50">
          <tr>
            <td colSpan={9} className="px-3 py-2 text-xs font-semibold text-gray-500">
              รวม {rows.length} รายการ
            </td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-red-500">
              {totalDiscount > 0 ? `-฿${fmt(totalDiscount)}` : '—'}
            </td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">
              ฿{fmt(totalNet)}
            </td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
