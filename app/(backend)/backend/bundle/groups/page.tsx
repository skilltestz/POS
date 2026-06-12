'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, CheckCircle, XCircle, Pencil, X } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

type BundleCat = { id: string; name: string; code: string }
type BundleGroup = { id: string; name: string; code: string; is_active: boolean; category_id: string | null; bundle_categories: { name: string } | null }

const PAGE_SIZE = 10

export default function BundleGroupsPage() {
  const router = useRouter()
  const { handleDbError } = useAlert()
  const [items, setItems] = useState<BundleGroup[]>([])
  const [cats, setCats] = useState<BundleCat[]>([])
  const [newName, setNewName] = useState('')
  const [newCat, setNewCat] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [bulk, setBulk] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkCat, setBulkCat] = useState('')
  const [bulkVisible, setBulkVisible] = useState(true)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [editItem, setEditItem] = useState<BundleGroup | null>(null)
  const [editName, setEditName] = useState('')
  const [editCat, setEditCat] = useState('')
  const [editVisible, setEditVisible] = useState(true)
  const [editSaving, setEditSaving] = useState(false)

  const load = useCallback(async () => {
    const sb = createClient()
    const [{ data: catData }, { data: grpData, error }] = await Promise.all([
      (sb as any).from('bundle_categories').select('id,name,code').eq('is_active', true).order('code'),
      (sb as any).from('bundle_groups').select('*, bundle_categories(name)').order('code'),
    ])
    if (handleDbError(error, 'โหลด Bundle Group')) return
    setCats(catData ?? [])
    setItems(grpData ?? [])
    setLoading(false)
  }, [handleDbError])

  useEffect(() => { load() }, [load])

  const nextCode = (list: { code: string }[]) => {
    const max = list.reduce((m, i) => Math.max(m, parseInt(i.code.replace(/\D/g, '') || '0')), 0)
    return `BG${String(max + 1).padStart(3, '0')}`
  }

  const handleCreate = async () => {
    if (!newName.trim() || !newCat) return
    setSaving(true)
    const sb = createClient()
    const { error } = await (sb as any).from('bundle_groups').insert({ name: newName.trim(), code: nextCode(items), category_id: newCat, is_active: true })
    if (!handleDbError(error, 'สร้าง Bundle Group')) { setNewName(''); setNewCat(''); await load() }
    setSaving(false)
  }

  const handleBulkCreate = async () => {
    if (!bulkCat) return
    const names = bulkText.split('\n').map(l => l.trim()).filter(Boolean)
    if (!names.length) return
    setBulkSaving(true)
    const sb = createClient()
    let growingList = [...items] as { code: string }[]
    for (const name of names) {
      const code = nextCode(growingList)
      await (sb as any).from('bundle_groups').insert({ name, code, category_id: bulkCat, is_active: bulkVisible })
      growingList.push({ code })
    }
    setBulkText(''); setBulkCat(''); setBulkVisible(true)
    await load()
    setBulkSaving(false)
  }

  const toggle = async (id: string, current: boolean) => {
    const sb = createClient()
    await (sb as any).from('bundle_groups').update({ is_active: !current }).eq('id', id)
    await load()
  }

  const openEdit = (item: BundleGroup) => {
    setEditItem(item); setEditName(item.name)
    setEditCat(item.category_id ?? ''); setEditVisible(item.is_active)
  }

  const handleEdit = async () => {
    if (!editItem || !editName.trim() || !editCat) return
    setEditSaving(true)
    const sb = createClient()
    const { error } = await (sb as any).from('bundle_groups').update({ name: editName.trim(), category_id: editCat, is_active: editVisible }).eq('id', editItem.id)
    if (!handleDbError(error, 'แก้ไข Bundle Group')) { setEditItem(null); await load() }
    setEditSaving(false)
  }

  const totalPages = Math.ceil(items.length / PAGE_SIZE)
  const paged = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors"><ArrowLeft size={18} /></button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Bundle Group</h1>
          <p className="text-xs text-gray-400 mt-0.5">กลุ่มย่อยของ Bundle Category</p>
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-6 space-y-5">
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">เพิ่ม Group ใหม่</h2>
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
              <div className="grid grid-cols-2 gap-2">
                <select value={newCat} onChange={e => setNewCat(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">เลือก Category...</option>
                  {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  placeholder="ชื่อ Group..."
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div className="flex justify-end">
                <button onClick={handleCreate} disabled={saving || !newName.trim() || !newCat}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                  <Plus size={14} /> เพิ่ม
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <select value={bulkCat} onChange={e => setBulkCat(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white text-gray-900 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500">
                <option value="">— เลือก Category ที่จะสร้าง Group ใต้ —</option>
                {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={5}
                placeholder={'ชื่อ Group 1\nชื่อ Group 2\nชื่อ Group 3\n...'}
                className="w-full rounded-lg border border-gray-300 bg-white text-gray-900 placeholder-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none" />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={bulkVisible} onChange={e => setBulkVisible(e.target.checked)} className="rounded border-gray-300" />
                  ใช้งานทั้งหมด
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400">{bulkText.split('\n').filter(l => l.trim()).length} รายการ</span>
                  <button onClick={handleBulkCreate} disabled={bulkSaving || !bulkText.trim() || !bulkCat}
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                    <Plus size={14} /> เพิ่มทั้งหมด
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">Bundle Group ทั้งหมด</h2>
            <span className="text-xs text-gray-400">{items.length} รายการ</span>
          </div>
          {loading ? <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
            : items.length === 0 ? <div className="p-8 text-center text-sm text-gray-400">ยังไม่มี Group</div>
            : (
              <>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-28">Code</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Category</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อ Group</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase w-28">สถานะ</th>
                      <th className="w-16"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {paged.map(item => (
                      <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.code}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{item.bundle_categories?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-900">{item.name}</td>
                        <td className="px-4 py-3 text-center">
                          <button onClick={() => toggle(item.id, item.is_active)}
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
                    ))}
                  </tbody>
                </table>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
                    <span className="text-xs text-gray-500">หน้า {page} / {totalPages} ({items.length} รายการ)</span>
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

      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <p className="font-semibold text-gray-800">แก้ไข Bundle Group</p>
              <button onClick={() => setEditItem(null)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X size={16} /></button>
            </div>
            <div className="px-5 py-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ <span className="text-red-500">*</span></label>
                <input value={editName} onChange={e => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Category <span className="text-red-500">*</span></label>
                <select value={editCat} onChange={e => setEditCat(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="">—</option>
                  {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">สถานะ</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                    <input type="radio" checked={editVisible} onChange={() => setEditVisible(true)} className="accent-indigo-600" /> ใช้งาน
                  </label>
                  <label className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                    <input type="radio" checked={!editVisible} onChange={() => setEditVisible(false)} className="accent-indigo-600" /> ปิด
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
              <button onClick={() => setEditItem(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handleEdit} disabled={editSaving || !editName.trim() || !editCat}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
                {editSaving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
