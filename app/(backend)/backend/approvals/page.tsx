'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { ClipboardCheck, Clock, CheckCircle2, XCircle, ChevronDown, ChevronUp, Ban, ArrowRightLeft, X } from 'lucide-react'
import { loadUserPermissions, can, BACKEND_FEATURES, type AnyFeature } from '@/lib/permissions'
import type { Tables } from '@/types/database'

type Transaction = Tables<'transactions'> & {
  contract_no: string | null
  invoice_no: string | null
  receipt_no: string | null
  approved_by_username: string | null
  approved_at: string | null
  voided_at: string | null
  void_reason: string | null
  members: { first_name: string; last_name: string; nickname: string | null; member_code: string } | null
  branches: { name: string; code: string } | null
  transaction_items: Array<{ sku_name: string; qty: number; subtotal: number; unit_price: number }>
  transaction_payments: Array<{
    amount: number
    is_complimentary: boolean | null
    payment_channel_id: string | null
    channel_name: string | null
    channel_type: string | null
  }>
}

type ServiceBalanceRow = {
  id: string
  qty_total: number
  qty_used: number
  qty_locked: number
  face_value: number
  converted_to_wallet: boolean
  is_voided: boolean
  skus: { name: string; internal_id: string } | null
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

function hoursLeft(approvedAt: string | null): number {
  if (!approvedAt) return 0
  return Math.max(0, 24 - (Date.now() - new Date(approvedAt).getTime()) / (1000 * 60 * 60))
}

type TabFilter = 'pending' | 'approved' | 'rejected'

function todayBKK() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
}

// ── Void Dialog ───────────────────────────────────────────────────────────────
function VoidDialog({ tx, onClose, onDone }: { tx: Transaction; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const left = hoursLeft(tx.approved_at)

  const handleVoid = async () => {
    if (!reason.trim()) { setError('กรุณาระบุเหตุผล'); return }
    setSaving(true)
    setError('')
    const res = await fetch('/api/transactions/void', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: tx.id, void_reason: reason.trim() }),
    })
    const d = await res.json()
    if (!res.ok) { setError(d.error ?? 'เกิดข้อผิดพลาด'); setSaving(false); return }
    onDone()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Ban size={18} className="text-red-500" />
            <p className="font-semibold text-gray-900">Void Receipt</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-4">
          <div className="bg-gray-50 rounded-xl p-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Contract</span>
              <span className="font-mono font-semibold text-amber-700">{tx.contract_no ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Receipt</span>
              <span className="font-mono font-semibold text-indigo-700">{tx.receipt_no ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">อนุมัติเมื่อ</span>
              <span className="text-gray-800">{fmtDate(tx.approved_at)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">เวลาที่เหลือ</span>
              <span className={`font-semibold ${left < 2 ? 'text-red-600' : 'text-amber-600'}`}>
                {left.toFixed(1)} ชม.
              </span>
            </div>
          </div>
          {left < 1 && (
            <p className="text-xs text-red-500 font-medium">⚠ เหลือเวลาน้อยมาก การ Void อาจไม่สำเร็จ</p>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">เหตุผลในการ Void <span className="text-red-500">*</span></label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3}
              placeholder="ระบุเหตุผล..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-400 resize-none" />
          </div>
          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">ยกเลิก</button>
          <button onClick={handleVoid} disabled={saving || !reason.trim()}
            className="rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">
            {saving ? 'กำลัง Void...' : 'ยืนยัน Void'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Convert Modal ─────────────────────────────────────────────────────────────
function ConvertModal({ tx, onClose, onDone }: { tx: Transaction; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<ServiceBalanceRow[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const sb = createClient()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any).from('service_balance')
        .select('id, qty_total, qty_used, qty_locked, face_value, converted_to_wallet, is_voided, skus(name, internal_id)')
        .eq('transaction_id', tx.id)
        .eq('is_voided', false)
      setRows(data ?? [])
      setLoading(false)
    }
    load()
  }, [tx.id])

  const eligible = rows.filter(r => !r.converted_to_wallet && r.qty_used === 0 && r.qty_locked === 0)
  const total = eligible
    .filter(r => selected.has(r.id))
    .reduce((s, r) => s + r.face_value * (r.qty_total - r.qty_used), 0)

  const toggleRow = (id: string) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const toggleAll = () => {
    if (selected.size === eligible.length) setSelected(new Set())
    else setSelected(new Set(eligible.map(r => r.id)))
  }

  const handleConvert = async () => {
    if (selected.size === 0) { setError('เลือกอย่างน้อย 1 รายการ'); return }
    if (!reason.trim()) { setError('กรุณาระบุเหตุผล'); return }
    setSaving(true)
    setError('')
    const res = await fetch('/api/transactions/convert-to-wallet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transaction_id: tx.id,
        service_balance_ids: [...selected],
        convert_reason: reason.trim(),
      }),
    })
    const d = await res.json()
    if (!res.ok) { setError(d.error ?? 'เกิดข้อผิดพลาด'); setSaving(false); return }
    onDone()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <ArrowRightLeft size={18} className="text-indigo-500" />
            <div>
              <p className="font-semibold text-gray-900">Convert to Wallet</p>
              <p className="text-xs text-gray-400 mt-0.5 font-mono">{tx.receipt_no ?? tx.contract_no}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : eligible.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">ไม่มีรายการที่สามารถ Convert ได้</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 w-10">
                    <input type="checkbox" checked={selected.size === eligible.length && eligible.length > 0}
                      onChange={toggleAll} className="accent-indigo-600" />
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">รหัส</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อบริการ</th>
                  <th className="px-4 py-2.5 text-center text-xs font-semibold text-gray-500 uppercase">qty</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">face_value/หน่วย</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">ยอดรวม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {eligible.map(r => {
                  const qty = r.qty_total - r.qty_used
                  const rowTotal = r.face_value * qty
                  const checked = selected.has(r.id)
                  return (
                    <tr key={r.id} className={`cursor-pointer hover:bg-gray-50 ${checked ? 'bg-indigo-50/40' : ''}`}
                      onClick={() => toggleRow(r.id)}>
                      <td className="px-4 py-2.5 text-center">
                        <input type="checkbox" checked={checked} readOnly className="accent-indigo-600 pointer-events-none" />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{r.skus?.internal_id ?? '—'}</td>
                      <td className="px-4 py-2.5 text-gray-900">{r.skus?.name ?? '—'}</td>
                      <td className="px-4 py-2.5 text-center text-gray-700">{qty}</td>
                      <td className="px-4 py-2.5 text-right text-gray-700 tabular-nums">{fmt(r.face_value)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-gray-900 tabular-nums">{fmt(rowTotal)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {!loading && eligible.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">ยอดที่จะเข้า Wallet</span>
              <span className="text-xl font-bold text-indigo-700">฿{fmt(total)}</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">เหตุผล <span className="text-red-500">*</span></label>
              <input value={reason} onChange={e => setReason(e.target.value)}
                placeholder="ระบุเหตุผลการ Convert..."
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handleConvert} disabled={saving || selected.size === 0 || !reason.trim() || total <= 0}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
                {saving ? 'กำลัง Convert...' : `Convert ฿${fmt(total)}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function ApprovalsPage() {
  const [txns, setTxns] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [tab, setTab] = useState<TabFilter>('pending')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)
  const [dateFrom, setDateFrom] = useState(todayBKK)
  const [dateTo, setDateTo] = useState(todayBKK)
  const [userPerms, setUserPerms] = useState<Set<AnyFeature> | null>(null)
  const [contractFilter, setContractFilter] = useState<'cc' | 'cp' | 'both'>('both')
  const [voidTx, setVoidTx] = useState<Transaction | null>(null)
  const [convertTx, setConvertTx] = useState<Transaction | null>(null)

  useEffect(() => {
    const loadPerms = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const perms = await loadUserPermissions(supabase, user.id)
      setUserPerms(perms)
      const hasCC = can(perms, BACKEND_FEATURES.APPROVALS_CC)
      const hasCP = can(perms, BACKEND_FEATURES.APPROVALS_CP)
      if (hasCC && hasCP) setContractFilter('both')
      else if (hasCP) setContractFilter('cp')
      else setContractFilter('cc')
    }
    loadPerms()
  }, [])

  const canSeeCC = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_CC) : false
  const canSeeCP = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_CP) : false

  const load = useCallback(async () => {
    setLoading(true)
    const supabase = createClient()
    const statusMap: Record<TabFilter, string[]> = {
      pending: ['pending_approval'],
      approved: ['confirmed'],
      rejected: ['cancelled'],
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query = (supabase as any)
      .from('transactions')
      .select(`
        *,
        members(first_name, last_name, nickname, member_code),
        branches(name, code),
        transaction_items(sku_name, qty, subtotal, unit_price),
        transaction_payments(amount, is_complimentary, payment_channel_id, channel_name, channel_type)
      `)
      .in('status', statusMap[tab])
      .order('created_at', { ascending: false })
      .limit(200)

    if (tab === 'approved') {
      query = query
        .gte('approved_at', `${dateFrom}T00:00:00+07:00`)
        .lte('approved_at', `${dateTo}T23:59:59+07:00`)
    } else if (tab === 'rejected') {
      query = query
        .gte('created_at', `${dateFrom}T00:00:00+07:00`)
        .lte('created_at', `${dateTo}T23:59:59+07:00`)
    }

    if (contractFilter === 'cc') query = query.like('contract_no', 'CC%')
    else if (contractFilter === 'cp') query = query.like('contract_no', 'CP%')

    const { data, error } = await query
    if (error) { setLoadError(error.message); setTxns([]); setLoading(false); return }
    setLoadError('')
    setTxns((data as Transaction[]) ?? [])
    setLoading(false)
  }, [tab, dateFrom, dateTo, contractFilter])

  useEffect(() => { load() }, [load])

  const approve = async (tx: Transaction) => {
    setActing(tx.id)
    const res = await fetch('/api/approvals/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: tx.id }),
    })
    if (!res.ok) {
      const d = await res.json()
      alert(`อนุมัติไม่สำเร็จ: ${d.error ?? 'Unknown error'}`)
    }
    setActing(null)
    load()
  }

  const reject = async (id: string) => {
    setActing(id)
    const supabase = createClient()
    await supabase.from('transactions').update({ status: 'cancelled' }).eq('id', id)
    setActing(null)
    load()
  }

  const TAB_CONFIG: { key: TabFilter; label: string; icon: React.ReactNode; color: string }[] = [
    { key: 'pending', label: 'รออนุมัติ', icon: <Clock size={14} />, color: 'text-amber-600 border-amber-500' },
    { key: 'approved', label: 'อนุมัติแล้ว', icon: <CheckCircle2 size={14} />, color: 'text-emerald-600 border-emerald-500' },
    { key: 'rejected', label: 'ปฏิเสธ', icon: <XCircle size={14} />, color: 'text-red-600 border-red-500' },
  ]

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-amber-100 rounded-xl">
          <ClipboardCheck size={20} className="text-amber-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">อนุมัติรายการขาย</h1>
          <p className="text-sm text-gray-500 mt-0.5">รายการที่รอการอนุมัติจากผู้มีสิทธิ์</p>
        </div>
      </div>

      <div className="flex gap-0 border-b mb-6">
        {TAB_CONFIG.map(({ key, label, icon, color }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              tab === key ? `${color} bg-transparent` : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {icon}{label}
          </button>
        ))}
      </div>

      {(canSeeCC || canSeeCP) && (
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <span className="text-xs font-semibold text-gray-500">Contract :</span>
          {canSeeCC && canSeeCP ? (
            <>
              <button onClick={() => setContractFilter('both')} className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors ${contractFilter === 'both' ? 'bg-gray-800 text-white border-gray-800' : 'border-gray-300 text-gray-500 hover:border-gray-500'}`}>ทั้งหมด</button>
              <button onClick={() => setContractFilter('cc')} className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors ${contractFilter === 'cc' ? 'bg-indigo-600 text-white border-indigo-600' : 'border-indigo-200 text-indigo-600 hover:bg-indigo-50'}`}>CC เท่านั้น</button>
              <button onClick={() => setContractFilter('cp')} className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors ${contractFilter === 'cp' ? 'bg-amber-500 text-white border-amber-500' : 'border-amber-200 text-amber-600 hover:bg-amber-50'}`}>CP เท่านั้น</button>
            </>
          ) : (
            <span className={`rounded-full px-3 py-1 text-xs font-bold border ${canSeeCP ? 'bg-amber-500 text-white border-amber-500' : 'bg-indigo-600 text-white border-indigo-600'}`}>
              {canSeeCP ? 'CP' : 'CC'} เท่านั้น
            </span>
          )}
        </div>
      )}

      {(tab === 'approved' || tab === 'rejected') && (
        <div className="flex items-center gap-2 mb-5 flex-wrap">
          <span className="text-xs font-semibold text-gray-500">วันที่ :</span>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
            className="rounded-xl border border-gray-300 px-3 py-1.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <span className="text-xs text-gray-400">ถึง</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
            className="rounded-xl border border-gray-300 px-3 py-1.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button onClick={() => { setDateFrom(todayBKK()); setDateTo(todayBKK()) }}
            className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50 transition-colors">
            วันนี้
          </button>
        </div>
      )}

      {loadError ? (
        <div className="py-10 text-center text-sm text-red-600 bg-red-50 rounded-xl px-4 py-4">{loadError}</div>
      ) : loading ? (
        <div className="py-16 text-center text-sm text-gray-400">กำลังโหลด...</div>
      ) : txns.length === 0 ? (
        <div className="py-16 text-center">
          <div className="text-4xl mb-3">{tab === 'pending' ? '⏳' : tab === 'approved' ? '✅' : '❌'}</div>
          <p className="text-sm text-gray-400">
            {tab === 'pending' ? 'ไม่มีรายการรออนุมัติ' : tab === 'approved' ? 'ยังไม่มีรายการอนุมัติ' : 'ยังไม่มีรายการปฏิเสธ'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {txns.map(tx => {
            const member = tx.members
            const branch = tx.branches
            const memberName = member
              ? `${member.first_name} ${member.last_name}${member.nickname ? ` (${member.nickname})` : ''}`
              : 'ไม่ระบุสมาชิก'
            const isExpanded = expanded === tx.id
            const canVoid = tab === 'approved' && hoursLeft(tx.approved_at) > 0

            return (
              <div key={tx.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <div className="flex items-center gap-4 px-5 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {tx.contract_no && (
                        <span className="font-mono text-sm font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">{tx.contract_no}</span>
                      )}
                      {tab === 'approved' && tx.invoice_no && (
                        <span className="font-mono text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">{tx.invoice_no}</span>
                      )}
                      {tab === 'approved' && tx.receipt_no && (
                        <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{tx.receipt_no}</span>
                      )}
                      {branch && (
                        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                          [{branch.code}] {branch.name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                      <span>{memberName}</span>
                      <span>•</span>
                      <span>{fmtDate(tx.created_at)}</span>
                      {tx.created_by_username && <><span>•</span><span>คีย์โดย {tx.created_by_username}</span></>}
                      {tab === 'approved' && tx.approved_by_username && (
                        <><span>•</span><span className="text-emerald-600">อนุมัติโดย {tx.approved_by_username}</span></>
                      )}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <p className="text-lg font-bold text-gray-900">฿{fmt(tx.total)}</p>
                    {tx.discount > 0 && <p className="text-xs text-red-500">ส่วนลด ฿{fmt(tx.discount)}</p>}
                  </div>

                  {tab === 'pending' && (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button onClick={() => reject(tx.id)} disabled={acting === tx.id}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors">
                        ปฏิเสธ
                      </button>
                      <button onClick={() => approve(tx)} disabled={acting === tx.id}
                        className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors">
                        {acting === tx.id ? '...' : 'อนุมัติ'}
                      </button>
                    </div>
                  )}

                  {tab === 'approved' && (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button onClick={() => setConvertTx(tx)}
                        className="flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors">
                        <ArrowRightLeft size={12} /> Convert
                      </button>
                      {canVoid && (
                        <button onClick={() => setVoidTx(tx)}
                          className="flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition-colors">
                          <Ban size={12} /> Void
                        </button>
                      )}
                    </div>
                  )}

                  {tab === 'rejected' && (
                    <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold bg-red-100 text-red-700">
                      <XCircle size={11} /> ปฏิเสธ
                    </span>
                  )}

                  <button onClick={() => setExpanded(isExpanded ? null : tx.id)} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-100 px-5 py-4 bg-gray-50 space-y-3">
                    {tx.transaction_items.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">รายการสินค้า/บริการ</p>
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-gray-200">
                            {tx.transaction_items.map((item, i) => (
                              <tr key={i}>
                                <td className="py-1.5 text-gray-800">{item.sku_name}</td>
                                <td className="py-1.5 text-center text-gray-500 w-16">×{item.qty}</td>
                                <td className="py-1.5 text-right text-gray-800 w-24">฿{fmt(item.subtotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {tx.transaction_payments.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">การชำระเงิน</p>
                        <div className="space-y-1">
                          {tx.transaction_payments.map((p, i) => (
                            <div key={i} className="flex justify-between text-sm">
                              <span className="text-gray-600">{p.is_complimentary ? '🎁 Complimentary' : `💳 ${p.channel_name ?? 'Payment'}`}</span>
                              <span className="font-medium text-gray-900">฿{fmt(p.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {tx.notes && (
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">หมายเหตุ</p>
                        <p className="text-sm text-gray-700">{tx.notes}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {voidTx && <VoidDialog tx={voidTx} onClose={() => setVoidTx(null)} onDone={load} />}
      {convertTx && <ConvertModal tx={convertTx} onClose={() => setConvertTx(null)} onDone={load} />}
    </div>
  )
}
