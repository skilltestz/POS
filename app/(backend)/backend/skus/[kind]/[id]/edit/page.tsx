'use client'

import { useEffect, useState, use } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save, Lock } from 'lucide-react'
import {
  isValidKind, KIND_TITLES, KIND_DB, KIND_LABEL,
  type SkuKind,
} from '@/lib/sku-helpers'
import type { Tables } from '@/types/database'

type Cat = Tables<'sku_categories'>
type Grp = Tables<'sku_groups'>
type Typ = Tables<'sku_types'>
type Unit = Tables<'sku_units'>

const inputCls = 'w-full rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'
const selectCls = 'w-full rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'
const labelCls = 'block text-xs font-semibold text-gray-600 mb-1.5'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-3 border-b bg-gray-50">
        <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
      </div>
      <div className="p-5 space-y-4">{children}</div>
    </div>
  )
}

export default function EditSkuPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind: rawKind, id } = use(params)
  const router = useRouter()

  if (!isValidKind(rawKind)) { router.push('/backend'); return null }
  const kind = rawKind as SkuKind
  const dbKind = KIND_DB[kind]
  const titles = KIND_TITLES[kind]

  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [types, setTypes] = useState<Typ[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [filteredGroups, setFilteredGroups] = useState<Grp[]>([])
  const [filteredTypes, setFilteredTypes] = useState<Typ[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({})
  const [notFound, setNotFound] = useState(false)

  const [form, setForm] = useState({
    service_id: '',
    category_id: '',
    group_id: '',
    type_id: '',
    name: '',
    display_name: '',
    unit: '',
    price_type: 'fixed' as 'fixed' | 'open',
    price: '',
    price_max: '',
    received_value: '',
    visible_from: '',
    visible_until: '',
    is_active: true,
    is_visible: true,
    notes: '',
  })

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from('skus').select('*').eq('id', id).single(),
      supabase.from('sku_categories').select('*').eq('kind', dbKind).eq('is_active', true).order('unique_code'),
      supabase.from('sku_groups').select('*').eq('kind', dbKind).eq('is_active', true).order('unique_code'),
      supabase.from('sku_types').select('*').eq('kind', dbKind).eq('is_active', true).order('unique_code'),
      ...(kind !== 'amount'
        ? [createClient().from('sku_units').select('*').eq('kind', kind).eq('is_active', true).order('sort_order')]
        : [Promise.resolve({ data: [] })]),
    ]).then(([{ data: sku, error: skuErr }, { data: c }, { data: g }, { data: t }, { data: u }]) => {
      if (skuErr || !sku) { setNotFound(true); setLoading(false); return }

      const allGroups = g ?? []
      const allTypes = t ?? []

      setCats(c ?? [])
      setGroups(allGroups)
      setTypes(allTypes)
      setUnits((u as Unit[]) ?? [])

      const fg = sku.category_id ? allGroups.filter(gr => gr.category_id === sku.category_id) : allGroups
      const ft = sku.group_id ? allTypes.filter(tp => tp.group_id === sku.group_id) : allTypes
      setFilteredGroups(fg)
      setFilteredTypes(ft)

      const toDatetimeLocal = (iso: string | null) => {
        if (!iso) return ''
        return new Date(iso).toISOString().slice(0, 16)
      }

      setForm({
        service_id: sku.service_id ?? '',
        category_id: sku.category_id ?? '',
        group_id: sku.group_id ?? '',
        type_id: sku.type_id ?? '',
        name: sku.name ?? '',
        display_name: sku.display_name ?? '',
        unit: sku.unit ?? '',
        price_type: (sku.price_type as 'fixed' | 'open') ?? 'fixed',
        price: sku.price != null ? String(sku.price) : '',
        price_max: sku.price_max != null ? String(sku.price_max) : '',
        received_value: sku.received_value != null ? String(sku.received_value) : '',
        visible_from: toDatetimeLocal(sku.visible_from),
        visible_until: toDatetimeLocal(sku.visible_until),
        is_active: sku.is_active ?? true,
        is_visible: sku.is_visible ?? true,
        notes: sku.notes ?? '',
      })
      setLoading(false)
    })
  }, [id, dbKind, kind]) // eslint-disable-line

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm(f => ({ ...f, [k]: v }))

  const handleCatChange = (catId: string) => {
    set('category_id', catId)
    set('group_id', '')
    set('type_id', '')
    setFieldErrors(fe => ({ ...fe, category_id: false, group_id: false, type_id: false }))
    const fg = groups.filter(g => g.category_id === catId)
    setFilteredGroups(fg)
    setFilteredTypes(types.filter(t => fg.some(g => g.id === t.group_id)))
  }

  const handleGrpChange = (grpId: string) => {
    set('group_id', grpId)
    set('type_id', '')
    setFieldErrors(fe => ({ ...fe, group_id: false, type_id: false }))
    setFilteredTypes(types.filter(t => t.group_id === grpId))
  }

  const conversionRatio = (() => {
    const p = parseFloat(form.price)
    const v = parseFloat(form.received_value)
    if (!p || !v || p <= 0 || v <= 0) return null
    const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b)
    const scale = 100
    const pi = Math.round(p * scale)
    const vi = Math.round(v * scale)
    const d = gcd(pi, vi)
    return `${pi / d} : ${vi / d}`
  })()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const fe: Record<string, boolean> = {
      category_id: !form.category_id,
      group_id: !form.group_id,
      type_id: !form.type_id,
      name: !form.name,
      price: !form.price,
      ...(kind === 'amount' ? { received_value: !form.received_value } : {}),
      ...(form.price_type === 'open' ? { price_max: !form.price_max } : {}),
    }
    setFieldErrors(fe)
    if (Object.values(fe).some(Boolean)) {
      setError('กรุณากรอกข้อมูลที่จำเป็นให้ครบ')
      return
    }
    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase.from('skus').update({
      category_id: form.category_id,
      group_id: form.group_id,
      type_id: form.type_id,
      name: form.name.trim(),
      display_name: form.display_name.trim() || form.name.trim(),
      unit: form.unit || null,
      price_type: form.price_type,
      price: parseFloat(form.price),
      price_max: form.price_max ? parseFloat(form.price_max) : null,
      received_value: kind === 'amount' && form.received_value ? parseFloat(form.received_value) : null,
      visible_from: form.visible_from || null,
      visible_until: form.visible_until || null,
      is_active: form.is_active,
      is_visible: form.is_visible,
      notes: form.notes.trim() || null,
    }).eq('id', id)
    setSaving(false)
    if (err) { setError(err.message); return }
    router.push(`/backend/skus/${kind}`)
  }

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
    )
  }

  if (notFound) {
    return (
      <div className="flex flex-col h-40 items-center justify-center gap-2">
        <p className="text-sm text-red-500">ไม่พบรายการ</p>
        <button onClick={() => router.back()} className="text-xs text-indigo-600 underline">กลับ</button>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">แก้ไข {KIND_LABEL[kind]}</h1>
          <p className="text-xs text-gray-400 mt-0.5">{titles.sectionLabel}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto p-6 space-y-5">
        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        <Section title="ข้อมูลพื้นฐาน">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>
                รหัส Service ID
                <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-600">
                  <Lock size={10} />ล็อค
                </span>
              </label>
              <div className="flex items-center gap-2 px-3 py-2 text-sm font-mono font-semibold text-gray-700 bg-gray-100 rounded-lg border border-gray-200 select-none">
                {form.service_id}
              </div>
              <p className="mt-1 text-[10px] text-gray-400">รหัสไม่สามารถแก้ไขได้ เพื่อความสมบูรณ์ของข้อมูลย้อนหลัง</p>
            </div>
            <div>
              <label className={labelCls}>ประเภท</label>
              <div className="px-3 py-2 text-sm text-gray-600 bg-gray-50 rounded-lg border border-gray-200">
                {KIND_LABEL[kind]}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Category *</label>
              <select value={form.category_id} onChange={e => handleCatChange(e.target.value)}
                className={selectCls + (fieldErrors.category_id ? ' border-red-500 ring-1 ring-red-500' : '')}>
                <option value="">— เลือก —</option>
                {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Group *</label>
              <select value={form.group_id} onChange={e => handleGrpChange(e.target.value)}
                disabled={!form.category_id}
                className={selectCls + (fieldErrors.group_id ? ' border-red-500 ring-1 ring-red-500' : '')}>
                <option value="">— เลือก —</option>
                {filteredGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Type *</label>
              <select value={form.type_id} onChange={e => set('type_id', e.target.value)}
                disabled={!form.group_id}
                className={selectCls + (fieldErrors.type_id ? ' border-red-500 ring-1 ring-red-500' : '')}>
                <option value="">— เลือก —</option>
                {filteredTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
        </Section>

        <Section title="ชื่อ">
          <div>
            <label className={labelCls}>ชื่อในระบบ *</label>
            <input type="text" value={form.name}
              onChange={e => { set('name', e.target.value); setFieldErrors(fe => ({ ...fe, name: false })) }}
              placeholder="ชื่อที่ใช้อ้างอิงภายใน"
              className={inputCls + (fieldErrors.name ? ' border-red-500 ring-1 ring-red-500' : '')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>ชื่อบนใบเสร็จ</label>
              <input type="text" value={form.display_name}
                onChange={e => set('display_name', e.target.value)}
                placeholder="หากว่างจะใช้ชื่อในระบบ" className={inputCls} />
            </div>
            {kind !== 'amount' && units.length > 0 && (
              <div>
                <label className={labelCls}>หน่วย</label>
                <select value={form.unit} onChange={e => set('unit', e.target.value)} className={selectCls}>
                  <option value="">— ไม่ระบุ —</option>
                  {units.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
                </select>
              </div>
            )}
          </div>
        </Section>

        <Section title="ราคา">
          {kind === 'amount' ? (
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
              <span className="inline-block w-3 h-3 rounded-full bg-slate-800 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-gray-900">Fix Price</p>
                <p className="text-xs text-gray-400">ราคาคงที่ (Amount Type บังคับ Fixed)</p>
              </div>
            </div>
          ) : (
            <div className="flex gap-6 pt-1">
              {(['fixed', 'open'] as const).map(pt => (
                <label key={pt} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="price_type" value={pt}
                    checked={form.price_type === pt}
                    onChange={() => { set('price_type', pt); if (pt === 'fixed') set('price_max', '') }}
                    className="accent-slate-800" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">{pt === 'fixed' ? 'Fix Price' : 'Open Price'}</p>
                    <p className="text-xs text-gray-400">{pt === 'fixed' ? 'ราคาคงที่' : 'ปรับได้ในช่วงที่กำหนด'}</p>
                  </div>
                </label>
              ))}
            </div>
          )}

          {kind === 'amount' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className={labelCls}>ราคา (Price) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                    <input type="number" min="0" step="0.01" value={form.price}
                      onChange={e => { set('price', e.target.value); setFieldErrors(fe => ({ ...fe, price: false })) }}
                      placeholder="0" className={inputCls + ' pl-7' + (fieldErrors.price ? ' border-red-500 ring-1 ring-red-500' : '')} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>มูลค่าที่จะได้รับ (Value to receive) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                    <input type="number" min="0" step="0.01" value={form.received_value}
                      onChange={e => { set('received_value', e.target.value); setFieldErrors(fe => ({ ...fe, received_value: false })) }}
                      placeholder="0" className={inputCls + ' pl-7' + (fieldErrors.received_value ? ' border-red-500 ring-1 ring-red-500' : '')} />
                  </div>
                </div>
              </div>
              {conversionRatio && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">อัตราแลกเปลี่ยน:</span>
                  <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-sm font-semibold text-indigo-700">
                    {conversionRatio}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>{form.price_type === 'open' ? 'ราคาเริ่มต้น (ต่ำสุด) *' : 'ราคา *'}</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                  <input type="number" min="0" step="0.01" value={form.price}
                    onChange={e => { set('price', e.target.value); setFieldErrors(fe => ({ ...fe, price: false })) }}
                    placeholder="0" className={inputCls + ' pl-7' + (fieldErrors.price ? ' border-red-500 ring-1 ring-red-500' : '')} />
                </div>
              </div>
              {form.price_type === 'open' && (
                <div>
                  <label className={labelCls}>ราคาสูงสุด *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                    <input type="number" min="0" step="0.01" value={form.price_max}
                      onChange={e => { set('price_max', e.target.value); setFieldErrors(fe => ({ ...fe, price_max: false })) }}
                      placeholder="0" className={inputCls + ' pl-7' + (fieldErrors.price_max ? ' border-red-500 ring-1 ring-red-500' : '')} />
                  </div>
                </div>
              )}
            </div>
          )}
        </Section>

        <Section title="การแสดงผลบน POS">
          <p className="text-xs text-gray-400 -mt-1">ไม่ระบุวันที่ = แสดงตลอดเวลา</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>เริ่มแสดง (Bangkok)</label>
              <input type="datetime-local" value={form.visible_from}
                onChange={e => set('visible_from', e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>สิ้นสุด</label>
              <input type="datetime-local" value={form.visible_until}
                onChange={e => set('visible_until', e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>สถานะการใช้งาน</label>
              <div className="flex gap-4 pt-1">
                {[true, false].map(v => (
                  <label key={String(v)} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="is_active" checked={form.is_active === v}
                      onChange={() => set('is_active', v)} className="accent-slate-800" />
                    <span className="text-sm text-gray-700">{v ? 'ใช้งาน' : 'ไม่ใช้งาน'}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>แสดงผลบน POS</label>
              <div className="flex gap-4 pt-1">
                {[true, false].map(v => (
                  <label key={String(v)} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="is_visible" checked={form.is_visible === v}
                      onChange={() => set('is_visible', v)} className="accent-slate-800" />
                    <span className="text-sm text-gray-700">{v ? 'แสดงผล' : 'ซ่อน'}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Section>

        <Section title="หมายเหตุ">
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
            rows={3} placeholder="คำอธิบายเพิ่มเติม..."
            className={inputCls + ' resize-none'} />
        </Section>

        <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-700">
          การแก้ไขชื่อ / ราคา / หมวดหมู่ ไม่มีผลกับข้อมูลการขายและ unit_value ที่บันทึกไปแล้ว — ข้อมูลย้อนหลังไม่เปลี่ยนแปลง
        </div>

        <div className="flex gap-3 pb-8">
          <button type="button" onClick={() => router.back()}
            className="flex-1 rounded-xl border border-gray-300 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-sm font-semibold text-white hover:bg-slate-700 transition-colors disabled:opacity-60">
            <Save size={15} />
            {saving ? 'กำลังบันทึก...' : `บันทึกการแก้ไข`}
          </button>
        </div>
      </form>
    </div>
  )
}
