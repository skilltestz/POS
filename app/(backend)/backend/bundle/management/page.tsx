'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { Plus, Search, ChevronUp, ChevronDown, X, Pencil, PackagePlus, CheckCircle, XCircle, ArrowLeft } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

type BundleRow = {
  id: string
  code: string
  name: string
  price: number
  price_type: string
  price_min: number | null
  price_max: number | null
  is_active: boolean | null
  remark: string | null
  valid_from: string | null
  valid_until: string | null
  category_id: string | null
  group_id: string | null
  type_id: string | null
  bundle_categories: { name: string } | null
  bundle_groups: { name: string } | null
  bundle_types: { name: string } | null
}

type SkuOption = {
  id: string
  internal_id: string
  name: string
  sku_kind: string
  price: number
  sku_categories: { name: string } | null
}

type BundleItemFull = {
  id: string
  sku_id: string
  qty: number
  face_value: number
  skus: { price: number } | null
}

type Cat = { id: string; name: string }
type Grp = { id: string; name: string; category_id: string | null }
type Typ = { id: string; name: string; group_id: string | null }
type SortKey = 'code' | 'name' | 'category' | 'group' | 'type' | 'price' | 'status'
type SkuTab = 'service' | 'product' | 'deposit'

function tokenSearch(q: string) {
  return q.trim().split(/\s+/).filter(Boolean).map(t => t.toLowerCase())
}
function matchBundle(b: BundleRow, tokens: string[]) {
  if (!tokens.length) return true
  const hay = [b.code, b.name, b.bundle_categories?.name ?? '', b.bundle_groups?.name ?? '', b.bundle_types?.name ?? '', b.is_active ? 'ใช้งาน' : 'ปิด'].join(' ').toLowerCase()
  return tokens.every(t => hay.includes(t))
}
function formatPrice(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function recalcFaceValues(bundleId: string, bundlePrice: number, priceType: string) {
  if (priceType === 'open') return
  const sb = createClient()
  const { data: items } = await (sb as any)
    .from('bundle_items')
    .select('id, qty, skus(price)')
    .eq('bundle_id', bundleId)
  if (!items || items.length === 0) return
  const totalOrig = items.reduce((s: number, i: BundleItemFull) => s + (i.skus?.price ?? 0) * i.qty, 0)
  if (totalOrig === 0) return
  await Promise.all(items.map((item: BundleItemFull) => {
    const fv = ((item.skus?.price ?? 0) * bundlePrice) / totalOrig
    return (sb as any).from('bundle_items').update({ face_value: parseFloat(fv.toFixed(4)) }).eq('id', item.id)
  }))
}

// ── Add-on Popup ─────────────────────────────────────────────────────────────
function AddOnPopup({ bundle, onClose }: { bundle: BundleRow; onClose: () => void }) {
  const { handleDbError } = useAlert()
  const [tab, setTab] = useState<SkuTab>('service')
  const [skus, setSkus] = useState<SkuOption[]>([])
  const [items, setItems] = useState<BundleItemFull[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState<'list' | 'qty'>('list')
  const [selectedSku, setSelectedSku] = useState<SkuOption | null>(null)
  const [qtyInput, setQtyInput] = useState('1')
  const [saving, setSaving] = useState(false)

  const loadItems = useCallback(async () => {
    const sb = createClient()
    const { data, error } = await (sb as any)
      .from('bundle_items')
      .select('id, sku_id, qty, face_value, skus(price)')
      .eq('bundle_id', bundle.id)
    if (handleDbError(error, 'โหลด Bundle Items')) return
    setItems(data ?? [])
  }, [bundle.id, handleDbError])

  useEffect(() => {
    const init = async () => {
      const sb = createClient()
      const { data: skuData, error } = await (sb as any)
        .from('skus')
        .select('id, internal_id, name, sku_kind, price, sku_categories(name)')
        .eq('is_active', true)
        .order('internal_id')
      if (handleDbError(error, 'โหลด SKU')) return
      setSkus(skuData ?? [])
      await loadItems()
      setLoading(false)
    }
    init()
  }, [bundle.id, handleDbError, loadItems])

  const linkedMap = useMemo(() => {
    const m = new Map<string, BundleItemFull>()
    items.forEach(i => m.set(i.sku_id, i))
    return m
  }, [items])

  const tabSkus = useMemo(() => {
    const tokens = tokenSearch(search)
    return skus.filter(s => {
      if (s.sku_kind !== tab) return false
      if (!tokens.length) return true
      const hay = [s.internal_id, s.name, s.sku_categories?.name ?? ''].join(' ').toLowerCase()
      return tokens.every(t => hay.includes(t))
    })
  }, [skus, tab, search])

  const handleSelectSku = (sku: SkuOption) => {
    const existing = linkedMap.get(sku.id)
    setSelectedSku(sku)
    setQtyInput(existing ? String(existing.qty) : '1')
    setPage('qty')
  }

  const handleConfirmQty = async () => {
    if (!selectedSku) return
    const qty = parseInt(qtyInput) || 1
    if (qty <= 0) return
    setSaving(true)
    const sb = createClient()
    const existing = linkedMap.get(selectedSku.id)
    if (existing) {
      await (sb as any).from('bundle_items').update({ qty }).eq('id', existing.id)
    } else {
      await (sb as any).from('bundle_items').insert({ bundle_id: bundle.id, sku_id: selectedSku.id, qty, face_value: 0 })
    }
    await recalcFaceValues(bundle.id, bundle.price, bundle.price_type)
    await loadItems()
    setSaving(false)
    setPage('list')
    setSelectedSku(null)
  }

  const handleRemove = async (sku: SkuOption) => {
    const existing = linkedMap.get(sku.id)
    if (!existing) return
    const sb = createClient()
    await (sb as any).from('bundle_items').delete().eq('id', existing.id)
    await recalcFaceValues(bundle.id, bundle.price, bundle.price_type)
    await loadItems()
  }

  const TAB_LABELS: Record<SkuTab, string> = { service: 'Service', product: 'Product', deposit: 'วงเงิน' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl flex flex-col max-h-[88vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            {page === 'qty' && (
              <button onClick={() => { setPage('list'); setSelectedSku(null) }} className="text-gray-400 hover:text-gray-600 transition-colors">
                <ArrowLeft size={16} />
              </button>
            )}
            <div>
              <p className="font-semibold text-gray-800">
                {page === 'list' ? 'เพิ่ม SKU เข้า Bundle' : 'กำหนด จำนวน (qty)'}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">{bundle.code} — {bundle.name} · ราคา Bundle {formatPrice(bundle.price)} บาท</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={16} /></button>
        </div>

        {page === 'list' && (
          <>
            {/* Tabs */}
            <div className="flex border-b border-gray-100 px-5">
              {(['service', 'product', 'deposit'] as SkuTab[]).map(t => (
                <button key={t} onClick={() => { setTab(t); setSearch('') }}
                  className={`py-3 px-4 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                  {TAB_LABELS[t]}
                  {tab === t && (
                    <span className="ml-1.5 bg-indigo-100 text-indigo-600 text-xs px-1.5 py-0.5 rounded-full">
                      {items.filter(i => skus.find(s => s.id === i.sku_id && s.sku_kind === t)).length}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="px-5 py-3 border-b border-gray-100">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder={`ค้นหา ${TAB_LABELS[tab]}...`}
                  className="w-full rounded-xl border border-gray-300 pl-8 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
            </div>

            {/* SKU list */}
            <div className="flex-1 overflow-auto">
              {loading ? <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
                : tabSkus.length === 0 ? <div className="p-8 text-center text-sm text-gray-400">ไม่พบ SKU</div>
                : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase w-36">รหัส</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อ</th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase w-28">ราคา/หน่วย</th>
                        <th className="px-4 py-2.5 text-center text-xs font-semibold text-gray-500 uppercase w-20">qty</th>
                        <th className="w-28"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {tabSkus.map(sku => {
                        const linked = linkedMap.get(sku.id)
                        return (
                          <tr key={sku.id} className={`hover:bg-gray-50 transition-colors ${linked ? 'bg-indigo-50/30' : ''}`}>
                            <td className="px-4 py-2.5 font-mono text-xs font-semibold text-gray-600">{sku.internal_id}</td>
                            <td className="px-4 py-2.5 text-gray-900">{sku.name}</td>
                            <td className="px-4 py-2.5 text-right text-gray-700 tabular-nums">{formatPrice(sku.price)}</td>
                            <td className="px-4 py-2.5 text-center">
                              {linked ? (
                                <span className="inline-block bg-indigo-100 text-indigo-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                                  {linked.qty}
                                </span>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex gap-1.5 justify-end">
                                <button onClick={() => handleSelectSku(sku)}
                                  className="text-xs font-medium px-3 py-1 rounded-lg bg-indigo-100 text-indigo-700 hover:bg-indigo-200 transition-colors">
                                  {linked ? 'แก้ไข qty' : 'เพิ่ม'}
                                </button>
                                {linked && (
                                  <button onClick={() => handleRemove(sku)}
                                    className="text-xs font-medium px-3 py-1 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 transition-colors">
                                    ลบ
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
            </div>

            {/* Footer summary */}
            <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between">
              <p className="text-xs text-gray-500">
                รวม {items.length} รายการ ·{' '}
                มูลค่าเดิม{' '}
                <span className="font-semibold text-gray-700">
                  {formatPrice(items.reduce((s, i) => s + (i.skus?.price ?? 0) * i.qty, 0))}
                </span>{' '}
                บาท → Bundle{' '}
                <span className="font-semibold text-indigo-600">{formatPrice(bundle.price)}</span> บาท
              </p>
              <button onClick={onClose} className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors">เสร็จสิ้น</button>
            </div>
          </>
        )}

        {page === 'qty' && selectedSku && (
          <div className="flex-1 flex flex-col">
            {/* SKU detail */}
            <div className="px-6 py-5 space-y-4 flex-1">
              <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-gray-700">{selectedSku.internal_id}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${selectedSku.sku_kind === 'service' ? 'bg-blue-100 text-blue-700' : selectedSku.sku_kind === 'product' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                    {TAB_LABELS[selectedSku.sku_kind as SkuTab] ?? selectedSku.sku_kind}
                  </span>
                </div>
                <p className="font-semibold text-gray-900">{selectedSku.name}</p>
                <p className="text-sm text-gray-500">ราคาต่อหน่วย <span className="font-semibold text-gray-800">{formatPrice(selectedSku.price)}</span> บาท</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">จำนวน (qty) <span className="text-red-500">*</span></label>
                <input
                  type="number" min="1" step="1" value={qtyInput}
                  onChange={e => setQtyInput(e.target.value)}
                  autoFocus
                  className="w-40 rounded-lg border border-gray-300 px-3 py-2 text-lg font-semibold text-gray-900 text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {qtyInput && parseInt(qtyInput) > 0 && (() => {
                const qty = parseInt(qtyInput)
                const thisOrig = selectedSku.price * qty
                const otherOrig = items
                  .filter(i => i.sku_id !== selectedSku.id)
                  .reduce((s, i) => s + (i.skus?.price ?? 0) * i.qty, 0)
                const totalOrig = otherOrig + thisOrig
                const fv = totalOrig > 0 ? (selectedSku.price * bundle.price) / totalOrig : 0
                const existingItem = linkedMap.get(selectedSku.id)
                return (
                  <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 space-y-1.5 text-sm">
                    <p className="text-gray-600">มูลค่ารวม SKU นี้ <span className="font-semibold text-gray-800">{formatPrice(thisOrig)}</span> บาท</p>
                    <p className="text-gray-600">มูลค่ารวมทั้ง Bundle <span className="font-semibold text-gray-800">{formatPrice(totalOrig)}</span> บาท</p>
                    <p className="text-indigo-700 font-semibold">
                      face_value ต่อหน่วย ≈ {formatPrice(fv)} บาท
                      {existingItem && <span className="text-xs font-normal text-gray-500 ml-1">(เดิม {formatPrice(existingItem.face_value)})</span>}
                    </p>
                    <p className="text-xs text-gray-400">คำนวณจาก: ราคา SKU × ราคา Bundle ÷ มูลค่ารวมทั้งหมด</p>
                  </div>
                )
              })()}
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100">
              <button onClick={() => { setPage('list'); setSelectedSku(null) }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                ยกเลิก
              </button>
              <button onClick={handleConfirmQty} disabled={saving || !qtyInput || parseInt(qtyInput) <= 0}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                {saving ? 'กำลังบันทึก...' : 'ยืนยัน'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Edit Popup ────────────────────────────────────────────────────────────────
function EditPopup({ bundle, cats, groups, types, onClose, onSaved }: {
  bundle: BundleRow; cats: Cat[]; groups: Grp[]; types: Typ[]
  onClose: () => void; onSaved: () => void
}) {
  const { handleDbError } = useAlert()
  const [name, setName] = useState(bundle.name)
  const [priceType, setPriceType] = useState<'fix' | 'open'>((bundle.price_type as 'fix' | 'open') ?? 'fix')
  const [price, setPrice] = useState(String(bundle.price))
  const [priceMin, setPriceMin] = useState(String(bundle.price_min ?? ''))
  const [priceMax, setPriceMax] = useState(String(bundle.price_max ?? ''))
  const [catId, setCatId] = useState(bundle.category_id ?? '')
  const [grpId, setGrpId] = useState(bundle.group_id ?? '')
  const [typId, setTypId] = useState(bundle.type_id ?? '')
  const [validFrom, setValidFrom] = useState(bundle.valid_from ?? '')
  const [validUntil, setValidUntil] = useState(bundle.valid_until ?? '')
  const [isActive, setIsActive] = useState(bundle.is_active !== false)
  const [remark, setRemark] = useState(bundle.remark ?? '')
  const [saving, setSaving] = useState(false)

  const filteredGroups = groups.filter(g => !catId || g.category_id === catId)
  const filteredTypes = types.filter(t => !grpId || t.group_id === grpId)

  const handleSave = async () => {
    if (!name.trim()) return
    if (priceType === 'fix' && !price) return
    if (priceType === 'open' && (!priceMin || !priceMax)) return
    setSaving(true)
    const sb = createClient()
    const resolvedPrice = priceType === 'fix' ? (parseFloat(price) || 0) : (parseFloat(priceMin) || 0)
    const { error } = await (sb as any).from('bundles').update({
      name: name.trim(), price: resolvedPrice,
      price_type: priceType,
      price_min: priceType === 'open' ? (parseFloat(priceMin) || null) : null,
      price_max: priceType === 'open' ? (parseFloat(priceMax) || null) : null,
      category_id: catId || null, group_id: grpId || null, type_id: typId || null,
      valid_from: validFrom || null, valid_until: validUntil || null,
      is_active: isActive, remark: remark.trim() || null,
    }).eq('id', bundle.id)
    if (!handleDbError(error, 'บันทึก Bundle')) {
      await recalcFaceValues(bundle.id, resolvedPrice, priceType)
      onSaved(); onClose()
    }
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <p className="font-semibold text-gray-800">แก้ไข Bundle</p>
            <p className="text-xs text-gray-400 mt-0.5 font-mono">{bundle.code}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ Bundle <span className="text-red-500">*</span></label>
            <input value={name} onChange={e => setName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
              <select value={catId} onChange={e => { setCatId(e.target.value); setGrpId(''); setTypId('') }}
                className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">—</option>
                {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Group</label>
              <select value={grpId} onChange={e => { setGrpId(e.target.value); setTypId('') }}
                className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">—</option>
                {filteredGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
              <select value={typId} onChange={e => setTypId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">—</option>
                {filteredTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">วิธีตั้งราคา</label>
            <div className="flex gap-2 mb-3">
              {(['fix', 'open'] as const).map(t => (
                <button key={t} type="button" onClick={() => setPriceType(t)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${priceType === t ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-300 text-gray-500 hover:border-gray-400'}`}>
                  {t === 'fix' ? 'Fix Price' : 'Open Price'}
                </button>
              ))}
            </div>
            {priceType === 'fix' ? (
              <input type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="0" step="0.01" value={priceMin} onChange={e => setPriceMin(e.target.value)} placeholder="ราคาต่ำสุด"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                <input type="number" min="0" step="0.01" value={priceMax} onChange={e => setPriceMax(e.target.value)} placeholder="ราคาสูงสุด"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">สถานะ</label>
              <div className="flex gap-4 pt-2">
                <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                  <input type="radio" checked={isActive} onChange={() => setIsActive(true)} className="accent-indigo-600" /> ใช้งาน
                </label>
                <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                  <input type="radio" checked={!isActive} onChange={() => setIsActive(false)} className="accent-indigo-600" /> ไม่ใช้งาน
                </label>
              </div>
            </div>
          </div>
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
            <label className="block text-xs font-medium text-gray-600 mb-1">Remark</label>
            <textarea value={remark} onChange={e => setRemark(e.target.value)} rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">ยกเลิก</button>
          <button onClick={handleSave} disabled={saving || !name.trim() || !price}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function BundleManagementPage() {
  const router = useRouter()
  const { handleDbError } = useAlert()
  const [bundles, setBundles] = useState<BundleRow[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [types, setTypes] = useState<Typ[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('code')
  const [sortAsc, setSortAsc] = useState(true)
  const [editBundle, setEditBundle] = useState<BundleRow | null>(null)
  const [addonBundle, setAddonBundle] = useState<BundleRow | null>(null)

  const load = useCallback(async () => {
    const sb = createClient()
    const [{ data: bData, error }, { data: cData }, { data: gData }, { data: tData }] = await Promise.all([
      (sb as any).from('bundles').select('*, bundle_categories(name), bundle_groups(name), bundle_types(name)').order('code'),
      (sb as any).from('bundle_categories').select('id,name').eq('is_active', true).order('code'),
      (sb as any).from('bundle_groups').select('id,name,category_id').eq('is_active', true).order('code'),
      (sb as any).from('bundle_types').select('id,name,group_id').eq('is_active', true).order('code'),
    ])
    if (handleDbError(error, 'โหลด Bundle')) return
    setBundles(bData ?? [])
    setCats(cData ?? [])
    setGroups(gData ?? [])
    setTypes(tData ?? [])
    setLoading(false)
  }, [handleDbError])

  useEffect(() => { load() }, [load])

  const toggleActive = async (b: BundleRow) => {
    const sb = createClient()
    await (sb as any).from('bundles').update({ is_active: !b.is_active }).eq('id', b.id)
    await load()
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(a => !a)
    else { setSortKey(key); setSortAsc(true) }
  }

  const displayed = useMemo(() => {
    const tokens = tokenSearch(search)
    const filtered = bundles.filter(b => matchBundle(b, tokens))
    return [...filtered].sort((a, b) => {
      if (sortKey === 'price') return sortAsc ? a.price - b.price : b.price - a.price
      const av = sortKey === 'code' ? a.code : sortKey === 'name' ? a.name : sortKey === 'category' ? (a.bundle_categories?.name ?? '') : sortKey === 'group' ? (a.bundle_groups?.name ?? '') : sortKey === 'type' ? (a.bundle_types?.name ?? '') : (a.is_active ? '1' : '0')
      const bv = sortKey === 'code' ? b.code : sortKey === 'name' ? b.name : sortKey === 'category' ? (b.bundle_categories?.name ?? '') : sortKey === 'group' ? (b.bundle_groups?.name ?? '') : sortKey === 'type' ? (b.bundle_types?.name ?? '') : (b.is_active ? '1' : '0')
      return sortAsc ? av.localeCompare(bv, 'th') : bv.localeCompare(av, 'th')
    })
  }, [bundles, search, sortKey, sortAsc])

  const SortIcon = ({ col }: { col: SortKey }) =>
    sortKey !== col ? <ChevronUp size={12} className="text-gray-300" />
      : sortAsc ? <ChevronUp size={12} className="text-indigo-500" />
      : <ChevronDown size={12} className="text-indigo-500" />

  const SortTh = ({ col, label, cls = '' }: { col: SortKey; label: string; cls?: string }) => (
    <th className={`px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase cursor-pointer select-none hover:text-gray-800 ${cls}`}
      onClick={() => handleSort(col)}>
      <span className="inline-flex items-center gap-1">{label}<SortIcon col={col} /></span>
    </th>
  )

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/backend/bundle')} className="text-gray-400 hover:text-gray-600 transition-colors">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Bundle Management</h1>
            <p className="text-xs text-gray-400 mt-0.5">จัดการ Bundle ทั้งหมด</p>
          </div>
        </div>
        <button onClick={() => router.push('/backend/bundle/new')}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors">
          <Plus size={15} /> สร้าง Bundle
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div className="relative max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="ค้นหารหัส, ชื่อ, Category, สถานะ..."
            className="w-full rounded-xl border border-gray-300 pl-8 pr-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {loading ? <div className="p-10 text-center text-sm text-gray-400">กำลังโหลด...</div>
            : displayed.length === 0 ? <div className="p-10 text-center text-sm text-gray-400">ไม่พบรายการ</div>
            : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-12">#</th>
                      <SortTh col="code" label="Bundle Code" cls="w-36" />
                      <SortTh col="name" label="ชื่อ Bundle" />
                      <SortTh col="category" label="Category" cls="w-36" />
                      <SortTh col="group" label="Group" cls="w-32" />
                      <SortTh col="type" label="Type" cls="w-32" />
                      <SortTh col="price" label="ราคา" cls="w-32" />
                      <SortTh col="status" label="สถานะ" cls="w-28" />
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Remark</th>
                      <th className="w-40 px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayed.map((b, idx) => (
                      <tr key={b.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-gray-400 text-xs">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-700">{b.code}</td>
                        <td className="px-4 py-3 text-gray-900 font-medium">{b.name}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{b.bundle_categories?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{b.bundle_groups?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{b.bundle_types?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-right">
                          {b.price_type === 'open'
                            ? <><span className="text-[10px] font-semibold text-amber-600 bg-amber-50 rounded px-1.5 py-0.5">Open</span><div className="text-xs text-gray-500 tabular-nums mt-0.5">{formatPrice(b.price_min ?? 0)}–{formatPrice(b.price_max ?? 0)}</div></>
                            : <span className="text-gray-700 tabular-nums">{formatPrice(b.price)}</span>}
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => toggleActive(b)} className="inline-flex items-center gap-1 text-xs font-medium">
                            {b.is_active !== false
                              ? <><CheckCircle size={14} className="text-green-500" /><span className="text-green-600">ใช้งาน</span></>
                              : <><XCircle size={14} className="text-gray-400" /><span className="text-gray-400">ปิด</span></>}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs max-w-[160px] truncate">{b.remark ?? ''}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 justify-end">
                            <button onClick={() => setAddonBundle(b)}
                              className="flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors">
                              <PackagePlus size={13} /> Add-on
                            </button>
                            <button onClick={() => setEditBundle(b)}
                              className="flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 transition-colors">
                              <Pencil size={13} /> แก้ไข
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
        <p className="text-xs text-gray-400">{displayed.length} รายการ{search ? ` (จาก ${bundles.length})` : ''}</p>
      </div>

      {addonBundle && <AddOnPopup bundle={addonBundle} onClose={() => setAddonBundle(null)} />}
      {editBundle && <EditPopup bundle={editBundle} cats={cats} groups={groups} types={types} onClose={() => setEditBundle(null)} onSaved={load} />}
    </div>
  )
}
