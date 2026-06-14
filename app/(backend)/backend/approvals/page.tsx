'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { ClipboardCheck, Clock, CheckCircle2, XCircle, ChevronDown, ChevronUp, CalendarClock, X, RefreshCw, Printer } from 'lucide-react'
import { loadUserPermissions, can, BACKEND_FEATURES, type AnyFeature } from '@/lib/permissions'
import { useAlert } from '@/lib/alert-context'
import type { Tables } from '@/types/database'

type Transaction = Tables<'transactions'> & {
  contract_no: string | null
  invoice_no: string | null
  receipt_no: string | null
  approved_by_username: string | null
  approved_at: string | null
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

type TabFilter = 'pending' | 'approved' | 'rejected'

function todayBKK() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
}

// ISO/now → "YYYY-MM-DDTHH:mm" in Asia/Bangkok wall-clock for <input type="datetime-local">
function toBkkInput(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date()
  return d.toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16).replace(' ', 'T')
}

type DateEditLog = {
  old_date: string
  new_date: string
  edit_round: number
  edited_by_username: string
  edited_at: string
}

function EditTxDateModal({
  tx, onClose, onSaved,
}: {
  tx: Transaction
  onClose: () => void
  onSaved: () => void
}) {
  const [value, setValue] = useState(() => toBkkInput(tx.created_at))
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [logs, setLogs] = useState<DateEditLog[]>([])
  const maxVal = toBkkInput(null)

  useEffect(() => {
    const loadLogs = async () => {
      const sb = createClient()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any)
        .from('transaction_date_edit_logs')
        .select('old_date, new_date, edit_round, edited_by_username, edited_at')
        .eq('transaction_id', tx.id)
        .order('edit_round', { ascending: true })
      setLogs((data as DateEditLog[]) ?? [])
    }
    loadLogs()
  }, [tx.id])

  const submit = async () => {
    if (!value) { setErr('เลือกวันก่อน'); return }
    const iso = `${value}:00+07:00`
    if (Date.parse(iso) > Date.now()) { setErr('ห้ามเลือกวันในอนาคต'); return }
    setSaving(true); setErr('')
    const res = await fetch('/api/approvals/edit-date', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: tx.id, new_date: iso }),
    })
    const d = await res.json()
    setSaving(false)
    if (!res.ok) { setErr(d.error ?? 'แก้ไม่สำเร็จ'); return }
    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <CalendarClock size={18} className="text-indigo-600" />
            <h2 className="text-base font-bold text-gray-900">แก้ไขวันทำรายการ</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="flex items-center gap-2 flex-wrap text-sm">
            <span className="font-mono font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">{tx.transaction_no}</span>
            <span className="text-gray-400">วันปัจจุบัน:</span>
            <span className="text-gray-700">{fmtDate(tx.created_at)}</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">เลือกวัน/เวลาใหม่ (ย้อนหลังเท่านั้น)</label>
            <input
              type="datetime-local"
              value={value}
              max={maxVal}
              onChange={e => setValue(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {err && <div className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</div>}

          {logs.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">ประวัติการแก้ไข</p>
              <div className="space-y-1.5">
                {logs.map(l => (
                  <div key={l.edit_round} className="text-xs text-gray-600 flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-bold">{l.edit_round}</span>
                    <span className="text-gray-400">{fmtDate(l.old_date)}</span>
                    <span className="text-gray-400">→</span>
                    <span className="text-gray-800 font-medium">{fmtDate(l.new_date)}</span>
                    <span className="text-gray-400">โดย {l.edited_by_username}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
              ยกเลิก
            </button>
            <button onClick={submit} disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40">
              {saving ? '...' : 'บันทึก'}
            </button>
          </div>
        </div>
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
  const [editDateTx, setEditDateTx] = useState<Transaction | null>(null)
  const [rejectTarget, setRejectTarget] = useState<Transaction | null>(null)
  const [lastLoaded, setLastLoaded] = useState<Date | null>(null)
  const { showError, showInfo } = useAlert()
  const loadGen = useRef(0)
  // undefined = not loaded yet, null = no branch assigned, string = branch id
  const [userBranchId, setUserBranchId] = useState<string | null | undefined>(undefined)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)

  useEffect(() => {
    const loadPerms = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const [perms, { data: userRow }, { count: permCount }] = await Promise.all([
        loadUserPermissions(supabase, user.id),
        supabase.from('users').select('default_branch_id').eq('id', user.id).single(),
        supabase.from('user_permissions').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      ])

      const superAdmin = (permCount ?? 0) === 0
      setIsSuperAdmin(superAdmin)
      setUserBranchId(userRow?.default_branch_id ?? null)
      setUserPerms(perms)

      const hasCC = can(perms, BACKEND_FEATURES.APPROVALS_CC)
      const hasCP = can(perms, BACKEND_FEATURES.APPROVALS_CP)
      if (hasCC && hasCP) setContractFilter('both')
      else if (hasCP) setContractFilter('cp')
      else setContractFilter('cc')
      if (!hasCC && !hasCP) setTab('approved')
    }
    loadPerms()
  }, [])

  const canSeeCC = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_CC) : false
  const canSeeCP = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_CP) : false
  const canEditDate = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_EDIT_DATE) : false
  const canPrintReceipt = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_PRINT_RECEIPT) : false

  const load = useCallback(async () => {
    // Wait for perms + branch to be loaded before querying
    if (userBranchId === undefined) return

    const gen = ++loadGen.current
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

    // Branch isolation: non-super-admin sees only their own branch
    if (!isSuperAdmin && userBranchId) {
      query = query.eq('branch_id', userBranchId)
    }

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
    if (gen !== loadGen.current) return // stale response — newer load in flight
    if (error) { setLoadError(error.message); setTxns([]); setLoading(false); return }
    setLoadError('')
    setTxns((data as Transaction[]) ?? [])
    setLastLoaded(new Date())
    setLoading(false)
  }, [tab, dateFrom, dateTo, contractFilter, userBranchId, isSuperAdmin])

  useEffect(() => { load() }, [load])

  // Realtime: reload the list when another user creates/approves/rejects a
  // transaction so multiple approvers never act on a stale list.
  useEffect(() => {
    if (userBranchId === undefined) return
    const supabase = createClient()
    const channel = supabase
      .channel('approvals-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load, userBranchId])

  const notifySidebar = () => window.dispatchEvent(new CustomEvent('approvals-refresh'))

  const approve = async (tx: Transaction) => {
    setActing(tx.id)
    const res = await fetch('/api/approvals/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: tx.id }),
    })
    if (!res.ok) {
      const d = await res.json()
      if (res.status === 409) showInfo('รายการนี้ถูกดำเนินการไปแล้วโดยผู้ใช้อื่น กำลังรีเฟรชรายการ')
      else showError(d.error ?? 'Unknown error', 'อนุมัติไม่สำเร็จ')
    }
    setActing(null)
    notifySidebar()
    load()
  }

  const reject = async (tx: Transaction) => {
    setActing(tx.id)
    const res = await fetch('/api/approvals/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction_id: tx.id }),
    })
    if (!res.ok) {
      const d = await res.json()
      if (res.status === 409) showInfo('รายการนี้ถูกดำเนินการไปแล้วโดยผู้ใช้อื่น กำลังรีเฟรชรายการ')
      else showError(d.error ?? 'Unknown error', 'ปฏิเสธไม่สำเร็จ')
    }
    setActing(null)
    setRejectTarget(null)
    notifySidebar()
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

      <div className="flex gap-0 border-b mb-4">
        {TAB_CONFIG.filter(({ key }) => (canSeeCC || canSeeCP) || key === 'approved').map(({ key, label, icon, color }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              tab === key ? `${color} bg-transparent` : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {icon}{label}
          </button>
        ))}
      </div>

      <button
        onClick={() => load()}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 px-4 py-2.5 mb-5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 disabled:opacity-50 transition-colors"
      >
        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        {loading ? 'กำลังโหลด...' : `โหลดข้อมูลล่าสุด${lastLoaded ? ` — อัปเดตล่าสุด ${lastLoaded.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : ''}`}
      </button>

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
                    {tx.discount < 0 && <p className="text-xs text-red-500">ส่วนลด ฿{fmt(-tx.discount)}</p>}
                  </div>

                  {tab === 'pending' && (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button onClick={() => setRejectTarget(tx)} disabled={acting === tx.id}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors">
                        ปฏิเสธ
                      </button>
                      <button onClick={() => approve(tx)} disabled={acting === tx.id}
                        className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors">
                        {acting === tx.id ? '...' : 'อนุมัติ'}
                      </button>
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
                    {tab === 'approved' && (canEditDate || (canPrintReceipt && !(tx.contract_no ?? '').startsWith('CP'))) && (
                      <div className="pt-2 border-t border-gray-200 flex items-center gap-2">
                        {canEditDate && (
                          <button onClick={() => setEditDateTx(tx)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 transition-colors">
                            <CalendarClock size={15} /> แก้ไขวันทำรายการ
                          </button>
                        )}
                        {canPrintReceipt && !(tx.contract_no ?? '').startsWith('CP') && (
                          <button onClick={() => window.open(`/backend/approvals/receipt/${tx.id}`, '_blank')}
                            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-emerald-600 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50 transition-colors">
                            <Printer size={15} /> Print Receipt
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={e => { if (e.target === e.currentTarget) setRejectTarget(null) }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5">
            <h2 className="text-base font-bold text-gray-900 mb-2">ยืนยันการปฏิเสธ</h2>
            <p className="text-sm text-gray-600">
              ปฏิเสธรายการ <span className="font-mono font-bold text-amber-700">{rejectTarget.contract_no ?? rejectTarget.transaction_no}</span>?
            </p>
            <p className="text-xs text-gray-400 mt-1">รายการจะถูกยกเลิกและย้ายไปแท็บ "ปฏิเสธ"</p>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
                ยกเลิก
              </button>
              <button onClick={() => reject(rejectTarget)} disabled={acting === rejectTarget.id}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40">
                {acting === rejectTarget.id ? '...' : 'ยืนยันปฏิเสธ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editDateTx && (
        <EditTxDateModal
          tx={editDateTx}
          onClose={() => setEditDateTx(null)}
          onSaved={() => { setEditDateTx(null); load() }}
        />
      )}
    </div>
  )
}
