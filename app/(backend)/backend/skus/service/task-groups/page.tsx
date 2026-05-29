'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, Trash2, Check, X, ChevronUp, ChevronDown } from 'lucide-react'

type TaskGroup = {
  id: string
  name: string
  is_active: boolean
  created_at: string | null
}

type SortDir = 'asc' | 'desc'

export default function TaskGroupsPage() {
  const [groups, setGroups] = useState<TaskGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editActive, setEditActive] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [newActive, setNewActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data } = await supabase
      .from('service_task_groups')
      .select('*')
      .order('name')
    setGroups(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const sorted = [...groups].sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, 'th')
    return sortDir === 'asc' ? cmp : -cmp
  })

  const toggleSort = () => setSortDir(d => d === 'asc' ? 'desc' : 'asc')

  const startEdit = (g: TaskGroup) => {
    setEditingId(g.id)
    setEditName(g.name)
    setEditActive(g.is_active)
    setError('')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setError('')
  }

  const saveEdit = async (id: string) => {
    if (!editName.trim()) { setError('กรุณากรอกชื่อ'); return }
    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase
      .from('service_task_groups')
      .update({ name: editName.trim(), is_active: editActive })
      .eq('id', id)
    setSaving(false)
    if (err) { setError(err.message); return }
    setEditingId(null)
    await load()
  }

  const createGroup = async () => {
    if (!newName.trim()) { setError('กรุณากรอกชื่อ'); return }
    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase
      .from('service_task_groups')
      .insert({ name: newName.trim(), is_active: newActive })
    setSaving(false)
    if (err) { setError(err.message); return }
    setShowForm(false)
    setNewName('')
    setNewActive(true)
    setError('')
    await load()
  }

  const deleteGroup = async (id: string) => {
    const supabase = createClient()
    await supabase.from('service_task_groups').delete().eq('id', id)
    setDeleteId(null)
    await load()
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Task Group</h1>
          <p className="text-sm text-gray-500 mt-0.5">กลุ่มงานสำหรับจัดหมวดหมู่ Task</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setError('') }}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          <Plus size={15} />
          สร้าง Group
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
          <p className="text-sm font-semibold text-gray-700">สร้าง Task Group ใหม่</p>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ Group <span className="text-red-500">*</span></label>
              <input
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="เช่น Filler, Botox, Skincare"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                onKeyDown={e => e.key === 'Enter' && createGroup()}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-2">สถานะ</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={newActive} onChange={() => setNewActive(true)} className="accent-indigo-600" />
                  <span className="text-sm text-gray-700">ใช้งาน</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={!newActive} onChange={() => setNewActive(false)} className="accent-indigo-600" />
                  <span className="text-sm text-gray-700">ไม่ใช้งาน</span>
                </label>
              </div>
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setShowForm(false); setNewName(''); setNewActive(true); setError('') }}
                className="px-4 py-2 text-sm rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
              >
                ยกเลิก
              </button>
              <button
                onClick={createGroup}
                disabled={saving}
                className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide w-48">Group ID</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide">
                  <button onClick={toggleSort} className="flex items-center gap-1 hover:text-gray-900 transition-colors">
                    Group Name
                    {sortDir === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </th>
                <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide w-32">สถานะ</th>
                <th className="px-4 py-3 w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {sorted.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-400">ยังไม่มี Task Group</td></tr>
              )}
              {sorted.map(g => (
                <tr key={g.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">{g.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-3">
                    {editingId === g.id ? (
                      <input
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        className="w-full rounded-lg border border-indigo-400 px-2 py-1 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        onKeyDown={e => { if (e.key === 'Enter') saveEdit(g.id); if (e.key === 'Escape') cancelEdit() }}
                        autoFocus
                      />
                    ) : (
                      <span className="font-medium text-gray-800">{g.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {editingId === g.id ? (
                      <div className="flex gap-3">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="radio" checked={editActive} onChange={() => setEditActive(true)} className="accent-indigo-600" />
                          <span className="text-xs text-gray-700">ใช้งาน</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="radio" checked={!editActive} onChange={() => setEditActive(false)} className="accent-indigo-600" />
                          <span className="text-xs text-gray-700">ไม่ใช้งาน</span>
                        </label>
                      </div>
                    ) : (
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${g.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {g.is_active ? 'ใช้งาน' : 'ไม่ใช้งาน'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 justify-end">
                      {editingId === g.id ? (
                        <>
                          <button onClick={() => saveEdit(g.id)} disabled={saving} className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors">
                            <Check size={14} />
                          </button>
                          <button onClick={cancelEdit} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors">
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => startEdit(g)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                            <Pencil size={14} />
                          </button>
                          <button onClick={() => setDeleteId(g.id)} className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && editingId && (
          <div className="px-4 py-2 bg-red-50 border-t border-red-100">
            <p className="text-xs text-red-500">{error}</p>
          </div>
        )}
      </div>

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl p-6 shadow-xl w-80 space-y-4">
            <p className="font-semibold text-gray-800">ยืนยันการลบ</p>
            <p className="text-sm text-gray-500">ต้องการลบ Task Group นี้? Task ที่เชื่อมอยู่อาจได้รับผลกระทบ</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">ยกเลิก</button>
              <button onClick={() => deleteGroup(deleteId)} className="px-4 py-2 text-sm rounded-xl bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">ลบ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
