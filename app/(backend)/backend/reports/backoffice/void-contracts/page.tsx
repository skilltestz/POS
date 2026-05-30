'use client'

import { useEffect, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Ban, Search } from 'lucide-react'

interface VoidRow {
  id: string
  transaction_no: string | null
  contract_no: string | null
  receipt_no: string | null
  void_reason: string | null
  voided_at: string | null
  approved_at: string | null
  total: number
  members: { member_code: string; first_name: string; last_name: string } | null
  branches: { name: string; code: string } | null
  voided_by_user: { username: string } | null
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

export default function VoidContractsPage() {
  const [rows, setRows] = useState<VoidRow[]>([])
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
        .from('transactions')
        .select(`
          id, transaction_no, contract_no, receipt_no,
          void_reason, voided_at, approved_at, total,
          members(member_code, first_name, last_name),
          branches(name, code),
          voided_by_user:voided_by(username)
        `)
        .eq('status', 'voided')
        .gte('voided_at', `${dateFrom}T00:00:00+07:00`)
        .lte('voided_at', `${dateTo}T23:59:59+07:00`)
        .order('voided_at', { ascending: false })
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
      const hay = [
        r.contract_no ?? '', r.receipt_no ?? '', r.transaction_no ?? '',
        r.void_reason ?? '',
        r.members?.member_code ?? '', r.members?.first_name ?? '', r.members?.last_name ?? '',
        r.branches?.name ?? '',
      ].join(' ').toLowerCase()
      return tokens.every(t => hay.includes(t))
    })
  }, [rows, search])

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <div className="p-2 bg-red-100 rounded-xl">
          <Ban size={18} className="text-red-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Void Contract Report</h1>
          <p className="text-xs text-gray-400 mt-0.5">ประวัติการ Void Receipt / Contract</p>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">วันที่ Void :</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-400" />
            <span className="text-xs text-gray-400">ถึง</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-400" />
            <button onClick={() => { setDateFrom(todayBKK()); setDateTo(todayBKK()) }}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50 transition-colors">วันนี้</button>
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Contract, Receipt, สมาชิก, เหตุผล..."
              className="w-full rounded-lg border border-gray-300 pl-8 pr-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-400" />
          </div>
        </div>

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
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">วันที่ Void</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">วันที่ Approve</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Contract No</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Receipt No</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">สมาชิก</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">สาขา</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">ยอด</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">เหตุผล</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Void โดย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {displayed.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-gray-400 text-xs">{idx + 1}</td>
                      <td className="px-4 py-3 text-red-700 font-medium text-xs whitespace-nowrap">{fmtDate(r.voided_at)}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{fmtDate(r.approved_at)}</td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">{r.contract_no ?? '—'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{r.receipt_no ?? '—'}</span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="text-gray-900">{r.members ? `${r.members.first_name} ${r.members.last_name}` : '—'}</p>
                        {r.members?.member_code && <p className="text-gray-400 font-mono">{r.members.member_code}</p>}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{r.branches?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">฿{fmt(r.total)}</td>
                      <td className="px-4 py-3 text-gray-700 text-xs max-w-[200px]">
                        <p className="line-clamp-2">{r.void_reason ?? '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{r.voided_by_user?.username ?? '—'}</td>
                    </tr>
                  ))}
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
