'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, X, Check, Layers, ToggleLeft } from 'lucide-react'
import type { Tables } from '@/types/database'

type Group = Tables<'doctor_groups'>
type CategoryRate = Tables<'doctor_group_category_rates'>

type UnitType = 'pct' | 'baht'

interface SkuCategory {
  id: string
  name: string
  is_active: boolean
}

interface CategoryRateRow {
  category_id: string
  name: string
  is_active: boolean
  isSelected: boolean   // true = has custom override; false = inherits หมวดอื่นๆ
  consult_value: string
  consult_unit: UnitType
  df_value: string
  df_unit: UnitType
}

interface ModalForm {
  name: string
  mode: 'fix_rate' | 'by_category'
  consult_value: string
  consult_unit: UnitType
  df_value: string
  df_unit: UnitType
}

function UnitSelect({ value, onChange }: { value: UnitType; onChange: (v: UnitType) => void }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value as UnitType)}
      className="rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white min-w-[60px]"
    >
      <option value="pct">%</option>
      <option value="baht">฿</option>
    </select>
  )
}

function validateRate(val: string, unit: UnitType, label: string): string | null {
  const n = parseFloat(val)
  if (isNaN(n) || n < 0) return `${label} ต้องไม่ติดลบ`
  if (unit === 'pct' && n > 100) return `${label} (%) ต้องไม่เกิน 100`
  return null
}

function formatRate(value: number, unit: string): string {
  if (unit === 'baht') return `฿${value.toLocaleString()}`
  return `${value}%`
}

export default function DoctorGroupPage() {
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Group | null>(null)
  const [form, setForm] = useState<ModalForm>({
    name: '', mode: 'fix_rate',
    consult_value: '', consult_unit: 'pct',
    df_value: '', df_unit: 'pct',
  })
  const [categoryRates, setCategoryRates] = useState<CategoryRateRow[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadingCats, setLoadingCats] = useState(false)

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data } = await supabase
      .from('doctor_groups')
      .select('*')
      .order('created_at', { ascending: false })
    setGroups(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const loadCategoryRates = useCallback(async (groupId: string | null) => {
    setLoadingCats(true)
    const supabase = createClient()

    const { data: cats } = await supabase
      .from('sku_categories')
      .select('id, name, is_active')
      .eq('kind', 'service')
      .order('name')

    const allCats: SkuCategory[] = cats ?? []

    let existingRates: CategoryRate[] = []
    if (groupId) {
      const { data: rates } = await supabase
        .from('doctor_group_category_rates')
        .select('*')
        .eq('doctor_group_id', groupId)
      existingRates = rates ?? []
    }

    const rateMap = new Map(existingRates.map(r => [r.category_id, r]))

    const activeCats = allCats.filter(c => c.is_active)
    const inactiveCatsWithRates = allCats.filter(c => !c.is_active && rateMap.has(c.id))

    const buildRow = (c: SkuCategory): CategoryRateRow => {
      const existing = rateMap.get(c.id)
      return {
        category_id: c.id,
        name: c.name,
        is_active: c.is_active,
        isSelected: !!existing,
        consult_value: existing ? String(existing.consult_value) : '0',
        consult_unit: (existing?.consult_unit ?? 'pct') as UnitType,
        df_value: existing ? String(existing.df_value) : '0',
        df_unit: (existing?.df_unit ?? 'pct') as UnitType,
      }
    }

    setCategoryRates([
      ...activeCats.map(buildRow),
      ...inactiveCatsWithRates.map(buildRow),
    ])
    setLoadingCats(false)
  }, [])

  const openNew = () => {
    setEditing(null)
    setForm({ name: '', mode: 'fix_rate', consult_value: '0', consult_unit: 'pct', df_value: '0', df_unit: 'pct' })
    setError('')
    setShowModal(true)
    loadCategoryRates(null)
  }

  const openEdit = (g: Group) => {
    setEditing(g)
    setForm({
      name: g.name,
      mode: (g.mode ?? 'fix_rate') as 'fix_rate' | 'by_category',
      consult_value: String(g.consult_pct),
      consult_unit: (g.consult_unit ?? 'pct') as UnitType,
      df_value: String(g.df_pct),
      df_unit: (g.df_unit ?? 'pct') as UnitType,
    })
    setError('')
    setShowModal(true)
    loadCategoryRates(g.id)
  }

  const toggleCatSelected = (categoryId: string) => {
    setCategoryRates(prev =>
      prev.map(r => r.category_id === categoryId ? { ...r, isSelected: !r.isSelected } : r)
    )
  }

  const updateCatRate = (
    categoryId: string,
    field: 'consult_value' | 'df_value' | 'consult_unit' | 'df_unit',
    value: string,
  ) => {
    setCategoryRates(prev =>
      prev.map(r => r.category_id === categoryId ? { ...r, [field]: value } : r)
    )
  }

  const save = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อกลุ่ม'); return }

    if (form.mode === 'fix_rate') {
      const ce = validateRate(form.consult_value, form.consult_unit, 'Consult')
      if (ce) { setError(ce); return }
      const de = validateRate(form.df_value, form.df_unit, 'DF')
      if (de) { setError(de); return }
    }

    if (form.mode === 'by_category') {
      const hasUnselected = categoryRates.filter(r => r.is_active).some(r => !r.isSelected)
      if (hasUnselected) {
        const ce = validateRate(form.consult_value, form.consult_unit, 'Consult (หมวดอื่นๆ)')
        if (ce) { setError(ce); return }
        const de = validateRate(form.df_value, form.df_unit, 'DF (หมวดอื่นๆ)')
        if (de) { setError(de); return }
      }
      for (const r of categoryRates.filter(x => x.isSelected)) {
        const ce = validateRate(r.consult_value, r.consult_unit, `Consult (${r.name})`)
        if (ce) { setError(ce); return }
        const de = validateRate(r.df_value, r.df_unit, `DF (${r.name})`)
        if (de) { setError(de); return }
      }
    }

    setSaving(true)
    setError('')
    const supabase = createClient()

    // by_category: consult_pct/df_pct store หมวดอื่นๆ fallback values
    const groupPayload = {
      name: form.name.trim(),
      mode: form.mode,
      consult_pct: parseFloat(form.consult_value) || 0,
      consult_unit: form.consult_unit,
      df_pct: parseFloat(form.df_value) || 0,
      df_unit: form.df_unit,
    }

    let groupId = editing?.id ?? ''

    if (editing) {
      const { error: err } = await supabase.from('doctor_groups').update(groupPayload).eq('id', editing.id)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      const { data, error: err } = await supabase
        .from('doctor_groups')
        .insert({ ...groupPayload, is_active: true })
        .select('id')
        .single()
      if (err || !data) { setError(err?.message ?? 'Insert failed'); setSaving(false); return }
      groupId = data.id
    }

    if (form.mode === 'by_category') {
      // Delete-then-insert: replaces all overrides atomically
      const { error: delErr } = await supabase
        .from('doctor_group_category_rates')
        .delete()
        .eq('doctor_group_id', groupId)
      if (delErr) { setError(delErr.message); setSaving(false); return }

      const selected = categoryRates.filter(r => r.isSelected)
      if (selected.length > 0) {
        const { error: insErr } = await supabase
          .from('doctor_group_category_rates')
          .insert(selected.map(r => ({
            doctor_group_id: groupId,
            category_id: r.category_id,
            consult_value: parseFloat(r.consult_value) || 0,
            consult_unit: r.consult_unit,
            df_value: parseFloat(r.df_value) || 0,
            df_unit: r.df_unit,
          })))
        if (insErr) { setError(insErr.message); setSaving(false); return }
      }
    }

    setSaving(false)
    setShowModal(false)
    await load()
  }

  const toggleActive = async (g: Group) => {
    const supabase = createClient()
    await supabase.from('doctor_groups').update({ is_active: !g.is_active }).eq('id', g.id)
    setGroups(prev => prev.map(x => x.id === g.id ? { ...x, is_active: !x.is_active } : x))
  }

  const activeCatRates = categoryRates.filter(r => r.is_active)
  const inactiveCatRates = categoryRates.filter(r => !r.is_active)
  const hasUnselectedActive = activeCatRates.some(r => !r.isSelected)
  const isWide = form.mode === 'by_category'

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Doctor Group</h1>
          <p className="text-sm text-gray-500 mt-0.5">กลุ่มแพทย์สำหรับคำนวณ Consult Fee &amp; DF ({groups.length} กลุ่ม)</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> สร้างกลุ่ม
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : groups.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400">ยังไม่มีกลุ่ม — กด &quot;สร้างกลุ่ม&quot; เพื่อเพิ่ม</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-center px-4 py-3 font-semibold text-gray-500 text-xs w-12">No.</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">ชื่อกลุ่ม</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">โหมด</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Consult</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">DF</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">สถานะ</th>
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {groups.map((g, idx) => (
                <tr key={g.id} className={`hover:bg-gray-50 transition-colors ${!g.is_active ? 'opacity-40' : ''}`}>
                  <td className="px-4 py-3 text-center text-gray-400 text-xs font-mono">{idx + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{g.name}</td>
                  <td className="px-4 py-3 text-center">
                    {g.mode === 'by_category' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-700 px-2 py-0.5 text-xs font-semibold">
                        <Layers size={10} /> ตามหมวด
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-xs font-semibold">
                        Fix Rate
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-indigo-700">
                    {g.mode === 'by_category' ? '—' : formatRate(g.consult_pct, g.consult_unit ?? 'pct')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700">
                    {g.mode === 'by_category' ? '—' : formatRate(g.df_pct, g.df_unit ?? 'pct')}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleActive(g)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        g.is_active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      {g.is_active ? <><Check size={10} /> Active</> : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(g)} className="text-gray-400 hover:text-indigo-600 transition-colors">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`bg-white rounded-2xl shadow-2xl w-full flex flex-col max-h-[90vh] ${isWide ? 'max-w-2xl' : 'max-w-sm'}`}>
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <h3 className="font-bold text-gray-900">{editing ? 'แก้ไขกลุ่ม' : 'สร้างกลุ่มใหม่'}</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto flex-1 p-5 space-y-5">
              {/* Name */}
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อกลุ่ม *</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="เช่น หมอมืออาชีพ"
                  autoFocus
                />
              </div>

              {/* Mode selector */}
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-2 block">โหมดคิดค่า</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['fix_rate', 'by_category'] as const).map(m => (
                    <button
                      key={m}
                      onClick={() => setForm(f => ({ ...f, mode: m }))}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-sm font-semibold transition-all ${
                        form.mode === m
                          ? m === 'fix_rate'
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                            : 'border-violet-500 bg-violet-50 text-violet-700'
                          : 'border-gray-200 text-gray-500 hover:border-gray-300'
                      }`}
                    >
                      {m === 'fix_rate' ? (
                        <><ToggleLeft size={14} /> Fix Rate</>
                      ) : (
                        <><Layers size={14} /> ตามหมวด</>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode A: Fix Rate */}
              {form.mode === 'fix_rate' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">
                      Consult Fee <span className="font-normal text-gray-400">(ใช้ตอน POS ยืนยัน)</span> *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number" min={0} step={0.01}
                        value={form.consult_value}
                        onChange={e => setForm(f => ({ ...f, consult_value: e.target.value }))}
                        className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="เช่น 10"
                      />
                      <UnitSelect value={form.consult_unit} onChange={v => setForm(f => ({ ...f, consult_unit: v }))} />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">
                      DF <span className="font-normal text-gray-400">(ใช้ตอนทำ Job Order)</span> *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number" min={0} step={0.01}
                        value={form.df_value}
                        onChange={e => setForm(f => ({ ...f, df_value: e.target.value }))}
                        className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="เช่น 15"
                      />
                      <UnitSelect value={form.df_unit} onChange={v => setForm(f => ({ ...f, df_unit: v }))} />
                    </div>
                  </div>
                </div>
              )}

              {/* Mode B: By Category */}
              {form.mode === 'by_category' && (
                <div className="space-y-3">
                  {/* หมวดอื่นๆ fallback — shown when ≥1 active cat is unselected */}
                  {hasUnselectedActive && (
                    <div className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-3">
                      <p className="text-xs font-bold text-amber-700 mb-2.5">
                        หมวดอื่นๆ
                        <span className="font-normal text-amber-600 ml-1.5">(ค่าเริ่มต้นสำหรับหมวดที่ไม่ได้กำหนด)</span>
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-amber-600 mb-1">Consult</p>
                          <div className="flex gap-1.5">
                            <input type="number" min={0} step={0.01} value={form.consult_value}
                              onChange={e => setForm(f => ({ ...f, consult_value: e.target.value }))}
                              className="flex-1 min-w-0 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                              placeholder="0" />
                            <UnitSelect value={form.consult_unit} onChange={v => setForm(f => ({ ...f, consult_unit: v }))} />
                          </div>
                        </div>
                        <div>
                          <p className="text-xs text-amber-600 mb-1">DF</p>
                          <div className="flex gap-1.5">
                            <input type="number" min={0} step={0.01} value={form.df_value}
                              onChange={e => setForm(f => ({ ...f, df_value: e.target.value }))}
                              className="flex-1 min-w-0 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                              placeholder="0" />
                            <UnitSelect value={form.df_unit} onChange={v => setForm(f => ({ ...f, df_unit: v }))} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                      หมวดบริการ <span className="font-normal text-gray-400">(✓ = กำหนดอัตราพิเศษ)</span>
                    </label>
                    {loadingCats ? (
                      <div className="py-6 text-center text-sm text-gray-400">กำลังโหลดหมวด...</div>
                    ) : categoryRates.length === 0 ? (
                      <div className="py-6 text-center text-sm text-gray-400">ไม่มีหมวดบริการ (kind=service)</div>
                    ) : (
                      <div className="rounded-xl border border-gray-200 overflow-hidden">
                        <div className="grid grid-cols-[20px_1fr_auto_auto_auto_auto] gap-2 px-3 py-2 bg-gray-50 border-b text-xs font-semibold text-gray-500 uppercase tracking-wide items-center">
                          <span /><span>หมวด</span>
                          <span className="w-[84px] text-right">Consult</span><span className="w-[60px]" />
                          <span className="w-[84px] text-right">DF</span><span className="w-[60px]" />
                        </div>

                        {activeCatRates.map(r => (
                          <div key={r.category_id}
                            className={`grid grid-cols-[20px_1fr_auto_auto_auto_auto] gap-2 px-3 py-2 border-b last:border-b-0 items-center transition-colors ${r.isSelected ? 'bg-white' : 'bg-gray-50/50'}`}>
                            <input type="checkbox" checked={r.isSelected} onChange={() => toggleCatSelected(r.category_id)}
                              className="w-4 h-4 rounded accent-indigo-600 cursor-pointer" />
                            <span className={`text-sm truncate ${r.isSelected ? 'text-gray-800 font-medium' : 'text-gray-400'}`}>{r.name}</span>
                            {r.isSelected ? (
                              <>
                                <input type="number" min={0} step={0.01} value={r.consult_value}
                                  onChange={e => updateCatRate(r.category_id, 'consult_value', e.target.value)}
                                  className="w-[84px] rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                <UnitSelect value={r.consult_unit} onChange={v => updateCatRate(r.category_id, 'consult_unit', v)} />
                                <input type="number" min={0} step={0.01} value={r.df_value}
                                  onChange={e => updateCatRate(r.category_id, 'df_value', e.target.value)}
                                  className="w-[84px] rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                                <UnitSelect value={r.df_unit} onChange={v => updateCatRate(r.category_id, 'df_unit', v)} />
                              </>
                            ) : (
                              <span className="col-span-4 text-xs text-amber-500 italic">ใช้ค่า หมวดอื่นๆ</span>
                            )}
                          </div>
                        ))}

                        {inactiveCatRates.length > 0 && (
                          <>
                            <div className="px-3 py-1.5 bg-gray-100 border-t border-b">
                              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">หมวดไม่ใช้งาน</span>
                            </div>
                            {inactiveCatRates.map(r => (
                              <div key={r.category_id}
                                className="grid grid-cols-[20px_1fr_auto_auto_auto_auto] gap-2 px-3 py-2 border-b last:border-b-0 items-center opacity-40">
                                <input type="checkbox" checked={r.isSelected} onChange={() => toggleCatSelected(r.category_id)}
                                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer" />
                                <span className="text-sm text-gray-500 truncate line-through">{r.name}</span>
                                {r.isSelected ? (
                                  <>
                                    <input type="number" min={0} step={0.01} value={r.consult_value}
                                      onChange={e => updateCatRate(r.category_id, 'consult_value', e.target.value)}
                                      className="w-[84px] rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                    <UnitSelect value={r.consult_unit} onChange={v => updateCatRate(r.category_id, 'consult_unit', v)} />
                                    <input type="number" min={0} step={0.01} value={r.df_value}
                                      onChange={e => updateCatRate(r.category_id, 'df_value', e.target.value)}
                                      className="w-[84px] rounded-lg border border-gray-300 px-2 py-1.5 text-xs text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                                    <UnitSelect value={r.df_unit} onChange={v => updateCatRate(r.category_id, 'df_unit', v)} />
                                  </>
                                ) : (
                                  <span className="col-span-4 text-xs text-gray-400 italic">ใช้ค่า หมวดอื่นๆ</span>
                                )}
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            </div>

            {/* Footer */}
            <div className="flex gap-2 px-5 pb-5 pt-3 border-t shrink-0">
              <button onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
