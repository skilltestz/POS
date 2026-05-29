'use client'

import { useEffect, useState, useCallback, use } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, CheckCircle, XCircle } from 'lucide-react'
import { isValidKind, KIND_TITLES, type SkuKind } from '@/lib/sku-helpers'
import type { Tables } from '@/types/database'

type Unit = Tables<'sku_units'>

export default function UnitsPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind: rawKind } = use(params)
  const router = useRouter()

  if (!isValidKind(rawKind) || rawKind === 'amount') { router.push('/backend'); return null }
  const kind = rawKind as 'service' | 'product'
  const titles = KIND_TITLES[kind]

  const [items, setItems] = useState<Unit[]>([])
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('sku_units')
      .select('*')
      .eq('kind', kind)
      .order('sort_order')
    setItems(data ?? [])
    setLoading(false)
  }, [kind])

  useEffect(() => { load() }, [load])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setSaving(true)
    const supabase = createClient()
    await supabase.from('sku_units').insert({
      name: newName.trim(),
      kind,
      sort_order: items.length,
    })
    setNewName('')
    await load()
    setSaving(false)
  }

  const toggleActive = async (id: string, current: boolean) => {
    const supabase = createClient()
    await supabase.from('sku_units').update({ is_active: !current }).eq('id', id)
    await load()
  }

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{titles.units}</h1>
          <p className="text-xs text-gray-400 mt-0.5">หน่วยที่ใช้อ้างอิงตอนสร้าง SKU</p>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-6 space-y-5">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">เพิ่มหน่วยใหม่</h2>
          <div className="flex gap-3">
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreate()}
              placeholder="เช่น 1 ครั้ง, 1 cc, 1 กล่อง..."
              className="flex-1 rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
            <button
              onClick={handleCreate}
              disabled={saving || !newName.trim()}
              className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <Plus size={14} />
              เพิ่ม
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">หน่วยทั้งหมด</h2>
            <span className="text-xs text-gray-400">{items.length} รายการ</span>
          </div>
          {loading ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : items.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">ยังไม่มีรายการ</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {items.map(item => (
                <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50">
                  <span className={`text-sm font-medium ${item.is_active ? 'text-gray-900' : 'text-gray-400 line-through'}`}>
                    {item.name}
                  </span>
                  <button
                    onClick={() => toggleActive(item.id, item.is_active)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      item.is_active
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-red-50 text-red-600 hover:bg-red-100'
                    }`}
                  >
                    {item.is_active ? <><CheckCircle size={11} />ใช้งาน</> : <><XCircle size={11} />ปิด</>}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
