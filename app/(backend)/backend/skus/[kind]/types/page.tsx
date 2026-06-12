'use client'

import { useEffect, useState, useCallback, use } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, CheckCircle, XCircle, Pencil, X } from 'lucide-react'
import { isValidKind, KIND_TITLES, KIND_DB, generateTypeCode, type SkuKind } from '@/lib/sku-helpers'
import type { Tables } from '@/types/database'

type Cat = Tables<'sku_categories'>
type Grp = Tables<'sku_groups'>
type Typ = Tables<'sku_types'>

const PAGE_SIZE = 10

export default function TypesPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind: rawKind } = use(params)
  const router = useRouter()

  if (!isValidKind(rawKind)) { router.push('/backend'); return null }
  const kind = rawKind as SkuKind
  const dbKind = KIND_DB[kind]
  const titles = KIND_TITLES[kind]

  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [items, setItems] = useState<Typ[]>([])
  const [grpFilter, setGrpFilter] = useState('')
  const [newName, setNewName] = useState('')
  const [newGrpId, setNewGrpId] = useState('')
  const [newVisible, setNewVisible] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [bulk, setBulk] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkGrpId, setBulkGrpId] = useState('')
  const [bulkVisible, setBulkVisible] = useState(true)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [editItem, setEditItem] = useState<Typ | null>(null)
  const [editName, setEditName] = useState('')
  const [editGrpId, setEditGrpId] = useState('')
  const [editVisible, setEditVisible] = useState(true)
  const [editSaving, setEditSaving] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const [{ data: catData }, { data: grpData }, { data: typData }] = await Promise.all([
      supabase.from('sku_categories').select('*').eq('kind', dbKind).order('unique_code'),
      supabase.from('sku_groups').select('*').eq('kind', dbKind).eq('is_active', true).order('unique_code'),
      supabase.from('sku_types').select('*').eq('kind', dbKind).order('unique_code'),
    ])
    setCats(catData ?? [])
    setGroups(grpData ?? [])
    setItems(typData ?? [])
    setLoading(false)
  }, [dbKind])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [grpFilter])

  const handleCreate = async () => {
    if (!newName.trim() || !newGrpId) return
    setSaving(true)
    const supabase = createClient()
    const code = await generateTypeCode(supabase, kind)
    await supabase.from('sku_types').insert({
      name: newName.trim(), kind: dbKind, group_id: newGrpId,
      unique_code: code, is_active: newVisible, sort_order: items.length,
    })
    setNewName(''); setNewGrpId(''); setNewVisible(true)
    await load()
    setSaving(false)
  }

  const handleBulkCreate = async () => {
    if (!bulkGrpId) return
    const names = bulkText.split('\n').map(l => l.trim()).filter(Boolean)
    if (!names.length) return
    setBulkSaving(true)
    const supabase = createClient()
    for (const name of names) {
      const code = await generateTypeCode(supabase, kind)
      await supabase.from('sku_types').insert({ name, kind: dbKind, group_id: bulkGrpId, unique_code: code, is_active: bulkVisible, sort_order: items.length })
    }
    setBulkText(''); setBulkGrpId(''); setBulkVisible(true)
    await load()
    setBulkSaving(false)
  }

  const toggleActive = async (id: string, current: boolean) => {
    const supabase = createClient()
    await supabase.from('sku_types').update({ is_active: !current }).eq('id', id)
    await load()
  }

  const openEdit = (item: Typ) => {
    setEditItem(item); setEditName(item.name)
    setEditGrpId(item.group_id ?? ''); setEditVisible(item.is_active)
  }

  const handleEdit = async () => {
    if (!editItem || !editName.trim() || !editGrpId) return
    setEditSaving(true)
    const supabase = createClient()
    await supabase.from('sku_types').update({ name: editName.trim(), group_id: editGrpId, is_active: editVisible }).eq('id', editItem.id)
    setEditItem(null)
    await load()
    setEditSaving(false)
  }

  const displayed = grpFilter ? items.filter(t => t.group_id === grpFilter) : items
  const totalPages = Math.ceil(displayed.length / PAGE_SIZE)
  const paged = displayed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{titles.types}</h1>
          <p className="text-xs text-gray-400 mt-0.5">Type ภายใต้ Group — ไม่สามารถลบได้</p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-6 space-y-5">
        {/* Create form */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">เพิ่ม Type ใหม่</h2>
            <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
              <button onClick={() => setBulk(false)}
                className={`px-3 py-1.5 transition-colors ${!bulk ? 'bg-slate-800 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
                รายการเดียว
              </button>
              <button onClick={() => setBulk(true)}
                className={`px-3 py-1.5 transition-colors ${bulk ? 'bg-slate-800 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
                Bulk
              </button>
            </div>
          </div>
          {!bulk ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select value={newGrpId} onChange={e => setNewGrpId(e.target.value)}
                  className="rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500">
                  <option value="">— เลือก Group —</option>
                  {groups.map(g => {
                    const cat = cats.find(c => c.id === g.category_id)
                    return <option key={g.id} value={g.id}>{cat?.name} - {g.name}</option>
                  })}
                </select>
                <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  placeholder="ชื่อ Type..."
                  className="rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500" />
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={newVisible} onChange={e => setNewVisible(e.target.checked)} className="rounded border-gray-300" />
                  แสดงผลตอนสร้าง SKU
                </label>
                <button onClick={handleCreate} disabled={saving || !newName.trim() || !newGrpId}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50 transition-colors">
                  <Plus size={14} /> เพิ่ม
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <select value={bulkGrpId} onChange={e => setBulkGrpId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500">
                <option value="">— เลือก Group ที่จะสร้าง Type ใต้ —</option>
                {groups.map(g => {
                  const cat = cats.find(c => c.id === g.category_id)
                  return <option key={g.id} value={g.id}>{cat?.name} - {g.name}</option>
                })}
              </select>
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={5}
                placeholder={'ชื่อ Type 1\nชื่อ Type 2\nชื่อ Type 3\n...'}
                className="w-full rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 resize-none" />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={bulkVisible} onChange={e => setBulkVisible(e.target.checked)} className="rounded border-gray-300" />
                  แสดงผลทั้งหมด
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400">{bulkText.split('\n').filter(l => l.trim()).length} รายการ</span>
                  <button onClick={handleBulkCreate} disabled={bulkSaving || !bulkText.trim() || !bulkGrpId}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50 transition-colors">
                    <Plus size={14} /> เพิ่มทั้งหมด
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Filter */}
        <div className="flex items-center gap-3">
          <select value={grpFilter} onChange={e => setGrpFilter(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500">
            <option value="">Group: ALL</option>
            {groups.map(g => {
              const cat = cats.find(c => c.id === g.category_id)
              return <option key={g.id} value={g.id}>{cat?.name} - {g.name}</option>
            })}
          </select>
          <span className="text-xs text-gray-400">พบ {displayed.length} รายการ</span>
        </div>

        {/* List */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : displayed.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-gray-400">ยังไม่มีรายการ</div>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase w-24">Unique ID</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Group</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">ชื่อ Type</th>
                    <th className="text-center px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase w-28">สถานะ</th>
                    <th className="w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paged.map(item => {
                    const grp = groups.find(g => g.id === item.group_id)
                    return (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-600">{item.unique_code}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{grp?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-900 font-medium">{item.name}</td>
                        <td className="px-4 py-3 text-center">
                          <button onClick={() => toggleActive(item.id, item.is_active)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${item.is_active ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                            {item.is_active ? <><CheckCircle size={11} />ใช้งาน</> : <><XCircle size={11} />ปิด</>}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button onClick={() => openEdit(item)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                            <Pencil size={13} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
                  <span className="text-xs text-gray-500">หน้า {page} / {totalPages} ({displayed.length} รายการ)</span>
                  <div className="flex gap-1">
                    <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                      className="rounded-lg px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition-colors">
                      ‹ ก่อนหน้า
                    </button>
                    <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                      className="rounded-lg px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition-colors">
                      ถัดไป ›
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Edit modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <p className="font-semibold text-gray-800">แก้ไข Type</p>
              <button onClick={() => setEditItem(null)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X size={16} /></button>
            </div>
            <div className="px-5 py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ <span className="text-red-500">*</span></label>
                <input value={editName} onChange={e => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-slate-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Group <span className="text-red-500">*</span></label>
                <select value={editGrpId} onChange={e => setEditGrpId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-slate-500">
                  <option value="">—</option>
                  {groups.map(g => {
                    const cat = cats.find(c => c.id === g.category_id)
                    return <option key={g.id} value={g.id}>{cat?.name} - {g.name}</option>
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">สถานะ</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                    <input type="radio" checked={editVisible} onChange={() => setEditVisible(true)} className="accent-slate-700" /> ใช้งาน
                  </label>
                  <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                    <input type="radio" checked={!editVisible} onChange={() => setEditVisible(false)} className="accent-slate-700" /> ปิด
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
              <button onClick={() => setEditItem(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handleEdit} disabled={editSaving || !editName.trim() || !editGrpId}
                className="rounded-lg bg-slate-800 px-5 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50">
                {editSaving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
