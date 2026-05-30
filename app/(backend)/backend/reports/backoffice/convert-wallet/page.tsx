'use client'

import { useEffect, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { ArrowRightLeft, Search } from 'lucide-react'

interface ConvertRow {
  id: string
  converted_at: string | null
  convert_reason: string | null
  face_value: number
  qty_total: number
  qty_used: number
  skus: { name: string; internal_id: string } | null
  transactions: {
    transaction_no: string | null
    contract_no: string | null
    receipt_no: string | null
    members: { member_code: string; first_name: string; last_name: string } | null
    branches: { name: string; code: string } | null
  } | null
}

function fmt(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function todayBKK() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
}

export default function ConvertWalletPage() {
  const [rows, setRows] = useState<ConvertRow[]>([])
  const [loading, setLoading] = useState(true)
  const [dateFrom, setDateFrom] = useState(todayBKK)
  const [dateTo, setDateTo] = useState(todayBKK)
  const [search, setSearch] = useState('')

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      const sb = createClient()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any)
        .from('service_balance')
        .select(`
          id, converted_at, convert_reason, face_value, qty_total, qty_used,
          skus(name, internal_id),
          transactions(
            transaction_no, contract_no, receipt_no,
            members(member_code, first_name, last_name),
            branches(name, code)
          )
        `)
        .eq('converted_to_wallet', true)
        .gte('converted_at', `${dateFrom}T00:00:00+07:00`)
        .lte('converted_at', `${dateTo}T23:59:59+07:00`)
        .order('converted_at', { ascending: false })
        .limit(500)
      setRows(data ?? [])
      setLoading(false)
    }
    load()
  }, [dateFrom, dateTo])

  const displayed = useMemo(() => {
    if (!search.trim()) return rows
    const tokens = search.trim().toLowerCase().split(/\s+/)
    return rows.filter(r => {
      const tx = r.transactions
      const hay = [
        tx?.contract_no ?? '', tx?.receipt_no ?? '', tx?.transaction_no ?? '',
        r.convert_reason ?? '',
        r.skus?.internal_id ?? '', r.skus?.name ?? '',
        tx?.members?.member_code ?? '', tx?.members?.first_name ?? '', tx?.members?.last_name ?? '',
        tx?.branches?.name ?? '',
      ].join(' ').toLowerCase()
      return tokens.every(t => hay.includes(t))
    })
  }, [rows, search])

  const totalAmount = displayed.reduce((s, r) => s + r.face_value * (r.qty_total - r.qty_used), 0)

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <div className="p-2 bg-indigo-100 rounded-xl">
          <ArrowRightLeft size={18} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Convert to Wallet Report</h1>
          <p className="text-xs text-gray-400 mt-0.5">ประวัติการ Convert บริการเป็นวงเงิน Wallet</p>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">วันที่ Convert :</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <span className="text-xs text-gray-400">ถึง</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <button onClick={() => { setDateFrom(todayBKK()); setDateTo(todayBKK()) }}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50 transition-colors">วันนี้</button>
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Contract, Receipt, SKU, สมาชิก, เหตุผล..."
              className="w-full rounded-lg border border-gray-300 pl-8 pr-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
        </div>

        {!loading && displayed.length > 0 && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-5 py-3 flex items-center justify-between">
            <p className="text-sm text-indigo-700">{displayed.length} รายการ</p>
            <p className="text-sm font-bold text-indigo-800">ยอดรวม ฿{fmt(totalAmount)}</p>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : displayed.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-400">ไม่พบรายการ</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-8">#</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">วันที่ Convert</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Contract No</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Receipt No</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">สมาชิก</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">รหัส SKU</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อบริการ</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">qty</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">face_value/หน่วย</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">ยอดเงิน</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">เหตุผล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {displayed.map((r, idx) => {
                    const qty = r.qty_total - r.qty_used
                    const amount = r.face_value * qty
                    const tx = r.transactions
                    return (
                      <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-gray-400 text-xs">{idx + 1}</td>
                        <td className="px-4 py-3 text-indigo-700 font-medium text-xs whitespace-nowrap">{fmtDate(r.converted_at)}</td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">{tx?.contract_no ?? '—'}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{tx?.receipt_no ?? '—'}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="text-gray-900">{tx?.members ? `${tx.members.first_name} ${tx.members.last_name}` : '—'}</p>
                          {tx?.members?.member_code && <p className="text-gray-400 font-mono">{tx.members.member_code}</p>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-500">{r.skus?.internal_id ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-900 text-xs">{r.skus?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-center text-gray-700">{qty}</td>
                        <td className="px-4 py-3 text-right text-gray-700 tabular-nums">฿{fmt(r.face_value)}</td>
                        <td className="px-4 py-3 text-right font-bold text-indigo-700 tabular-nums">฿{fmt(amount)}</td>
                        <td className="px-4 py-3 text-gray-700 text-xs max-w-[160px]">
                          <p className="line-clamp-2">{r.convert_reason ?? '—'}</p>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-400">{displayed.length} รายการ{search ? ` (จาก ${rows.length})` : ''}</p>
      </div>
    </div>
  )
}
