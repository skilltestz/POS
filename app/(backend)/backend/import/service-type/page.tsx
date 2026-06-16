'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { loadUserPermissions, can, BACKEND_FEATURES } from '@/lib/permissions'
import {
  generateCategoryCode,
  generateGroupCode,
  generateTypeCode,
  generateSkuInternalId,
  KIND_DB,
  type SkuKind,
} from '@/lib/sku-helpers'
import { parseDateTimeImport } from '@/lib/import-helpers'
import * as XLSX from 'xlsx'

// ---- types ----
interface CatRow { id: string; name: string; unique_code: string }
interface GrpRow { id: string; name: string; category_id: string; unique_code: string }
interface TypRow { id: string; name: string; group_id: string; unique_code: string; kind: string }

interface ParsedRow {
  category: string
  group: string
  type: string
  serviceId: string
  barcodeId: string
  name: string
  unit: string
  priceType: 'fixed' | 'open'
  priceMin: string
  priceMax: string
  displayName: string
  startDate: Date | null
  endDate: Date | null
  isActive: boolean
  isVisible: boolean
  remark: string
}

interface ImportSummary {
  newCats: number
  newGroups: number
  newTypes: number
  newSkus: number
  skipped: number
}

interface NewCat { name: string; checked: boolean }
interface NewGrp { name: string; catName: string; checked: boolean }
interface NewTyp { name: string; grpName: string; catName: string; checked: boolean }

// ---- constants ----
const KIND: SkuKind = 'service'

// A–P columns
const HEADERS = [
  'Category', 'Group', 'Type', 'Service ID', 'Barcode ID',
  'ชื่อในระบบ', 'Unit', 'price_type', 'Min Price', 'Max Price',
  'ชื่อบนใบเสร็จ', 'Start Date', 'End Date', 'สถานะ', 'การแสดงผล', 'Remark',
]

const SAMPLE_ROWS = [
  ['Injection', 'Botox', 'Botox Allergan', 'BTX-ALL-50', '', 'Botox Allergan 50U', 'Unit', 'fixed', '5000', '', 'Botox Allergan 50U', '', '', 'ใช้งาน', 'แสดงผล', ''],
  ['Injection', 'Botox', 'Botox Dysport', 'BTX-DYS-125', '', 'Botox Dysport 125U', 'Unit', 'open', '3000', '8000', 'Botox Dysport 125U', '12/06/2026', '31/12/2026', 'ใช้งาน', 'แสดงผล', 'โปรโมชั่น'],
]

// ---- ConfirmModal ----
function ConfirmModal({
  newCats, newGrps, newTyps,
  onToggleCat, onToggleGrp, onToggleTyp,
  onConfirm, onCancel,
}: {
  newCats: NewCat[]
  newGrps: NewGrp[]
  newTyps: NewTyp[]
  onToggleCat: (name: string) => void
  onToggleGrp: (name: string, catName: string) => void
  onToggleTyp: (name: string, grpName: string, catName: string) => void
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-2xl mx-4 bg-white rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b bg-gray-50">
          <h2 className="text-sm font-bold text-gray-900">ยืนยันก่อนนำเข้า — รายการใหม่</h2>
          <p className="text-xs text-gray-500 mt-0.5">ยกเลิกการเลือกเพื่อข้ามรายการนั้น (cascade: ยกเลิก Category → Group/Type ถูกยกเลิกด้วย)</p>
        </div>

        <div className="px-6 py-4 max-h-96 overflow-y-auto space-y-5">
          {newCats.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-600 mb-2">Category ใหม่ ({newCats.length})</p>
              <div className="flex flex-wrap gap-2">
                {newCats.map(c => (
                  <label
                    key={c.name}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer select-none ${
                      c.checked ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-gray-100 border-gray-300 text-gray-400 line-through'
                    }`}
                  >
                    <input type="checkbox" checked={c.checked} onChange={() => onToggleCat(c.name)} className="w-3 h-3" />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {newGrps.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-600 mb-2">Group ใหม่ ({newGrps.length})</p>
              <div className="flex flex-wrap gap-2">
                {newGrps.map(g => {
                  const disabled = newCats.some(c => c.name === g.catName && !c.checked)
                  return (
                    <label
                      key={`${g.name}::${g.catName}`}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs select-none ${
                        disabled
                          ? 'opacity-50 cursor-not-allowed bg-gray-100 border-gray-300 text-gray-400 line-through'
                          : g.checked
                            ? 'cursor-pointer bg-blue-50 border-blue-300 text-blue-700'
                            : 'cursor-pointer bg-gray-100 border-gray-300 text-gray-400 line-through'
                      }`}
                    >
                      <input type="checkbox" checked={g.checked && !disabled} disabled={disabled} onChange={() => !disabled && onToggleGrp(g.name, g.catName)} className="w-3 h-3" />
                      {g.name} <span className="opacity-60">({g.catName})</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          {newTyps.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-600 mb-2">Type ใหม่ ({newTyps.length})</p>
              <div className="flex flex-wrap gap-2">
                {newTyps.map(t => {
                  const catDisabled = newCats.some(c => c.name === t.catName && !c.checked)
                  const grpDisabled = newGrps.some(g => g.name === t.grpName && g.catName === t.catName && !g.checked)
                  const disabled = catDisabled || grpDisabled
                  return (
                    <label
                      key={`${t.name}::${t.grpName}::${t.catName}`}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs select-none ${
                        disabled
                          ? 'opacity-50 cursor-not-allowed bg-gray-100 border-gray-300 text-gray-400 line-through'
                          : t.checked
                            ? 'cursor-pointer bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'cursor-pointer bg-gray-100 border-gray-300 text-gray-400 line-through'
                      }`}
                    >
                      <input type="checkbox" checked={t.checked && !disabled} disabled={disabled} onChange={() => !disabled && onToggleTyp(t.name, t.grpName, t.catName)} className="w-3 h-3" />
                      {t.name} <span className="opacity-60">({t.grpName})</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t bg-gray-50 flex gap-3 justify-end">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
            ยกเลิก
          </button>
          <button onClick={onConfirm} className="px-4 py-2 rounded-xl bg-slate-800 text-sm font-semibold text-white hover:bg-slate-700 transition-colors">
            Confirm Import
          </button>
        </div>
      </div>
    </div>
  )
}

// ---- validation ----
function validateRows(rawRows: string[][]): { rows: ParsedRow[]; errors: string[] } {
  const errors: string[] = []
  const rows: ParsedRow[] = []

  rawRows.forEach((r, i) => {
    const n = i + 2
    const cols = Array.from({ length: 16 }, (_, idx) => String(r[idx] ?? '').trim())
    const [
      category, group, type, serviceId, barcodeId, name, unit, priceType,
      priceMin, priceMax, displayName, startDateStr, endDateStr, statusStr, visibilityStr, remark,
    ] = cols

    if (!category) errors.push(`row ${n}: Category ว่าง`)
    if (!group) errors.push(`row ${n}: Group ว่าง`)
    if (!type) errors.push(`row ${n}: Type ว่าง`)
    if (!serviceId) errors.push(`row ${n}: Service ID ว่าง`)
    if (!name) errors.push(`row ${n}: ชื่อในระบบ ว่าง`)

    if (priceType !== 'fixed' && priceType !== 'open') {
      errors.push(`row ${n}: price_type ต้องเป็น 'fixed' หรือ 'open' (พบ '${priceType}')`)
    }
    if (priceType === 'open' && !priceMax) errors.push(`row ${n}: open price ต้องมี Max Price`)
    if (priceMin && isNaN(parseFloat(priceMin))) errors.push(`row ${n}: Min Price ไม่ถูกต้อง ('${priceMin}')`)
    if (priceMax && isNaN(parseFloat(priceMax))) errors.push(`row ${n}: Max Price ไม่ถูกต้อง ('${priceMax}')`)

    let startDate: Date | null = null
    let endDate: Date | null = null
    if (startDateStr) {
      startDate = parseDateTimeImport(startDateStr)
      if (!startDate) errors.push(`row ${n}: Start Date รูปแบบไม่ถูกต้อง ('${startDateStr}') — ใช้ DD/MM/YYYY`)
    }
    if (endDateStr) {
      endDate = parseDateTimeImport(endDateStr)
      if (!endDate) errors.push(`row ${n}: End Date รูปแบบไม่ถูกต้อง ('${endDateStr}') — ใช้ DD/MM/YYYY`)
    }
    if (startDate && endDate && startDate > endDate) {
      errors.push(`row ${n}: Start Date ต้องไม่เกิน End Date`)
    }

    let isActive = true
    let isVisible = true
    if (statusStr && statusStr !== 'ใช้งาน' && statusStr !== 'ไม่ใช้งาน') {
      errors.push(`row ${n}: สถานะ ต้องเป็น 'ใช้งาน' หรือ 'ไม่ใช้งาน' (พบ '${statusStr}')`)
    } else {
      isActive = statusStr !== 'ไม่ใช้งาน'
    }
    if (visibilityStr && visibilityStr !== 'แสดงผล' && visibilityStr !== 'ซ่อน') {
      errors.push(`row ${n}: การแสดงผล ต้องเป็น 'แสดงผล' หรือ 'ซ่อน' (พบ '${visibilityStr}')`)
    } else {
      isVisible = visibilityStr !== 'ซ่อน'
    }

    rows.push({
      category, group, type, serviceId, barcodeId, name, unit,
      priceType: priceType === 'open' ? 'open' : 'fixed',
      priceMin, priceMax,
      displayName: displayName || name,
      startDate, endDate, isActive, isVisible, remark,
    })
  })

  return { rows, errors }
}

// ---- page ----
export default function ImportServiceTypePage() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const existingRef = useRef<{ cats: CatRow[]; groups: GrpRow[]; types: TypRow[] } | null>(null)

  const [permitted, setPermitted] = useState<boolean | null>(null)
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [importError, setImportError] = useState('')
  const [showConfirm, setShowConfirm] = useState(false)
  const [newCats, setNewCats] = useState<NewCat[]>([])
  const [newGrps, setNewGrps] = useState<NewGrp[]>([])
  const [newTyps, setNewTyps] = useState<NewTyp[]>([])

  useEffect(() => {
    ;(async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }
      const perms = await loadUserPermissions(supabase, user.id)
      if (!can(perms, BACKEND_FEATURES.IMPORT_SERVICE)) {
        setPermitted(false)
        router.replace('/backend')
        return
      }
      setPermitted(true)
    })()
  }, [router])

  async function handleDownloadTemplate() {
    const supabase = createClient()
    const kindDb = KIND_DB[KIND]
    const [{ data: cats }, { data: grps }, { data: typs }, { data: units }] = await Promise.all([
      supabase.from('sku_categories').select('name,unique_code').eq('kind', kindDb).eq('is_active', true).order('name'),
      supabase.from('sku_groups').select('name,unique_code,sku_categories(name)').eq('kind', kindDb).eq('is_active', true).order('name'),
      supabase.from('sku_types').select('name,unique_code,sku_groups(name)').eq('kind', kindDb).eq('is_active', true).order('name'),
      supabase.from('sku_units').select('name').eq('kind', kindDb).eq('is_active', true).order('name'),
    ])

    const wb = XLSX.utils.book_new()

    const ws1 = XLSX.utils.aoa_to_sheet([HEADERS, ...SAMPLE_ROWS])
    ws1['!cols'] = HEADERS.map(h => ({ wch: Math.max(h.length + 4, 16) }))
    XLSX.utils.book_append_sheet(wb, ws1, 'ServiceType')

    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Code', 'Category Name'],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(cats ?? []).map((c: any) => [c.unique_code, c.name]),
    ]), 'Categories')

    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Code', 'Group Name', 'Category'],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(grps ?? []).map((g: any) => [g.unique_code, g.name, g.sku_categories?.name ?? '']),
    ]), 'Groups')

    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Code', 'Type Name', 'Group'],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(typs ?? []).map((t: any) => [t.unique_code, t.name, t.sku_groups?.name ?? '']),
    ]), 'Types')

    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Unit Name'],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(units ?? []).map((u: any) => [u.name]),
    ]), 'Units')

    XLSX.writeFile(wb, 'import-service-type-template.xlsx')
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setSummary(null); setImportError(''); setRows([]); setErrors([])
    setNewCats([]); setNewGrps([]); setNewTyps([])

    try {
      const buf = await file.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      const ws = wb.Sheets[wb.SheetNames[0]]
      const rawAll = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' }) as string[][]
      const rawRows = rawAll.slice(1).filter(r => r.some(c => String(c).trim() !== ''))
      const { rows: parsed, errors: errs } = validateRows(rawRows)
      setErrors(errs)
      setRows(parsed)

      if (errs.length === 0 && parsed.length > 0) {
        const supabase = createClient()
        const kindDb = KIND_DB[KIND]
        const [{ data: existingCats }, { data: existingGroups }, { data: existingTypes }] = await Promise.all([
          supabase.from('sku_categories').select('id,name,unique_code').eq('kind', kindDb),
          supabase.from('sku_groups').select('id,name,category_id,unique_code').eq('kind', kindDb),
          supabase.from('sku_types').select('id,name,group_id,unique_code,kind').eq('kind', kindDb),
        ])
        existingRef.current = { cats: existingCats ?? [], groups: existingGroups ?? [], types: existingTypes ?? [] }

        const catIdMap = new Map<string, string>()
        for (const c of (existingCats ?? [])) catIdMap.set(c.name, c.id)

        const grpMap = new Map<string, string>()
        for (const g of (existingGroups ?? [])) grpMap.set(`${g.category_id}::${g.name}`, g.id)

        const typMap = new Map<string, string>()
        for (const t of (existingTypes ?? [])) typMap.set(`${t.group_id}::${t.name}`, t.id)

        const seenCats = new Set<string>()
        const seenGrps = new Set<string>()
        const seenTyps = new Set<string>()
        const newC: NewCat[] = [], newG: NewGrp[] = [], newT: NewTyp[] = []

        for (const row of parsed) {
          if (!catIdMap.has(row.category) && !seenCats.has(row.category)) {
            newC.push({ name: row.category, checked: true })
            seenCats.add(row.category)
          }

          const grpKey = `${row.group}::${row.category}`
          if (!seenGrps.has(grpKey)) {
            const catId = catIdMap.get(row.category)
            const isNew = !catId || !grpMap.has(`${catId}::${row.group}`)
            if (isNew) { newG.push({ name: row.group, catName: row.category, checked: true }); seenGrps.add(grpKey) }
          }

          const typKey = `${row.type}::${row.group}::${row.category}`
          if (!seenTyps.has(typKey)) {
            const catId = catIdMap.get(row.category)
            const grpId = catId ? grpMap.get(`${catId}::${row.group}`) : undefined
            const isNew = !grpId || !typMap.has(`${grpId}::${row.type}`)
            if (isNew) { newT.push({ name: row.type, grpName: row.group, catName: row.category, checked: true }); seenTyps.add(typKey) }
          }
        }

        setNewCats(newC); setNewGrps(newG); setNewTyps(newT)
      }
    } catch {
      setErrors(['ไม่สามารถอ่านไฟล์ได้ — กรุณาใช้ .xlsx'])
    }
    e.target.value = ''
  }

  function toggleCat(name: string) {
    setNewCats(prev => {
      const next = prev.map(c => c.name === name ? { ...c, checked: !c.checked } : c)
      const nowUnchecked = !next.find(c => c.name === name)!.checked
      if (nowUnchecked) {
        setNewGrps(gs => gs.map(g => g.catName === name ? { ...g, checked: false } : g))
        setNewTyps(ts => ts.map(t => t.catName === name ? { ...t, checked: false } : t))
      }
      return next
    })
  }

  function toggleGrp(name: string, catName: string) {
    setNewGrps(prev => {
      const next = prev.map(g => g.name === name && g.catName === catName ? { ...g, checked: !g.checked } : g)
      const nowUnchecked = !next.find(g => g.name === name && g.catName === catName)!.checked
      if (nowUnchecked) {
        setNewTyps(ts => ts.map(t => t.grpName === name && t.catName === catName ? { ...t, checked: false } : t))
      }
      return next
    })
  }

  function toggleTyp(name: string, grpName: string, catName: string) {
    setNewTyps(prev => prev.map(t =>
      t.name === name && t.grpName === grpName && t.catName === catName ? { ...t, checked: !t.checked } : t
    ))
  }

  async function doImport() {
    if (errors.length > 0 || rows.length === 0) return
    setImporting(true); setImportError(''); setSummary(null); setShowConfirm(false)

    const supabase = createClient()
    const kindDb = KIND_DB[KIND]

    const categoryMap = new Map<string, string>()
    for (const c of (existingRef.current?.cats ?? [])) categoryMap.set(c.name, c.id)

    const groupMap = new Map<string, string>()
    for (const g of (existingRef.current?.groups ?? [])) groupMap.set(`${g.name}_${g.category_id}`, g.id)

    const typeMap = new Map<string, string>()
    for (const t of (existingRef.current?.types ?? [])) typeMap.set(`${t.name}_${t.group_id}`, t.id)

    const uncheckedCats = new Set(newCats.filter(c => !c.checked).map(c => c.name))
    const uncheckedGrps = new Set(newGrps.filter(g => !g.checked).map(g => `${g.name}::${g.catName}`))
    const uncheckedTyps = new Set(newTyps.filter(t => !t.checked).map(t => `${t.name}::${t.grpName}::${t.catName}`))

    const counter: ImportSummary = { newCats: 0, newGroups: 0, newTypes: 0, newSkus: 0, skipped: 0 }

    for (const row of rows) {
      if (uncheckedCats.has(row.category)) { counter.skipped++; continue }
      if (uncheckedGrps.has(`${row.group}::${row.category}`)) { counter.skipped++; continue }
      if (uncheckedTyps.has(`${row.type}::${row.group}::${row.category}`)) { counter.skipped++; continue }

      let categoryId = categoryMap.get(row.category)
      if (!categoryId) {
        const code = await generateCategoryCode(supabase, KIND)
        const { data: inserted, error: catErr } = await supabase
          .from('sku_categories')
          .insert({ name: row.category, kind: kindDb, unique_code: code, is_active: true })
          .select('id').single()
        if (catErr || !inserted) { setImportError(`สร้าง Category "${row.category}" ไม่สำเร็จ: ${catErr?.message ?? 'unknown'}`); setImporting(false); return }
        categoryId = inserted.id
        categoryMap.set(row.category, categoryId)
        counter.newCats++
      }

      const groupKey = `${row.group}_${categoryId}`
      let groupId = groupMap.get(groupKey)
      if (!groupId) {
        const code = await generateGroupCode(supabase, KIND)
        const { data: inserted, error: grpErr } = await supabase
          .from('sku_groups')
          .insert({ name: row.group, kind: kindDb, category_id: categoryId, unique_code: code, is_active: true, sort_order: 0 })
          .select('id').single()
        if (grpErr || !inserted) { setImportError(`สร้าง Group "${row.group}" ไม่สำเร็จ: ${grpErr?.message ?? 'unknown'}`); setImporting(false); return }
        groupId = inserted.id
        groupMap.set(groupKey, groupId)
        counter.newGroups++
      }

      const typeKey = `${row.type}_${groupId}`
      let typeId = typeMap.get(typeKey)
      if (!typeId) {
        const code = await generateTypeCode(supabase, KIND)
        const { data: inserted, error: typErr } = await supabase
          .from('sku_types')
          .insert({ name: row.type, kind: kindDb, group_id: groupId, unique_code: code, is_active: true, sort_order: 0 })
          .select('id').single()
        if (typErr || !inserted) { setImportError(`สร้าง Type "${row.type}" ไม่สำเร็จ: ${typErr?.message ?? 'unknown'}`); setImporting(false); return }
        typeId = inserted.id
        typeMap.set(typeKey, typeId)
        counter.newTypes++
      }

      const internalId = await generateSkuInternalId(supabase, KIND)
      const { error: skuErr } = await supabase.from('skus').insert({
        service_id: row.serviceId.toUpperCase(),
        barcode_id: row.barcodeId || null,
        sku_kind: kindDb,
        internal_id: internalId,
        category_id: categoryId,
        group_id: groupId,
        type_id: typeId,
        name: row.name,
        display_name: row.displayName,
        unit: row.unit || null,
        price_type: row.priceType,
        price: parseFloat(row.priceMin) || 0,
        price_max: row.priceType === 'open' ? parseFloat(row.priceMax) : null,
        visible_from: row.startDate?.toISOString() ?? null,
        visible_until: row.endDate?.toISOString() ?? null,
        is_active: row.isActive,
        is_visible: row.isVisible,
        notes: row.remark || null,
      })
      if (skuErr) { setImportError(`สร้าง SKU "${row.name}" ไม่สำเร็จ: ${skuErr.message}`); setImporting(false); return }
      counter.newSkus++
    }

    setSummary(counter)
    setRows([]); setErrors([]); setNewCats([]); setNewGrps([]); setNewTyps([])
    existingRef.current = null
    if (fileRef.current) fileRef.current.value = ''
    setImporting(false)
  }

  if (permitted === null) return null

  const hasNew = newCats.length > 0 || newGrps.length > 0 || newTyps.length > 0

  return (
    <div className="min-h-full bg-gray-100">
      {showConfirm && (
        <ConfirmModal
          newCats={newCats} newGrps={newGrps} newTyps={newTyps}
          onToggleCat={toggleCat} onToggleGrp={toggleGrp} onToggleTyp={toggleTyp}
          onConfirm={doImport}
          onCancel={() => setShowConfirm(false)}
        />
      )}

      <div className="border-b bg-white px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">Import Service Type</h1>
        <p className="text-xs text-gray-400 mt-0.5">นำเข้า Service จากไฟล์ Excel — 16 คอลัมน์ (A–P)</p>
      </div>

      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap gap-3 items-center">
          <button
            onClick={handleDownloadTemplate}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <span>📥</span> Download Template
          </button>
          <label className="flex items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer">
            <span>📂</span> เลือกไฟล์ .xlsx
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={onFileChange} />
          </label>
        </div>

        {errors.length > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-700 mb-2">พบข้อผิดพลาด {errors.length} รายการ — กรุณาแก้ไขก่อน import</p>
            <ul className="space-y-1 max-h-48 overflow-y-auto">
              {errors.map((err, i) => <li key={i} className="text-xs text-red-600">• {err}</li>)}
            </ul>
          </div>
        )}

        {importError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{importError}</div>
        )}

        {hasNew && rows.length > 0 && errors.length === 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap gap-4 items-center">
            <p className="text-xs font-semibold text-amber-800">รายการใหม่ที่จะสร้าง:</p>
            {newCats.length > 0 && <span className="text-xs text-amber-700 bg-amber-100 rounded-full px-2.5 py-0.5">{newCats.length} Category</span>}
            {newGrps.length > 0 && <span className="text-xs text-amber-700 bg-amber-100 rounded-full px-2.5 py-0.5">{newGrps.length} Group</span>}
            {newTyps.length > 0 && <span className="text-xs text-amber-700 bg-amber-100 rounded-full px-2.5 py-0.5">{newTyps.length} Type</span>}
          </div>
        )}

        {rows.length > 0 && errors.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b bg-gray-50">
                <h2 className="text-sm font-semibold text-gray-700">Preview — {rows.length} แถว (แสดง 5 แถวแรก)</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b bg-gray-50">
                      {HEADERS.map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold text-gray-600 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="px-3 py-2 text-gray-900">{r.category}</td>
                        <td className="px-3 py-2 text-gray-900">{r.group}</td>
                        <td className="px-3 py-2 text-gray-900">{r.type}</td>
                        <td className="px-3 py-2 font-mono text-gray-700">{r.serviceId}</td>
                        <td className="px-3 py-2 text-gray-500">{r.barcodeId || '—'}</td>
                        <td className="px-3 py-2 text-gray-900">{r.name}</td>
                        <td className="px-3 py-2 text-gray-700">{r.unit || '—'}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${r.priceType === 'open' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                            {r.priceType}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-gray-900">{r.priceMin}</td>
                        <td className="px-3 py-2 text-right text-gray-500">{r.priceMax || '—'}</td>
                        <td className="px-3 py-2 text-gray-700">{r.displayName}</td>
                        <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.startDate ? r.startDate.toLocaleDateString('th-TH') : '—'}</td>
                        <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{r.endDate ? r.endDate.toLocaleDateString('th-TH') : '—'}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${r.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {r.isActive ? 'ใช้งาน' : 'ไม่ใช้งาน'}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${r.isVisible ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
                            {r.isVisible ? 'แสดงผล' : 'ซ่อน'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-gray-500">{r.remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              onClick={() => (hasNew ? setShowConfirm(true) : doImport())}
              disabled={importing}
              className="w-full rounded-xl bg-slate-800 py-3 text-sm font-semibold text-white hover:bg-slate-700 transition-colors disabled:opacity-60"
            >
              {importing ? 'กำลังนำเข้า...' : `นำเข้า ${rows.length} รายการ${hasNew ? ' — ยืนยันรายการใหม่ก่อน' : ''}`}
            </button>
          </div>
        )}

        {summary && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-5">
            <p className="text-sm font-semibold text-green-800 mb-3">นำเข้าเสร็จสิ้น</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Category ใหม่', value: summary.newCats },
                { label: 'Group ใหม่', value: summary.newGroups },
                { label: 'Type ใหม่', value: summary.newTypes },
                { label: 'Service ใหม่', value: summary.newSkus },
                { label: 'ข้าม', value: summary.skipped },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg bg-white border border-green-100 px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-green-700">{value}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
