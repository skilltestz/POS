'use client'

import { useEffect, useState, useCallback, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { Plus, XCircle, ClipboardPlus, X, Clock, ChevronRight, ChevronLeft, CheckCircle2, Search } from 'lucide-react'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'

// ─── Interfaces ────────────────────────────────────────────────────────────────
interface Member {
  id: string
  member_code: string
  first_name: string
  middle_name: string | null
  last_name: string
  nickname: string | null
  gender: string | null
}

interface OpdVisit {
  id: string
  opd_id: string
  member_id: string
  member_code: string
  branch_id: string | null
  status: 'active' | 'completed' | 'void'
  chief_complaint: string | null
  notes: string | null
  created_at: string
  created_by_username: string | null
  completed_at: string | null
  completed_by_username: string | null
  cancelled_at: string | null
  visit_purpose: string | null
  void_reason: string | null
}

interface JobOrderRow {
  id: string
  job_order_no: string
  status: string
  created_at: string
  job_order_items: Array<{
    qty_used: number
    service_balance: { skus: { name: string; internal_id: string } | null } | null
  }>
}

const OPD_LOOKBACK_DAYS = 7
const PURPOSE_LABELS: Record<string, string> = {
  purchase: 'ซื้อ (อ้างอิง Receipt)',
  joborder: 'ทำ (อ้างอิง Job Order)',
  consult: 'ปรึกษา',
  followup: 'Follow up',
}

interface TodayOpd {
  id: string
  opd_id: string
  member_id: string
  member_code: string
  status: 'active' | 'completed' | 'void'
  chief_complaint: string | null
  created_at: string
  visit_purpose: string | null
  members: { first_name: string; middle_name: string | null; last_name: string; nickname: string | null } | null
}

interface TxItem {
  id: string
  sku_name: string
  display_name: string | null
  qty: number
  unit_price: number
  subtotal: number
}

interface ConfirmedTx {
  id: string
  transaction_no: string
  invoice_no: string | null
  receipt_no: string | null
  total: number | null
  created_at: string
  transaction_items: TxItem[]
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function fullName(m: { first_name: string; middle_name?: string | null; last_name: string }) {
  return [m.first_name, m.middle_name, m.last_name].filter(Boolean).join(' ')
}

function fmtTime(dt: string | null) {
  if (!dt) return '—'
  return new Date(dt).toLocaleTimeString('th-TH', {
    timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit',
  })
}

function fmtDate(dt: string | null) {
  if (!dt) return '—'
  return new Date(dt).toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short',
  })
}

function purposeBadge(p: string | null) {
  if (!p) return null
  const map: Record<string, { label: string; cls: string }> = {
    purchase: { label: 'ซื้อ', cls: 'bg-blue-100 text-blue-700' },
    joborder: { label: 'ทำ', cls: 'bg-amber-100 text-amber-700' },
    consult: { label: 'ปรึกษา', cls: 'bg-purple-100 text-purple-700' },
    followup: { label: 'Follow Up', cls: 'bg-green-100 text-green-700' },
  }
  const v = map[p]
  if (!v) return null
  return <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${v.cls}`}>{v.label}</span>
}

async function generateOpdId(supabase: ReturnType<typeof createClient>, memberCode: string): Promise<string> {
  const now = new Date()
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const prefix = `OPD-${memberCode}-${d}-`
  const { data, error } = await supabase.rpc('next_sequence', { p_key: prefix })
  if (error) throw error
  return `${prefix}${String(data).padStart(3, '0')}`
}

// ─── Avatar ────────────────────────────────────────────────────────────────────
function AvatarCircle({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const cls = { sm: 'w-9 h-9 text-sm', md: 'w-12 h-12 text-base', lg: 'w-16 h-16 text-xl' }[size]
  return (
    <div className={`${cls} rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center font-bold text-white flex-shrink-0`}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  )
}

// ─── Member Picker Modal ───────────────────────────────────────────────────────
function MemberPicker({ onSelect, onClose }: {
  onSelect: (m: Member) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Member[]>([])
  const [searching, setSearching] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (!query.trim()) { setResults([]); return }
    setSearching(true)
    timerRef.current = setTimeout(async () => {
      const { data } = await createClient()
        .from('members')
        .select('id, member_code, first_name, middle_name, last_name, nickname, gender')
        .or(`first_name.ilike.%${query.trim()}%,last_name.ilike.%${query.trim()}%,member_code.ilike.%${query.trim()}%,phone.ilike.%${query.trim()}%`)
        .limit(15)
      setResults((data ?? []) as Member[])
      setSearching(false)
    }, 300)
    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  }, [query])

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-16 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="text-base font-bold text-gray-900">เลือก HN เพื่อเปิด OPD</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 transition-colors">
            <XCircle size={18} />
          </button>
        </div>
        <div className="px-4 py-3 border-b">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="พิมพ์ชื่อ / HN / เบอร์โทร..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
        <div className="max-h-80 overflow-auto">
          {!query.trim() ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-300">
              <Search size={32} />
              <p className="text-sm">พิมพ์เพื่อค้นหา HN</p>
            </div>
          ) : searching ? (
            <div className="flex items-center justify-center py-8">
              <div className="w-5 h-5 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            </div>
          ) : results.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-400">ไม่พบ HN ที่ค้นหา</div>
          ) : (
            <div className="p-2 space-y-0.5">
              {results.map(m => (
                <button
                  key={m.id}
                  onClick={() => onSelect(m)}
                  className="w-full flex items-center gap-3 rounded-xl px-4 py-3 hover:bg-blue-50 transition-colors text-left"
                >
                  <AvatarCircle name={m.first_name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{fullName(m)}</p>
                    <p className="text-xs font-mono text-blue-500">{m.member_code}{m.nickname ? ` · (${m.nickname})` : ''}</p>
                  </div>
                  <span className="ml-auto text-gray-300 flex-shrink-0">›</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── OPD Detail Popup ──────────────────────────────────────────────────────────
const VOID_REASONS = ['ไม่สะดวกรอ', 'รอนานเกินไป', 'อื่นๆ'] as const

const PURPOSE_KEYS = ['purchase', 'joborder', 'consult', 'followup'] as const

function OpdDetailPopup({ visit, member, editorUsername, onClose, onVoided, onUpdated, onRefresh }: {
  visit: OpdVisit
  member: Member
  editorUsername: string
  onClose: () => void
  onVoided: () => void
  onUpdated: () => void
  onRefresh: () => void
}) {
  const [view, setView] = useState<'main' | 'history' | 'void'>('main')

  // Purpose + note state
  const [note, setNote] = useState(visit.chief_complaint ?? '')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [savedPurposes, setSavedPurposes] = useState<Set<string>>(new Set())

  // Reference lists
  const [confirmedTxs, setConfirmedTxs] = useState<ConfirmedTx[]>([])
  const [linkedTxIds, setLinkedTxIds] = useState<Set<string>>(new Set())
  const [jobOrders, setJobOrders] = useState<JobOrderRow[]>([])
  const [linkedJobIds, setLinkedJobIds] = useState<Set<string>>(new Set())
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [saving, setSaving] = useState(false)
  const [completing, setCompleting] = useState(false)
  const { handleDbError } = useAlert()

  // Void state
  const [voidReason, setVoidReason] = useState('ไม่สะดวกรอ')
  const [voidOther, setVoidOther] = useState('')
  const [voiding, setVoiding] = useState(false)

  // Load existing purposes on mount (for Complete gate + badge)
  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from('opd_visit_purposes').select('purpose').eq('opd_visit_id', visit.id),
      supabase.from('opd_visits').select('chief_complaint').eq('id', visit.id).single(),
    ]).then(([{ data: purposes }, { data: v }]) => {
      const set = new Set((purposes ?? []).map(r => r.purpose))
      setSavedPurposes(set)
      setSelected(new Set(set))
      if (v?.chief_complaint) setNote(v.chief_complaint)
    })
  }, [visit.id])

  // Load reference lists when opening History (7-day lookback)
  useEffect(() => {
    if (view !== 'history') return
    const supabase = createClient()
    setLoadingHistory(true)
    const cutoff = new Date(Date.now() - OPD_LOOKBACK_DAYS * 86400000).toISOString()
    Promise.all([
      supabase
        .from('transactions')
        .select('id, transaction_no, invoice_no, receipt_no, total, created_at, transaction_items(id, sku_name, display_name, qty, unit_price, subtotal)')
        .eq('member_id', member.id)
        .eq('status', 'confirmed')
        .not('receipt_no', 'is', null)
        .gte('created_at', cutoff)
        .order('created_at', { ascending: false }),
      supabase
        .from('opd_visit_transactions')
        .select('transaction_id')
        .eq('opd_visit_id', visit.id),
      supabase
        .from('job_orders')
        .select('id, job_order_no, status, created_at, job_order_items(qty_used, service_balance(skus(name, internal_id)))')
        .eq('member_id', member.id)
        .eq('status', 'finish')
        .gte('created_at', cutoff)
        .order('created_at', { ascending: false }),
      supabase
        .from('opd_visit_job_orders')
        .select('job_order_id')
        .eq('opd_visit_id', visit.id),
    ]).then(([{ data: txs }, { data: linkedTx }, { data: jobs }, { data: linkedJob }]) => {
      setConfirmedTxs((txs ?? []) as ConfirmedTx[])
      setLinkedTxIds(new Set((linkedTx ?? []).map(r => r.transaction_id)))
      setJobOrders((jobs ?? []) as unknown as JobOrderRow[])
      setLinkedJobIds(new Set((linkedJob ?? []).map(r => r.job_order_id)))
      setLoadingHistory(false)
    })
  }, [view, visit.id, member.id])

  const togglePurpose = (key: string) => setSelected(prev => {
    const n = new Set(prev)
    if (n.has(key)) n.delete(key); else n.add(key)
    return n
  })

  const toggleTx = async (txId: string) => {
    const supabase = createClient()
    if (linkedTxIds.has(txId)) {
      await supabase.from('opd_visit_transactions').delete()
        .eq('opd_visit_id', visit.id).eq('transaction_id', txId)
      setLinkedTxIds(prev => { const n = new Set(prev); n.delete(txId); return n })
    } else {
      await supabase.from('opd_visit_transactions').insert({ opd_visit_id: visit.id, transaction_id: txId })
      setLinkedTxIds(prev => new Set([...prev, txId]))
    }
  }

  const toggleJob = async (jobId: string) => {
    const supabase = createClient()
    if (linkedJobIds.has(jobId)) {
      await supabase.from('opd_visit_job_orders').delete()
        .eq('opd_visit_id', visit.id).eq('job_order_id', jobId)
      setLinkedJobIds(prev => { const n = new Set(prev); n.delete(jobId); return n })
    } else {
      await supabase.from('opd_visit_job_orders').insert({ opd_visit_id: visit.id, job_order_id: jobId })
      setLinkedJobIds(prev => new Set([...prev, jobId]))
    }
  }

  const saveHistory = async () => {
    if (saving) return
    setSaving(true)
    try {
      const supabase = createClient()

      // Sync opd_visit_purposes: insert added, delete removed
      const added = [...selected].filter(p => !savedPurposes.has(p))
      const removed = [...savedPurposes].filter(p => !selected.has(p))
      if (added.length > 0) {
        await supabase.from('opd_visit_purposes').insert(added.map(p => ({ opd_visit_id: visit.id, purpose: p })))
      }
      if (removed.length > 0) {
        await supabase.from('opd_visit_purposes').delete().eq('opd_visit_id', visit.id).in('purpose', removed)
      }

      // Keep legacy single visit_purpose = first selected (badge/report backward-compat)
      const firstPurpose = PURPOSE_KEYS.find(k => selected.has(k)) ?? null
      await supabase.from('opd_visits')
        .update({ visit_purpose: firstPurpose, chief_complaint: note.trim() || null })
        .eq('id', visit.id)

      setSavedPurposes(new Set(selected))
      onRefresh()
      setView('main')
    } catch (err) {
      handleDbError(err, 'บันทึกประวัติ OPD')
    } finally {
      setSaving(false)
    }
  }

  const completeVisit = async () => {
    if (completing) return
    setCompleting(true)
    try {
      await createClient().from('opd_visits')
        .update({ status: 'completed', completed_at: new Date().toISOString(), completed_by_username: editorUsername || null })
        .eq('id', visit.id)
      onUpdated()
    } catch (err) {
      handleDbError(err, 'ปิด Visit')
    } finally {
      setCompleting(false)
    }
  }

  const confirmVoid = async () => {
    if (voiding) return
    setVoiding(true)
    try {
      const reason = voidReason === 'อื่นๆ' ? (voidOther.trim() || 'อื่นๆ') : voidReason
      await createClient().from('opd_visits')
        .update({ status: 'void', void_reason: reason, cancelled_at: new Date().toISOString() })
        .eq('id', visit.id)
      onVoided()
    } catch (err) {
      handleDbError(err, 'Void Visit')
    } finally {
      setVoiding(false)
    }
  }

  // ── Void view ────────────────────────────────────────────────────────────────
  if (view === 'void') {
    return (
      <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <button onClick={() => setView('main')} className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-gray-900 transition-colors">
              <ChevronLeft size={16} />
              Void Visit
            </button>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 transition-colors">
              <X size={16} />
            </button>
          </div>
          <div className="p-5 space-y-3">
            <p className="text-sm font-semibold text-gray-700">เหตุผล:</p>
            {VOID_REASONS.map(r => (
              <label key={r} className="flex items-center gap-3 cursor-pointer">
                <input type="radio" name="voidReason" value={r}
                  checked={voidReason === r} onChange={() => setVoidReason(r)}
                  className="accent-red-500" />
                <span className="text-sm text-gray-800">{r}</span>
              </label>
            ))}
            {voidReason === 'อื่นๆ' && (
              <input
                autoFocus
                type="text"
                value={voidOther}
                onChange={e => setVoidOther(e.target.value)}
                placeholder="ระบุเหตุผล..."
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
            )}
          </div>
          <div className="px-5 pb-5">
            <button
              onClick={confirmVoid}
              disabled={voiding || (voidReason === 'อื่นๆ' && !voidOther.trim())}
              className="w-full rounded-2xl bg-red-600 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              {voiding ? 'กำลัง Void...' : 'ยืนยัน Void'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── History view ─────────────────────────────────────────────────────────────
  if (view === 'history') {
    return (
      <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
            <button onClick={() => setView('main')} className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-gray-900 transition-colors">
              <ChevronLeft size={16} />
              History
            </button>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 transition-colors">
              <X size={16} />
            </button>
          </div>
          <div className="flex-1 overflow-auto p-5 space-y-5">
            {/* Noted */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-gray-700">Noted การมาแต่ละครั้ง <span className="text-xs font-normal text-gray-400">(ไม่บังคับ)</span></label>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2}
                placeholder="เช่น มาปรึกษาเรื่องฝ้า, นัด follow up หลังทำ..."
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 resize-none" />
            </div>

            <p className="text-sm font-semibold text-gray-700">ลูกค้ามาทำอะไร? <span className="text-xs font-normal text-gray-400">(เลือกได้หลายอย่าง)</span></p>

            {/* ซื้อ — Receipt (7 days) */}
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={selected.has('purchase')} onChange={() => togglePurpose('purchase')} className="accent-blue-500 w-4 h-4" />
                <span className="text-sm text-gray-800">ซื้อ (อ้างอิง Receipt — {OPD_LOOKBACK_DAYS} วันล่าสุด)</span>
              </label>
              {selected.has('purchase') && (
                <div className="ml-7 space-y-3">
                  {loadingHistory ? (
                    <div className="flex justify-center py-3"><div className="w-4 h-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" /></div>
                  ) : confirmedTxs.length === 0 ? (
                    <p className="text-xs text-gray-400 py-2">ไม่พบ Receipt ใน {OPD_LOOKBACK_DAYS} วันล่าสุด</p>
                  ) : (
                    confirmedTxs.map(tx => {
                      const linked = linkedTxIds.has(tx.id)
                      return (
                        <div key={tx.id} className={`rounded-xl border overflow-hidden transition-colors ${linked ? 'border-blue-400' : 'border-gray-200'}`}>
                          <button onClick={() => toggleTx(tx.id)}
                            className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${linked ? 'bg-blue-50 hover:bg-blue-100' : 'bg-gray-50 hover:bg-gray-100'}`}>
                            <div className="flex items-center gap-3">
                              {linked ? <CheckCircle2 size={15} className="text-blue-500 flex-shrink-0" /> : <div className="w-[15px] h-[15px] rounded-full border-2 border-gray-300 flex-shrink-0" />}
                              <span className="text-sm font-bold text-gray-900">{tx.receipt_no}</span>
                              <span className="text-xs text-gray-400">{fmtDate(tx.created_at)}</span>
                            </div>
                            <span className="text-sm font-semibold text-gray-700">{tx.total != null ? `฿${tx.total.toLocaleString()}` : '—'}</span>
                          </button>
                          {tx.transaction_items.length > 0 && (
                            <table className="w-full text-xs border-t border-gray-100">
                              <thead><tr className="bg-white text-gray-400 font-medium">
                                <th className="text-left px-4 py-1.5">รายการ</th>
                                <th className="text-right px-3 py-1.5 w-12">จำนวน</th>
                                <th className="text-right px-3 py-1.5 w-20">ราคา/หน่วย</th>
                                <th className="text-right px-4 py-1.5 w-20">รวม</th>
                              </tr></thead>
                              <tbody className="divide-y divide-gray-50">
                                {tx.transaction_items.map(item => (
                                  <tr key={item.id} className="text-gray-700">
                                    <td className="px-4 py-1.5">{item.display_name ?? item.sku_name}</td>
                                    <td className="text-right px-3 py-1.5 tabular-nums">{item.qty}</td>
                                    <td className="text-right px-3 py-1.5 tabular-nums">฿{item.unit_price.toLocaleString()}</td>
                                    <td className="text-right px-4 py-1.5 tabular-nums font-medium">฿{item.subtotal.toLocaleString()}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              )}
            </div>

            {/* ทำ — Job Order (7 days) */}
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={selected.has('joborder')} onChange={() => togglePurpose('joborder')} className="accent-amber-500 w-4 h-4" />
                <span className="text-sm text-gray-800">ทำ (อ้างอิง Job Order — {OPD_LOOKBACK_DAYS} วันล่าสุด)</span>
              </label>
              {selected.has('joborder') && (
                <div className="ml-7 space-y-3">
                  {loadingHistory ? (
                    <div className="flex justify-center py-3"><div className="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" /></div>
                  ) : jobOrders.length === 0 ? (
                    <p className="text-xs text-gray-400 py-2">ไม่พบ Job Order ใน {OPD_LOOKBACK_DAYS} วันล่าสุด</p>
                  ) : (
                    jobOrders.map(jo => {
                      const linked = linkedJobIds.has(jo.id)
                      return (
                        <div key={jo.id} className={`rounded-xl border overflow-hidden transition-colors ${linked ? 'border-amber-400' : 'border-gray-200'}`}>
                          <button onClick={() => toggleJob(jo.id)}
                            className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${linked ? 'bg-amber-50 hover:bg-amber-100' : 'bg-gray-50 hover:bg-gray-100'}`}>
                            <div className="flex items-center gap-3">
                              {linked ? <CheckCircle2 size={15} className="text-amber-500 flex-shrink-0" /> : <div className="w-[15px] h-[15px] rounded-full border-2 border-gray-300 flex-shrink-0" />}
                              <span className="text-sm font-bold text-gray-900">{jo.job_order_no}</span>
                              <span className="text-xs text-gray-400">{fmtDate(jo.created_at)}</span>
                            </div>
                            <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{jo.status}</span>
                          </button>
                          {jo.job_order_items.length > 0 && (
                            <table className="w-full text-xs border-t border-gray-100">
                              <thead><tr className="bg-white text-gray-400 font-medium">
                                <th className="text-left px-4 py-1.5">บริการ</th>
                                <th className="text-right px-4 py-1.5 w-20">จำนวน</th>
                              </tr></thead>
                              <tbody className="divide-y divide-gray-50">
                                {jo.job_order_items.map((it, i) => (
                                  <tr key={i} className="text-gray-700">
                                    <td className="px-4 py-1.5">{it.service_balance?.skus?.name ?? '—'}</td>
                                    <td className="text-right px-4 py-1.5 tabular-nums font-medium">{it.qty_used}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              )}
            </div>

            {/* ปรึกษา */}
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={selected.has('consult')} onChange={() => togglePurpose('consult')} className="accent-purple-500 w-4 h-4" />
              <span className="text-sm text-gray-800">ปรึกษา</span>
            </label>

            {/* Follow up */}
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={selected.has('followup')} onChange={() => togglePurpose('followup')} className="accent-green-500 w-4 h-4" />
              <span className="text-sm text-gray-800">Follow up</span>
            </label>
          </div>
          <div className="px-5 pb-5 pt-3 border-t flex-shrink-0">
            <button
              onClick={saveHistory}
              disabled={saving}
              className="w-full rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── Main view ────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4">
      {(saving || completing) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="rounded-xl bg-white px-6 py-4 text-sm font-semibold text-gray-700 shadow-lg">กำลังบันทึก...</div>
        </div>
      )}
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between p-5 pb-3">
          <div className="flex items-center gap-3">
            <AvatarCircle name={member.first_name} size="md" />
            <div>
              <p className="text-base font-bold text-gray-900">{fullName(member)}</p>
              {member.nickname && <p className="text-sm text-gray-400">({member.nickname})</p>}
              <p className="text-xs font-mono text-blue-500 mt-0.5">HN: {member.member_code}</p>
              <p className="text-[11px] font-mono text-indigo-400">{visit.opd_id}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 transition-colors flex-shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="px-5 pb-3">
          <p className="text-xs text-gray-400">เปิดเมื่อ {fmtDate(visit.created_at)} · {fmtTime(visit.created_at)}</p>
        </div>

        <div className="border-t mx-5" />

        <div className="p-5 space-y-2.5">
          <button
            onClick={() => setView('history')}
            className="w-full flex items-center justify-between rounded-2xl bg-gray-50 border border-gray-100 px-5 py-3.5 hover:bg-blue-50 hover:border-blue-100 transition-colors"
          >
            <div className="flex items-center gap-3 flex-wrap">
              <ClipboardPlus size={18} className="text-blue-500" />
              <span className="text-sm font-semibold text-gray-700">History</span>
              {[...savedPurposes].map(p => (
                <span key={p} className="text-[10px] font-semibold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded-full">
                  {PURPOSE_LABELS[p] ?? p}
                </span>
              ))}
            </div>
            <ChevronRight size={16} className="text-gray-400" />
          </button>

          <button
            onClick={completeVisit}
            disabled={savedPurposes.size === 0 || completing}
            title={savedPurposes.size === 0 ? 'ต้องเลือกเหตุผลการมา (History) ก่อน Complete' : ''}
            className="w-full flex items-center justify-between rounded-2xl bg-emerald-50 border border-emerald-100 px-5 py-3.5 hover:bg-emerald-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 size={18} className="text-emerald-500" />
              <span className="text-sm font-semibold text-emerald-700">{completing ? 'กำลังปิด...' : 'Complete Visit'}</span>
            </div>
            {savedPurposes.size === 0 && <span className="text-[10px] text-gray-400">เลือกเหตุผลก่อน</span>}
          </button>

          <button
            onClick={() => setView('void')}
            className="w-full flex items-center justify-between rounded-2xl bg-red-50 border border-red-100 px-5 py-3.5 hover:bg-red-100 transition-colors"
          >
            <div className="flex items-center gap-3">
              <XCircle size={18} className="text-red-500" />
              <span className="text-sm font-semibold text-red-600">Void Visit</span>
            </div>
            <ChevronRight size={16} className="text-red-400" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── OPD Card ──────────────────────────────────────────────────────────────────
function OpdCard({ row, onClick }: { row: TodayOpd; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-2.5 rounded-2xl bg-white p-5 shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 cursor-pointer text-center"
    >
      <AvatarCircle name={row.members?.first_name ?? '?'} size="lg" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900 leading-tight truncate max-w-[120px]">
          {row.members ? fullName(row.members) : row.member_code}
        </p>
        {row.members?.nickname && (
          <p className="text-xs text-gray-400">({row.members.nickname})</p>
        )}
        <p className="text-[11px] font-mono text-blue-500 mt-0.5">{row.member_code}</p>
      </div>
      {purposeBadge(row.visit_purpose)}
      <p className="text-[10px] text-gray-400 mt-auto">{fmtTime(row.created_at)}</p>
    </button>
  )
}

// ─── Page ──────────────────────────────────────────────────────────────────────
function OpdPageInner() {
  const { selectedBranchId } = useBranch()
  const searchParams = useSearchParams()
  const [todayList, setTodayList] = useState<TodayOpd[]>([])
  const [pendingList, setPendingList] = useState<TodayOpd[]>([])
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [creating, setCreating] = useState(false)
  const [selectedVisit, setSelectedVisit] = useState<OpdVisit | null>(null)
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [currentUser, setCurrentUser] = useState<{ id: string; username: string } | null>(null)
  const autoMemberIdRef = useRef(searchParams.get('member_id'))

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: u } = await supabase.from('users').select('username').eq('id', data.user.id).single()
      setCurrentUser({ id: data.user.id, username: u?.username ?? '' })
    })
  }, [])

  const fetchAll = useCallback(async () => {
    setLoading(true)
    const supabase = createClient()
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    let todayQ = supabase
      .from('opd_visits')
      .select('id, opd_id, member_id, member_code, status, chief_complaint, created_at, visit_purpose, members(first_name, middle_name, last_name, nickname)')
      .eq('status', 'active')
      .gte('created_at', startOfDay.toISOString())
      .order('created_at', { ascending: false })

    let pendingQ = supabase
      .from('opd_visits')
      .select('id, opd_id, member_id, member_code, status, chief_complaint, created_at, visit_purpose, members(first_name, middle_name, last_name, nickname)')
      .eq('status', 'active')
      .lt('created_at', startOfDay.toISOString())
      .order('created_at', { ascending: false })
      .limit(20)

    if (selectedBranchId) {
      todayQ = todayQ.eq('branch_id', selectedBranchId)
      pendingQ = pendingQ.eq('branch_id', selectedBranchId)
    }

    const [{ data: today }, { data: pending }] = await Promise.all([todayQ, pendingQ])

    setTodayList((today ?? []) as unknown as TodayOpd[])
    setPendingList((pending ?? []) as unknown as TodayOpd[])
    setLoading(false)
  }, [selectedBranchId])

  useEffect(() => { fetchAll() }, [fetchAll])

  useEffect(() => {
    const id = autoMemberIdRef.current
    autoMemberIdRef.current = null  // prevent double-fire (React StrictMode)
    if (!id) return
    const supabase = createClient()
    supabase
      .from('members')
      .select('id, member_code, first_name, middle_name, last_name, nickname, gender')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) handleSelectMember(data as Member)
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSelectMember = async (member: Member) => {
    setShowPicker(false)
    setCreating(true)
    const supabase = createClient()
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    try {
      const { data: existing } = await supabase
        .from('opd_visits')
        .select('*')
        .eq('member_id', member.id)
        .eq('status', 'active')
        .gte('created_at', startOfDay.toISOString())
        .order('created_at', { ascending: false })
        .limit(1)

      if (existing && existing.length > 0) {
        setCreating(false)
        setSelectedVisit(existing[0] as OpdVisit)
        setSelectedMember(member)
        return
      }

      let createdBy = currentUser?.id ?? null
      let createdByUsername = currentUser?.username ?? null
      if (!createdBy) {
        const { data: authData } = await supabase.auth.getUser()
        if (authData.user) {
          const { data: u } = await supabase.from('users').select('username').eq('id', authData.user.id).single()
          createdBy = authData.user.id
          createdByUsername = u?.username ?? null
          setCurrentUser({ id: authData.user.id, username: u?.username ?? '' })
        }
      }

      let data = null
      let error = null
      for (let attempt = 0; attempt < 5; attempt++) {
        const opdId = await generateOpdId(supabase, member.member_code)
        const result = await supabase
          .from('opd_visits')
          .insert({
            opd_id: opdId,
            member_id: member.id,
            member_code: member.member_code,
            branch_id: selectedBranchId || null,
            status: 'active',
            created_by: createdBy,
            created_by_username: createdByUsername,
          })
          .select()
          .single()
        data = result.data
        error = result.error
        if (!error || (error as { code?: string }).code !== '23505') break
      }

      setCreating(false)

      if (error) {
        console.error('[OPD create error]', error)
        alert(`สร้าง OPD ไม่สำเร็จ: ${(error as { message?: string }).message}`)
        return
      }

      if (data) {
        fetchAll()
        setSelectedVisit(data as OpdVisit)
        setSelectedMember(member)
      }
    } catch (err) {
      console.error('[OPD handleSelectMember]', err)
      setCreating(false)
    }
  }

  const openPopup = (row: TodayOpd) => {
    setSelectedVisit(row as unknown as OpdVisit)
    setSelectedMember({
      id: row.member_id,
      member_code: row.member_code,
      first_name: row.members?.first_name ?? '',
      middle_name: row.members?.middle_name ?? null,
      last_name: row.members?.last_name ?? '',
      nickname: row.members?.nickname ?? null,
      gender: null,
    })
  }

  const closePopup = () => {
    setSelectedVisit(null)
    setSelectedMember(null)
  }

  const handleUpdated = () => {
    fetchAll()
    closePopup()
  }

  return (
    <>
      {showPicker && (
        <MemberPicker onSelect={handleSelectMember} onClose={() => setShowPicker(false)} />
      )}
      {selectedVisit && selectedMember && (
        <OpdDetailPopup
          visit={selectedVisit}
          member={selectedMember}
          editorUsername={currentUser?.username ?? ''}
          onClose={closePopup}
          onVoided={() => { closePopup(); fetchAll() }}
          onUpdated={handleUpdated}
          onRefresh={fetchAll}
        />
      )}
      {creating && (
        <div className="fixed inset-0 z-40 bg-white/60 flex items-center justify-center">
          <div className="w-6 h-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        </div>
      )}

      <div className="flex flex-col h-full overflow-hidden">
        <div className="border-b bg-white px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ClipboardPlus size={20} className="text-blue-500" />
            <h1 className="text-xl font-bold text-gray-900">OPD</h1>
            {todayList.length > 0 && (
              <span className="rounded-full bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-0.5">
                {todayList.length}
              </span>
            )}
          </div>
          <button
            onClick={() => setShowPicker(true)}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            เปิด OPD ใหม่
          </button>
        </div>

        <div className="flex-1 overflow-auto px-6 py-5 space-y-8">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <div className="w-5 h-5 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-sm font-bold text-gray-800 mb-3">ลูกค้าที่เปิด OPD</h2>
                {todayList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-14 text-gray-400">
                    <ClipboardPlus size={40} className="text-gray-200" />
                    <p className="text-sm">ยังไม่มี OPD วันนี้</p>
                    <button
                      onClick={() => setShowPicker(true)}
                      className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                    >
                      <Plus size={15} />
                      เปิด OPD ใหม่
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {todayList.map(row => (
                      <OpdCard key={row.id} row={row} onClick={() => openPopup(row)} />
                    ))}
                  </div>
                )}
              </div>

              {pendingList.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-gray-500 mb-3 flex items-center gap-2">
                    <Clock size={14} className="text-amber-400" />
                    OPD ที่เปิดค้างไว้
                    <span className="rounded-full bg-amber-100 text-amber-600 text-xs font-semibold px-2 py-0.5">
                      {pendingList.length}
                    </span>
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {pendingList.map(row => (
                      <OpdCard key={row.id} row={row} onClick={() => openPopup(row)} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}

export default function OpdPage() {
  return (
    <Suspense fallback={
      <div className="flex h-full items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
    }>
      <OpdPageInner />
    </Suspense>
  )
}
