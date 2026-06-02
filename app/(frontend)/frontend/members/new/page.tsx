'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Save, Plus, X as XIcon } from 'lucide-react'
import type { Tables } from '@/types/database'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'

type Branch = Tables<'branches'>
type DropdownConfig = Tables<'dropdown_configs'>

const EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'custom']

const NATIONALITY_LIST = [
  'Thai',
  'American',
  'Australian',
  'Bangladeshi',
  'British',
  'Burmese',
  'Cambodian',
  'Canadian',
  'Chinese',
  'Danish',
  'Dutch',
  'Filipino',
  'Finnish',
  'French',
  'German',
  'Indian',
  'Indonesian',
  'Irish',
  'Israeli',
  'Italian',
  'Japanese',
  'Korean',
  'Laotian',
  'Malaysian',
  'Mexican',
  'New Zealander',
  'Norwegian',
  'Pakistani',
  'Portuguese',
  'Russian',
  'Saudi Arabian',
  'Singaporean',
  'Spanish',
  'Swedish',
  'Swiss',
  'Taiwanese',
  'Turkish',
  'Ukrainian',
  'Vietnamese',
]

const COUNTRY_CODES = [
  { code: '+66', flag: '🇹🇭', label: 'TH', strip0: true },
  { code: '+1',  flag: '🇺🇸', label: 'US', strip0: false },
  { code: '+44', flag: '🇬🇧', label: 'GB', strip0: false },
  { code: '+81', flag: '🇯🇵', label: 'JP', strip0: false },
  { code: '+82', flag: '🇰🇷', label: 'KR', strip0: false },
  { code: '+86', flag: '🇨🇳', label: 'CN', strip0: false },
  { code: '+60', flag: '🇲🇾', label: 'MY', strip0: false },
  { code: '+65', flag: '🇸🇬', label: 'SG', strip0: false },
]

interface PhoneField {
  countryCode: string
  number: string
}

interface FormData {
  nationality_type: 'thai' | 'foreign'
  first_name: string
  middle_name: string
  last_name: string
  nickname: string
  gender: string
  dob_day: string
  dob_month: string
  dob_year: string
  id_number: string
  nationality: string
  phone_main: PhoneField
  phone_alt: PhoneField
  email_local: string
  email_domain: string
  email_domain_custom: string
  line_id: string
  facebook: string
  address_no: string
  address_lane: string
  address_moo: string
  address_road: string
  address_tambon: string
  address_amphoe: string
  address_province: string
  address_zip: string
  medical_conditions: string[]
  allergies: string[]
  source_channel: string
  appointment_channel: string
  special_remarks: string
  branch_id: string
}

const INITIAL: FormData = {
  nationality_type: 'thai',
  first_name: '',
  middle_name: '',
  last_name: '',
  nickname: '',
  gender: '',
  dob_day: '',
  dob_month: '',
  dob_year: '',
  id_number: '',
  nationality: 'Thai',
  phone_main: { countryCode: '+66', number: '' },
  phone_alt: { countryCode: '+66', number: '' },
  email_local: '',
  email_domain: '',
  email_domain_custom: '',
  line_id: '',
  facebook: '',
  address_no: '',
  address_lane: '',
  address_moo: '',
  address_road: '',
  address_tambon: '',
  address_amphoe: '',
  address_province: '',
  address_zip: '',
  medical_conditions: [],
  allergies: [],
  source_channel: '',
  appointment_channel: '',
  special_remarks: '',
  branch_id: '',
}

function buildDatePrefix(branchCode: string): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `CU${branchCode}${yy}${mm}${dd}`
}

async function generateMemberCode(supabase: ReturnType<typeof import('@/lib/supabase-browser').createClient>, branchCode: string): Promise<string> {
  const prefix = buildDatePrefix(branchCode)
  // Atomic, self-seeding sequence at the DB layer — prevents duplicate HN/member_code
  // when two staff register members at the same instant.
  const { data, error } = await supabase.rpc('next_doc_no', {
    p_key: prefix,
    p_table: 'members',
    p_col: 'member_code',
  })
  if (error) throw error
  return `${prefix}${String(data).padStart(5, '0')}`
}

function buildPhone(field: PhoneField): string | null {
  if (!field.number.trim()) return null
  return `${field.countryCode}${field.number.trim()}`
}

function buildEmail(local: string, domain: string, custom: string): string | null {
  const l = local.trim()
  if (!l) return null
  const d = domain === 'custom' ? custom.trim() : domain
  if (!d) return null
  return `${l}@${d}`
}

function sanitizePhone(value: string, countryCode: string, strip0: boolean): string {
  const digits = value.replace(/\D/g, '')
  if (strip0 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

function TagInput({ tags, onChange, placeholder }: { tags: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [input, setInput] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  const add = () => {
    const v = input.trim()
    if (v && !tags.includes(v)) onChange([...tags, v])
    setInput('')
    ref.current?.focus()
  }

  const remove = (i: number) => onChange(tags.filter((_, idx) => idx !== i))

  return (
    <div className="space-y-2">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs text-indigo-700">
              {t}
              <button type="button" onClick={() => remove(i)} className="text-indigo-400 hover:text-indigo-600">
                <XIcon size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          ref={ref}
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          placeholder={placeholder}
          className={inputCls}
        />
        <button
          type="button"
          onClick={add}
          className="flex-shrink-0 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-indigo-600 hover:bg-indigo-100 transition-colors"
        >
          <Plus size={15} />
        </button>
      </div>
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 items-start">
      <label className="text-sm text-gray-500 pt-2 text-right">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <div className="col-span-2">{children}</div>
    </div>
  )
}

const inputCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
const selectCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"

function PhoneInput({
  value,
  onChange,
  placeholder,
}: {
  value: PhoneField
  onChange: (v: PhoneField) => void
  placeholder?: string
}) {
  const country = COUNTRY_CODES.find(c => c.code === value.countryCode) ?? COUNTRY_CODES[0]

  const handleNumber = (raw: string) => {
    const cleaned = sanitizePhone(raw, value.countryCode, country.strip0)
    onChange({ ...value, number: cleaned })
  }

  const handleCountry = (code: string) => {
    const c = COUNTRY_CODES.find(x => x.code === code) ?? COUNTRY_CODES[0]
    const cleaned = sanitizePhone(value.number, code, c.strip0)
    onChange({ countryCode: code, number: cleaned })
  }

  return (
    <div className="flex gap-2">
      <select
        value={value.countryCode}
        onChange={e => handleCountry(e.target.value)}
        className="rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-28"
      >
        {COUNTRY_CODES.map(c => (
          <option key={c.code} value={c.code}>{c.flag} {c.code}</option>
        ))}
      </select>
      <input
        type="text"
        inputMode="numeric"
        value={value.number}
        onChange={e => handleNumber(e.target.value)}
        placeholder={placeholder ?? '831923592'}
        className={inputCls}
        maxLength={15}
      />
    </div>
  )
}

export default function NewMemberPage() {
  const router = useRouter()
  const { branches, selectedBranchId, selectedBranch } = useBranch()
  const [form, setForm] = useState<FormData>(INITIAL)
  const [dropdowns, setDropdowns] = useState<Record<string, DropdownConfig[]>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { handleDbError } = useAlert()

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
    if (selectedBranchId) setForm(f => ({ ...f, branch_id: selectedBranchId }))
  }, [selectedBranchId])

  const previewCode = selectedBranch ? buildDatePrefix(selectedBranch.code) + 'XXXXX' : ''

  const set = useCallback(<K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm(f => {
      const next = { ...f, [key]: value }
      if (key === 'nationality_type') {
        next.nationality = value === 'thai' ? 'Thai' : ''
      }
      return next
    })
  }, [])

  const handleBranch = useCallback((id: string) => {
    setForm(f => ({ ...f, branch_id: id }))
  }, [])

  const validate = (): string => {
    if (!form.first_name.trim()) return 'กรุณากรอกชื่อ'
    if (!form.last_name.trim()) return 'กรุณากรอกนามสกุล'
    if (!form.gender) return 'กรุณาระบุเพศ'
    if (!form.id_number.trim()) return 'กรุณากรอกเลขบัตร/พาสปอร์ต'
    if (form.nationality_type === 'thai' && !/^\d{13}$/.test(form.id_number))
      return 'เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก'
    if (!form.branch_id) return 'กรุณาเลือกสาขา'
    if (!form.nationality.trim()) return 'กรุณากรอกสัญชาติ'
    return ''
  }

  const buildDOB = (): string | null => {
    const { dob_day, dob_month, dob_year } = form
    if (!dob_day && !dob_month && !dob_year) return null
    if (!dob_day || !dob_month || !dob_year) return null
    const y = parseInt(dob_year)
    const m = parseInt(dob_month)
    const d = parseInt(dob_day)
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    // DOB year alert
    if (form.dob_year && parseInt(form.dob_year) > 2100) {
      alert('ปีเกิดไม่ถูกต้อง (เกิน ค.ศ. 2100)')
      return
    }
    const err = validate()
    if (err) { setError(err); return }
    setSaving(true)
    setError('')
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()

      const { data: profile } = await supabase
        .from('users')
        .select('username')
        .eq('id', user?.id ?? '')
        .single()

      const branch = branches.find(b => b.id === form.branch_id) ?? selectedBranch
      const memberCode = await generateMemberCode(supabase, branch?.code ?? 'HQ')
      const emailDomain = form.email_domain === 'custom' ? form.email_domain_custom : form.email_domain

      const { error: insertError } = await supabase.from('members').insert({
        member_code: memberCode,
        nationality_type: form.nationality_type,
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(),
        nickname: form.nickname.trim() || null,
        gender: form.gender,
        date_of_birth: buildDOB(),
        id_number: form.id_number.trim(),
        nationality: form.nationality.trim(),
        phone: buildPhone(form.phone_main),
        phone_alt: buildPhone(form.phone_alt),
        email: buildEmail(form.email_local, form.email_domain, emailDomain ?? ''),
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
        branch_id: form.branch_id || selectedBranchId || null,
        created_by: user?.id ?? null,
        created_by_username: profile?.username ?? null,
      })
      if (insertError) throw insertError
      router.push('/frontend/customers')
      router.refresh()
    } catch (e: unknown) {
      handleDbError(e, 'สร้างลูกค้าใหม่')
      setError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด')
    } finally {
      setSaving(false)
    }
  }

  const nationalities = dropdowns['nationality'] ?? []
  const sourceChannels = dropdowns['source_channel'] ?? []
  const appointmentChannels = dropdowns['appointment_channel'] ?? []

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {saving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="rounded-xl bg-white px-6 py-4 text-sm font-semibold text-gray-700 shadow-lg">กำลังบันทึก...</div>
        </div>
      )}
      <div className="border-b bg-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">สร้าง HN</h1>
            {selectedBranch && (
              <p className="text-xs font-mono text-indigo-500 mt-0.5">
                สาขา: {selectedBranch.code} • รหัสจะเป็น {buildDatePrefix(selectedBranch.code)}
                <span className="text-gray-400">NNNNN</span>
              </p>
            )}
          </div>
        </div>
        <button
          type="submit"
          form="member-form"
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          <Save size={15} />
          {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลลูกค้า'}
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <form id="member-form" onSubmit={handleSubmit}>
          <div className="max-w-2xl mx-auto py-8 px-6 space-y-8">

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            {/* ข้อมูลพื้นฐาน */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ข้อมูลพื้นฐาน</h2>

              <Field label="ประเภท" required>
                <div className="flex gap-3">
                  {(['thai', 'foreign'] as const).map(t => (
                    <label key={t} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="nationality_type"
                        value={t}
                        checked={form.nationality_type === t}
                        onChange={() => set('nationality_type', t)}
                        className="text-indigo-600"
                      />
                      <span className="text-sm text-gray-700">
                        {t === 'thai' ? 'คนไทย 🇹🇭' : 'ต่างชาติ 🌏'}
                      </span>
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

              <Field label="เพศ" required>
                <div className="flex gap-4">
                  {(['male', 'female'] as const).map(g => (
                    <label key={g} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value={g}
                        checked={form.gender === g}
                        onChange={() => set('gender', g)}
                        className="text-indigo-600"
                      />
                      <span className="text-sm text-gray-700">{g === 'male' ? 'ชาย' : 'หญิง'}</span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="วัน/เดือน/ปีเกิด (ค.ศ.)">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={form.dob_day}
                    onChange={e => set('dob_day', e.target.value)}
                    placeholder="วัน"
                    min={1} max={31}
                    className={`${inputCls} w-20 text-center`}
                  />
                  <span className="text-gray-400 text-sm">/</span>
                  <input
                    type="number"
                    value={form.dob_month}
                    onChange={e => set('dob_month', e.target.value)}
                    placeholder="เดือน"
                    min={1} max={12}
                    className={`${inputCls} w-20 text-center`}
                  />
                  <span className="text-gray-400 text-sm">/</span>
                  <input
                    type="number"
                    value={form.dob_year}
                    onChange={e => {
                      const v = e.target.value
                      set('dob_year', v)
                      if (v && parseInt(v) > 2100) {
                        alert('ปีเกิดไม่ถูกต้อง (เกิน ค.ศ. 2100)')
                      }
                    }}
                    placeholder="ปี ค.ศ."
                    min={1900} max={2100}
                    className={`${inputCls} w-28 text-center`}
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">ไม่บังคับ — กรอกเป็น ค.ศ. เช่น 15 / 3 / 1990</p>
              </Field>

              <Field label={form.nationality_type === 'thai' ? 'เลขบัตรประชาชน' : 'เลขพาสปอร์ต'} required>
                <input
                  type="text"
                  inputMode={form.nationality_type === 'thai' ? 'numeric' : 'text'}
                  value={form.id_number}
                  onChange={e => {
                    const raw = e.target.value
                    const cleaned = form.nationality_type === 'thai'
                      ? raw.replace(/\D/g, '')
                      : raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
                    set('id_number', cleaned)
                  }}
                  placeholder={form.nationality_type === 'thai' ? '13 หลัก' : 'Passport number'}
                  maxLength={form.nationality_type === 'thai' ? 13 : 20}
                  className={inputCls}
                />
              </Field>

              <Field label="สัญชาติ" required>
                <select value={form.nationality} onChange={e => set('nationality', e.target.value)} className={selectCls}>
                  <option value="">— เลือก —</option>
                  {NATIONALITY_LIST.map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </Field>
            </section>

            {/* ช่องทางติดต่อ */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ช่องทางติดต่อ</h2>

              <Field label="เบอร์โทรหลัก">
                <PhoneInput
                  value={form.phone_main}
                  onChange={v => set('phone_main', v)}
                  placeholder="8311193529"
                />
                <p className="text-xs text-gray-400 mt-1">กรอกตัวเลขเท่านั้น ไม่ต้องใส่ขีด • เลข 0 นำหน้าจะถูกตัดออกอัตโนมัติ</p>
              </Field>

              <Field label="เบอร์โทรสำรอง">
                <PhoneInput
                  value={form.phone_alt}
                  onChange={v => set('phone_alt', v)}
                  placeholder="8311193529"
                />
              </Field>

              <Field label="Email">
                <div className="space-y-2">
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={form.email_local}
                      onChange={e => set('email_local', e.target.value.trim())}
                      placeholder="username"
                      className={`${inputCls} flex-1`}
                    />
                    <span className="text-gray-500 text-sm font-medium">@</span>
                    <select
                      value={form.email_domain}
                      onChange={e => set('email_domain', e.target.value)}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="">— เลือก domain —</option>
                      {EMAIL_DOMAINS.filter(d => d !== 'custom').map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                      <option value="custom">ระบุเอง...</option>
                    </select>
                  </div>
                  {form.email_domain === 'custom' && (
                    <input
                      type="text"
                      value={form.email_domain_custom}
                      onChange={e => set('email_domain_custom', e.target.value.trim())}
                      placeholder="example.com"
                      className={inputCls}
                    />
                  )}
                  {form.email_local && form.email_domain && form.email_domain !== 'custom' && (
                    <p className="text-xs text-indigo-500">{form.email_local}@{form.email_domain}</p>
                  )}
                  {form.email_local && form.email_domain === 'custom' && form.email_domain_custom && (
                    <p className="text-xs text-indigo-500">{form.email_local}@{form.email_domain_custom}</p>
                  )}
                </div>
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
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ที่อยู่</h2>
              <Field label="บ้านเลขที่"><input type="text" value={form.address_no} onChange={e => set('address_no', e.target.value)} placeholder="เลขที่" className={inputCls} /></Field>
              <Field label="ซอย/ตรอก"><input type="text" value={form.address_lane} onChange={e => set('address_lane', e.target.value)} placeholder="ซอย" className={inputCls} /></Field>
              <Field label="หมู่"><input type="text" value={form.address_moo} onChange={e => set('address_moo', e.target.value)} placeholder="หมู่" className={inputCls} /></Field>
              <Field label="ถนน"><input type="text" value={form.address_road} onChange={e => set('address_road', e.target.value)} placeholder="ถนน" className={inputCls} /></Field>
              <Field label="ตำบล/แขวง"><input type="text" value={form.address_tambon} onChange={e => set('address_tambon', e.target.value)} placeholder="ตำบล" className={inputCls} /></Field>
              <Field label="อำเภอ/เขต"><input type="text" value={form.address_amphoe} onChange={e => set('address_amphoe', e.target.value)} placeholder="อำเภอ" className={inputCls} /></Field>
              <Field label="จังหวัด"><input type="text" value={form.address_province} onChange={e => set('address_province', e.target.value)} placeholder="จังหวัด" className={inputCls} /></Field>
              <Field label="รหัสไปรษณีย์"><input type="text" inputMode="numeric" value={form.address_zip} onChange={e => set('address_zip', e.target.value.replace(/\D/g, ''))} placeholder="10100" maxLength={5} className={inputCls} /></Field>
            </section>

            {/* ข้อมูลสุขภาพ */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ข้อมูลสุขภาพ</h2>
              <Field label="โรคประจำตัว">
                <TagInput tags={form.medical_conditions} onChange={v => set('medical_conditions', v)} placeholder="พิมพ์แล้วกด + หรือ Enter" />
              </Field>
              <Field label="แพ้ยา/อาหาร">
                <TagInput tags={form.allergies} onChange={v => set('allergies', v)} placeholder="พิมพ์แล้วกด + หรือ Enter" />
              </Field>
            </section>

            {/* แหล่งที่มา */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">แหล่งที่มา</h2>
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
              <Field label="นัดผ่านช่องทาง">
                {appointmentChannels.length > 0 ? (
                  <select value={form.appointment_channel} onChange={e => set('appointment_channel', e.target.value)} className={selectCls}>
                    <option value="">— เลือก —</option>
                    {appointmentChannels.map(a => <option key={a.id} value={a.value}>{a.label}</option>)}
                  </select>
                ) : (
                  <input type="text" value={form.appointment_channel} onChange={e => set('appointment_channel', e.target.value)} placeholder="ช่องทางการนัด..." className={inputCls} />
                )}
              </Field>
              <Field label="หมายเหตุ">
                <textarea value={form.special_remarks} onChange={e => set('special_remarks', e.target.value)} placeholder="หมายเหตุพิเศษ" rows={3} className={`${inputCls} resize-none`} />
              </Field>
            </section>

            <div className="pb-8" />
          </div>
        </form>
      </div>
    </div>
  )
}
