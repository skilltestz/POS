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
} from '@/lib/sku-helpers'
import * as XLSX from 'xlsx'

// ---- types ----
interface CatRow { id: string; name: string; unique_code: string }
interface GrpRow { id: string; name: string; category_id: string; unique_code: string }
interface TypRow { id: string; name: string; group_id: string; unique_code: string }

interface ParsedRow {
  category: string
  group: string
  type: string
  service: string
  serviceId: string
  displayName: string
  unit: string
  priceType: 'fixed' | 'open'
  priceMin: string
  priceMax: string
}

interface ImportSummary {
  newCats: number
  newGroups: number
  newTypes: number
  newSkus: number
}

const HEADERS = ['Category', 'Group', 'Type', 'Service', 'ServiceID', 'ชื่อบนใบเสร็จ', 'หน่วย', 'price_type', 'ราคา(min)', 'ราคาสูงสุด(max)']
const SAMPLE_ROWS = [
  ['Injection', 'Botox', 'Botox Allergan', 'Botox Allergan 50U', 'BTX-ALL-50', 'Botox Allergan 50U', 'Unit', 'fixed', '5000', ''],
  ['Injection', 'Botox', 'Botox Dysport', 'Botox Dysport 125U', 'BTX-DYS-125', 'Botox Dysport 125U', 'Unit', 'open', '3000', '8000'],
]

const inputCls = 'w-full rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500'

function downloadTemplate() {
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet([HEADERS, ...SAMPLE_ROWS])
  ws['!cols'] = HEADERS.map((h) => ({ wch: Math.max(h.length + 4, 16) }))
  XLSX.utils.book_append_sheet(wb, ws, 'ServiceType')
  XLSX.writeFile(wb, 'import-service-type-template.xlsx')
}

function parseXlsx(file: File): Promise<string[][]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer)
        const wb = XLSX.read(data, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' }) as string[][]
        // skip header row
        resolve(rows.slice(1).filter(r => r.some(c => String(c).trim() !== '')))
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = reject
    reader.readAsArrayBuffer(file)
  })
}

function validateRows(rawRows: string[][]): { rows: ParsedRow[]; errors: string[] } {
  const errors: string[] = []
  const rows: ParsedRow[] = []

  rawRows.forEach((r, i) => {
    const n = i + 2 // row number in sheet (1-indexed + header)
    const [category, group, type, service, serviceId, displayName, unit, priceType, priceMin, priceMax] = r.map(c => String(c ?? '').trim())

    if (!category) errors.push(`row ${n}: Category ว่าง`)
    if (!group) errors.push(`row ${n}: Group ว่าง`)
    if (!type) errors.push(`row ${n}: Type ว่าง`)
    if (!service) errors.push(`row ${n}: Service ว่าง`)
    if (!serviceId) errors.push(`row ${n}: ServiceID ว่าง`)

    if (priceType !== 'fixed' && priceType !== 'open') {
      errors.push(`row ${n}: price_type ต้องเป็น 'fixed' หรือ 'open' (พบ '${priceType}')`)
    }
    if (priceType === 'open' && !priceMax) {
      errors.push(`row ${n}: open price ต้องมี ราคาสูงสุด`)
    }
    if (priceMin && isNaN(parseFloat(priceMin))) {
      errors.push(`row ${n}: ราคาไม่ถูกต้อง ('${priceMin}')`)
    }
    if (priceMax && isNaN(parseFloat(priceMax))) {
      errors.push(`row ${n}: ราคาสูงสุดไม่ถูกต้อง ('${priceMax}')`)
    }

    rows.push({
      category,
      group,
      type,
      service,
      serviceId,
      displayName: displayName || service,
      unit,
      priceType: (priceType === 'open' ? 'open' : 'fixed') as 'fixed' | 'open',
      priceMin,
      priceMax,
    })
  })

  return { rows, errors }
}

export default function ImportServiceTypePage() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)

  const [permitted, setPermitted] = useState<boolean | null>(null)
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [importError, setImportError] = useState('')

  useEffect(() => {
    ;(async () => {
      const supabase = createClient()
      const perms = await loadUserPermissions(supabase)
      if (!perms || !can(perms, BACKEND_FEATURES.IMPORT_SERVICE)) {
        setPermitted(false)
        router.replace('/backend')
        return
      }
      setPermitted(true)
    })()
  }, [router])

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setSummary(null)
    setImportError('')
    setRows([])
    setErrors([])

    try {
      const rawRows = await parseXlsx(file)
      const { rows: parsed, errors: errs } = validateRows(rawRows)
      setErrors(errs)
      setRows(parsed)
    } catch {
      setErrors(['ไม่สามารถอ่านไฟล์ได้ — กรุณาใช้ .xlsx'])
    }

    // reset input so same file can be re-selected
    e.target.value = ''
  }

  async function doImport() {
    if (errors.length > 0 || rows.length === 0) return
    setImporting(true)
    setImportError('')
    setSummary(null)

    const supabase = createClient()

    // load existing data for de-dup
    const [{ data: existingCats }, { data: existingGroups }, { data: existingTypes }] = await Promise.all([
      supabase.from('sku_categories').select('id,name,unique_code').eq('kind', 'service'),
      supabase.from('sku_groups').select('id,name,category_id,unique_code').eq('kind', 'service'),
      supabase.from('sku_types').select('id,name,group_id,unique_code'),
    ])

    // local maps for de-dup during import
    const categoryMap = new Map<string, string>() // name → id
    for (const c of (existingCats ?? [])) categoryMap.set(c.name, c.id)

    const groupMap = new Map<string, string>() // name_categoryId → id
    for (const g of (existingGroups ?? [])) groupMap.set(`${g.name}_${g.category_id}`, g.id)

    const typeMap = new Map<string, string>() // name_groupId → id
    for (const t of (existingTypes ?? [])) typeMap.set(`${t.name}_${t.group_id}`, t.id)

    const counter: ImportSummary = { newCats: 0, newGroups: 0, newTypes: 0, newSkus: 0 }

    for (const row of rows) {
      // --- Category ---
      let categoryId = categoryMap.get(row.category)
      if (!categoryId) {
        const code = await generateCategoryCode(supabase, 'service')
        const { data: inserted, error: catErr } = await supabase
          .from('sku_categories')
          .insert({ name: row.category, kind: 'service', unique_code: code, is_active: true })
          .select('id')
          .single()
        if (catErr || !inserted) { setImportError(`สร้าง Category "${row.category}" ไม่สำเร็จ: ${catErr?.message ?? 'unknown'}`); setImporting(false); return }
        categoryId = inserted.id
        categoryMap.set(row.category, categoryId)
        counter.newCats++
      }

      // --- Group ---
      const groupKey = `${row.group}_${categoryId}`
      let groupId = groupMap.get(groupKey)
      if (!groupId) {
        const code = await generateGroupCode(supabase, 'service')
        const { data: inserted, error: grpErr } = await supabase
          .from('sku_groups')
          .insert({ name: row.group, kind: 'service', category_id: categoryId, unique_code: code, is_active: true, sort_order: 0 })
          .select('id')
          .single()
        if (grpErr || !inserted) { setImportError(`สร้าง Group "${row.group}" ไม่สำเร็จ: ${grpErr?.message ?? 'unknown'}`); setImporting(false); return }
        groupId = inserted.id
        groupMap.set(groupKey, groupId)
        counter.newGroups++
      }

      // --- Type ---
      const typeKey = `${row.type}_${groupId}`
      let typeId = typeMap.get(typeKey)
      if (!typeId) {
        const code = await generateTypeCode(supabase, 'service')
        const { data: inserted, error: typErr } = await supabase
          .from('sku_types')
          .insert({ name: row.type, group_id: groupId, unique_code: code, is_active: true, sort_order: 0 })
          .select('id')
          .single()
        if (typErr || !inserted) { setImportError(`สร้าง Type "${row.type}" ไม่สำเร็จ: ${typErr?.message ?? 'unknown'}`); setImporting(false); return }
        typeId = inserted.id
        typeMap.set(typeKey, typeId)
        counter.newTypes++
      }

      // --- SKU ---
      const internalId = await generateSkuInternalId(supabase, 'service')
      const { error: skuErr } = await supabase.from('skus').insert({
        service_id: row.serviceId.toUpperCase(),
        sku_kind: 'service',
        internal_id: internalId,
        category_id: categoryId,
        group_id: groupId,
        type_id: typeId,
        name: row.service,
        display_name: row.displayName,
        unit: row.unit || null,
        price_type: row.priceType,
        price: parseFloat(row.priceMin),
        price_max: row.priceType === 'open' ? parseFloat(row.priceMax) : null,
        is_active: true,
        is_visible: true,
      })
      if (skuErr) { setImportError(`สร้าง SKU "${row.service}" ไม่สำเร็จ: ${skuErr.message}`); setImporting(false); return }
      counter.newSkus++
    }

    setSummary(counter)
    setRows([])
    setErrors([])
    if (fileRef.current) fileRef.current.value = ''
    setImporting(false)
  }

  if (permitted === null) return null

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">Import Service Type</h1>
        <p className="text-xs text-gray-400 mt-0.5">นำเข้า Service จากไฟล์ Excel</p>
      </div>

      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* actions */}
        <div className="flex flex-wrap gap-3 items-center">
          <button
            onClick={downloadTemplate}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <span>📥</span> Download Template
          </button>

          <label className="flex items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer">
            <span>📂</span> เลือกไฟล์ .xlsx
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={onFileChange}
            />
          </label>
        </div>

        {/* errors */}
        {errors.length > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-700 mb-2">พบข้อผิดพลาด {errors.length} รายการ — กรุณาแก้ไขก่อน import</p>
            <ul className="space-y-1 max-h-48 overflow-y-auto">
              {errors.map((e, i) => (
                <li key={i} className="text-xs text-red-600">• {e}</li>
              ))}
            </ul>
          </div>
        )}

        {/* import error */}
        {importError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {importError}
          </div>
        )}

        {/* preview + import button */}
        {rows.length > 0 && errors.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-700">
                  Preview (5 แถวแรก จากทั้งหมด {rows.length} แถว)
                </h2>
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
                        <td className="px-3 py-2 text-gray-900">{r.service}</td>
                        <td className="px-3 py-2 text-gray-700 font-mono">{r.serviceId}</td>
                        <td className="px-3 py-2 text-gray-900">{r.displayName}</td>
                        <td className="px-3 py-2 text-gray-700">{r.unit}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${r.priceType === 'open' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                            {r.priceType}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-gray-900">{r.priceMin}</td>
                        <td className="px-3 py-2 text-right text-gray-500">{r.priceMax || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              onClick={doImport}
              disabled={importing}
              className="w-full rounded-xl bg-slate-800 py-3 text-sm font-semibold text-white hover:bg-slate-700 transition-colors disabled:opacity-60"
            >
              {importing ? 'กำลังนำเข้า...' : `นำเข้า ${rows.length} รายการ`}
            </button>
          </div>
        )}

        {/* summary */}
        {summary && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-5">
            <p className="text-sm font-semibold text-green-800 mb-3">นำเข้าเสร็จสิ้น</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Category', value: summary.newCats },
                { label: 'Group', value: summary.newGroups },
                { label: 'Type', value: summary.newTypes },
                { label: 'Service', value: summary.newSkus },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg bg-white border border-green-100 px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-green-700">{value}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{label} ใหม่</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
