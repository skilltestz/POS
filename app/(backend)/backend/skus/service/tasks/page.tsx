'use client'

import { useEffect, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, Trash2, Check, X, ChevronUp, ChevronDown } from 'lucide-react'

type TaskGroup = { id: string; name: string; is_active: boolean }

type Task = {
  id: string
  group_id: string | null
  name: string
  amount: number
  unit: string
  calc_by_qty_doctor: boolean
  calc_by_qty_therapist: boolean
  is_active: boolean
  created_at: string | null
  service_task_groups?: { name: string } | null
}

type SortKey = 'name' | 'group' | 'amount'
type SortDir = 'asc' | 'desc'

const PAGE_SIZES = [10, 25, 50, 100]

const emptyForm = {
  group_id: '',
  name: '',
  amount: '',
  unit: 'baht' as 'baht' | 'percent',
  calc_by_qty_doctor: true,
  calc_by_qty_therapist: true,
  is_active: true,
}

export default function TaskManagementPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [groups, setGroups] = useState<TaskGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const [{ data: taskData }, { data: groupData }] = await Promise.all([
      supabase.from('service_tasks').select('*, service_task_groups(name)').order('name'),
      supabase.from('service_task_groups').select('id, name, is_active').eq('is_active', true).order('name'),
    ])
    setTasks(taskData ?? [])
    setGroups(groupData ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return tasks.filter(t =>
      t.name.toLowerCase().includes(q) ||
      (t.service_task_groups?.name ?? '').toLowerCase().includes(q)
    )
  }, [tasks, search])

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'th')
      else if (sortKey === 'group') cmp = (a.service_task_groups?.name ?? '').localeCompare(b.service_task_groups?.name ?? '', 'th')
      else if (sortKey === 'amount') cmp = a.amount - b.amount
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [filtered, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const paginated = sorted.slice((page - 1) * pageSize, page * pageSize)

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ChevronUp size={12} className="opacity-30" />
    return sortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
  }

  const openNew = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setShowModal(true)
  }

  const openEdit = (t: Task) => {
    setEditingId(t.id)
    setForm({
      group_id: t.group_id ?? '',
      name: t.name,
      amount: String(t.amount),
      unit: (t.unit === 'percent' ? 'percent' : 'baht') as 'baht' | 'percent',
      calc_by_qty_doctor: t.calc_by_qty_doctor,
      calc_by_qty_therapist: t.calc_by_qty_therapist,
      is_active: t.is_active,
    })
    setError('')
    setShowModal(true)
  }

  const save = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อ Task'); return }
    const amt = parseFloat(form.amount)
    if (isNaN(amt) || amt < 0) { setError('จำนวนต้องเป็นตัวเลขที่ไม่ติดลบ'); return }
    setSaving(true)
    setError('')
    const supabase = createClient()
    const payload = {
      group_id: form.group_id || null,
      name: form.name.trim(),
      amount: amt,
      unit: form.unit,
      calc_by_qty_doctor: form.calc_by_qty_doctor,
      calc_by_qty_therapist: form.calc_by_qty_therapist,
      is_active: form.is_active,
    }
    if (editingId) {
      const { error: err } = await supabase.from('service_tasks').update(payload).eq('id', editingId)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      const { error: err } = await supabase.from('service_tasks').insert(payload)
      if (err) { setError(err.message); setSaving(false); return }
    }
    setSaving(false)
    setShowModal(false)
    await load()
  }

  const deleteTask = async (id: string) => {
    const supabase = createClient()
    await supabase.from('service_tasks').delete().eq('id', id)
    setDeleteId(null)
    await load()
  }

  const f = (k: keyof typeof emptyForm, v: unknown) => setForm(prev => ({ ...prev, [k]: v }))

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Task Management</h1>
          <p className="text-sm text-gray-500 mt-0.5">จัดการ Task สำหรับบริการ</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          <Plus size={15} />
          เพิ่ม Task
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }}
          placeholder="ค้นหาชื่อ Task หรือ Group..."
          className="flex-1 min-w-48 rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <span>แสดง</span>
          <select
            value={pageSize}
            onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }}
            className="rounded-xl border border-gray-300 px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {PAGE_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <span>รายการ</span>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide w-28">Task Code</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide">
                    <button onClick={() => handleSort('group')} className="flex items-center gap-1 hover:text-gray-900">
                      Group <SortIcon k="group" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide">
                    <button onClick={() => handleSort('name')} className="flex items-center gap-1 hover:text-gray-900">
                      ชื่อ Task <SortIcon k="name" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-600 text-xs uppercase tracking-wide">
                    <button onClick={() => handleSort('amount')} className="flex items-center gap-1 justify-end hover:text-gray-900 ml-auto">
                      จำนวน <SortIcon k="amount" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide w-20">หน่วย</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide w-28">สถานะ</th>
                  <th className="px-4 py-3 w-20"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {paginated.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">ไม่พบข้อมูล</td></tr>
                )}
                {paginated.map(t => (
                  <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-gray-400">{t.id.slice(0, 8).toUpperCase()}</td>
                    <td className="px-4 py-3 text-gray-600">{t.service_task_groups?.name ?? <span className="text-gray-300">—</span>}</td>
                    <td className="px-4 py-3 font-medium text-gray-800">{t.name}</td>
                    <td className="px-4 py-3 text-right text-gray-700">{t.amount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-gray-600">{t.unit === 'percent' ? '%' : 'บาท'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${t.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {t.is_active ? 'ใช้งาน' : 'ไม่ใช้งาน'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 justify-end">
                        <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                          <Pencil size={14} />
                        </button>
                        <button onClick={() => setDeleteId(t.id)} className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between text-sm text-gray-600">
                <span>{sorted.length} รายการ</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition-colors">‹</button>
                  <span className="px-3">หน้า {page} / {totalPages}</span>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50 transition-colors">›</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg space-y-5 p-6 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-gray-800">{editingId ? 'แก้ไข Task' : 'เพิ่ม Task ใหม่'}</p>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={16} /></button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Group</label>
                <select
                  value={form.group_id}
                  onChange={e => f('group_id', e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— ไม่ระบุ Group —</option>
                  {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ชื่อ Task <span className="text-red-500">*</span></label>
                <input
                  value={form.name}
                  onChange={e => f('name', e.target.value)}
                  placeholder="เช่น Filler Belotero 1 cc"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">จำนวน <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={e => f('amount', e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-2">หน่วย</label>
                  <div className="flex gap-4 mt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" checked={form.unit === 'baht'} onChange={() => f('unit', 'baht')} className="accent-indigo-600" />
                      <span className="text-sm text-gray-700">บาท</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" checked={form.unit === 'percent'} onChange={() => f('unit', 'percent')} className="accent-indigo-600" />
                      <span className="text-sm text-gray-700">%</span>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">คำนวณตามจำนวนการใช้งาน (แพทย์)</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={form.calc_by_qty_doctor} onChange={() => f('calc_by_qty_doctor', true)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ใช่</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={!form.calc_by_qty_doctor} onChange={() => f('calc_by_qty_doctor', false)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ไม่</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">คำนวณตามจำนวนการใช้งาน (ผู้ช่วยแพทย์)</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={form.calc_by_qty_therapist} onChange={() => f('calc_by_qty_therapist', true)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ใช่</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={!form.calc_by_qty_therapist} onChange={() => f('calc_by_qty_therapist', false)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ไม่</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">สถานะ</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={form.is_active} onChange={() => f('is_active', true)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ใช้งาน</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={!form.is_active} onChange={() => f('is_active', false)} className="accent-indigo-600" />
                    <span className="text-sm text-gray-700">ไม่ใช้งาน</span>
                  </label>
                </div>
              </div>

              {error && <p className="text-xs text-red-500">{error}</p>}

              <div className="flex gap-2 justify-end pt-1">
                <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">ยกเลิก</button>
                <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                  <Check size={14} />
                  {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl p-6 shadow-xl w-80 space-y-4">
            <p className="font-semibold text-gray-800">ยืนยันการลบ</p>
            <p className="text-sm text-gray-500">ต้องการลบ Task นี้? การเชื่อมกับ SKU จะถูกลบด้วย</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">ยกเลิก</button>
              <button onClick={() => deleteTask(deleteId)} className="px-4 py-2 text-sm rounded-xl bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">ลบ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
