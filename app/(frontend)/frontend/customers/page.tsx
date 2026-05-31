'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Search, X, UserCircle, ShoppingCart, FileText, ClipboardList, Plus, Pencil, ChevronLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { Tables } from '@/types/database'
import { loadUserPermissions, can, FRONTEND_FEATURES, type AnyFeature } from '@/lib/permissions'

type Member = Tables<'members'>
type ModalView = 'menu' | 'profile'

function MaleAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#EFF6FF" />
      <circle cx="40" cy="32" r="14" fill="#93C5FD" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#BFDBFE" />
    </svg>
  )
}

function FemaleAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#FDF2F8" />
      <circle cx="40" cy="32" r="14" fill="#F9A8D4" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#FBCFE8" />
    </svg>
  )
}

function NeutralAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#F3F4F6" />
      <circle cx="40" cy="32" r="14" fill="#D1D5DB" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#E5E7EB" />
    </svg>
  )
}

function AvatarComponent({ gender }: { gender: string | null }) {
  if (gender === 'male') return <MaleAvatar />
  if (gender === 'female') return <FemaleAvatar />
  return <NeutralAvatar />
}

function MemberCard({ m, onClick }: { m: Member; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center rounded-2xl p-4 text-center transition-all shadow-sm border border-gray-200 bg-white hover:border-indigo-300 hover:shadow-md active:scale-95"
    >
      <div className="w-16 h-16 rounded-full overflow-hidden mb-3 ring-2 ring-white shadow">
        <AvatarComponent gender={m.gender} />
      </div>
      <p className="text-[10px] font-mono text-indigo-500 font-medium tracking-wide leading-none mb-1">
        {m.member_code}
      </p>
      <p className="text-sm font-semibold text-gray-900 leading-snug line-clamp-1">
        {m.first_name} {m.last_name}
      </p>
      {m.nickname && (
        <p className="text-xs text-gray-400 mt-0.5">({m.nickname})</p>
      )}
    </button>
  )
}

function ActionButton({
  icon,
  label,
  colorHover,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  colorHover: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 transition-colors ${colorHover}`}
    >
      {icon}
      <span>{label}</span>
      <span className="ml-auto text-gray-300 text-base">›</span>
    </button>
  )
}

function MemberActionModal({
  member,
  canEdit,
  onClose,
  onEditRequest,
  router,
}: {
  member: Member
  canEdit: boolean
  onClose: () => void
  onEditRequest: () => void
  router: ReturnType<typeof useRouter>
}) {
  const [view, setView] = useState<ModalView>('menu')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        {/* Header */}
        <div className="relative flex flex-col items-center pt-7 pb-4 px-5 bg-gradient-to-b from-indigo-50 to-white border-b">
          {view === 'profile' && (
            <button
              onClick={() => setView('menu')}
              className="absolute top-3 left-3 p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
          )}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          >
            <X size={18} />
          </button>
          <div className="w-20 h-20 rounded-full overflow-hidden ring-4 ring-white shadow-lg mb-3">
            <AvatarComponent gender={member.gender} />
          </div>
          <p className="text-base font-bold text-gray-900 text-center leading-snug">
            {member.first_name}
            {member.middle_name ? ` ${member.middle_name}` : ''}
            {` ${member.last_name}`}
            {member.nickname && (
              <span className="ml-1.5 text-sm font-normal text-gray-400">({member.nickname})</span>
            )}
          </p>
          <p className="text-xs font-mono text-indigo-500 mt-1">
            HN: {member.member_code}
          </p>
        </div>

        {/* Body */}
        {view === 'menu' ? (
          <div className="p-4 space-y-2">
            <ActionButton
              icon={<UserCircle size={18} className="text-indigo-400" />}
              label="Profile"
              colorHover="hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700"
              onClick={() => setView('profile')}
            />
            <ActionButton
              icon={<ShoppingCart size={18} className="text-emerald-400" />}
              label="Sales (POS)"
              colorHover="hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700"
              onClick={() => router.push(`/frontend/pos?member_id=${member.id}`)}
            />
            <ActionButton
              icon={<FileText size={18} className="text-blue-400" />}
              label="OPD"
              colorHover="hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700"
              onClick={() => router.push(`/frontend/opd?member_id=${member.id}`)}
            />
            <ActionButton
              icon={<ClipboardList size={18} className="text-amber-400" />}
              label="Job Order"
              colorHover="hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700"
              onClick={() => router.push(`/frontend/job-orders?member_id=${member.id}`)}
            />
            {canEdit && (
              <ActionButton
                icon={<Pencil size={16} className="text-gray-400" />}
                label="แก้ไขข้อมูล"
                colorHover="hover:bg-gray-50"
                onClick={onEditRequest}
              />
            )}
          </div>
        ) : (
          <div className="p-4 max-h-[55vh] overflow-y-auto">
            <ProfileTab member={member} />
          </div>
        )}
      </div>
    </div>
  )
}

interface EditForm {
  first_name: string
  middle_name: string
  last_name: string
  nickname: string
  id_number: string
  phone: string
  phone_alt: string
  special_remarks: string
}

function EditMemberModal({
  member,
  editorUsername,
  editorUserId,
  onClose,
  onSaved,
}: {
  member: Member
  editorUsername: string
  editorUserId: string
  onClose: () => void
  onSaved: (updated: Member) => void
}) {
  const [form, setForm] = useState<EditForm>({
    first_name: member.first_name ?? '',
    middle_name: member.middle_name ?? '',
    last_name: member.last_name ?? '',
    nickname: member.nickname ?? '',
    id_number: member.id_number ?? '',
    phone: member.phone ?? '',
    phone_alt: (member as Member & { phone_alt?: string | null }).phone_alt ?? '',
    special_remarks: member.special_remarks ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (field: keyof EditForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [field]: e.target.value }))

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    const supabase = createClient()

    const changes: Record<string, unknown> = {}
    const fields: (keyof EditForm)[] = ['first_name', 'middle_name', 'last_name', 'nickname', 'id_number', 'phone', 'phone_alt', 'special_remarks']
    for (const f of fields) {
      const oldVal = (member as Record<string, string | null>)[f] ?? ''
      if (form[f] !== oldVal) changes[f] = { old: oldVal || null, new: form[f] }
    }

    if (Object.keys(changes).length === 0) { onClose(); return }

    const now = new Date().toISOString()
    const { data: updated, error: updateErr } = await supabase
      .from('members')
      .update({
        first_name: form.first_name,
        middle_name: form.middle_name || null,
        last_name: form.last_name,
        nickname: form.nickname || null,
        id_number: form.id_number || undefined,
        phone: form.phone || null,
        phone_alt: form.phone_alt || null,
        special_remarks: form.special_remarks || null,
        updated_at: now,
      })
      .eq('id', member.id)
      .select()
      .single()

    if (updateErr) { setError(updateErr.message); setSaving(false); return }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from('customer_edit_logs').insert({
      member_id: member.id,
      member_code: member.member_code ?? '',
      edited_by_user_id: editorUserId,
      edited_by_username: editorUsername,
      changes,
    })

    setSaving(false)
    onSaved(updated as Member)
  }

  const fieldCls = (field: keyof EditForm) => {
    const oldVal = (member as Record<string, string | null>)[field] ?? ''
    const dirty = form[field] !== oldVal
    return dirty
      ? 'w-full rounded-lg border border-blue-400 bg-blue-50 px-3 py-2 text-sm text-blue-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
      : 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div>
            <p className="font-bold text-gray-900">แก้ไขข้อมูล HN</p>
            <p className="text-xs font-mono text-indigo-500 mt-0.5">{member.member_code}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">ชื่อ *</label>
              <input value={form.first_name} onChange={set('first_name')} className={fieldCls('first_name')} placeholder="ชื่อ" />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">ชื่อกลาง</label>
              <input value={form.middle_name} onChange={set('middle_name')} className={fieldCls('middle_name')} placeholder="ชื่อกลาง" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">นามสกุล *</label>
              <input value={form.last_name} onChange={set('last_name')} className={fieldCls('last_name')} placeholder="นามสกุล" />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">ชื่อเล่น</label>
              <input value={form.nickname} onChange={set('nickname')} className={fieldCls('nickname')} placeholder="ชื่อเล่น" />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">เลขบัตร / พาสปอร์ต</label>
            <input value={form.id_number} onChange={set('id_number')} className={fieldCls('id_number')} placeholder="เลขบัตรประชาชน" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 mb-1 block">เบอร์โทรหลัก</label>
              <input value={form.phone} onChange={set('phone')} className={fieldCls('phone')} placeholder="0812345678" />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">เบอร์โทรสำรอง</label>
              <input value={form.phone_alt} onChange={set('phone_alt')} className={fieldCls('phone_alt')} placeholder="0812345678" />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Special Remark</label>
            <textarea value={form.special_remarks} onChange={set('special_remarks')} rows={3} className={`${fieldCls('special_remarks')} resize-none`} placeholder="หมายเหตุพิเศษ..." />
          </div>
          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>

        <div className="px-5 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
            ยกเลิก
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !form.first_name || !form.last_name}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function CustomersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [todayOnly, setTodayOnly] = useState(false)
  const [selected, setSelected] = useState<Member | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [perms, setPerms] = useState<Set<AnyFeature> | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string>('')
  const [currentUsername, setCurrentUsername] = useState<string>('')
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const [{ data: user }, loadedPerms] = await Promise.all([
        supabase.from('users').select('username').eq('id', data.user.id).single(),
        loadUserPermissions(supabase, data.user.id),
      ])
      setCurrentUserId(data.user.id)
      setCurrentUsername(user?.username ?? '')
      setPerms(loadedPerms)
    })
  }, [])

  const canEdit = perms !== null && can(perms, FRONTEND_FEATURES.CUSTOMERS_EDIT)

  const fetchMembers = useCallback(async () => {
    setLoading(true)
    const supabase = createClient()
    let query = supabase.from('members').select('*').order('created_at', { ascending: false })

    if (search.trim()) {
      const q = search.trim()
      query = query.or(
        `first_name.ilike.%${q}%,last_name.ilike.%${q}%,nickname.ilike.%${q}%,member_code.ilike.%${q}%,phone.ilike.%${q}%,id_number.ilike.%${q}%`
      )
    } else if (todayOnly) {
      const startOfDay = new Date()
      startOfDay.setHours(0, 0, 0, 0)
      query = query.gte('created_at', startOfDay.toISOString())
    }

    const { data } = await query.limit(500)
    setMembers(data ?? [])
    setLoading(false)
  }, [search, todayOnly])

  useEffect(() => { fetchMembers() }, [fetchMembers])

  const handleSaved = (updated: Member) => {
    setSelected(updated)
    setMembers(prev => prev.map(m => m.id === updated.id ? updated : m))
    setEditOpen(false)
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {editOpen && selected && (
        <EditMemberModal
          member={selected}
          editorUsername={currentUsername}
          editorUserId={currentUserId}
          onClose={() => setEditOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {selected && !editOpen && (
        <MemberActionModal
          member={selected}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onEditRequest={() => setEditOpen(true)}
          router={router}
        />
      )}

      {/* Toolbar */}
      <div className="border-b bg-white px-5 py-4 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">ลูกค้า</h1>
          <button
            onClick={() => router.push('/frontend/members/new')}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
          >
            <Plus size={15} />
            เปิด HN
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="ค้นหา ชื่อ / HN / เบอร์โทร / บัตรประชาชน..."
              className="w-full rounded-lg border border-gray-300 bg-white pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="flex bg-gray-100 rounded-lg p-0.5 gap-0.5 flex-shrink-0">
            <button
              onClick={() => setTodayOnly(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                !todayOnly ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              onClick={() => setTodayOnly(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                todayOnly ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              วันนี้
            </button>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto px-5 py-4">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : members.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-gray-400">
            <p className="text-sm">
              {search ? 'ไม่พบ HN ที่ค้นหา' : todayOnly ? 'ยังไม่มี HN เปิดวันนี้' : 'ยังไม่มีข้อมูล'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
            {members.map(m => (
              <MemberCard
                key={m.id}
                m={m}
                onClick={() => { setSelected(m); setEditOpen(false) }}
              />
            ))}
          </div>
        )}
      </div>

      {members.length > 0 && (
        <div className="border-t bg-gray-50 px-5 py-2 text-xs text-gray-400">
          พบ {members.length} HN
        </div>
      )}
    </div>
  )
}

function ProfileTab({ member }: { member: Member }) {
  const m = member as Member & { phone_alt?: string | null; created_by_username?: string | null; date_of_birth?: string | null }

  const createdAt = member.created_at
    ? new Date(member.created_at).toLocaleString('th-TH', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : null

  function fmtDOB(dob: string | null | undefined) {
    if (!dob) return null
    const [y, mo, d] = dob.split('-')
    return `${d}/${mo}/${y}`
  }

  function calcAge(dob: string | null | undefined) {
    if (!dob) return null
    const birth = new Date(dob)
    const today = new Date()
    let age = today.getFullYear() - birth.getFullYear()
    const mo = today.getMonth() - birth.getMonth()
    if (mo < 0 || (mo === 0 && today.getDate() < birth.getDate())) age--
    return `${age} ปี`
  }

  const fields = [
    { label: 'ประเภท', value: member.nationality_type === 'thai' ? 'คนไทย 🇹🇭' : 'ต่างชาติ 🌏' },
    { label: 'เลขบัตร/พาสปอร์ต', value: member.id_number },
    { label: 'สัญชาติ', value: member.nationality },
    { label: 'เพศ', value: member.gender === 'male' ? 'ชาย' : member.gender === 'female' ? 'หญิง' : null },
    { label: 'วันเกิด', value: fmtDOB(m.date_of_birth) },
    { label: 'อายุ', value: calcAge(m.date_of_birth) },
    { label: 'เบอร์โทรหลัก', value: member.phone },
    { label: 'เบอร์โทรสำรอง', value: m.phone_alt },
    { label: 'Email', value: member.email },
    { label: 'Line ID', value: member.line_id },
    { label: 'Facebook', value: member.facebook },
    { label: 'ที่อยู่', value: [member.address_no, member.address_lane, member.address_road, member.address_tambon, member.address_amphoe, member.address_province, member.address_zip].filter(Boolean).join(' ') || null },
    { label: 'โรคประจำตัว', value: member.medical_conditions },
    { label: 'แพ้ยา/อาหาร', value: member.allergies },
    { label: 'รู้จักจาก', value: member.source_channel },
    { label: 'นัดผ่านช่องทาง', value: member.appointment_channel },
    { label: 'หมายเหตุ', value: member.special_remarks },
    { label: 'เปิด HN โดย', value: m.created_by_username },
    { label: 'เปิด HN เมื่อ', value: createdAt },
  ]

  return (
    <div className="space-y-3">
      {fields.map(({ label, value }) =>
        value ? (
          <div key={label} className="grid grid-cols-5 gap-2 text-sm">
            <span className="col-span-2 text-gray-400 text-xs pt-0.5">{label}</span>
            <span className="col-span-3 text-gray-900 leading-relaxed">{value}</span>
          </div>
        ) : null
      )}
    </div>
  )
}
