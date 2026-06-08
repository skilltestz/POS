'use client'

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Save, ChevronLeft as Back, X } from 'lucide-react'
import type { Tables } from '@/types/database'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import {
  loadThaiAddressData,
  getAmphoeByZip,
  getEntriesByZipAmphoe,
  type ThaiEntry,
} from '@/lib/thai-address'
import {
  type PhoneField,
  type PickerState,
  PICKER_CLOSED,
  MONTHS,
  THAI_PROVINCES,
  inputCls,
  selectCls,
  buildPhone,
  buildDOB,
  Field,
  TagInput,
  PhoneInput,
  getNationalityList,
} from '@/lib/member-form-shared'

type DropdownConfig = Tables<'dropdown_configs'>

const EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'custom']

interface FormData {
  nationality_type: 'thai' | 'foreign'
  first_name: string; middle_name: string; last_name: string; nickname: string
  gender: string
  dob_day: string; dob_month: string; dob_year: string
  id_number: string; nationality: string
  phone_main: PhoneField; phone_alt: PhoneField
  email_local: string; email_domain: string; email_domain_custom: string
  line_id: string; facebook: string
  address_no: string; address_lane: string; address_moo: string; address_road: string
  address_zip: string
  address_tambon: string; address_amphoe: string; address_province: string
  medical_conditions: string[]; allergies: string[]
  source_channel: string; appointment_channel: string; special_remarks: string
  branch_id: string
}

const INITIAL: FormData = {
  nationality_type: 'thai',
  first_name: '', middle_name: '', last_name: '', nickname: '',
  gender: '', dob_day: '', dob_month: '', dob_year: '',
  id_number: '', nationality: 'Thai',
  phone_main: { countryCode: '+66', number: '' },
  phone_alt: { countryCode: '+66', number: '' },
  email_local: '', email_domain: '', email_domain_custom: '',
  line_id: '', facebook: '',
  address_no: '', address_lane: '', address_moo: '', address_road: '',
  address_zip: '', address_tambon: '', address_amphoe: '', address_province: '',
  medical_conditions: [], allergies: [],
  source_channel: '', appointment_channel: '', special_remarks: '', branch_id: '',
}

function buildDatePrefix(branchCode: string): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `CU${branchCode}${yy}${mm}${dd}`
}

async function generateMemberCode(
  supabase: ReturnType<typeof import('@/lib/supabase-browser').createClient>,
  branchCode: string,
): Promise<string> {
  const prefix = buildDatePrefix(branchCode)
  const { data, error } = await supabase.rpc('next_doc_no', {
    p_key: prefix, p_table: 'members', p_col: 'member_code',
  })
  if (error) throw error
  return `${prefix}${String(data).padStart(5, '0')}`
}

function buildEmail(local: string, domain: string, custom: string): string | null {
  const l = local.trim()
  if (!l) return null
  const d = domain === 'custom' ? custom.trim() : domain
  if (!d) return null
  return `${l}@${d}`
}

export default function NewMemberPage() {
  const router = useRouter()
  const { branches, selectedBranchId, selectedBranch } = useBranch()
  const [form, setForm] = useState<FormData>(INITIAL)
  const [dropdowns, setDropdowns] = useState<Record<string, DropdownConfig[]>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [idNumberError, setIdNumberError] = useState('')
  const [checkingIdNumber, setCheckingIdNumber] = useState(false)
  const { handleDbError } = useAlert()
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({})
  const idNumberTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [picker, setPicker] = useState<PickerState>(PICKER_CLOSED)
  const [thaiData, setThaiData] = useState<ThaiEntry[]>([])
  const pickerRef = useRef<HTMLDivElement>(null)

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

  useEffect(() => {
    if (form.nationality_type === 'thai' && thaiData.length === 0) {
      loadThaiAddressData().then(data => setThaiData(data))
    }
  }, [form.nationality_type]) // eslint-disable-line react-hooks/exhaustive-deps

  // Duplicate id_number check — debounced + race condition guard via isCurrent flag
  useEffect(() => {
    const id = form.id_number.trim()
    if (!id) {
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
  }, [form.id_number])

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

  const set = useCallback(<K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm(f => {
      const next = { ...f, [key]: value }
      if (key === 'nationality_type') {
        next.nationality = value === 'thai' ? 'Thai' : ''
        next.address_province = ''
      }
      return next
    })
  }, [])

  const validate = (): { msgs: string[]; fields: (string | null)[] } => {
    const msgs: string[] = []
    const fields: (string | null)[] = []

    if (!form.first_name.trim()) { msgs.push('กรุณากรอกชื่อ'); fields.push('first_name') }
    if (!form.last_name.trim()) { msgs.push('กรุณากรอกนามสกุล'); fields.push('last_name') }
    if (!form.gender) { msgs.push('กรุณาระบุเพศ'); fields.push('gender') }
    if (!form.id_number.trim()) {
      msgs.push('กรุณากรอกเลขบัตร/พาสปอร์ต'); fields.push('id_number')
    }
    if (form.nationality_type === 'thai' && form.id_number.trim() && !/^\d{13}$/.test(form.id_number)) {
      msgs.push('เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก'); fields.push('id_number')
    }
    if (!form.branch_id) { msgs.push('กรุณาเลือกสาขา'); fields.push(null) }
    if (!form.nationality.trim()) { msgs.push('กรุณากรอกสัญชาติ'); fields.push('nationality') }

    const hasDay = !!form.dob_day
    const hasMonth = !!form.dob_month
    const hasYear = !!form.dob_year
    if (hasDay || hasMonth || hasYear) {
      if (!hasDay || !hasMonth || !hasYear) {
        msgs.push('วันเกิด: กรอกวัน เดือน และปีให้ครบทั้ง 3 ช่อง'); fields.push(null)
      } else {
        const d = parseInt(form.dob_day)
        const mo = parseInt(form.dob_month)
        const y = parseInt(form.dob_year)
        const currentYear = new Date().getFullYear()
        if (isNaN(d) || d < 1 || d > 31) {
          msgs.push('วันเกิด: วันต้องอยู่ระหว่าง 1–31'); fields.push(null)
        } else if (isNaN(y) || y < 1900 || y > currentYear) {
          msgs.push(`วันเกิด: ปีต้องอยู่ระหว่าง ค.ศ. 1900–${currentYear}`); fields.push(null)
        } else {
          const maxDays = [31, 28 + (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 1 : 0),
            31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
          if (d > maxDays[mo - 1]) {
            msgs.push(`วันเกิด: เดือนที่เลือกมีไม่ถึง ${d} วัน`); fields.push(null)
          }
        }
      }
    }

    return { msgs, fields }
  }

  const amphoeDropdownOpts = useMemo(() => {
    if (!thaiData.length || !form.address_province) return []
    return [...new Set(thaiData.filter(e => e.province === form.address_province).map(e => e.amphoe))].sort()
  }, [thaiData, form.address_province])

  const tambonDropdownOpts = useMemo(() => {
    if (!thaiData.length || !form.address_province || !form.address_amphoe) return []
    return [...new Set(thaiData.filter(e => e.province === form.address_province && e.amphoe === form.address_amphoe).map(e => e.district))].sort()
  }, [thaiData, form.address_province, form.address_amphoe])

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (idNumberError) { alert(idNumberError); return }
    if (checkingIdNumber) { alert('กำลังตรวจสอบเลขบัตรประชาชน...'); return }

    const { msgs: errs, fields: errFields } = validate()
    if (errs.length > 0) {
      setError('ยังไม่ได้กรอกข้อมูลที่บังคับ:\n' + errs.join('\n'))
      const firstField = errFields.find(f => f !== null)
      if (firstField && fieldRefs.current[firstField]) {
        const el = fieldRefs.current[firstField]!
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.focus()
      }
      return
    }

    setSaving(true); setError('')
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = await supabase.from('users').select('username').eq('id', user?.id ?? '').single()
      const branch = branches.find(b => b.id === form.branch_id) ?? selectedBranch
      const memberCode = await generateMemberCode(supabase, branch?.code ?? 'HQ')
      const emailDomain = form.email_domain === 'custom' ? form.email_domain_custom : form.email_domain

      const { error: insertError } = await supabase.from('members').insert({
        member_code: memberCode,
        nationality_type: form.nationality_type,
        first_name: form.first_name.trim(), middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(), nickname: form.nickname.trim() || null,
        gender: form.gender, date_of_birth: buildDOB(form.dob_day, form.dob_month, form.dob_year),
        id_number: form.id_number.trim(), nationality: form.nationality.trim(),
        phone: buildPhone(form.phone_main), phone_alt: buildPhone(form.phone_alt),
        email: buildEmail(form.email_local, form.email_domain, emailDomain ?? ''),
        line_id: form.line_id.trim() || null, facebook: form.facebook.trim() || null,
        address_no: form.address_no.trim() || null, address_lane: form.address_lane.trim() || null,
        address_moo: form.address_moo.trim() || null, address_road: form.address_road.trim() || null,
        address_tambon: form.address_tambon.trim() || null, address_amphoe: form.address_amphoe.trim() || null,
        address_province: form.address_province.trim() || null, address_zip: form.address_zip.trim() || null,
        medical_conditions: form.medical_conditions.length ? form.medical_conditions.join(', ') : null,
        allergies: form.allergies.length ? form.allergies.join(', ') : null,
        source_channel: form.source_channel || null, appointment_channel: form.appointment_channel || null,
        special_remarks: form.special_remarks.trim() || null,
        branch_id: form.branch_id || selectedBranchId || null,
        created_by: user?.id ?? null, created_by_username: profile?.username ?? null,
      })
      if (insertError) throw insertError
      router.push('/frontend/customers'); router.refresh()
    } catch (e: unknown) {
      handleDbError(e, 'สร้างลูกค้าใหม่')
      setError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด')
    } finally { setSaving(false) }
  }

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
          <button onClick={() => router.back()} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors">
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">สร้าง HN</h1>
            {selectedBranch && (
              <p className="text-xs font-mono text-indigo-500 mt-0.5">
                สาขา: {selectedBranch.code} • รหัสจะเป็น {buildDatePrefix(selectedBranch.code)}<span className="text-gray-400">NNNNN</span>
              </p>
            )}
          </div>
        </div>
        <button type="submit" form="member-form" disabled={saving} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
          <Save size={15} />
          {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลลูกค้า'}
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <form id="member-form" onSubmit={handleSubmit}>
          <div className="max-w-2xl mx-auto py-8 px-6 space-y-8">

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600 whitespace-pre-wrap">{error}</div>
            )}

            {/* ข้อมูลพื้นฐาน */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ข้อมูลพื้นฐาน</h2>

              <Field label="ประเภท" required>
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
                <input ref={el => { fieldRefs.current['first_name'] = el }} type="text" value={form.first_name} onChange={e => set('first_name', e.target.value)} placeholder="ชื่อจริง" className={inputCls} />
              </Field>

              <Field label="ชื่อกลาง">
                <input type="text" value={form.middle_name} onChange={e => set('middle_name', e.target.value)} placeholder="ชื่อกลาง (ถ้ามี)" className={inputCls} />
              </Field>

              <Field label="นามสกุล" required>
                <input ref={el => { fieldRefs.current['last_name'] = el }} type="text" value={form.last_name} onChange={e => set('last_name', e.target.value)} placeholder="นามสกุล" className={inputCls} />
              </Field>

              <Field label="ชื่อเล่น">
                <input type="text" value={form.nickname} onChange={e => set('nickname', e.target.value)} placeholder="ชื่อเล่น" className={inputCls} />
              </Field>

              <Field label="เพศ" required>
                <div ref={el => { fieldRefs.current['gender'] = el }} className="flex gap-4">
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
                  <select value={form.dob_month} onChange={e => set('dob_month', e.target.value)} className={`${selectCls} w-44`}>
                    <option value="">— เดือน —</option>
                    {MONTHS.map(m => <option key={m.value} value={String(m.value)}>{m.label}</option>)}
                  </select>
                  <span className="text-gray-400 text-sm">/</span>
                  <input type="number" value={form.dob_year} onChange={e => set('dob_year', e.target.value)} placeholder="ปี ค.ศ." min={1900} max={new Date().getFullYear()} className={`${inputCls} w-28 text-center`} />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">ไม่บังคับ — กรอกเป็น ค.ศ. เช่น 15 / 3 / 1990</p>
              </Field>

              <Field label={form.nationality_type === 'thai' ? 'เลขบัตรประชาชน' : 'เลขพาสปอร์ต'} required>
                <div>
                  <input
                    ref={el => { fieldRefs.current['id_number'] = el }}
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

              <Field label="สัญชาติ" required>
                <select ref={el => { fieldRefs.current['nationality'] = el }} value={form.nationality} onChange={e => set('nationality', e.target.value)} className={selectCls}>
                  <option value="">— เลือก —</option>
                  {getNationalityList(form.nationality_type).map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
            </section>

            {/* ช่องทางติดต่อ */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-700 border-b pb-2">ช่องทางติดต่อ</h2>

              <Field label="เบอร์โทรหลัก">
                <PhoneInput value={form.phone_main} onChange={v => set('phone_main', v)} placeholder="8311193529" />
                <p className="text-xs text-gray-400 mt-1">กรอกตัวเลขเท่านั้น ไม่ต้องใส่ขีด • เลข 0 นำหน้าจะถูกตัดออกอัตโนมัติ</p>
              </Field>

              <Field label="เบอร์โทรสำรอง">
                <PhoneInput value={form.phone_alt} onChange={v => set('phone_alt', v)} placeholder="8311193529" />
              </Field>

              <Field label="Email">
                <div className="space-y-2">
                  <div className="flex gap-2 items-center">
                    <input type="text" value={form.email_local} onChange={e => set('email_local', e.target.value.trim())} placeholder="username" className={`${inputCls} flex-1`} />
                    <span className="text-gray-500 text-sm font-medium">@</span>
                    <select value={form.email_domain} onChange={e => set('email_domain', e.target.value)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500">
                      <option value="">— เลือก domain —</option>
                      {EMAIL_DOMAINS.filter(d => d !== 'custom').map(d => <option key={d} value={d}>{d}</option>)}
                      <option value="custom">ระบุเอง...</option>
                    </select>
                  </div>
                  {form.email_domain === 'custom' && (
                    <input type="text" value={form.email_domain_custom} onChange={e => set('email_domain_custom', e.target.value.trim())} placeholder="example.com" className={inputCls} />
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
                              <Back size={14} />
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
                <div className="space-y-1">
                  <textarea
                    value={form.special_remarks}
                    onChange={e => set('special_remarks', e.target.value.slice(0, 80))}
                    maxLength={80} placeholder="หมายเหตุพิเศษ" rows={3}
                    className={`${inputCls} resize-none`}
                  />
                  <p className={`text-xs text-right ${form.special_remarks.length >= 80 ? 'text-red-400' : 'text-gray-400'}`}>
                    {form.special_remarks.length}/80
                  </p>
                </div>
              </Field>
            </section>

            <div className="pb-8" />
          </div>
        </form>
      </div>
    </div>
  )
}
