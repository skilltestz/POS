'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

type Cat = { id: string; name: string; code: string }
type Grp = { id: string; name: string; code: string; category_id: string | null }
type Typ = { id: string; name: string; code: string; group_id: string | null }

export default function NewBundlePage() {
  const router = useRouter()
  const { handleDbError } = useAlert()

  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [types, setTypes] = useState<Typ[]>([])

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [priceType, setPriceType] = useState<'fix' | 'open'>('fix')
  const [price, setPrice] = useState('')
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [catId, setCatId] = useState('')
  const [grpId, setGrpId] = useState('')
  const [typId, setTypId] = useState('')
  const [validFrom, setValidFrom] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [remark, setRemark] = useState('')
  const [codeError, setCodeError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadOptions = useCallback(async () => {
    const sb = createClient()
    const [{ data: cData }, { data: gData }, { data: tData }] = await Promise.all([
      (sb as any).from('bundle_categories').select('id,name,code').eq('is_active', true).order('code'),
      (sb as any).from('bundle_groups').select('id,name,code,category_id').eq('is_active', true).order('code'),
      (sb as any).from('bundle_types').select('id,name,code,group_id').eq('is_active', true).order('code'),
    ])
    setCats(cData ?? [])
    setGroups(gData ?? [])
    setTypes(tData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { loadOptions() }, [loadOptions])

  const filteredGroups = groups.filter(g => !catId || g.category_id === catId)
  const filteredTypes = types.filter(t => !grpId || t.group_id === grpId)

  const validateCode = async (val: string): Promise<boolean> => {
    if (!val.trim()) { setCodeError('กรุณากรอก Bundle Code'); return false }
    const sb = createClient()
    const { data } = await (sb as any).from('bundles').select('id').eq('code', val.trim()).maybeSingle()
    if (data) { setCodeError('Bundle Code ซ้ำ — กรุณาใช้รหัสอื่น'); return false }
    setCodeError('')
    return true
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!await validateCode(code)) return
    if (!name.trim()) return
    if (priceType === 'fix' && !price) return
    if (priceType === 'open' && (!priceMin || !priceMax)) return
    setSaving(true)
    const sb = createClient()
    const resolvedPrice = priceType === 'fix' ? (parseFloat(price) || 0) : (parseFloat(priceMin) || 0)
    const { error } = await (sb as any).from('bundles').insert({
      code: code.trim(),
      name: name.trim(),
      price: resolvedPrice,
      price_type: priceType,
      price_min: priceType === 'open' ? (parseFloat(priceMin) || null) : null,
      price_max: priceType === 'open' ? (parseFloat(priceMax) || null) : null,
      category_id: catId || null,
      group_id: grpId || null,
      type_id: typId || null,
      valid_from: validFrom || null,
      valid_until: validUntil || null,
      is_active: isActive,
      remark: remark.trim() || null,
    })
    if (!handleDbError(error, 'สร้าง Bundle')) router.push('/backend/bundle')
    setSaving(false)
  }

  if (loading) return <div className="p-10 text-center text-sm text-gray-400">กำลังโหลด...</div>

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors"><ArrowLeft size={18} /></button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">สร้าง Bundle</h1>
          <p className="text-xs text-gray-400 mt-0.5">กำหนด Bundle Code และข้อมูล</p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-6">
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
              <select value={catId} onChange={e => { setCatId(e.target.value); setGrpId(''); setTypId('') }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">— เลือก Category —</option>
                {cats.map(c => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Group</label>
              <select value={grpId} onChange={e => { setGrpId(e.target.value); setTypId('') }} disabled={!catId}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">— เลือก Group —</option>
                {filteredGroups.map(g => <option key={g.id} value={g.id}>{g.code} — {g.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
              <select value={typId} onChange={e => setTypId(e.target.value)} disabled={!grpId}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">— เลือก Type —</option>
                {filteredTypes.map(t => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}
              </select>
            </div>
          </div>

          <hr className="border-gray-100" />

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Bundle Code <span className="text-red-500">*</span></label>
            <input value={code} onChange={e => { setCode(e.target.value); setCodeError('') }}
              onBlur={() => code.trim() && validateCode(code)}
              placeholder="เช่น BDL001 (ห้ามซ้ำ)"
              className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${codeError ? 'border-red-400' : 'border-gray-300'}`} />
            {codeError && <p className="text-xs text-red-500 mt-1">{codeError}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ Bundle <span className="text-red-500">*</span></label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="ชื่อ Bundle..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">วิธีตั้งราคา <span className="text-red-500">*</span></label>
            <div className="flex gap-3">
              {(['fix', 'open'] as const).map(t => (
                <button key={t} type="button" onClick={() => setPriceType(t)}
                  className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors ${priceType === t ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}>
                  {t === 'fix' ? 'Fix Price' : 'Open Price'}
                </button>
              ))}
            </div>
          </div>

          {priceType === 'fix' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ราคา (บาท) <span className="text-red-500">*</span></label>
                <input type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <p className="text-[10px] text-gray-400 mt-1">ราคาคงที่ — face_value คำนวณอัตโนมัติ</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">หน่วย</label>
                <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500">คอร์ส (ค่าคงที่)</div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ราคาต่ำสุด (บาท) <span className="text-red-500">*</span></label>
                <input type="number" min="0" step="0.01" value={priceMin} onChange={e => setPriceMin(e.target.value)} placeholder="0.00"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ราคาสูงสุด (บาท) <span className="text-red-500">*</span></label>
                <input type="number" min="0" step="0.01" value={priceMax} onChange={e => setPriceMax(e.target.value)} placeholder="0.00"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <p className="col-span-2 text-[10px] text-amber-600">Open Price — ราคา/หน่วย (face_value) คำนวณตอนขายจากยอดที่กรอก</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">วันเริ่ม</label>
              <input type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">วันสิ้นสุด</label>
              <input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">สถานะ</label>
            <div className="flex gap-6">
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="radio" checked={isActive} onChange={() => setIsActive(true)} className="accent-indigo-600" /> ใช้งาน
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="radio" checked={!isActive} onChange={() => setIsActive(false)} className="accent-indigo-600" /> ไม่ใช้งาน
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Remark</label>
            <textarea value={remark} onChange={e => setRemark(e.target.value)} rows={3} placeholder="หมายเหตุ (ถ้ามี)"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => router.back()}
              className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving || !code.trim() || !name.trim() || !!codeError || (priceType === 'fix' ? !price : !priceMin || !priceMax)}
              className="rounded-lg bg-indigo-600 px-6 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
              {saving ? 'กำลังสร้าง...' : 'สร้าง Bundle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
