'use client'

import { type ReactNode, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { ThaiEntry } from '@/lib/thai-address'

export interface PhoneField {
  countryCode: string
  number: string
}

export interface PickerState {
  step: 'amphoe' | 'tambon' | null
  amphoeOptions: string[]
  tambonOptions: ThaiEntry[]
  selectedAmphoe: string
}

export const PICKER_CLOSED: PickerState = {
  step: null, amphoeOptions: [], tambonOptions: [], selectedAmphoe: '',
}

export const COUNTRY_CODES = [
  { code: '+66', flag: '🇹🇭', label: 'TH', strip0: true },
  { code: '+1',  flag: '🇺🇸', label: 'US', strip0: false },
  { code: '+44', flag: '🇬🇧', label: 'GB', strip0: false },
  { code: '+81', flag: '🇯🇵', label: 'JP', strip0: false },
  { code: '+82', flag: '🇰🇷', label: 'KR', strip0: false },
  { code: '+86', flag: '🇨🇳', label: 'CN', strip0: false },
  { code: '+60', flag: '🇲🇾', label: 'MY', strip0: false },
  { code: '+65', flag: '🇸🇬', label: 'SG', strip0: false },
]

export const NATIONALITY_LIST = [
  'Thai', 'American', 'Australian', 'Bangladeshi', 'British', 'Burmese',
  'Cambodian', 'Canadian', 'Chinese', 'Danish', 'Dutch', 'Filipino',
  'Finnish', 'French', 'German', 'Indian', 'Indonesian', 'Irish', 'Israeli',
  'Italian', 'Japanese', 'Korean', 'Laotian', 'Malaysian', 'Mexican',
  'New Zealander', 'Norwegian', 'Pakistani', 'Portuguese', 'Russian',
  'Saudi Arabian', 'Singaporean', 'Spanish', 'Swedish', 'Swiss', 'Taiwanese',
  'Turkish', 'Ukrainian', 'Vietnamese',
]

export const MONTHS = [
  { value: 1, label: 'มกราคม' }, { value: 2, label: 'กุมภาพันธ์' },
  { value: 3, label: 'มีนาคม' }, { value: 4, label: 'เมษายน' },
  { value: 5, label: 'พฤษภาคม' }, { value: 6, label: 'มิถุนายน' },
  { value: 7, label: 'กรกฎาคม' }, { value: 8, label: 'สิงหาคม' },
  { value: 9, label: 'กันยายน' }, { value: 10, label: 'ตุลาคม' },
  { value: 11, label: 'พฤศจิกายน' }, { value: 12, label: 'ธันวาคม' },
] as const

export function getNationalityList(type: 'thai' | 'foreign'): string[] {
  const withoutThai = NATIONALITY_LIST.filter(n => n !== 'Thai').sort()
  if (type === 'thai') return ['Thai', ...withoutThai]
  return ['Thai', ...withoutThai].sort()
}

export const THAI_PROVINCES = [
  'กระบี่', 'กรุงเทพมหานคร', 'กาญจนบุรี', 'กาฬสินธุ์', 'กำแพงเพชร',
  'ขอนแก่น', 'จันทบุรี', 'ฉะเชิงเทรา', 'ชลบุรี', 'ชัยนาท', 'ชัยภูมิ',
  'ชุมพร', 'เชียงราย', 'เชียงใหม่', 'ตรัง', 'ตราด', 'ตาก', 'นครนายก',
  'นครปฐม', 'นครพนม', 'นครราชสีมา', 'นครศรีธรรมราช', 'นครสวรรค์',
  'นนทบุรี', 'นราธิวาส', 'น่าน', 'บึงกาฬ', 'บุรีรัมย์', 'ปทุมธานี',
  'ประจวบคีรีขันธ์', 'ปราจีนบุรี', 'ปัตตานี', 'พระนครศรีอยุธยา', 'พะเยา',
  'พังงา', 'พัทลุง', 'พิจิตร', 'พิษณุโลก', 'เพชรบุรี', 'เพชรบูรณ์', 'แพร่',
  'ภูเก็ต', 'มหาสารคาม', 'มุกดาหาร', 'แม่ฮ่องสอน', 'ยโสธร', 'ยะลา',
  'ร้อยเอ็ด', 'ระนอง', 'ระยอง', 'ราชบุรี', 'ลพบุรี', 'ลำปาง', 'ลำพูน',
  'เลย', 'ศรีสะเกษ', 'สกลนคร', 'สงขลา', 'สตูล', 'สมุทรปราการ',
  'สมุทรสงคราม', 'สมุทรสาคร', 'สระแก้ว', 'สระบุรี', 'สิงห์บุรี', 'สุโขทัย',
  'สุพรรณบุรี', 'สุราษฎร์ธานี', 'สุรินทร์', 'หนองคาย', 'หนองบัวลำภู',
  'อ่างทอง', 'อำนาจเจริญ', 'อุดรธานี', 'อุตรดิตถ์', 'อุทัยธานี', 'อุบลราชธานี',
]

export const inputCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
export const selectCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"

export function sanitizePhone(value: string, _cc: string, _strip0: boolean): string {
  return value.replace(/\D/g, '')
}

export function parsePhoneField(phone: string | null | undefined): PhoneField {
  if (!phone) return { countryCode: '+66', number: '' }
  for (const c of COUNTRY_CODES) {
    if (phone.startsWith(c.code)) {
      return { countryCode: c.code, number: phone.slice(c.code.length) }
    }
  }
  return { countryCode: '+66', number: phone }
}

export function buildPhone(field: PhoneField): string | null {
  if (!field.number.trim()) return null
  const country = COUNTRY_CODES.find(c => c.code === field.countryCode)
  const num = country?.strip0 && field.number.startsWith('0')
    ? field.number.slice(1)
    : field.number
  return `${field.countryCode}${num.trim()}`
}

export function buildDOB(day: string, month: string, year: string): string | null {
  if (!day || !month || !year) return null
  const y = parseInt(year), m = parseInt(month), d = parseInt(day)
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function Field({ label, required, children }: {
  label: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-3 gap-3 items-start">
      <label className="text-sm text-gray-500 pt-2 text-right">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <div className="col-span-2">{children}</div>
    </div>
  )
}

export function TagInput({ tags, onChange, placeholder, quickAdd }: {
  tags: string[]
  onChange: (t: string[]) => void
  placeholder?: string
  quickAdd?: string[]
}) {
  const [input, setInput] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  const add = () => {
    const v = input.trim()
    if (v && !tags.includes(v)) onChange([...tags, v])
    setInput('')
    ref.current?.focus()
  }

  return (
    <div className="space-y-2">
      {quickAdd?.length ? (
        <div className="flex gap-1.5">
          {quickAdd.map(q => (
            <button type="button" key={q}
              onClick={() => { if (!tags.includes(q)) onChange([...tags, q]) }}
              className="rounded-full border border-gray-300 px-2.5 py-0.5 text-xs text-gray-600 hover:bg-gray-50">
              {q}
            </button>
          ))}
        </div>
      ) : null}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs text-indigo-700">
              {t}
              <button type="button" onClick={() => onChange(tags.filter((_, idx) => idx !== i))} className="text-indigo-400 hover:text-indigo-600">
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          ref={ref} type="text" value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          placeholder={placeholder} className={inputCls}
        />
        <button type="button" onClick={add} className="flex-shrink-0 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-indigo-600 hover:bg-indigo-100 transition-colors">
          <Plus size={15} />
        </button>
      </div>
    </div>
  )
}

export function PhoneInput({ value, onChange, placeholder }: {
  value: PhoneField
  onChange: (v: PhoneField) => void
  placeholder?: string
}) {
  const country = COUNTRY_CODES.find(c => c.code === value.countryCode) ?? COUNTRY_CODES[0]
  return (
    <div className="flex gap-2">
      <select
        value={value.countryCode}
        onChange={e => {
          const c = COUNTRY_CODES.find(x => x.code === e.target.value) ?? COUNTRY_CODES[0]
          onChange({ countryCode: e.target.value, number: sanitizePhone(value.number, e.target.value, c.strip0) })
        }}
        className="rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-28"
      >
        {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.flag} {c.code}</option>)}
      </select>
      <input
        type="text" inputMode="numeric" value={value.number}
        onChange={e => onChange({ ...value, number: sanitizePhone(e.target.value, value.countryCode, country.strip0) })}
        placeholder={placeholder ?? '831923592'} className={inputCls} maxLength={country.strip0 ? 10 : 20}
      />
    </div>
  )
}
