'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, X, Check, Search } from 'lucide-react'
import type { Tables } from '@/types/database'

type Staff = Tables<'clinic_staff'>
type Group = {
  id: string
  name: string
  mode: string | null
  consult_pct: number
  consult_unit: string | null
  df_pct: number
  df_unit: string | null
}

function fmtRate(val: number, unit: string | null) {
  return unit === 'baht' ? `฿${val}` : `${val}%`
}

export default function DoctorPage() {
  const [staff, setStaff] = useState<Staff[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Staff | null>(null)
  const [form, setForm] = useState({ name: '', code: '', doctor_group_id: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const [{ data: staffData }, { data: groupData }] = await Promise.all([
      supabase.from('clinic_staff').select('*').eq('role', 'doctor').order('sort_order').order('name'),
      supabase.from('doctor_groups').select('id, name, mode, consult_pct, consult_unit, df_pct, df_unit').eq('is_active', true).order('name'),
    ])
    setStaff(staffData ?? [])
    setGroups(groupData ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const openNew = () => {
    setEditing(null)
    setForm({ name: '', code: '', doctor_group_id: '' })
    setError('')
    setShowModal(true)
  }

  const openEdit = (s: Staff) => {
    setEditing(s)
    setForm({ name: s.name, code: s.code ?? '', doctor_group_id: s.doctor_group_id ?? '' })
    setError('')
    setShowModal(true)
  }

  const save = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อ'); return }
    setSaving(true)
    setError('')
    const supabase = createClient()
    const groupId = form.doctor_group_id || null

    if (editing) {
      const { error: err } = await supabase
        .from('clinic_staff')
        .update({ name: form.name.trim(), code: form.code.trim() || null, doctor_group_id: groupId })
        .eq('id', editing.id)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      const { error: err } = await supabase
        .from('clinic_staff')
        .insert({ name: form.name.trim(), code: form.code.trim() || null, doctor_group_id: groupId, role: 'doctor', sort_order: staff.length + 1, is_active: true })
      if (err) { setError(err.message); setSaving(false); return }
    }

    setSaving(false)
    setShowModal(false)
    await load()
  }

  const toggleActive = async (s: Staff) => {
    const supabase = createClient()
    await supabase.from('clinic_staff').update({ is_active: !s.is_active }).eq('id', s.id)
    setStaff(prev => prev.map(x => x.id === s.id ? { ...x, is_active: !x.is_active } : x))
  }

  const filtered = staff.filter(s => {
    const q = search.toLowerCase()
    return !q || s.name.toLowerCase().includes(q) || (s.code ?? '').toLowerCase().includes(q)
  })

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Doctor</h1>
          <p className="text-sm text-gray-500 mt-0.5">จัดการ Doctor สำหรับ POS ({staff.length} รายการ)</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> เพิ่มใหม่
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="ค้นหาชื่อ / รหัส..."
          className="w-full rounded-xl border border-gray-200 pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400">ไม่มีข้อมูล</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-center px-4 py-3 font-semibold text-gray-500 text-xs w-12">No.</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">ชื่อ</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">รหัส</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">กลุ่ม</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">สถานะ</th>
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((s, idx) => {
                const grp = groups.find(g => g.id === s.doctor_group_id)
                return (
                <tr key={s.id} className={`hover:bg-gray-50 transition-colors ${!s.is_active ? 'opacity-40' : ''}`}>
                  <td className="px-4 py-3 text-center text-gray-400 text-xs font-mono">{idx + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{s.name}</td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{s.code ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{grp ? grp.name : '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleActive(s)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        s.is_active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      {s.is_active ? <><Check size={10} /> Active</> : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(s)} className="text-gray-400 hover:text-indigo-600 transition-colors">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-bold text-gray-900">{editing ? 'แก้ไข Doctor' : 'เพิ่ม Doctor ใหม่'}</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อ *</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="ชื่อ Doctor"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">รหัส <span className="font-normal text-gray-400">(ไม่บังคับ)</span></label>
                <input
                  value={form.code}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="เช่น DR001"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">กลุ่ม Doctor <span className="font-normal text-gray-400">(ไม่บังคับ)</span></label>
                <select
                  value={form.doctor_group_id}
                  onChange={e => setForm(f => ({ ...f, doctor_group_id: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— ไม่ระบุ —</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.mode === 'by_category'
                      ? `${g.name} (ตามหมวด)`
                      : `${g.name} (Consult ${fmtRate(g.consult_pct, g.consult_unit)} / DF ${fmtRate(g.df_pct, g.df_unit)})`
                    }
                    </option>
                  ))}
                </select>
              </div>
              {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            </div>
            <div className="flex gap-2 px-5 pb-5">
              <button onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
