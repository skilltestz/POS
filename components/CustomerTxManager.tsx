'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Search, X, Ban, Wallet, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

type Mode = 'void' | 'convert'

interface MemberRow {
  id: string
  member_code: string
  first_name: string
  last_name: string
  nickname: string | null
  gender: string | null
}

interface TxItem { sku_name: string; qty: number; subtotal: number; sku_kind: string | null }
interface TxPayment { amount: number; channel_type: string | null; is_complimentary: boolean | null }
interface TxRow {
  id: string
  transaction_no: string
  contract_no: string | null
  receipt_no: string | null
  created_at: string
  total: number
  transaction_items: TxItem[]
  transaction_payments: TxPayment[]
}
interface SbRow {
  transaction_id: string
  qty_total: number
  qty_used: number
  qty_locked: number
  unit_value: number
  is_voided: boolean
  converted_to_wallet: boolean
  sku_kind: string | null
}

function fmt(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function fmtDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}
function todayBKK() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
}

const PAGE_SIZE = 10

// Per-transaction eligibility derived from its service_balance rows.
interface TxEligibility {
  voidable: boolean       // no active SB row has been used or locked
  convertAmount: number   // value of remaining (unused, unlocked, not voided/converted) service
  usedOrLocked: boolean   // any active SB row used/locked
}
function deriveEligibility(rows: SbRow[]): TxEligibility {
  const active = rows.filter(r => !r.is_voided)
  const usedOrLocked = active.some(r => r.qty_used > 0 || r.qty_locked > 0)
  // Convert value covers SERVICE rows only (incl. service items expanded from bundles).
  // Product / Amount rows are excluded — they hold no convertible course balance.
  const convertAmount = active
    .filter(r => !r.converted_to_wallet && r.sku_kind === 'service')
    .reduce((s, r) => {
      const avail = r.qty_total - r.qty_used - r.qty_locked
      return avail > 0 ? s + avail * r.unit_value : s
    }, 0)
  return { voidable: !usedOrLocked, convertAmount: Math.round(convertAmount * 100) / 100, usedOrLocked }
}

export default function CustomerTxManager({ mode }: { mode: Mode }) {
  const isVoid = mode === 'void'
  const { showError, showInfo } = useAlert()

  const [userBranchId, setUserBranchId] = useState<string | null | undefined>(undefined)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)

  const [dateStr, setDateStr] = useState(todayBKK)
  const [search, setSearch] = useState('')
  const [members, setMembers] = useState<MemberRow[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [page, setPage] = useState(0)

  const [selected, setSelected] = useState<MemberRow | null>(null)
  const [txs, setTxs] = useState<TxRow[]>([])
  const [sbByTx, setSbByTx] = useState<Record<string, SbRow[]>>({})
  const [loadingTxs, setLoadingTxs] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const [target, setTarget] = useState<TxRow | null>(null)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const membersGen = useRef(0)

  useEffect(() => {
    const loadPerms = async () => {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const [{ data: userRow }, { count }] = await Promise.all([
        sb.from('users').select('default_branch_id').eq('id', user.id).single(),
        sb.from('user_permissions').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      ])
      setIsSuperAdmin((count ?? 0) === 0)
      setUserBranchId(userRow?.default_branch_id ?? null)
    }
    loadPerms()
  }, [])

  const loadMembers = useCallback(async () => {
    if (userBranchId === undefined) return
    const gen = ++membersGen.current
    setLoadingMembers(true)
    const sb = createClient()
    const q = search.trim()
    const rows: MemberRow[] = []

    if (q) {
      // Back-dated search: HN / name / id_number across the whole member base
      const { data } = await sb.from('members')
        .select('id, member_code, first_name, last_name, nickname, gender')
        .or(`member_code.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%,id_number.ilike.%${q}%`)
        .order('created_at', { ascending: false })
        .limit(200)
      for (const m of ((data ?? []) as MemberRow[])) rows.push(m)
    } else {
      // Default: members who PURCHASED on the selected date (confirmed sales) in this branch
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let query: any = sb.from('transactions')
        .select('member_id, created_at, members(id, member_code, first_name, last_name, nickname, gender)')
        .eq('status', 'confirmed')
        .gte('created_at', `${dateStr}T00:00:00+07:00`)
        .lte('created_at', `${dateStr}T23:59:59+07:00`)
        .is('source_transaction_id', null) // exclude CV (convert) records — not a real purchase
        .order('created_at', { ascending: false })
        .limit(500)
      // Void is branch-scoped; Convert is cross-branch (course value follows the member)
      if (isVoid && !isSuperAdmin && userBranchId) query = query.eq('branch_id', userBranchId)
      const { data } = await query
      const seen = new Set<string>()
      for (const r of (data ?? [])) {
        const m = r.members as MemberRow | null
        if (m && !seen.has(m.id)) { seen.add(m.id); rows.push(m) }
      }
    }

    if (gen !== membersGen.current) return
    setMembers(rows)
    setPage(0)
    setLoadingMembers(false)
  }, [userBranchId, isSuperAdmin, dateStr, search])

  useEffect(() => {
    const t = setTimeout(() => loadMembers(), 250)
    return () => clearTimeout(t)
  }, [loadMembers])

  const loadTxs = useCallback(async (member: MemberRow) => {
    setLoadingTxs(true)
    setExpanded(null)
    const sb = createClient()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query: any = sb.from('transactions')
      .select('id, transaction_no, contract_no, receipt_no, created_at, total, transaction_items(sku_name, qty, subtotal, sku_kind), transaction_payments(amount, channel_type, is_complimentary)')
      .eq('member_id', member.id)
      .eq('status', 'confirmed')
      .is('source_transaction_id', null) // hide CV (convert) records
      .order('created_at', { ascending: false })
      .limit(100)
    // Convert: only CC contracts (CP=complimentary not convertible) and cross-branch
    if (!isVoid) query = query.like('contract_no', 'CC%')
    if (isVoid && !isSuperAdmin && userBranchId) query = query.eq('branch_id', userBranchId)
    const { data: txData } = await query
    const list = (txData ?? []) as TxRow[]
    setTxs(list)

    const ids = list.map(t => t.id)
    if (ids.length > 0) {
      const { data: sbData } = await sb.from('service_balance')
        .select('transaction_id, qty_total, qty_used, qty_locked, unit_value, is_voided, converted_to_wallet, skus(sku_kind)')
        .in('transaction_id', ids)
      const grouped: Record<string, SbRow[]> = {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const raw of ((sbData ?? []) as any[])) {
        const skuRel = raw.skus
        const sku_kind: string | null = Array.isArray(skuRel) ? (skuRel[0]?.sku_kind ?? null) : (skuRel?.sku_kind ?? null)
        const row: SbRow = {
          transaction_id: raw.transaction_id,
          qty_total: raw.qty_total, qty_used: raw.qty_used, qty_locked: raw.qty_locked,
          unit_value: raw.unit_value, is_voided: raw.is_voided,
          converted_to_wallet: raw.converted_to_wallet, sku_kind,
        }
        ;(grouped[row.transaction_id] ??= []).push(row)
      }
      setSbByTx(grouped)
    } else {
      setSbByTx({})
    }
    setLoadingTxs(false)
  }, [isSuperAdmin, userBranchId])

  const selectMember = (m: MemberRow) => { setSelected(m); loadTxs(m) }

  const submit = async () => {
    if (!target) return
    if (!reason.trim()) { showError('กรุณาระบุเหตุผล'); return }
    setSubmitting(true)
    const url = isVoid ? '/api/customer/void' : '/api/customer/convert'
    const body = isVoid
      ? { transaction_id: target.id, reason: reason.trim() }
      : { transaction_id: target.id, remark: reason.trim() }
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const d = await res.json().catch(() => ({}))
    setSubmitting(false)
    if (!res.ok) {
      if (res.status === 409) showInfo(d.error ?? 'รายการถูกดำเนินการไปแล้ว')
      else showError(d.error ?? 'ดำเนินการไม่สำเร็จ')
      if (selected) loadTxs(selected)
      setTarget(null); setReason('')
      return
    }
    showInfo(isVoid
      ? 'Void รายการสำเร็จ'
      : `Convert สำเร็จ — เติม Wallet ฿${fmt(d.amount ?? 0)} (${d.cv_no ?? ''})`, 'สำเร็จ')
    setTarget(null); setReason('')
    if (selected) loadTxs(selected)
    loadMembers()
  }

  const pageMembers = members.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(members.length / PAGE_SIZE))

  const Icon = isVoid ? Ban : Wallet

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className={`p-2 rounded-xl ${isVoid ? 'bg-rose-100' : 'bg-emerald-100'}`}>
          <Icon size={20} className={isVoid ? 'text-rose-600' : 'text-emerald-600'} />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{isVoid ? 'Void รายการขาย' : 'Convert คอร์สเป็น Wallet'}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isVoid
              ? 'ยกเลิกรายการที่ยังไม่ถูกใช้บริการ — คืนเงินมัดจำ (Wallet) อัตโนมัติ'
              : 'แปลงมูลค่าคอร์สคงเหลือที่ยังไม่ใช้เป็นเงินใน Wallet'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ค้นหาย้อนหลัง: HN / ชื่อ / นามสกุล / เลขบัตร..."
            className="w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        {!search.trim() && (
          <input
            type="date"
            value={dateStr}
            max={todayBKK()}
            onChange={e => setDateStr(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        )}
      </div>

      {/* Member grid */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 mb-5">
        <p className="text-xs font-semibold text-gray-500 mb-3">
          {search.trim() ? 'ผลการค้นหา' : `ลูกค้าที่ซื้อวันที่ ${dateStr}`} — {members.length} ราย
        </p>
        {loadingMembers ? (
          <p className="text-center text-sm text-gray-400 py-8">กำลังโหลด...</p>
        ) : members.length === 0 ? (
          <p className="text-center text-sm text-gray-400 py-8">ไม่พบลูกค้า</p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {pageMembers.map(m => (
                <button
                  key={m.id}
                  onClick={() => selectMember(m)}
                  className={`flex flex-col rounded-xl p-3 text-left border transition-all hover:border-indigo-300 hover:shadow-sm ${
                    selected?.id === m.id ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 bg-white'
                  }`}
                >
                  <span className="text-[10px] font-mono text-indigo-500 font-medium truncate">{m.member_code}</span>
                  <span className="text-sm font-semibold text-gray-900 leading-snug line-clamp-1">{m.first_name} {m.last_name}</span>
                  {m.nickname && <span className="text-[11px] text-gray-400">({m.nickname})</span>}
                </button>
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-4 text-sm">
                <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
                  className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 disabled:opacity-40">ก่อนหน้า</button>
                <span className="text-gray-500">หน้า {page + 1} / {totalPages}</span>
                <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                  className="px-3 py-1 rounded-lg border border-gray-300 text-gray-700 disabled:opacity-40">ถัดไป</button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Transactions of selected member */}
      {selected && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-bold text-gray-900">
              รายการของ {selected.first_name} {selected.last_name}
              <span className="ml-2 font-mono text-xs text-indigo-500">{selected.member_code}</span>
            </p>
            <button onClick={() => { setSelected(null); setTxs([]) }} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
          </div>

          {loadingTxs ? (
            <p className="text-center text-sm text-gray-400 py-8">กำลังโหลด...</p>
          ) : txs.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-8">ไม่มีรายการที่อนุมัติแล้ว</p>
          ) : (
            <div className="space-y-2">
              {txs.map(tx => {
                const elig = deriveEligibility(sbByTx[tx.id] ?? [])
                const open = expanded === tx.id
                const canAct = isVoid ? elig.voidable : elig.convertAmount > 0
                return (
                  <div key={tx.id} className="rounded-xl border border-gray-200 overflow-hidden">
                    <div className="flex items-center gap-3 px-4 py-3 bg-gray-50">
                      <button onClick={() => setExpanded(open ? null : tx.id)} className="flex-1 flex items-center gap-3 text-left">
                        {open ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
                        <div className="flex-1">
                          <span className="font-mono text-xs font-bold text-amber-700">{tx.contract_no ?? tx.transaction_no}</span>
                          {tx.receipt_no && (
                            <span className="ml-2 font-mono text-[11px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">Receipt: {tx.receipt_no}</span>
                          )}
                          <span className="ml-2 text-xs text-gray-500">{fmtDate(tx.created_at)}</span>
                        </div>
                        <span className="text-sm font-semibold text-gray-900">฿{fmt(tx.total)}</span>
                      </button>
                      {isVoid ? (
                        <button
                          onClick={() => { setTarget(tx); setReason('') }}
                          disabled={!canAct}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                          title={canAct ? '' : 'มีบริการที่ใช้แล้ว/ถูกจอง — Void ไม่ได้'}
                        >Void</button>
                      ) : (
                        <button
                          onClick={() => { setTarget(tx); setReason('') }}
                          disabled={!canAct}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                          title={canAct ? '' : 'ไม่มีคอร์สคงเหลือให้ Convert'}
                        >Convert ฿{fmt(elig.convertAmount)}</button>
                      )}
                    </div>
                    {open && (
                      <div className="px-4 py-3 text-sm">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-gray-400 text-left">
                              <th className="py-1 font-medium">รายการ</th>
                              <th className="py-1 font-medium text-center">จำนวน</th>
                              <th className="py-1 font-medium text-right">มูลค่า</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tx.transaction_items.map((it, i) => (
                              <tr key={i} className="border-t border-gray-100">
                                <td className="py-1 text-gray-900">{it.sku_name}</td>
                                <td className="py-1 text-center text-gray-600">{it.qty}</td>
                                <td className="py-1 text-right text-gray-900">฿{fmt(it.subtotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {isVoid && elig.usedOrLocked && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-rose-600">
                            <AlertTriangle size={13} /> มีบริการที่ถูกใช้แล้วหรือกำลังถูกจอง (JO) — Void ทั้งรายการไม่ได้
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Confirm modal */}
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={e => { if (e.target === e.currentTarget && !submitting) setTarget(null) }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div className="flex items-center gap-2">
                <Icon size={18} className={isVoid ? 'text-rose-600' : 'text-emerald-600'} />
                <h2 className="text-base font-bold text-gray-900">{isVoid ? 'ยืนยันการ Void' : 'ยืนยันการ Convert'}</h2>
              </div>
              <button onClick={() => !submitting && setTarget(null)} className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="text-sm text-gray-700">
                <span className="font-mono font-bold text-amber-700">{target.contract_no ?? target.transaction_no}</span>
                <span className="ml-2">ยอด ฿{fmt(target.total)}</span>
              </div>
              {!isVoid && (
                <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">
                  มูลค่าที่จะเติมเข้า Wallet: <b>฿{fmt(deriveEligibility(sbByTx[target.id] ?? []).convertAmount)}</b>
                </p>
              )}
              <p className="text-xs text-gray-500">
                {isVoid
                  ? 'รายการจะถูกยกเลิก คืนเงินมัดจำ (Wallet) และลบยอดคอร์สที่สร้างจากรายการนี้ — ทำแล้วย้อนกลับไม่ได้'
                  : 'คอร์สคงเหลือจะถูกตัดเป็น 0 และเติมเป็นเงินใน Wallet — ทำแล้วย้อนกลับไม่ได้'}
              </p>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">เหตุผล {isVoid ? '(Void)' : '(Convert)'} <span className="text-rose-500">*</span></label>
                <textarea
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  rows={2}
                  placeholder="ระบุเหตุผล..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div className="flex gap-2 px-5 py-4 border-t">
              <button onClick={() => !submitting && setTarget(null)}
                className="flex-1 px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={submit} disabled={submitting || !reason.trim()}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 ${isVoid ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                {submitting ? 'กำลังดำเนินการ...' : (isVoid ? 'ยืนยัน Void' : 'ยืนยัน Convert')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
