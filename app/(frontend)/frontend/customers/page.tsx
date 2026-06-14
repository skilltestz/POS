'use client'

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Search, X, UserCircle, ShoppingCart, FileText, ClipboardList, Plus, Pencil, ChevronLeft, History, FolderLock, Printer } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { Tables } from '@/types/database'
import { loadUserPermissions, can, FRONTEND_FEATURES, type AnyFeature } from '@/lib/permissions'
import { useAlert } from '@/lib/alert-context'
import {
  loadThaiAddressData,
  getAmphoeByZip,
  getEntriesByZipAmphoe,
  type ThaiEntry,
} from '@/lib/thai-address'
import { StorageDataModal } from './StorageDataModal'
import {
  type PhoneField,
  type PickerState,
  PICKER_CLOSED,
  NATIONALITY_LIST,
  THAI_PROVINCES,
  MONTHS,
  inputCls,
  selectCls,
  parsePhoneField,
  buildPhone,
  buildDOB,
  Field,
  TagInput,
  PhoneInput,
} from '@/lib/member-form-shared'

type Member = Tables<'members'>
type ModalView = 'menu' | 'profile' | 'history'
type DropdownConfig = Tables<'dropdown_configs'>

// ─── Avatars ─────────────────────────────────────────────────────────────────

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

// ─── Member Card ─────────────────────────────────────────────────────────────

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
  icon, label, colorHover, onClick,
}: {
  icon: React.ReactNode; label: string; colorHover: string; onClick: () => void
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

// ─── Member Action Modal ──────────────────────────────────────────────────────

function MemberActionModal({
  member, canEdit, perms, onClose, onEditRequest, router,
}: {
  member: Member; canEdit: boolean; perms: Set<AnyFeature> | null; onClose: () => void
  onEditRequest: () => void; router: ReturnType<typeof useRouter>
}) {
  const [view, setView] = useState<ModalView>('menu')
  const [storageOpen, setStorageOpen] = useState(false)
  const canStorage = can(perms, FRONTEND_FEATURES.CUSTOMERS_STORAGE)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className={`bg-white rounded-2xl shadow-2xl w-full overflow-hidden ${view === 'history' || view === 'profile' ? 'max-w-3xl' : 'max-w-sm'}`}>
        <div className="relative flex flex-col items-center pt-7 pb-4 px-5 bg-gradient-to-b from-indigo-50 to-white border-b">
          {view !== 'menu' && (
            <button onClick={() => setView('menu')} className="absolute top-3 left-3 p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
              <ChevronLeft size={18} />
            </button>
          )}
          <button onClick={onClose} className="absolute top-3 right-3 p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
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
          <p className="text-xs font-mono text-indigo-500 mt-1">HN: {member.member_code}</p>
        </div>

        {storageOpen && (
          <StorageDataModal member={member} onClose={() => setStorageOpen(false)} />
        )}

        {view === 'menu' ? (
          <div className="p-4 space-y-2">
            <ActionButton icon={<UserCircle size={18} className="text-indigo-400" />} label="Profile" colorHover="hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700" onClick={() => setView('profile')} />
            <ActionButton icon={<ShoppingCart size={18} className="text-emerald-400" />} label="Sales (POS)" colorHover="hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700" onClick={() => router.push(`/frontend/pos?member_id=${member.id}`)} />
            <ActionButton icon={<FileText size={18} className="text-blue-400" />} label="OPD" colorHover="hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700" onClick={() => router.push(`/frontend/opd?member_id=${member.id}`)} />
            <ActionButton icon={<ClipboardList size={18} className="text-amber-400" />} label="Job Order" colorHover="hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700" onClick={() => router.push(`/frontend/job-orders?member_id=${member.id}`)} />
            <ActionButton icon={<History size={18} className="text-violet-400" />} label="Transaction History" colorHover="hover:bg-violet-50 hover:border-violet-200 hover:text-violet-700" onClick={() => setView('history')} />
            {canStorage && (
              <ActionButton icon={<FolderLock size={18} className="text-rose-400" />} label="Storage Data" colorHover="hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700" onClick={() => setStorageOpen(true)} />
            )}
            {canEdit && (
              <ActionButton icon={<Pencil size={16} className="text-gray-400" />} label="แก้ไขข้อมูล" colorHover="hover:bg-gray-50" onClick={onEditRequest} />
            )}
          </div>
        ) : view === 'profile' ? (
          <div className="p-4 md:p-6 max-h-[75vh] overflow-y-auto">
            <ProfileTab member={member} />
          </div>
        ) : (
          <div className="p-4 md:p-6 max-h-[75vh] overflow-y-auto">
            <TransactionHistory member={member} />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Edit Form Types ──────────────────────────────────────────────────────────

interface EditForm {
  nationality_type: 'thai' | 'foreign'
  first_name: string; middle_name: string; last_name: string; nickname: string
  gender: string
  dob_day: string; dob_month: string; dob_year: string
  id_number: string; nationality: string
  phone_main: PhoneField; phone_alt: PhoneField
  email: string; line_id: string; facebook: string
  address_no: string; address_lane: string; address_moo: string; address_road: string
  address_zip: string; address_tambon: string; address_amphoe: string; address_province: string
  medical_conditions: string[]; allergies: string[]
  source_channel: string; appointment_channel: string; special_remarks: string
}

// ─── Edit Member Modal ────────────────────────────────────────────────────────

function EditMemberModal({
  member, editorUsername, editorUserId, onClose, onSaved,
}: {
  member: Member; editorUsername: string; editorUserId: string
  onClose: () => void; onSaved: (updated: Member) => void
}) {
  const m = member as Member & { phone_alt?: string | null; date_of_birth?: string | null }
  const pickerRef = useRef<HTMLDivElement>(null)
  const idNumberTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [dropdowns, setDropdowns] = useState<Record<string, DropdownConfig[]>>({})
  const [picker, setPicker] = useState<PickerState>(PICKER_CLOSED)
  const [thaiData, setThaiData] = useState<ThaiEntry[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [idNumberError, setIdNumberError] = useState('')
  const [checkingIdNumber, setCheckingIdNumber] = useState(false)

  const [form, setForm] = useState<EditForm>(() => {
    // Fix: YYYY-MM-DD → split correctly as [year, month, day]
    const dobParts = m.date_of_birth?.split('-')
    const dobYear = dobParts?.[0] ?? ''
    const dobMonth = dobParts?.[1] ?? ''
    const dobDay = dobParts?.[2] ?? ''

    return {
      nationality_type: (member.nationality_type ?? 'thai') as 'thai' | 'foreign',
      first_name: member.first_name ?? '',
      middle_name: member.middle_name ?? '',
      last_name: member.last_name ?? '',
      nickname: member.nickname ?? '',
      gender: member.gender ?? '',
      dob_day: dobDay, dob_month: dobMonth, dob_year: dobYear,
      id_number: member.id_number ?? '',
      nationality: member.nationality ?? 'Thai',
      phone_main: parsePhoneField(member.phone),
      phone_alt: parsePhoneField(m.phone_alt),
      email: member.email ?? '',
      line_id: member.line_id ?? '',
      facebook: member.facebook ?? '',
      address_no: member.address_no ?? '',
      address_lane: member.address_lane ?? '',
      address_moo: member.address_moo ?? '',
      address_road: member.address_road ?? '',
      address_zip: member.address_zip ?? '',
      address_tambon: member.address_tambon ?? '',
      address_amphoe: member.address_amphoe ?? '',
      address_province: member.address_province ?? '',
      medical_conditions: member.medical_conditions ? member.medical_conditions.split(', ') : [],
      allergies: member.allergies ? member.allergies.split(', ') : [],
      source_channel: member.source_channel ?? '',
      appointment_channel: member.appointment_channel ?? '',
      special_remarks: member.special_remarks ?? '',
    }
  })

  useEffect(() => {
    const supabase = createClient()
    supabase.from('dropdown_configs').select('*').eq('is_active', true).order('sort_order').then(({ data }) => {
      const grouped: Record<string, DropdownConfig[]> = {}
      for (const d of data ?? []) {
        if (!grouped[d.category]) grouped[d.category] = []
        grouped[d.category].push(d)
      }
      setDropdowns(grouped)
    })
  }, [])

  useEffect(() => {
    if (form.nationality_type === 'thai' && thaiData.length === 0) {
      loadThaiAddressData().then(data => setThaiData(data))
    }
  }, [form.nationality_type]) // eslint-disable-line react-hooks/exhaustive-deps

  // Duplicate id_number check — skip if unchanged from original, exclude self
  useEffect(() => {
    const id = form.id_number.trim()
    const originalId = member.id_number?.trim() ?? ''

    if (!id || id === originalId) {
      setIdNumberError('')
      setCheckingIdNumber(false)
      return
    }

    let isCurrent = true
    if (idNumberTimeoutRef.current) clearTimeout(idNumberTimeoutRef.current)

    idNumberTimeoutRef.current = setTimeout(async () => {
      if (!isCurrent) return
      setCheckingIdNumber(true)
      const supabase = createClient()
      const { data, error: queryErr } = await supabase
        .from('members')
        .select('id, member_code')
        .eq('id_number', id)
        .neq('id', member.id)
        .limit(1)

      if (!isCurrent) return

      if (!queryErr && data && data.length > 0) {
        setIdNumberError(`เลขบัตรประชาชนนี้ตรงกับ HN: ${data[0].member_code} — ห้ามใช้เลขซ้ำ`)
      } else {
        setIdNumberError('')
      }
      setCheckingIdNumber(false)
    }, 800)

    return () => {
      isCurrent = false
      if (idNumberTimeoutRef.current) {
        clearTimeout(idNumberTimeoutRef.current)
        idNumberTimeoutRef.current = null
      }
    }
  }, [form.id_number, member.id, member.id_number])

  useEffect(() => {
    if (!picker.step) return
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPicker(PICKER_CLOSED)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [picker.step])

  const set = useCallback(<K extends keyof EditForm>(key: K, value: EditForm[K]) => {
    setForm(f => {
      const next = { ...f, [key]: value }
      if (key === 'nationality_type') {
        next.nationality = value === 'thai' ? 'Thai' : ''
        next.address_province = ''
      }
      return next
    })
  }, [])

  const validateEdit = (): string[] => {
    const errs: string[] = []
    if (!form.first_name.trim()) errs.push('กรุณากรอกชื่อ')
    if (!form.last_name.trim()) errs.push('กรุณากรอกนามสกุล')
    if (form.nationality_type === 'thai' && form.id_number.trim() && !/^\d{13}$/.test(form.id_number))
      errs.push('เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก')
    return errs
  }

  const handleProvinceChange = (province: string) => {
    setForm(f => ({ ...f, address_province: province, address_amphoe: '', address_tambon: '', address_zip: '' }))
    setPicker(PICKER_CLOSED)
  }

  const handleAmphoeDropdownChange = (amphoe: string) => {
    setForm(f => ({ ...f, address_amphoe: amphoe, address_tambon: '', address_zip: '' }))
  }

  const handleTambonDropdownChange = (tambon: string) => {
    setForm(f => {
      if (!tambon) return { ...f, address_tambon: '' }
      const entry = thaiData.find(e =>
        e.province === f.address_province && e.amphoe === f.address_amphoe && e.district === tambon
      )
      return { ...f, address_tambon: tambon, address_zip: !f.address_zip && entry ? String(entry.zipcode) : f.address_zip }
    })
  }

  const openZipPicker = (zip: string, data: ThaiEntry[]) => {
    const opts = getAmphoeByZip(data, zip)
    if (opts.length > 0) setPicker({ step: 'amphoe', amphoeOptions: opts, tambonOptions: [], selectedAmphoe: '' })
  }

  const handleZipChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '')
    set('address_zip', cleaned)
    setPicker(PICKER_CLOSED)
    if (form.nationality_type !== 'thai' || cleaned.length !== 5) return
    if (thaiData.length) { openZipPicker(cleaned, thaiData); return }
    loadThaiAddressData().then(data => { setThaiData(data); openZipPicker(cleaned, data) })
  }

  const handleZipFocus = () => {
    if (form.nationality_type !== 'thai' || form.address_zip.length !== 5) return
    if (picker.step) return
    if (thaiData.length) { openZipPicker(form.address_zip, thaiData); return }
    loadThaiAddressData().then(data => { setThaiData(data); openZipPicker(form.address_zip, data) })
  }

  const handleAmphoeSelect = (amphoe: string) => {
    const entries = getEntriesByZipAmphoe(thaiData, form.address_zip, amphoe)
    if (entries.length === 1) {
      const e = entries[0]
      setForm(f => ({ ...f, address_amphoe: amphoe, address_tambon: e.district, address_province: e.province }))
      setPicker(PICKER_CLOSED)
    } else {
      setForm(f => ({ ...f, address_amphoe: amphoe }))
      setPicker({ step: 'tambon', amphoeOptions: picker.amphoeOptions, tambonOptions: entries, selectedAmphoe: amphoe })
    }
  }

  const handleTambonSelect = (entry: ThaiEntry) => {
    setForm(f => ({ ...f, address_tambon: entry.district, address_amphoe: entry.amphoe, address_province: entry.province }))
    setPicker(PICKER_CLOSED)
  }

  const amphoeDropdownOpts = useMemo(() => {
    if (!thaiData.length || !form.address_province) return []
    return [...new Set(thaiData.filter(e => e.province === form.address_province).map(e => e.amphoe))].sort()
  }, [thaiData, form.address_province])

  const tambonDropdownOpts = useMemo(() => {
    if (!thaiData.length || !form.address_province || !form.address_amphoe) return []
    return [...new Set(thaiData.filter(e => e.province === form.address_province && e.amphoe === form.address_amphoe).map(e => e.district))].sort()
  }, [thaiData, form.address_province, form.address_amphoe])

  const handleSave = async () => {
    const validationErrs = validateEdit()
    if (validationErrs.length > 0) { setError('ยังไม่ได้กรอกข้อมูลที่บังคับ:\n' + validationErrs.join('\n')); return }
    if (idNumberError) { setError(idNumberError); return }
    if (checkingIdNumber) { setError('กำลังตรวจสอบเลขบัตรประชาชน...'); return }

    setSaving(true); setError(null)
    const supabase = createClient()

    const updateData: Record<string, unknown> = {
      nationality_type: form.nationality_type,
      first_name: form.first_name.trim(),
      middle_name: form.middle_name.trim() || null,
      last_name: form.last_name.trim(),
      nickname: form.nickname.trim() || null,
      gender: form.gender || null,
      date_of_birth: buildDOB(form.dob_day, form.dob_month, form.dob_year),
      id_number: form.id_number.trim() || null,
      nationality: form.nationality.trim(),
      phone: buildPhone(form.phone_main),
      phone_alt: buildPhone(form.phone_alt),
      email: form.email.trim() || null,
      line_id: form.line_id.trim() || null,
      facebook: form.facebook.trim() || null,
      address_no: form.address_no.trim() || null,
      address_lane: form.address_lane.trim() || null,
      address_moo: form.address_moo.trim() || null,
      address_road: form.address_road.trim() || null,
      address_tambon: form.address_tambon.trim() || null,
      address_amphoe: form.address_amphoe.trim() || null,
      address_province: form.address_province.trim() || null,
      address_zip: form.address_zip.trim() || null,
      medical_conditions: form.medical_conditions.length ? form.medical_conditions.join(', ') : null,
      allergies: form.allergies.length ? form.allergies.join(', ') : null,
      source_channel: form.source_channel || null,
      appointment_channel: form.appointment_channel || null,
      special_remarks: form.special_remarks.trim() || null,
      updated_at: new Date().toISOString(),
    }

    const trackFields = ['nationality_type', 'first_name', 'middle_name', 'last_name', 'nickname', 'gender', 'date_of_birth', 'id_number', 'nationality', 'phone', 'phone_alt', 'email', 'line_id', 'facebook', 'address_no', 'address_lane', 'address_moo', 'address_road', 'address_tambon', 'address_amphoe', 'address_province', 'address_zip', 'medical_conditions', 'allergies', 'source_channel', 'appointment_channel', 'special_remarks']

    const changes: Record<string, unknown> = {}
    for (const f of trackFields) {
      const oldVal = (member as Record<string, unknown>)[f]
      const newVal = updateData[f]
      if (oldVal !== newVal) changes[f] = { old: oldVal ?? null, new: newVal ?? null }
    }

    if (Object.keys(changes).length === 0) { onClose(); return }

    const { data: updated, error: updateErr } = await supabase
      .from('members').update(updateData).eq('id', member.id).select().single()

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

  const sourceChannels = dropdowns['source_channel'] ?? []
  const appointmentChannels = dropdowns['appointment_channel'] ?? []

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <p className="font-bold text-gray-900">แก้ไขข้อมูล HN</p>
            <p className="text-xs font-mono text-indigo-500 mt-0.5 select-all">{member.member_code}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-6 space-y-6">
            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600 whitespace-pre-wrap">{error}</div>
            )}

            {/* ข้อมูลพื้นฐาน */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-2">ข้อมูลพื้นฐาน</h3>

              <Field label="ประเภท">
                <div className="flex gap-3">
                  {(['thai', 'foreign'] as const).map(t => (
                    <label key={t} className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="nationality_type" value={t} checked={form.nationality_type === t} onChange={() => set('nationality_type', t)} className="text-indigo-600" />
                      <span className="text-sm text-gray-700">{t === 'thai' ? 'คนไทย' : 'ต่างชาติ'}</span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="ชื่อ" required>
                <input type="text" value={form.first_name} onChange={e => set('first_name', e.target.value)} placeholder="ชื่อจริง" className={inputCls} />
              </Field>

              <Field label="ชื่อกลาง">
                <input type="text" value={form.middle_name} onChange={e => set('middle_name', e.target.value)} placeholder="ชื่อกลาง (ถ้ามี)" className={inputCls} />
              </Field>

              <Field label="นามสกุล" required>
                <input type="text" value={form.last_name} onChange={e => set('last_name', e.target.value)} placeholder="นามสกุล" className={inputCls} />
              </Field>

              <Field label="ชื่อเล่น">
                <input type="text" value={form.nickname} onChange={e => set('nickname', e.target.value)} placeholder="ชื่อเล่น" className={inputCls} />
              </Field>

              <Field label="เพศ">
                <div className="flex gap-4">
                  {(['male', 'female'] as const).map(g => (
                    <label key={g} className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="gender" value={g} checked={form.gender === g} onChange={() => set('gender', g)} className="text-indigo-600" />
                      <span className="text-sm text-gray-700">{g === 'male' ? 'ชาย' : 'หญิง'}</span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="วัน/เดือน/ปีเกิด (ค.ศ.)">
                <div className="flex items-center gap-2">
                  <input type="number" value={form.dob_day} onChange={e => set('dob_day', e.target.value)} placeholder="วัน" min={1} max={31} className={`${inputCls} w-20 text-center`} />
                  <span className="text-gray-400 text-sm">/</span>
                  <select value={form.dob_month} onChange={e => set('dob_month', e.target.value)} className={`${selectCls} w-40`}>
                    <option value="">— เดือน —</option>
                    {MONTHS.map(m => <option key={m.value} value={String(m.value)}>{m.label}</option>)}
                  </select>
                  <span className="text-gray-400 text-sm">/</span>
                  <input type="number" value={form.dob_year} onChange={e => set('dob_year', e.target.value)} placeholder="ปี ค.ศ." min={1900} max={new Date().getFullYear()} className={`${inputCls} w-28 text-center`} />
                </div>
              </Field>

              <Field label={form.nationality_type === 'thai' ? 'เลขบัตรประชาชน' : 'เลขพาสปอร์ต'}>
                <div>
                  <input
                    type="text" inputMode={form.nationality_type === 'thai' ? 'numeric' : 'text'}
                    value={form.id_number}
                    onChange={e => set('id_number', form.nationality_type === 'thai' ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}
                    placeholder={form.nationality_type === 'thai' ? '13 หลัก' : 'Passport number'}
                    maxLength={form.nationality_type === 'thai' ? 13 : 20}
                    className={`${inputCls} ${idNumberError ? 'border-red-400 bg-red-50' : ''}`}
                  />
                  {idNumberError && <p className="text-xs text-red-500 mt-1.5">{idNumberError}</p>}
                  {checkingIdNumber && !idNumberError && <p className="text-xs text-gray-400 mt-1.5">กำลังตรวจสอบ...</p>}
                </div>
              </Field>

              <Field label="สัญชาติ">
                <select value={form.nationality} onChange={e => set('nationality', e.target.value)} className={selectCls}>
                  <option value="">— เลือก —</option>
                  {NATIONALITY_LIST.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
            </section>

            {/* ช่องทางติดต่อ */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-2">ช่องทางติดต่อ</h3>
              <Field label="เบอร์โทรหลัก">
                <PhoneInput value={form.phone_main} onChange={v => set('phone_main', v)} />
              </Field>
              <Field label="เบอร์โทรสำรอง">
                <PhoneInput value={form.phone_alt} onChange={v => set('phone_alt', v)} />
              </Field>
              <Field label="Email">
                <input type="text" value={form.email} onChange={e => set('email', e.target.value)} placeholder="user@example.com" className={inputCls} />
              </Field>
              <Field label="Line ID">
                <input type="text" value={form.line_id} onChange={e => set('line_id', e.target.value)} placeholder="@lineid" className={inputCls} />
              </Field>
              <Field label="Facebook">
                <input type="text" value={form.facebook} onChange={e => set('facebook', e.target.value)} placeholder="ชื่อ Facebook" className={inputCls} />
              </Field>
            </section>

            {/* ที่อยู่ */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-2">ที่อยู่</h3>

              <Field label="จังหวัด">
                {form.nationality_type === 'thai' ? (
                  <select value={form.address_province} onChange={e => handleProvinceChange(e.target.value)} className={selectCls}>
                    <option value="">— เลือกจังหวัด —</option>
                    {THAI_PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                ) : (
                  <input type="text" value={form.address_province} onChange={e => set('address_province', e.target.value)} placeholder="Province" maxLength={20} className={inputCls} />
                )}
              </Field>

              <Field label="อำเภอ/เขต">
                {form.nationality_type === 'thai' ? (
                  amphoeDropdownOpts.length > 0 ? (
                    <select value={form.address_amphoe} onChange={e => handleAmphoeDropdownChange(e.target.value)} className={selectCls}>
                      <option value="">— เลือกอำเภอ/เขต —</option>
                      {amphoeDropdownOpts.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  ) : (
                    <input disabled value="" placeholder="เลือกจังหวัดก่อน" className={`${inputCls} bg-gray-50 text-gray-400 cursor-not-allowed`} />
                  )
                ) : (
                  <input type="text" value={form.address_amphoe} onChange={e => set('address_amphoe', e.target.value)} placeholder="Amphoe / District" maxLength={20} className={inputCls} />
                )}
              </Field>

              <Field label="ตำบล/แขวง">
                {form.nationality_type === 'thai' ? (
                  tambonDropdownOpts.length > 0 ? (
                    <select value={form.address_tambon} onChange={e => handleTambonDropdownChange(e.target.value)} className={selectCls}>
                      <option value="">— เลือกตำบล/แขวง —</option>
                      {tambonDropdownOpts.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ) : (
                    <input disabled value="" placeholder={form.address_amphoe ? 'ไม่มีข้อมูลตำบล' : 'เลือกอำเภอก่อน'} className={`${inputCls} bg-gray-50 text-gray-400 cursor-not-allowed`} />
                  )
                ) : (
                  <input type="text" value={form.address_tambon} onChange={e => set('address_tambon', e.target.value)} placeholder="Tambon / Sub-district" maxLength={20} className={inputCls} />
                )}
              </Field>

              <Field label="รหัสไปรษณีย์">
                <div ref={pickerRef} className="relative">
                  <input
                    type="text" inputMode="numeric"
                    value={form.address_zip}
                    onChange={e => handleZipChange(e.target.value)}
                    onFocus={handleZipFocus}
                    placeholder="10100" maxLength={5} className={inputCls}
                  />
                  {form.nationality_type === 'thai' && !form.address_province && (
                    <p className="text-[11px] text-gray-400 mt-1">กรอก 5 หลัก → picker เลือกอำเภอ/ตำบล ได้เลย</p>
                  )}
                  {picker.step && (
                    <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-100">
                        <div className="flex items-center gap-2">
                          {picker.step === 'tambon' && (
                            <button type="button" onClick={() => setPicker(p => ({ ...p, step: 'amphoe', tambonOptions: [], selectedAmphoe: '' }))} className="text-gray-400 hover:text-gray-600">
                              <ChevronLeft size={14} />
                            </button>
                          )}
                          <span className="text-xs font-semibold text-gray-600">
                            {picker.step === 'amphoe' ? 'เลือกอำเภอ/เขต' : `เลือกตำบล/แขวง — ${picker.selectedAmphoe}`}
                          </span>
                        </div>
                        <button type="button" onClick={() => setPicker(PICKER_CLOSED)} className="text-gray-400 hover:text-gray-600">
                          <X size={14} />
                        </button>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {picker.step === 'amphoe' && picker.amphoeOptions.map(amphoe => (
                          <button key={amphoe} type="button" onClick={() => handleAmphoeSelect(amphoe)} className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 border-b border-gray-50 last:border-0">
                            {amphoe}
                          </button>
                        ))}
                        {picker.step === 'tambon' && picker.tambonOptions.map(entry => (
                          <button key={entry.district} type="button" onClick={() => handleTambonSelect(entry)} className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 border-b border-gray-50 last:border-0">
                            {entry.district}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Field>

              <Field label="บ้านเลขที่">
                <input type="text" value={form.address_no} onChange={e => set('address_no', e.target.value)} placeholder="เลขที่" maxLength={20} className={inputCls} />
              </Field>
              <Field label="ซอย/ตรอก">
                <input type="text" value={form.address_lane} onChange={e => set('address_lane', e.target.value)} placeholder="ซอย" maxLength={20} className={inputCls} />
              </Field>
              <Field label="หมู่">
                <input type="text" value={form.address_moo} onChange={e => set('address_moo', e.target.value)} placeholder="หมู่" maxLength={20} className={inputCls} />
              </Field>
              <Field label="ถนน">
                <input type="text" value={form.address_road} onChange={e => set('address_road', e.target.value)} placeholder="ถนน" maxLength={20} className={inputCls} />
              </Field>
            </section>

            {/* ข้อมูลสุขภาพ */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-2">ข้อมูลสุขภาพ</h3>
              <Field label="โรคประจำตัว">
                <TagInput tags={form.medical_conditions} onChange={v => set('medical_conditions', v)} placeholder="พิมพ์แล้วกด + หรือ Enter" />
              </Field>
              <Field label="แพ้ยา/อาหาร">
                <TagInput tags={form.allergies} onChange={v => set('allergies', v)} placeholder="พิมพ์แล้วกด + หรือ Enter" />
              </Field>
            </section>

            {/* แหล่งที่มา */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-2">แหล่งที่มา</h3>
              <Field label="รู้จักจาก">
                {sourceChannels.length > 0 ? (
                  <select value={form.source_channel} onChange={e => set('source_channel', e.target.value)} className={selectCls}>
                    <option value="">— เลือก —</option>
                    {sourceChannels.map(s => <option key={s.id} value={s.value}>{s.label}</option>)}
                  </select>
                ) : (
                  <input type="text" value={form.source_channel} onChange={e => set('source_channel', e.target.value)} placeholder="รู้จักจาก..." className={inputCls} />
                )}
              </Field>
              <Field label="สะดวกให้ติดต่อผ่าน">
                {appointmentChannels.length > 0 ? (
                  <select value={form.appointment_channel} onChange={e => set('appointment_channel', e.target.value)} className={selectCls}>
                    <option value="">— เลือก —</option>
                    {appointmentChannels.map(a => <option key={a.id} value={a.value}>{a.label}</option>)}
                  </select>
                ) : (
                  <input type="text" value={form.appointment_channel} onChange={e => set('appointment_channel', e.target.value)} placeholder="ช่องทางติดต่อ..." className={inputCls} />
                )}
              </Field>
              <Field label="หมายเหตุ">
                <textarea
                  value={form.special_remarks}
                  onChange={e => set('special_remarks', e.target.value.slice(0, 200))}
                  maxLength={200} placeholder="หมายเหตุพิเศษ" rows={3}
                  className={`${inputCls} resize-none`}
                />
              </Field>
            </section>
          </div>
        </div>

        <div className="border-t bg-white px-6 py-4 flex gap-2 justify-end">
          <button onClick={onClose} className="rounded-xl border border-gray-200 py-2.5 px-4 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
            ยกเลิก
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-xl bg-indigo-600 py-2.5 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Transaction History ──────────────────────────────────────────────────────

interface PurchaseRecord {
  id: string
  contract_no: string | null
  receipt_no: string | null
  created_at: string
  total: number | null
  status: string
  voided_at: string | null
  void_reason: string | null
  converted_at: string | null
  convert_remark: string | null
  transaction_items: { display_name: string | null; sku_name: string | null; qty: number | null; unit: string | null }[]
}

interface JobOrderRecord {
  id: string
  job_order_no: string | null
  created_at: string
  doctor_id: string | null
  job_order_items: { sku_name: string | null; qty_used: number | null; unit_value: string | null }[]
  job_order_therapists: { therapist_id: string }[]
  job_order_item_tasks: { staff_id: string; staff_role: string }[]
}

interface OpdRecord {
  id: string
  opd_id: string | null
  created_at: string
  notes: string | null
  status: string | null
  void_reason: string | null
  opd_visit_purposes: { purpose: string }[]
  opd_visit_transactions: { transaction_id: string }[]
  opd_visit_job_orders: { job_order_id: string }[]
}

interface OpdDetail {
  receipts: { receipt_no: string | null; items: string[] }[]
  jobOrders: { job_order_no: string | null; services: string[] }[]
}

function TransactionHistory({ member }: { member: Member }) {
  const supabase = createClient()
  const { handleDbError } = useAlert()
  const todayISO = () => new Date().toISOString().slice(0, 10)
  const daysAgoISO = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)

  const [tab, setTab] = useState<'purchase' | 'joborder' | 'opd'>('purchase')
  const [from, setFrom] = useState(daysAgoISO(7))
  const [to, setTo] = useState(todayISO())
  const [loading, setLoading] = useState(false)

  const [purchases, setPurchases] = useState<PurchaseRecord[]>([])
  const [jobOrders, setJobOrders] = useState<JobOrderRecord[]>([])
  const [staffMap, setStaffMap] = useState<Record<string, string>>({})
  const [opds, setOpds] = useState<OpdRecord[]>([])
  const [expandedOpd, setExpandedOpd] = useState<string | null>(null)
  const [opdDetails, setOpdDetails] = useState<Record<string, OpdDetail>>({})
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set())

  async function fetchPurchases() {
    setLoading(true)
    const { data, error } = await supabase
      .from('transactions')
      .select('id, contract_no, receipt_no, created_at, total, status, voided_at, void_reason, converted_at, convert_remark, transaction_items(display_name, sku_name, qty, unit)')
      .eq('member_id', member.id)
      .in('status', ['pending_approval', 'confirmed', 'void', 'converted'])
      .or('receipt_no.not.is.null,status.eq.pending_approval')
      .gte('created_at', from + 'T00:00:00+07:00')
      .lte('created_at', to + 'T23:59:59+07:00')
      .order('created_at', { ascending: false })
    setLoading(false)
    if (error) return
    setPurchases((data ?? []) as PurchaseRecord[])
  }

  async function fetchJobOrders() {
    setLoading(true)
    const [joRes, staffRes] = await Promise.all([
      supabase
        .from('job_orders')
        .select('id, job_order_no, created_at, doctor_id, job_order_items(sku_name, qty_used, unit_value), job_order_therapists(therapist_id), job_order_item_tasks(staff_id, staff_role)')
        .eq('member_id', member.id)
        .in('status', ['confirmed', 'finish'])
        .gte('created_at', from + 'T00:00:00+07:00')
        .lte('created_at', to + 'T23:59:59+07:00')
        .order('created_at', { ascending: false }),
      supabase.from('clinic_staff').select('id, name, role'),
    ])
    setLoading(false)
    if (joRes.error) return
    if (staffRes.error) handleDbError(staffRes.error, 'โหลดรายชื่อพนักงาน')
    const map: Record<string, string> = {}
    for (const s of staffRes.data ?? []) map[s.id] = s.name ?? s.id
    setStaffMap(map)
    setJobOrders((joRes.data ?? []) as JobOrderRecord[])
  }

  async function fetchOpds() {
    setLoading(true)
    const { data, error } = await supabase
      .from('opd_visits')
      .select('id, opd_id, created_at, notes, status, void_reason, opd_visit_purposes(purpose), opd_visit_transactions(transaction_id), opd_visit_job_orders(job_order_id)')
      .eq('member_id', member.id)
      .gte('created_at', from + 'T00:00:00+07:00')
      .lte('created_at', to + 'T23:59:59+07:00')
      .order('created_at', { ascending: false })
    setLoading(false)
    if (error) return
    setOpds((data ?? []) as OpdRecord[])
  }

  async function fetchOpdDetail(opdId: string, txIds: string[], joIds: string[]) {
    const [txRes, joRes] = await Promise.all([
      txIds.length > 0
        ? supabase.from('transactions').select('id, receipt_no, transaction_items(display_name, sku_name, qty, unit)').in('id', txIds)
        : Promise.resolve({ data: [] as { id: string; receipt_no: string | null; transaction_items: { display_name: string | null; sku_name: string | null; qty: number | null; unit: string | null }[] }[] }),
      joIds.length > 0
        ? supabase.from('job_orders').select('id, job_order_no, job_order_items(sku_name, qty_used)').in('id', joIds)
        : Promise.resolve({ data: [] as { id: string; job_order_no: string | null; job_order_items: { sku_name: string | null; qty_used: number | null }[] }[] }),
    ])
    const receipts = (txRes.data ?? []).map((t) => ({
      receipt_no: t.receipt_no,
      items: (t.transaction_items ?? []).map((i) => `${i.display_name ?? i.sku_name ?? ''} ×${i.qty ?? ''} ${i.unit ?? ''}`),
    }))
    const jobOrderDetails = (joRes.data ?? []).map((j) => ({
      job_order_no: j.job_order_no,
      services: (j.job_order_items ?? []).map((i) => `${i.sku_name ?? ''} ×${i.qty_used ?? ''}`),
    }))
    setOpdDetails(prev => ({ ...prev, [opdId]: { receipts, jobOrders: jobOrderDetails } }))
  }

  useEffect(() => {
    if (tab === 'purchase') fetchPurchases()
    else if (tab === 'joborder') fetchJobOrders()
    else fetchOpds()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, from, to])

  // Realtime: while OPD tab is open, reflect new sales/visits for this member immediately
  useEffect(() => {
    if (tab !== 'opd') return
    const channel = supabase
      .channel(`opd-history-${member.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'opd_visits', filter: `member_id=eq.${member.id}` }, () => fetchOpds())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `member_id=eq.${member.id}` }, () => fetchOpds())
      .subscribe()
    const poll = setInterval(() => fetchOpds(), 15000)
    return () => { supabase.removeChannel(channel); clearInterval(poll) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, member.id])

  const tabs = [
    ['purchase', 'ประวัติการซื้อ'],
    ['joborder', 'ประวัติการใช้บริการ'],
    ['opd', 'ประวัติ OPD'],
  ] as const

  const OPD_TAG_ORDER = ['purchase', 'joborder', 'consult', 'follow_up', 'void'] as const
  const OPD_TAG_LABEL: Record<string, string> = {
    purchase: 'ซื้อสินค้า', joborder: 'ใช้บริการ', consult: 'ปรึกษา', follow_up: 'ติดตามผล', void: 'ยกเลิก',
  }
  const filteredOpds = opds.filter(o =>
    selectedTags.size === 0
    || (o.status === 'void' && selectedTags.has('void'))
    || o.opd_visit_purposes?.some(p => selectedTags.has(p.purpose))
  )

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {tabs.map(([key, label]) => (
          <button key={key} type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${tab === key ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-gray-500">
        <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-gray-900 text-xs" />
        <span>—</span>
        <input type="date" value={to} onChange={e => setTo(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-gray-900 text-xs" />
      </div>

      {loading && <p className="text-center text-xs text-gray-400 py-4">กำลังโหลด...</p>}

      {!loading && tab === 'purchase' && (
        purchases.length === 0
          ? <p className="text-center text-xs text-gray-400 py-4">ไม่มีรายการในช่วงนี้</p>
          : <div className="space-y-3">
              {purchases.map(p => (
                <div key={p.id} className="rounded-xl border border-gray-200 p-3 text-sm">
                  <div className="flex justify-between items-center mb-1">
                    <span className="flex items-center gap-2">
                      {p.status === 'pending_approval'
                        ? <span className="font-medium text-gray-800">เลขที่ (CC): {p.contract_no}</span>
                        : <span className="font-medium text-gray-800">Receipt: {p.receipt_no}</span>}
                      {p.status === 'pending_approval' && <span className="text-[10px] bg-amber-50 text-amber-600 border border-amber-200 rounded-full px-2 py-0.5">รออนุมัติ</span>}
                      {p.status === 'void' && <span className="text-[10px] bg-red-50 text-red-600 border border-red-200 rounded-full px-2 py-0.5">ยกเลิก</span>}
                      {p.status === 'converted' && <span className="text-[10px] bg-violet-50 text-violet-600 border border-violet-200 rounded-full px-2 py-0.5">Convert</span>}
                      {p.status === 'confirmed' && <span className="text-[10px] bg-green-50 text-green-600 border border-green-200 rounded-full px-2 py-0.5">ปกติ</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      {p.status === 'pending_approval' && !(p.contract_no ?? '').startsWith('CP') && (
                        <button onClick={() => window.open(`/frontend/pos/invoice/${p.id}`, '_blank')}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors">
                          <Printer size={12} /> พิมพ์ใบแจ้งหนี้
                        </button>
                      )}
                      <span className="text-xs text-gray-400">{new Date(p.created_at).toLocaleDateString('th-TH')}</span>
                    </span>
                  </div>
                  <ul className="text-xs text-gray-600 space-y-0.5">
                    {p.transaction_items.map((item, i) => (
                      <li key={i}>{item.display_name ?? item.sku_name} ×{item.qty} {item.unit}</li>
                    ))}
                  </ul>
                  {p.status === 'void' && p.void_reason && <p className="text-[11px] text-red-500 mt-1">เหตุผลยกเลิก: {p.void_reason}</p>}
                  {p.status === 'converted' && p.convert_remark && <p className="text-[11px] text-violet-500 mt-1">หมายเหตุ Convert: {p.convert_remark}</p>}
                </div>
              ))}
            </div>
      )}

      {!loading && tab === 'joborder' && (
        jobOrders.length === 0
          ? <p className="text-center text-xs text-gray-400 py-4">ไม่มีรายการในช่วงนี้</p>
          : <div className="space-y-3">
              {jobOrders.map(jo => {
                const doctorSet = new Set<string>()
                const therapistSet = new Set<string>()
                if (jo.doctor_id) doctorSet.add(jo.doctor_id)
                for (const t of jo.job_order_item_tasks) {
                  if (t.staff_role === 'doctor') doctorSet.add(t.staff_id)
                  else if (t.staff_role === 'therapist') therapistSet.add(t.staff_id)
                }
                for (const t of jo.job_order_therapists) therapistSet.add(t.therapist_id)
                return (
                  <div key={jo.id} className="rounded-xl border border-gray-200 p-3 text-sm">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-medium text-gray-800">JO: {jo.job_order_no}</span>
                      <span className="text-xs text-gray-400">{new Date(jo.created_at).toLocaleDateString('th-TH')}</span>
                    </div>
                    <p className="text-xs text-gray-500 mb-1">
                      แพทย์ {doctorSet.size} คน, ผู้ช่วยแพทย์ {therapistSet.size} คน
                    </p>
                    <ul className="text-xs text-gray-600 space-y-0.5">
                      {jo.job_order_items.map((item, i) => (
                        <li key={i}>{item.sku_name} ×{item.qty_used}</li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
      )}

      {!loading && tab === 'opd' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {OPD_TAG_ORDER.map(t => {
              const active = selectedTags.has(t)
              return (
                <button key={t} type="button"
                  onClick={() => setSelectedTags(prev => {
                    const next = new Set(prev)
                    if (next.has(t)) next.delete(t); else next.add(t)
                    return next
                  })}
                  className={`text-[11px] rounded-full px-2.5 py-0.5 border transition-colors ${active ? (t === 'void' ? 'bg-red-600 text-white border-red-600' : 'bg-violet-600 text-white border-violet-600') : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
                  {OPD_TAG_LABEL[t]}
                </button>
              )
            })}
          </div>
          {filteredOpds.length === 0
          ? <p className="text-center text-xs text-gray-400 py-4">ไม่มีรายการในช่วงนี้</p>
          : <div className="space-y-3">
              {filteredOpds.map(opd => {
                const isExpanded = expandedOpd === opd.id
                const isVoid = opd.status === 'void'
                return (
                  <div key={opd.id} className="rounded-xl border border-gray-200 p-3 text-sm">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-medium text-gray-800">OPD: {opd.opd_id}</span>
                      <span className="text-xs text-gray-400">{new Date(opd.created_at).toLocaleDateString('th-TH')}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mb-1">
                      {isVoid
                        ? <span className="text-[10px] bg-red-50 text-red-600 border border-red-200 rounded-full px-2 py-0.5">ยกเลิก</span>
                        : opd.opd_visit_purposes.map((p, i) => (
                            <span key={i} className="text-[10px] bg-blue-50 text-blue-600 border border-blue-200 rounded-full px-2 py-0.5">{OPD_TAG_LABEL[p.purpose] ?? p.purpose}</span>
                          ))}
                    </div>
                    {isVoid && opd.void_reason && <p className="text-[11px] text-red-500 mb-1">เหตุผลยกเลิก: {opd.void_reason}</p>}
                    {opd.notes && <p className="text-xs text-gray-500 mb-1">{opd.notes}</p>}
                    <button type="button"
                      onClick={async () => {
                        if (isExpanded) { setExpandedOpd(null); return }
                        setExpandedOpd(opd.id)
                        if (!opdDetails[opd.id]) {
                          await fetchOpdDetail(
                            opd.id,
                            opd.opd_visit_transactions.map(t => t.transaction_id),
                            opd.opd_visit_job_orders.map(j => j.job_order_id),
                          )
                        }
                      }}
                      className="text-xs text-violet-600 hover:underline">
                      {isExpanded ? 'ย่อ' : 'ดูรายละเอียด'}
                    </button>
                    {isExpanded && opdDetails[opd.id] && (
                      <div className="mt-2 space-y-1 pl-2 border-l-2 border-violet-200">
                        {opdDetails[opd.id].receipts.map((r, i) => (
                          <div key={i} className="text-xs">
                            <span className="font-medium text-gray-700">Receipt: {r.receipt_no}</span>
                            <ul className="text-gray-500 pl-2">{r.items.map((item, j) => <li key={j}>{item}</li>)}</ul>
                          </div>
                        ))}
                        {opdDetails[opd.id].jobOrders.map((j, i) => (
                          <div key={i} className="text-xs">
                            <span className="font-medium text-gray-700">JO: {j.job_order_no}</span>
                            <ul className="text-gray-500 pl-2">{j.services.map((s, k) => <li key={k}>{s}</li>)}</ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>}
        </div>
      )}
    </div>
  )
}

// ─── Customers Page ───────────────────────────────────────────────────────────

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
          perms={perms}
          onClose={() => setSelected(null)}
          onEditRequest={() => setEditOpen(true)}
          router={router}
        />
      )}

      <div className="border-b bg-white px-5 py-4 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">ลูกค้า</h1>
          {perms !== null && can(perms, FRONTEND_FEATURES.CREATE_MEMBER) && (
            <button
              onClick={() => router.push('/frontend/members/new')}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
            >
              <Plus size={15} />
              เปิด HN
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="ค้นหา ชื่อ / HN / เบอร์โทร / บัตรประชาชน..."
              className="w-full rounded-lg border border-gray-300 bg-white pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div className="flex bg-gray-100 rounded-lg p-0.5 gap-0.5 flex-shrink-0">
            <button onClick={() => setTodayOnly(false)} className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${!todayOnly ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}>
              ทั้งหมด
            </button>
            <button onClick={() => setTodayOnly(true)} className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${todayOnly ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}>
              วันนี้
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-5 py-4">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : members.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-gray-400">
            <p className="text-sm">{search ? 'ไม่พบ HN ที่ค้นหา' : todayOnly ? 'ยังไม่มี HN เปิดวันนี้' : 'ยังไม่มีข้อมูล'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
            {members.map(m => (
              <MemberCard key={m.id} m={m} onClick={() => { setSelected(m); setEditOpen(false) }} />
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

// ─── Profile Tab ──────────────────────────────────────────────────────────────

function ProfileTab({ member }: { member: Member }) {
  const m = member as Member & { phone_alt?: string | null; created_by_username?: string | null; date_of_birth?: string | null }

  const createdAt = member.created_at
    ? new Date(member.created_at).toLocaleString('th-TH', {
        timeZone: 'Asia/Bangkok', year: 'numeric', month: 'short', day: 'numeric',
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
