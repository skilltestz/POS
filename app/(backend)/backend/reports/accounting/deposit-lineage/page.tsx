'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'
import { FileBarChart, Search, Download, Loader2 } from 'lucide-react'

interface AllocationRow {
  debit_tx_id: string
  consumption_date: string | null
  consumption_transaction_id: string | null
  consumption_receipt_no: string | null
  member_code: string
  member_name: string
  item_details: string
  allocated_amount: number
  credit_tx_id: string
  source_transaction_id: string | null
  source_receipt_no: string | null
  source_date: string | null
}

interface RawDebit {
  id: string
  member_id: string | null
  amount: number
  transaction_id: string | null
  created_at: string | null
}

interface RawCredit {
  id: string
  member_id: string | null
  amount: number
  transaction_id: string | null
  created_at: string | null
}

interface RawTx {
  id: string
  receipt_no: string | null
  approved_at: string | null
  transaction_items: Array<{ sku_name: string; display_name: string | null }>
}

interface RawMember {
  id: string
  member_code: string
  first_name: string
  last_name: string
}

export default function DepositLineagePage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [search, setSearch] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<AllocationRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = async () => {
    setSearching(true)
    setSearched(true)
    setPage(0)
    const supabase = createClient()

    const { data: debitsRaw , error: __e1 } = await supabase
      .from('deposit_transactions')
      .select('id, member_id, amount, transaction_id, created_at')
      .eq('type', 'debit')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: true }) as { data: RawDebit[] | null }

    if (handleDbError(__e1, 'ดึงรายงาน')) return
    const debits = debitsRaw ?? []
    if (debits.length === 0) { setRows([]); setSearching(false); return }

    const memberIds = [...new Set(debits.map(d => d.member_id).filter(Boolean) as string[])]

    const { data: creditsRaw , error: __e2 } = await supabase
      .from('deposit_transactions')
      .select('id, member_id, amount, transaction_id, created_at')
      .eq('type', 'credit')
      .in('member_id', memberIds)
      .order('created_at', { ascending: true }) as { data: RawCredit[] | null }

    if (handleDbError(__e2, 'ดึงรายงาน')) return
    const credits = creditsRaw ?? []

    const txIds = [...new Set([
      ...debits.map(d => d.transaction_id),
      ...credits.map(c => c.transaction_id),
    ].filter(Boolean) as string[])]

    const txMap = new Map<string, RawTx>()
    if (txIds.length > 0) {
      const { data: txsRaw , error: __e3 } = await supabase
        .from('transactions')
        .select('id, receipt_no, approved_at, transaction_items(sku_name, display_name)')
        .in('id', txIds) as { data: RawTx[] | null }
      for (const t of txsRaw ?? []) txMap.set(t.id, t)
      if (handleDbError(__e3, 'ดึงรายงาน')) return
    }

    const memberMap = new Map<string, RawMember>()
    const { data: membersRaw , error: __e4 } = await supabase
      .from('members')
      .select('id, member_code, first_name, last_name')
      .in('id', memberIds) as { data: RawMember[] | null }
    for (const m of membersRaw ?? []) memberMap.set(m.id, m)

    if (handleDbError(__e4, 'ดึงรายงาน')) return
    // Build mutable FIFO credit pool per member (simulate from full amount)
    type CreditEntry = { id: string; remaining: number; transaction_id: string | null; created_at: string | null }
    const creditPool = new Map<string, CreditEntry[]>()
    for (const c of credits) {
      if (!c.member_id) continue
      if (!creditPool.has(c.member_id)) creditPool.set(c.member_id, [])
      creditPool.get(c.member_id)!.push({
        id: c.id,
        remaining: c.amount,
        transaction_id: c.transaction_id,
        created_at: c.created_at,
      })
    }

    const allocationRows: AllocationRow[] = []

    for (const debit of debits) {
      if (!debit.member_id) continue
      const member = memberMap.get(debit.member_id)
      const debitTx = debit.transaction_id ? txMap.get(debit.transaction_id) : null
      const itemDetails = (debitTx?.transaction_items ?? [])
        .map(i => i.display_name ?? i.sku_name).join(', ') || '—'

      const pool = creditPool.get(debit.member_id) ?? []
      let left = debit.amount

      for (const credit of pool) {
        if (left <= 0) break
        if (credit.remaining <= 0) continue
        const allocate = Math.min(credit.remaining, left)
        credit.remaining -= allocate
        left -= allocate
        const creditTx = credit.transaction_id ? txMap.get(credit.transaction_id) : null
        allocationRows.push({
          debit_tx_id: debit.id,
          consumption_date: debit.created_at,
          consumption_transaction_id: debit.transaction_id,
          consumption_receipt_no: debitTx?.receipt_no ?? null,
          member_code: member?.member_code ?? '—',
          member_name: member ? `${member.first_name} ${member.last_name}` : '—',
          item_details: itemDetails,
          allocated_amount: allocate,
          credit_tx_id: credit.id,
          source_transaction_id: credit.transaction_id,
          source_receipt_no: creditTx?.receipt_no ?? null,
          source_date: creditTx?.approved_at ?? credit.created_at,
        })
      }

      if (left > 0) {
        allocationRows.push({
          debit_tx_id: debit.id,
          consumption_date: debit.created_at,
          consumption_transaction_id: debit.transaction_id,
          consumption_receipt_no: debitTx?.receipt_no ?? null,
          member_code: member?.member_code ?? '—',
          member_name: member ? `${member.first_name} ${member.last_name}` : '—',
          item_details: itemDetails,
          allocated_amount: left,
          credit_tx_id: '—',
          source_transaction_id: null,
          source_receipt_no: null,
          source_date: null,
        })
      }
    }

    setRows(allocationRows)
    setSearching(false)
  }

  const filteredRows = rows.filter(r => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      r.member_code.toLowerCase().includes(q) ||
      r.member_name.toLowerCase().includes(q) ||
      (r.consumption_receipt_no ?? '').toLowerCase().includes(q) ||
      (r.source_receipt_no ?? '').toLowerCase().includes(q) ||
      r.item_details.toLowerCase().includes(q)
    )
  })

  const totalPages = Math.ceil(filteredRows.length / pageSize)
  const pageRows = filteredRows.slice(page * pageSize, page * pageSize + pageSize)
  const totalAllocated = filteredRows.reduce((s, r) => s + r.allocated_amount, 0)

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(filteredRows.map(r => ({
      'วันที่ใช้': fmtDate(r.consumption_date),
      'Consumption TxID': r.consumption_transaction_id ?? '—',
      'Receipt No (ใช้)': r.consumption_receipt_no ?? '—',
      'HN': r.member_code,
      'ชื่อ-นามสกุล': r.member_name,
      'รายการที่ซื้อ': r.item_details,
      'ยอดที่หัก (฿)': r.allocated_amount,
      'Source Credit TxID': r.source_transaction_id ?? '—',
      'Receipt No (เติม)': r.source_receipt_no ?? '—',
      'วันที่เติม': fmtDate(r.source_date),
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Wallet-Lineage')
    XLSX.writeFile(wb, `wallet_audit_lineage_${dateFrom}_to_${dateTo}.xlsx`)
    setExporting(false)
  }

  return (
    <div className="p-4 max-w-7xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-indigo-100 rounded-lg flex-shrink-0">
          <FileBarChart size={16} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900">รายงานสืบหาที่มาเงินมัดจำ</h1>
          <p className="text-xs text-gray-400">FIFO lineage: wallet consumption → แหล่งเงินเติม (1 row ต่อ 1 allocation)</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b bg-gray-50">
          <label className="text-xs text-gray-700 font-medium">ตั้งแต่</label>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400" />
          <label className="text-xs text-gray-700 font-medium">ถึง</label>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400" />
          <button onClick={handleSearch} disabled={searching}
            className="flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg px-3 py-1.5 hover:bg-indigo-700 disabled:opacity-50">
            {searching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
            Search
          </button>

          <input type="text" value={search} onChange={e => { setSearch(e.target.value); setPage(0) }}
            placeholder="HN, ชื่อ, Receipt No..."
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 w-48" />

          <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(0) }}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400">
            {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n} rows</option>)}
          </select>

          <div className="flex-1" />
          {searched && <span className="text-xs text-gray-400">{filteredRows.length} รายการ</span>}
          <button onClick={handleExport} disabled={exporting || filteredRows.length === 0}
            className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-lg px-3 py-1.5 hover:bg-emerald-50 disabled:opacity-40">
            <Download size={12} /> Export Excel
          </button>
        </div>

        {/* Table */}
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
          ) : filteredRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2">
              <FileBarChart size={32} className="text-gray-200" />
              <p className="text-xs text-gray-400">ไม่พบข้อมูลในช่วงเวลาที่เลือก</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0">
                <tr>
                  <Th>วันที่ใช้</Th>
                  <Th>Receipt No (ใช้)</Th>
                  <Th>HN / ชื่อ</Th>
                  <Th>รายการที่ซื้อ</Th>
                  <Th>ยอดที่หัก</Th>
                  <Th>Receipt No (เติม)</Th>
                  <Th>วันที่เติม</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {pageRows.map((r, i) => (
                  <tr key={`${r.debit_tx_id}-${r.credit_tx_id}-${i}`} className="hover:bg-gray-50 transition-colors">
                    <Td>{fmtDate(r.consumption_date)}</Td>
                    <Td mono>
                      {r.consumption_receipt_no
                        ? <span className="text-indigo-700 font-semibold">{r.consumption_receipt_no}</span>
                        : <span className="text-gray-300">—</span>}
                    </Td>
                    <Td>
                      <p className="font-mono text-[10px] text-gray-500">{r.member_code}</p>
                      <p className="font-medium text-gray-900 text-xs">{r.member_name}</p>
                    </Td>
                    <Td>
                      <span className="block max-w-[200px] truncate" title={r.item_details}>{r.item_details}</span>
                    </Td>
                    <Td right>
                      <span className="font-semibold text-orange-700">฿{fmt(r.allocated_amount)}</span>
                    </Td>
                    <Td mono>
                      {r.source_receipt_no
                        ? <span className="text-emerald-700 font-semibold">{r.source_receipt_no}</span>
                        : <span className="text-gray-300">—</span>}
                    </Td>
                    <Td>{fmtDate(r.source_date)}</Td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-200 bg-gray-50 sticky bottom-0">
                <tr>
                  <td colSpan={4} className="px-3 py-2 text-xs font-semibold text-gray-500">{filteredRows.length} รายการ</td>
                  <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-orange-700">
                    ฿{fmt(totalAllocated)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {searched && totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-2 border-t bg-gray-50 text-xs text-gray-600">
            <span>หน้า {page + 1} / {totalPages}</span>
            <div className="flex gap-1">
              {[['«', 0], ['‹', page - 1], ['›', page + 1], ['»', totalPages - 1]].map(([label, target]) => (
                <button key={label as string}
                  onClick={() => setPage(target as number)}
                  disabled={(label === '«' || label === '‹') ? page === 0 : page >= totalPages - 1}
                  className="px-2 py-1 rounded border disabled:opacity-30 hover:bg-gray-100">
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
