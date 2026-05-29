'use client'

import { useEffect, useState, useCallback, use } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, CheckCircle, XCircle } from 'lucide-react'
import { isValidKind, KIND_TITLES, KIND_DB, generateCategoryCode, type SkuKind } from '@/lib/sku-helpers'
import type { Tables } from '@/types/database'

type Cat = Tables<'sku_categories'>

export default function CategoriesPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind: rawKind } = use(params)
  const router = useRouter()

  if (!isValidKind(rawKind)) { router.push('/backend'); return null }
  const kind = rawKind as SkuKind
  const dbKind = KIND_DB[kind]
  const titles = KIND_TITLES[kind]

  const [items, setItems] = useState<Cat[]>([])
  const [newName, setNewName] = useState('')
  const [newVisible, setNewVisible] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('sku_categories')
      .select('*')
      .eq('kind', dbKind)
      .order('unique_code')
    setItems(data ?? [])
    setLoading(false)
  }, [dbKind])

  useEffect(() => { load() }, [load])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setSaving(true)
    const supabase = createClient()
    const code = await generateCategoryCode(supabase, kind)
    await supabase.from('sku_categories').insert({
      name: newName.trim(),
      kind: dbKind,
      unique_code: code,
      is_active: newVisible,
      sort_order: items.length,
    })
    setNewName('')
    setNewVisible(true)
    await load()
    setSaving(false)
  }

  const toggleActive = async (id: string, current: boolean) => {
    const supabase = createClient()
    await supabase.from('sku_categories').update({ is_active: !current }).eq('id', id)
    await load()
  }

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{titles.categories}</h1>
          <p className="text-xs text-gray-400 mt-0.5">หมวดหมู่ใหญ่สุด — ไม่สามารถลบได้ ปิด/เปิดได้</p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-6 space-y-5">
        {/* Create form */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-gray-700">เพิ่ม Category ใหม่</h2>
          <div className="flex gap-3">
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreate()}
              placeholder="ชื่อ Category..."
              className="flex-1 rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
            <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={newVisible}
                onChange={e => setNewVisible(e.target.checked)}
                className="rounded border-gray-300"
              />
              แสดงผล
            </label>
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

        {/* List */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">{titles.categories} ทั้งหมด</h2>
            <span className="text-xs text-gray-400">{items.length} รายการ</span>
          </div>
          {loading ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : items.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">ยังไม่มีรายการ</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase w-24">Unique ID</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">ชื่อ Category</th>
                  <th className="text-center px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase w-28">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-600">{item.unique_code}</td>
                    <td className="px-4 py-3 text-gray-900 font-medium">{item.name}</td>
                    <td className="px-4 py-3 text-center">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
