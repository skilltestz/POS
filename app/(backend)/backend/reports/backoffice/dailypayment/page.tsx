'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, toISO } from '../../_components/report-utils'
import { FileBarChart, Download, Loader2, Search, ChevronDown } from 'lucide-react'

interface BranchOpt { id: string; name: string; code: string }

interface Row {
  id: string
  branch_name: string
  date: string
  time: string
  contract_no: string
  receipt_no: string
  member_code: string
  member_name: string
  services: string
  channel_name: string
  channel_type: string
  amount: number
  notes: string
}

interface RawTx {
  created_at: string | null
  contract_no: string | null
  receipt_no: string | null
  notes: string | null
  branches: { name: string; code: string } | null
  members: { member_code: string; first_name: string; last_name: string } | null
  transaction_items: Array<{ sku_name: string; display_name: string | null }>
  transaction_payments: Array<{
    id: string
    amount: number
    channel_name: string
    channel_type: string
  }>
}

const PAGE_SIZES = [10, 25, 50, 100]

const CHANNEL_TYPE_LABELS: Record<string, string> = {
  cash: 'เงินสด',
  transfer: 'โอนเงิน',
  credit_card: 'บัตรเครดิต',
  complimentary: 'คอมพลิเมนทารี',
  deposit: 'Deposit',
  wallet: 'Wallet',
}

function fmtDateBKK(iso: string | null): string {
  if (!iso) return '—'
  const [y, m, d] = new Date(iso)
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
    .split('-')
  return `${d}/${m}/${y}`
}

function fmtTimeBKK(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function fmtForFilename(d: string): string {
  const [y, m, dd] = d.split('-')
  return `${dd}-${m}-${y}`
}

export default function DailyPaymentPage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [branches, setBranches] = useState<BranchOpt[]>([])
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([])
  const [branchOpen, setBranchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const branchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    createClient()
      .from('branches')
      .select('id,name,code')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => setBranches((data ?? []) as BranchOpt[]))
  }, [])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node))
        setBranchOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleSearch = async () => {
    setSearching(true)
    setSearched(true)
    setPage(1)
    const supabase = createClient()
    let q = supabase
      .from('transactions')
      .select(`
        created_at, contract_no, receipt_no, notes,
        branches(name, code),
        members(member_code, first_name, last_name),
        transaction_items(sku_name, display_name),
        transaction_payments(id, amount, channel_name, channel_type)
      `)
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: true })

    if (selectedBranchIds.length > 0) {
      q = q.in('branch_id', selectedBranchIds)
    }

    const { data, error: __e8 } = await q

    if (handleDbError(__e8, 'ดึงรายงาน')) return
    const mapped: Row[] = []
    for (const tx of (data ?? []) as unknown as RawTx[]) {
      const services = tx.transaction_items
        .map(i => i.display_name || i.sku_name)
        .join(', ')
      const branchName = tx.branches ? `[${tx.branches.code}] ${tx.branches.name}` : '—'
      const memberCode = tx.members?.member_code ?? '—'
      const memberName = tx.members
        ? `${tx.members.first_name} ${tx.members.last_name}`
        : '—'
      for (const p of tx.transaction_payments) {
        mapped.push({
          id: p.id,
          branch_name: branchName,
          date: fmtDateBKK(tx.created_at),
          time: fmtTimeBKK(tx.created_at),
          contract_no: tx.contract_no ?? '—',
          receipt_no: tx.receipt_no ?? '—',
          member_code: memberCode,
          member_name: memberName,
          services,
          channel_name: p.channel_name,
          channel_type: CHANNEL_TYPE_LABELS[p.channel_type] ?? p.channel_type,
          amount: p.amount,
          notes: tx.notes ?? '—',
        })
      }
    }

    setRows(mapped)
    setSearching(false)
  }

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows
    const q = search.toLowerCase()
    return rows.filter(r =>
      [r.branch_name, r.date, r.time, r.contract_no, r.receipt_no,
        r.member_code, r.member_name, r.services, r.channel_name, r.channel_type, r.notes]
        .some(v => v.toLowerCase().includes(q)),
    )
  }, [rows, search])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize)
  const grandTotal = filteredRows.reduce((s, r) => s + r.amount, 0)

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(filteredRows.map(r => ({
      'สาขา': r.branch_name,
      'วันที่': r.date,
      'เวลา': r.time,
      'Contract ID': r.contract_no,
      'Receipt No': r.receipt_no,
      'HN': r.member_code,
      'ชื่อลูกค้า': r.member_name,
      'บริการ/สินค้า': r.services,
      'ช่องทางชำระ': r.channel_name,
      'ประเภทชำระ': r.channel_type,
      'จำนวนเงิน (฿)': r.amount,
      'หมายเหตุ': r.notes,
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'รายงานชำระรายวัน')
    XLSX.writeFile(
      wb,
      `dailypayment_${fmtForFilename(dateFrom)}_to_${fmtForFilename(dateTo)}.xlsx`,
    )
    setExporting(false)
  }

  const toggleBranch = (id: string) =>
    setSelectedBranchIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    )

  return (
    <div className="p-4 max-w-7xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-indigo-100 rounded-lg flex-shrink-0">
          <FileBarChart size={16} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900">รายงานชำระรายวัน</h1>
          <p className="text-xs text-gray-400">รายละเอียดการชำระเงินแต่ละรายการ แยกตามช่องทางชำระ</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b bg-gray-50">
          <label className="text-xs text-gray-700 font-medium">ตั้งแต่</label>
          <input
            type="date" value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <label className="text-xs text-gray-700 font-medium">ถึง</label>
          <input
            type="date" value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />

          {/* Branch multi-select */}
          <div className="relative" ref={branchRef}>
            <button
              onClick={() => setBranchOpen(p => !p)}
              className="flex items-center gap-1.5 text-xs text-gray-700 border border-gray-300 rounded-lg px-2 py-1.5 bg-white hover:border-indigo-400 transition-colors"
            >
              {selectedBranchIds.length === 0 ? 'ทุกสาขา' : `${selectedBranchIds.length} สาขา`}
              <ChevronDown size={12} className="text-gray-400" />
            </button>
            {branchOpen && (
              <div className="absolute top-full mt-1 left-0 z-50 bg-white border border-gray-200 rounded-xl shadow-lg p-2 min-w-[220px] max-h-64 overflow-y-auto">
                <div className="flex gap-3 mb-2 px-1">
                  <button
                    onClick={() => setSelectedBranchIds([])}
                    className="text-xs text-indigo-600 hover:underline"
                  >ทั้งหมด</button>
                  <button
                    onClick={() => setSelectedBranchIds(branches.map(b => b.id))}
                    className="text-xs text-indigo-600 hover:underline"
                  >เลือกทั้งหมด</button>
                </div>
                {branches.map(b => (
                  <label
                    key={b.id}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="accent-indigo-600 w-3.5 h-3.5"
                      checked={selectedBranchIds.includes(b.id)}
                      onChange={() => toggleBranch(b.id)}
                    />
                    <span className="text-xs text-gray-700">[{b.code}] {b.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleSearch} disabled={searching}
            className="flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg px-3 py-1.5 hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {searching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
            Search
          </button>

          <div className="flex-1" />

          {searched && (
            <span className="text-xs text-gray-400">{filteredRows.length} รายการ</span>
          )}

          <button
            onClick={handleExport} disabled={exporting || filteredRows.length === 0}
            className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-lg px-3 py-1.5 hover:bg-emerald-50 transition-colors disabled:opacity-40"
          >
            {exporting ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
            Export Excel
          </button>
        </div>

        {/* Search + pagination row */}
        {searched && rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b bg-white">
            <input
              type="text" placeholder="ค้นหา..." value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}
              className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 w-48 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <div className="flex-1" />
            <select
              value={pageSize}
              onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }}
              className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none"
            >
              {PAGE_SIZES.map(s => (
                <option key={s} value={s}>{s} รายการ/หน้า</option>
              ))}
            </select>
            <span className="text-xs text-gray-500">หน้า {page}/{totalPages}</span>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="text-xs px-2 py-1 rounded border border-gray-300 disabled:opacity-30 hover:bg-gray-50"
            >‹</button>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="text-xs px-2 py-1 rounded border border-gray-300 disabled:opacity-30 hover:bg-gray-50"
            >›</button>
          </div>
        )}

        {/* Content */}
        <div className="overflow-x-auto max-h-[calc(100vh-280px)] overflow-y-auto">
          {searching ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="animate-spin text-indigo-400" size={24} />
            </div>
          ) : !searched ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2">
              <Search size={32} className="text-gray-200" />
              <p className="text-xs text-gray-400">กรอกช่วงวันที่แล้วกด Search</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2">
              <FileBarChart size={32} className="text-gray-200" />
              <p className="text-xs text-gray-400">ไม่พบข้อมูลในช่วงเวลาที่เลือก</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0">
                <tr>
                  <Th>สาขา</Th>
                  <Th>วันที่</Th>
                  <Th>เวลา</Th>
                  <Th>Contract ID</Th>
                  <Th>Receipt No</Th>
                  <Th>HN</Th>
                  <Th>ชื่อลูกค้า</Th>
                  <Th>บริการ/สินค้า</Th>
                  <Th>ช่องทางชำระ</Th>
                  <Th>ประเภทชำระ</Th>
                  <Th>จำนวนเงิน (฿)</Th>
                  <Th>หมายเหตุ</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pagedRows.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <Td>{r.branch_name}</Td>
                    <Td mono>{r.date}</Td>
                    <Td mono>{r.time}</Td>
                    <Td mono>{r.contract_no}</Td>
                    <Td mono>{r.receipt_no}</Td>
                    <Td mono>{r.member_code}</Td>
                    <Td>{r.member_name}</Td>
                    <Td>
                      <span className="max-w-[240px] truncate block" title={r.services}>
                        {r.services || '—'}
                      </span>
                    </Td>
                    <Td>{r.channel_name}</Td>
                    <Td>{r.channel_type}</Td>
                    <Td right>{fmt(r.amount)}</Td>
                    <Td>
                      <span className="max-w-[160px] truncate block" title={r.notes}>
                        {r.notes}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-200 bg-gray-50">
                  <td
                    colSpan={10}
                    className="px-3 py-2 text-xs font-semibold text-gray-600 text-right"
                  >
                    ยอดรวม ({filteredRows.length} รายการ)
                  </td>
                  <td className="px-3 py-2 text-xs font-bold text-indigo-700 text-right tabular-nums">
                    {fmt(grandTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
