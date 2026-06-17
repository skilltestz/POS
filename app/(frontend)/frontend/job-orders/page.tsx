'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { Search, X, Plus, Minus, UserCheck, Users, ClipboardList, Clock, XCircle, ChevronRight, AlertTriangle } from 'lucide-react'
import CommissionModal, { type CommissionEntry } from './CommissionModal'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'

// ─── Types ────────────────────────────────────────────────────────────────────

type Member = {
  id: string; first_name: string; last_name: string
  nickname: string | null; member_code: string; phone: string | null
}

type ServiceRow = {
  id: string; sku_id: string; bundle_id: string | null
  sku_name: string; unit: string | null; sku_service_id: string | null
  qty_total: number; qty_used: number; qty_locked: number
  unit_value: number; bundle_name: string | null
  transaction_id: string | null; receipt_no: string | null
}

type ClinicStaff = { id: string; name: string; role: string }

// Slim: used in list (no service_balance — avoids heavy join on list query)
type JobOrderItem = {
  id: string
  qty_used: number
}

// Full: used in detail popup and CommissionModal
type JobOrderItemFull = {
  id: string
  qty_used: number
  service_balance: {
    sku_id: string; unit_value: number; bundle_id: string | null
    skus: { name: string; display_name: string | null; unit: string | null } | null
  } | null
}

type JobOrderBase = {
  id: string; job_order_no: string; status: string
  created_at: string; confirmed_at: string | null
  doctor_id: string | null; member_id: string; notes: string | null
  members: { first_name: string; last_name: string; nickname: string | null; member_code: string } | null
  branches: { name: string; code: string } | null
  job_order_therapists: { therapist_id: string }[]
  job_order_doctors: { staff_id: string }[]
}

type JobOrder = JobOrderBase & { job_order_items: JobOrderItem[] }
type JobOrderFull = JobOrderBase & { job_order_items: JobOrderItemFull[] }

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number) { return n.toLocaleString('th-TH', { minimumFractionDigits: 0 }) }

function fmtDate(s: string) {
  return new Date(s).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short',
    year: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

function isExpired(createdAt: string) {
  return Date.now() - new Date(createdAt).getTime() > 24 * 60 * 60 * 1000
}

function timeAgo(createdAt: string) {
  const diff = Date.now() - new Date(createdAt).getTime()
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  if (h >= 24) return `${Math.floor(h / 24)}ว ${h % 24}ชม.`
  return `${h}ชม. ${m}น.`
}

// ─── Service list grouped by receipt → bundle ────────────────────────────────

function ServiceGroup({ rows, selected, onToggle, onQtyChange }: {
  rows: ServiceRow[]
  selected: Record<string, number>
  onToggle: (id: string, maxQty: number) => void
  onQtyChange: (id: string, qty: number) => void
}) {
  // Group by receipt_no first
  const receiptGroups: Record<string, ServiceRow[]> = {}
  for (const r of rows) {
    const key = r.receipt_no ?? 'ไม่ระบุ Receipt'
    receiptGroups[key] = [...(receiptGroups[key] ?? []), r]
  }

  const renderRow = (r: ServiceRow) => {
    const avail = r.qty_total - r.qty_used - r.qty_locked
    const isSel = !!selected[r.id]
    const qty = selected[r.id] ?? 1
    return (
      <div key={r.id} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${isSel ? 'border-indigo-300 bg-indigo-50' : avail === 0 ? 'border-gray-100 bg-gray-50 opacity-50' : 'border-gray-100 bg-white hover:border-gray-200'}`}>
        <button
          onClick={() => onToggle(r.id, avail)}
          disabled={avail === 0 && !isSel}
          className={`w-5 h-5 rounded border-2 flex-shrink-0 flex items-center justify-center transition-colors ${isSel ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-300'}`}
        >
          {isSel && <span className="text-xs font-bold leading-none">✓</span>}
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800 leading-snug">
            {r.sku_service_id && (
              <span className="font-mono text-indigo-600 mr-1">[{r.sku_service_id}]</span>
            )}
            {r.sku_name}
          </p>
          <p className="text-xs text-gray-400">
            คงเหลือ <span className="font-semibold text-gray-700">{avail} {r.unit ?? 'ครั้ง'}</span>
            {' '}• ฿{fmt(r.unit_value)}/{r.unit ?? 'ครั้ง'}
          </p>
        </div>
        {isSel && (
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => onQtyChange(r.id, Math.max(1, qty - 1))}
              className="w-6 h-6 rounded bg-red-100 hover:bg-red-200 text-red-600 flex items-center justify-center transition-colors"
            >
              <Minus size={12} />
            </button>
            <input
              type="number"
              value={qty}
              min={1}
              max={avail}
              className="w-16 py-1 text-center text-sm font-bold text-gray-900 border border-gray-200 rounded bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              onChange={e => {
                const v = parseInt(e.target.value)
                if (!isNaN(v) && v >= 1 && v <= avail) onQtyChange(r.id, v)
              }}
              onFocus={e => e.currentTarget.select()}
              onDoubleClick={e => (e.target as HTMLInputElement).select()}
              onClick={e => (e.target as HTMLInputElement).select()}
            />
            <button
              onClick={() => onQtyChange(r.id, Math.min(avail, qty + 1))}
              className="w-6 h-6 rounded bg-red-100 hover:bg-red-200 text-red-600 flex items-center justify-center transition-colors"
            >
              <Plus size={12} />
            </button>
          </div>
        )}
      </div>
    )
  }

  const renderBundleGroups = (groupRows: ServiceRow[]) => {
    const bundles: Record<string, ServiceRow[]> = {}
    const singles: ServiceRow[] = []
    for (const r of groupRows) {
      if (r.bundle_id) {
        bundles[r.bundle_id] = [...(bundles[r.bundle_id] ?? []), r]
      } else {
        singles.push(r)
      }
    }
    return (
      <div className="space-y-1.5">
        {Object.entries(bundles).map(([, bRows]) => (
          <div key={bRows[0].bundle_id} className="border border-amber-100 rounded-xl overflow-hidden">
            <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-100">
              <p className="text-xs font-bold text-amber-700">📦 {bRows[0].bundle_name ?? 'Bundle'}</p>
            </div>
            <div className="p-1.5 space-y-1">{bRows.map(renderRow)}</div>
          </div>
        ))}
        {singles.length > 0 && <div className="space-y-1">{singles.map(renderRow)}</div>}
      </div>
    )
  }

  // Hide receipt groups where every item has qty remaining = 0
  const visibleReceipts = Object.entries(receiptGroups).filter(([, rows]) =>
    rows.some(r => r.qty_total - r.qty_used - r.qty_locked > 0)
  )

  return (
    <div className="space-y-4">
      {visibleReceipts.map(([receiptKey, groupRows]) => (
        <div key={receiptKey}>
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              🧾 {receiptKey}
            </span>
            <span className="text-xs text-gray-400">{groupRows.length} รายการ</span>
          </div>
          {renderBundleGroups(groupRows)}
        </div>
      ))}
    </div>
  )
}

// ─── JO card in pending list ──────────────────────────────────────────────────

function JOCard({ jo, staffMap, expired, loading, onClick }: {
  jo: JobOrder; staffMap: Record<string, string>; expired?: boolean; loading?: boolean; onClick: () => void
}) {
  const m = jo.members
  const memberName = m ? `${m.first_name} ${m.last_name}${m.nickname ? ` (${m.nickname})` : ''}` : '—'
  const therapistNames = jo.job_order_therapists.map(t => staffMap[t.therapist_id] ?? '').filter(Boolean)
  const doctorName = jo.doctor_id ? (staffMap[jo.doctor_id] ?? '') : null

  return (
    <button onClick={onClick} disabled={loading} className={`relative w-full text-left bg-white rounded-2xl border p-4 hover:shadow-sm transition-shadow flex items-center gap-3 ${expired ? 'opacity-60 border-gray-100' : 'border-gray-200'} ${loading ? 'cursor-wait' : ''}`}>
      {loading && (
        <div className="absolute inset-0 rounded-2xl bg-white/70 flex items-center justify-center z-10">
          <svg className="animate-spin w-4 h-4 text-violet-600" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="font-mono text-xs font-bold text-violet-600">{jo.job_order_no}</span>
          {expired && <span className="text-xs bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded-full font-medium">เกิน 24ชม.</span>}
          <span className="text-xs text-gray-400 ml-auto">{timeAgo(jo.created_at)}</span>
        </div>
        <p className="text-sm font-semibold text-gray-900 truncate">{memberName}</p>
        <p className="text-xs text-gray-400">HN: {m?.member_code} • {jo.job_order_items.length} บริการ</p>
        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
          {doctorName && (
            <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full flex items-center gap-1">
              <UserCheck size={9} />{doctorName}
            </span>
          )}
          {therapistNames.slice(0, 2).map(n => (
            <span key={n} className="text-xs bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full">{n}</span>
          ))}
          {therapistNames.length > 2 && <span className="text-xs text-gray-400">+{therapistNames.length - 2}</span>}
        </div>
      </div>
      <ChevronRight size={16} className="text-gray-300 flex-shrink-0" />
    </button>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

function JobOrdersPageInner() {
  const { selectedBranchId, selectedBranch } = useBranch()
  const [mainTab, setMainTab] = useState<'new' | 'pending'>('new')

  // Create flow
  const [memberQuery, setMemberQuery] = useState('')
  const [memberResults, setMemberResults] = useState<Member[]>([])
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [serviceRows, setServiceRows] = useState<ServiceRow[]>([])
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({})
  const [doctors, setDoctors] = useState<ClinicStaff[]>([])
  const [therapists, setTherapists] = useState<ClinicStaff[]>([])
  const [selectedDoctors, setSelectedDoctors] = useState<string[]>([])
  const [selectedTherapists, setSelectedTherapists] = useState<string[]>([])
  const [staffTab, setStaffTab] = useState<'doctor' | 'therapist'>('doctor')
  const [notes, setNotes] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const { handleDbError } = useAlert()

  // Pending list
  const [pendingJOs, setPendingJOs] = useState<JobOrder[]>([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [showExpired, setShowExpired] = useState(false)
  const [staffMap, setStaffMap] = useState<Record<string, string>>({})

  // Detail popup
  const [detailJO, setDetailJO] = useState<JobOrderFull | null>(null)
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null)
  const [confirmMode, setConfirmMode] = useState<'idle' | 'cancel'>('idle')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [acting, setActing] = useState(false)

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchParams = useSearchParams()
  const autoMemberIdRef = useRef(searchParams.get('member_id'))
  const supabase = createClient()

  // Load clinic staff
  useEffect(() => {
    supabase.from('clinic_staff').select('id, name, role').eq('is_active', true).order('name')
      .then(({ data }) => {
        if (!data) return
        setDoctors(data.filter(s => s.role === 'doctor'))
        setTherapists(data.filter(s => s.role === 'therapist'))
        const map: Record<string, string> = {}
        data.forEach(s => { map[s.id] = s.name })
        setStaffMap(map)
      })
  }, []) // eslint-disable-line

  // Auto-load member from URL param (once)
  useEffect(() => {
    const id = autoMemberIdRef.current
    if (!id) return
    supabase
      .from('members')
      .select('id,first_name,last_name,nickname,member_code,phone')
      .eq('id', id)
      .single()
      .then(({ data }) => { if (data) pickMember(data as Member) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Member search with debounce
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (!memberQuery.trim()) { setMemberResults([]); return }
    searchTimer.current = setTimeout(async () => {
      const q = memberQuery.trim()
      const { data } = await supabase
        .from('members')
        .select('id,first_name,last_name,nickname,member_code,phone')
        .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,member_code.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(10)
      setMemberResults(data ?? [])
    }, 300)
  }, [memberQuery]) // eslint-disable-line

  const loadServiceBalance = async (memberId: string) => {
    const { data: rows } = await supabase
      .from('service_balance')
      .select('id,sku_id,bundle_id,qty_total,qty_used,qty_locked,unit_value,transaction_id,skus(name,display_name,unit,service_id),transactions(receipt_no)')
      .eq('member_id', memberId)
      .eq('is_voided', false)
      .eq('converted_to_wallet', false)
      .order('created_at', { ascending: false })

    if (!rows) return

    const bundleIds = [...new Set(rows.filter(r => r.bundle_id).map(r => r.bundle_id as string))]
    const bundleMap: Record<string, string> = {}
    if (bundleIds.length > 0) {
      const { data: bundles } = await supabase.from('bundles').select('id,name').in('id', bundleIds)
      bundles?.forEach(b => { bundleMap[b.id] = b.name })
    }

    setServiceRows(rows.map(r => {
      const sku = r.skus as { name: string; display_name: string | null; unit: string | null; service_id: string | null } | null
      const tx = r.transactions as { receipt_no: string | null } | null
      return {
        id: r.id, sku_id: r.sku_id, bundle_id: r.bundle_id,
        sku_name: sku?.display_name ?? sku?.name ?? r.sku_id,
        unit: sku?.unit ?? null,
        sku_service_id: sku?.service_id ?? null,
        qty_total: r.qty_total, qty_used: r.qty_used, qty_locked: r.qty_locked,
        unit_value: r.unit_value,
        bundle_name: r.bundle_id ? (bundleMap[r.bundle_id] ?? null) : null,
        transaction_id: r.transaction_id ?? null,
        receipt_no: tx?.receipt_no ?? null,
      }
    }))
  }

  const pickMember = (m: Member) => {
    setSelectedMember(m)
    setMemberQuery('')
    setMemberResults([])
    setSelectedItems({})
    loadServiceBalance(m.id)
  }

  const openDetail = (joId: string) => {
    // Guard: don't re-fetch if already loading this ID or if it's already open
    if (detailLoadingId === joId) return
    setDetailLoadingId(joId)
    setDetailJO(null)
    setConfirmMode('idle')
    fetch(`/api/job-orders/${joId}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      .then(({ order }) => {
        // Only set if user hasn't navigated away (detailLoadingId still matches)
        setDetailLoadingId(prev => {
          if (prev === joId) setDetailJO(order as JobOrderFull)
          return prev === joId ? null : prev
        })
      })
      .catch(() => setDetailLoadingId(null))
  }

  const clearMember = () => {
    setSelectedMember(null)
    setServiceRows([])
    setSelectedItems({})
  }

  // Live-refresh remaining courses: if a course is converted/voided elsewhere while this
  // page is open, the service_balance row changes and we reload so it disappears at once.
  useEffect(() => {
    if (!selectedMember) return
    const channel = supabase
      .channel(`jo-sb-${selectedMember.id}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'service_balance', filter: `member_id=eq.${selectedMember.id}` },
        () => loadServiceBalance(selectedMember.id))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [selectedMember]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleItem = (id: string, maxQty: number) => {
    if (maxQty === 0) return
    setSelectedItems(prev => {
      if (prev[id]) { const next = { ...prev }; delete next[id]; return next }
      return { ...prev, [id]: 1 }
    })
  }

  const toggleDoctor = (id: string) => {
    setSelectedDoctors(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const toggleTherapist = (id: string) => {
    setSelectedTherapists(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const handleCreate = async () => {
    if (creating) return
    if (!selectedMember || !selectedBranchId || Object.keys(selectedItems).length === 0) return
    if (selectedDoctors.length === 0 && selectedTherapists.length === 0) {
      setCreateError('ต้องเลือกแพทย์ หรือผู้ช่วยแพทย์ อย่างน้อย 1 คน')
      return
    }
    setCreating(true)
    setCreateError('')
    try {
      const items = Object.entries(selectedItems).map(([service_balance_id, qty]) => ({ service_balance_id, qty }))
      const res = await fetch('/api/job-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ member_id: selectedMember.id, branch_id: selectedBranchId, doctor_ids: selectedDoctors, therapist_ids: selectedTherapists, items, notes: notes.trim() || null }),
      })
      const data = await res.json()
      if (!res.ok) { setCreateError(data.error ?? 'เกิดข้อผิดพลาด'); return }
      clearMember()
      setSelectedDoctors([])
      setSelectedTherapists([])
      setNotes('')
      setMainTab('pending')
      loadPending()
    } catch (err) {
      handleDbError(err, 'สร้าง Job Order')
    } finally {
      setCreating(false)
    }
  }

  const loadPending = async () => {
    setLoadingPending(true)
    const params = new URLSearchParams({ status: 'pending' })
    if (selectedBranchId) params.set('branch_id', selectedBranchId)
    const res = await fetch(`/api/job-orders?${params}`)
    const data = await res.json()
    setPendingJOs(data.orders ?? [])
    setLoadingPending(false)
  }

  useEffect(() => {
    if (mainTab === 'pending') loadPending()
  }, [mainTab, selectedBranchId]) // eslint-disable-line

  const activePending = pendingJOs.filter(jo => !isExpired(jo.created_at))
  const expiredPending = pendingJOs.filter(jo => isExpired(jo.created_at))

  const handleConfirm = async (commissions: CommissionEntry[]) => {
    if (acting) return
    if (!detailJO) return
    setActing(true)
    try {
      const res = await fetch(`/api/job-orders/${detailJO.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', commissions }),
      })
      if (res.ok) {
        setDetailJO(null)
        setDetailLoadingId(null)
        setConfirmMode('idle')
        setConfirmOpen(false)
        loadPending()
      } else {
        const data = await res.json().catch(() => ({ error: 'Confirm failed' }))
        handleDbError(data.error ?? res.statusText, 'ยืนยัน Job Order')
      }
    } catch (err) {
      handleDbError(err, 'ยืนยัน Job Order')
    } finally {
      setActing(false)
    }
  }

  const handleCancel = async () => {
    if (acting) return
    if (!detailJO) return
    setActing(true)
    try {
      const res = await fetch(`/api/job-orders/${detailJO.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      })
      if (res.ok) {
        setDetailJO(null)
        setDetailLoadingId(null)
        setConfirmMode('idle')
        loadPending()
      } else {
        const data = await res.json().catch(() => ({ error: 'Cancel failed' }))
        handleDbError(data.error ?? res.statusText, 'ยกเลิก Job Order')
      }
    } catch (err) {
      handleDbError(err, 'ยกเลิก Job Order')
    } finally {
      setActing(false)
    }
  }

  const selectedCount = Object.keys(selectedItems).length

  return (
    <div className="p-4 max-w-2xl mx-auto">
      {(creating || acting) && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="rounded-xl bg-white px-6 py-4 text-sm font-semibold text-gray-700 shadow-lg flex items-center gap-2">
            <svg className="animate-spin w-4 h-4 text-violet-600" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            กำลังบันทึก...
          </div>
        </div>
      )}
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div className="p-2 bg-violet-100 rounded-xl"><ClipboardList size={20} className="text-violet-600" /></div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Job Order</h1>
          <p className="text-xs text-gray-500">ตัดใช้บริการ / ติดตามงาน</p>
        </div>
      </div>

      {/* Main tabs */}
      <div className="flex gap-0 border-b mb-5">
        {([['new', 'สร้าง Job Order', <Plus size={14} key="p" />], ['pending', 'รายการคงค้าง', <Clock size={14} key="c" />]] as const).map(([key, label, icon]) => (
          <button key={key} onClick={() => setMainTab(key)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${mainTab === key ? 'border-violet-500 text-violet-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {icon}{label}
            {key === 'pending' && activePending.length > 0 && (
              <span className="ml-1 bg-violet-600 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{activePending.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── CREATE ── */}
      {mainTab === 'new' && (
        <div className="space-y-4">
          {/* Active branch indicator (read-only — controlled by Dashboard) */}
          <div className="bg-white rounded-2xl border border-gray-200 px-4 py-3 flex items-center gap-3">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide whitespace-nowrap">สาขา</p>
            {selectedBranch ? (
              <span className="flex-1 text-sm font-semibold text-violet-700">
                [{selectedBranch.code}] {selectedBranch.name}
              </span>
            ) : (
              <span className="flex-1 text-sm text-gray-400">ยังไม่ได้เลือกสาขา</span>
            )}
          </div>

          {/* Member */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <p className="text-xs font-bold text-gray-400 mb-3 uppercase tracking-wide">1. เลือกสมาชิก</p>
            {selectedMember ? (
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">{selectedMember.first_name} {selectedMember.last_name}{selectedMember.nickname ? ` (${selectedMember.nickname})` : ''}</p>
                  <p className="text-xs text-gray-500">HN: {selectedMember.member_code}</p>
                </div>
                <button onClick={clearMember} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={16} /></button>
              </div>
            ) : (
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  placeholder="ค้นหาชื่อ, HN, เบอร์โทร..."
                  value={memberQuery} onChange={e => setMemberQuery(e.target.value)} autoFocus
                />
                {memberResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
                    {memberResults.map(m => (
                      <button key={m.id} onClick={() => pickMember(m)} className="w-full text-left px-4 py-2.5 hover:bg-violet-50 border-b last:border-0 border-gray-50">
                        <p className="text-sm font-medium text-gray-900">{m.first_name} {m.last_name}{m.nickname ? ` (${m.nickname})` : ''}</p>
                        <p className="text-xs text-gray-400">HN: {m.member_code}{m.phone ? ` • ${m.phone}` : ''}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Services */}
          {selectedMember && (
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-xs font-bold text-gray-400 mb-3 uppercase tracking-wide">2. บริการที่ต้องการทำ</p>
              {serviceRows.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-6">ไม่มีบริการคงเหลือ</p>
              ) : (
                <ServiceGroup rows={serviceRows} selected={selectedItems} onToggle={toggleItem} onQtyChange={(id, qty) => setSelectedItems(prev => ({ ...prev, [id]: qty }))} />
              )}
            </div>
          )}

          {/* Staff assignment */}
          {selectedCount > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-xs font-bold text-gray-400 mb-3 uppercase tracking-wide">3. มอบหมายแพทย์ / ผู้ช่วยแพทย์</p>
              <div className="flex gap-0 border-b mb-3">
                {([['doctor', <UserCheck size={12} key="d" />, 'แพทย์'], ['therapist', <Users size={12} key="t" />, 'ผู้ช่วยแพทย์']] as const).map(([k, icon, lbl]) => (
                  <button key={k} onClick={() => setStaffTab(k)}
                    className={`flex items-center gap-1 px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${staffTab === k ? 'border-violet-500 text-violet-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                    {icon}{lbl}
                    {k === 'doctor' && selectedDoctors.length > 0 && (
                      <span className="ml-1 bg-violet-600 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center leading-none">{selectedDoctors.length}</span>
                    )}
                    {k === 'therapist' && selectedTherapists.length > 0 && (
                      <span className="ml-1 bg-violet-600 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center leading-none">{selectedTherapists.length}</span>
                    )}
                  </button>
                ))}
              </div>
              {staffTab === 'doctor' && (
                <div className="space-y-1">
                  {doctors.map(d => {
                    const isSel = selectedDoctors.includes(d.id)
                    return (
                      <button key={d.id} onClick={() => toggleDoctor(d.id)}
                        className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${isSel ? 'border-violet-300 bg-violet-50' : 'border-gray-100 hover:border-gray-200'}`}>
                        <div className={`w-4 h-4 rounded border-2 flex-shrink-0 flex items-center justify-center ${isSel ? 'border-violet-600 bg-violet-600 text-white' : 'border-gray-300'}`}>
                          {isSel && <span className="text-xs font-bold leading-none">✓</span>}
                        </div>
                        <span className="text-sm text-gray-900">{d.name}</span>
                      </button>
                    )
                  })}
                  {selectedDoctors.length > 0 && (
                    <button onClick={() => setSelectedDoctors([])} className="text-xs text-gray-400 hover:text-gray-600 px-1 pt-1">ล้างแพทย์</button>
                  )}
                </div>
              )}
              {staffTab === 'therapist' && (
                <div className="space-y-1">
                  {therapists.map(t => {
                    const isSel = selectedTherapists.includes(t.id)
                    return (
                      <button key={t.id} onClick={() => toggleTherapist(t.id)}
                        className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${isSel ? 'border-violet-300 bg-violet-50' : 'border-gray-100 hover:border-gray-200'}`}>
                        <div className={`w-4 h-4 rounded border-2 flex-shrink-0 flex items-center justify-center ${isSel ? 'border-violet-600 bg-violet-600 text-white' : 'border-gray-300'}`}>
                          {isSel && <span className="text-xs font-bold leading-none">✓</span>}
                        </div>
                        <span className="text-sm text-gray-900">{t.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Notes + Submit */}
          {selectedCount > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
              <textarea
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
                rows={2} placeholder="หมายเหตุ (ถ้ามี)" value={notes} onChange={e => setNotes(e.target.value)}
              />
              {createError && (
                <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                  <AlertTriangle size={14} />{createError}
                </div>
              )}
              <button onClick={handleCreate} disabled={creating || !selectedBranchId || Object.keys(selectedItems).length === 0}
                className="w-full rounded-xl bg-violet-600 py-3 font-bold text-white hover:bg-violet-700 disabled:opacity-40 transition-colors">
                {creating ? 'กำลังสร้าง...' : `สร้าง Job Order (${selectedCount} บริการ)`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── PENDING ── */}
      {mainTab === 'pending' && (
        <div className="space-y-3">
          {loadingPending ? (
            <p className="text-center text-sm text-gray-400 py-10">กำลังโหลด...</p>
          ) : pendingJOs.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-4xl mb-3">📋</p>
              <p className="text-sm text-gray-400">ไม่มีรายการคงค้าง</p>
            </div>
          ) : (
            <>
              {activePending.map(jo => <JOCard key={jo.id} jo={jo} staffMap={staffMap} loading={detailLoadingId === jo.id} onClick={() => openDetail(jo.id)} />)}
              {expiredPending.length > 0 && (
                <div>
                  <button onClick={() => setShowExpired(v => !v)}
                    className="flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors mb-2 mt-2">
                    <AlertTriangle size={12} className="text-amber-400" />
                    รายการเกิน 24 ชม. ({expiredPending.length})
                    <ChevronRight size={12} className={`transition-transform ${showExpired ? 'rotate-90' : ''}`} />
                  </button>
                  {showExpired && expiredPending.map(jo => (
                    <JOCard key={jo.id} jo={jo} staffMap={staffMap} expired loading={detailLoadingId === jo.id} onClick={() => openDetail(jo.id)} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── DETAIL POPUP ── */}
      {/* Commission modal — opens on top of detail popup */}
      {confirmOpen && detailJO && (
        <CommissionModal
          joNo={detailJO.job_order_no}
          items={detailJO.job_order_items}
          therapistIds={detailJO.job_order_therapists.map(t => t.therapist_id)}
          allTherapists={therapists}
          staffMap={staffMap}
          onConfirm={handleConfirm}
          onClose={() => { if (!acting) setConfirmOpen(false) }}
          confirming={acting}
        />
      )}

      {detailJO && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div>
                <p className="font-mono text-sm font-bold text-violet-600">{detailJO.job_order_no}</p>
                <p className="text-xs text-gray-500">{fmtDate(detailJO.created_at)} • {timeAgo(detailJO.created_at)} ที่ผ่านมา</p>
              </div>
              <button onClick={() => { setDetailJO(null); setDetailLoadingId(null); setConfirmMode('idle') }} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>

            <div className="overflow-y-auto flex-1 px-5 py-4 space-y-4">
              {/* Member info */}
              <div>
                <p className="text-xs font-semibold text-gray-400 mb-1">สมาชิก</p>
                <p className="text-sm font-semibold text-gray-900">{detailJO.members?.first_name} {detailJO.members?.last_name}{detailJO.members?.nickname ? ` (${detailJO.members.nickname})` : ''}</p>
                <p className="text-xs text-gray-400">HN: {detailJO.members?.member_code}</p>
              </div>

              {/* Items */}
              <div>
                <p className="text-xs font-semibold text-gray-400 mb-2">บริการ</p>
                <div className="space-y-1.5">
                  {detailJO.job_order_items.map(item => {
                    const sku = item.service_balance?.skus
                    return (
                      <div key={item.id} className="flex items-center gap-2 text-sm">
                        <span className="w-5 h-5 bg-violet-100 text-violet-700 rounded text-xs font-bold flex items-center justify-center flex-shrink-0">{item.qty_used}</span>
                        <span className="text-gray-800 flex-1">{sku?.display_name ?? sku?.name ?? '—'}</span>
                        <span className="text-xs text-gray-400">฿{fmt(item.service_balance?.unit_value ?? 0)}/{sku?.unit ?? 'ครั้ง'}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Assigned staff */}
              {(detailJO.job_order_doctors?.length > 0 || detailJO.doctor_id) && (
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">แพทย์</p>
                  <div className="flex flex-wrap gap-1.5">
                    {detailJO.job_order_doctors?.length > 0
                      ? detailJO.job_order_doctors.map(d => (
                          <span key={d.staff_id} className="bg-violet-100 text-violet-800 text-xs px-2.5 py-1 rounded-full">
                            {staffMap[d.staff_id] ?? d.staff_id}
                          </span>
                        ))
                      : detailJO.doctor_id && (
                          <span className="bg-violet-100 text-violet-800 text-xs px-2.5 py-1 rounded-full">
                            {staffMap[detailJO.doctor_id] ?? '—'}
                          </span>
                        )
                    }
                  </div>
                </div>
              )}
              {detailJO.job_order_therapists.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">ผู้ช่วยแพทย์</p>
                  <div className="flex flex-wrap gap-1.5">
                    {detailJO.job_order_therapists.map(t => (
                      <span key={t.therapist_id} className="bg-gray-100 text-gray-700 text-xs px-2.5 py-1 rounded-full">
                        {staffMap[t.therapist_id] ?? t.therapist_id}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Cancel confirmation */}
              {confirmMode === 'cancel' && (
                <div className="bg-red-50 rounded-xl p-3 border border-red-100">
                  <p className="text-sm font-semibold text-red-700">ยืนยันยกเลิก Job Order?</p>
                  <p className="text-xs text-red-500 mt-1">บริการที่ล็อคไว้จะถูกคืนกลับเข้าบัญชีคงเหลือของลูกค้า</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t flex gap-2">
              {confirmMode === 'idle' && (
                <>
                  <button onClick={() => setConfirmMode('cancel')} className="flex-1 rounded-xl border border-red-200 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors flex items-center justify-center gap-1.5">
                    <XCircle size={15} />ยกเลิก JO
                  </button>
                  <button onClick={() => setConfirmOpen(true)} className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors flex items-center justify-center gap-1.5">
                    Confirm →
                  </button>
                </>
              )}
              {confirmMode === 'cancel' && (
                <>
                  <button onClick={() => setConfirmMode('idle')} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors">ย้อนกลับ</button>
                  <button onClick={handleCancel} disabled={acting} className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-40 transition-colors">
                    {acting ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิก'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function JobOrdersPage() {
  return (
    <Suspense>
      <JobOrdersPageInner />
    </Suspense>
  )
}
