'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, X, Check } from 'lucide-react'
import type { Tables } from '@/types/database'

type CompType = Tables<'complimentary_types'>

export default function ComplimentaryTypesPage() {
  const [types, setTypes] = useState<CompType[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<CompType | null>(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data, error: err } = await supabase
      .from('complimentary_types')
      .select('*')
      .order('sort_order')
      .order('name')
    if (err) console.error(err)
    setTypes(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const openNew = () => {
    setEditing(null)
    setName('')
    setError('')
    setShowModal(true)
  }

  const openEdit = (t: CompType) => {
    setEditing(t)
    setName(t.name)
    setError('')
    setShowModal(true)
  }

  const save = async () => {
    if (!name.trim()) { setError('กรุณากรอกชื่อ'); return }
    setSaving(true)
    setError('')
    const supabase = createClient()

    if (editing) {
      const { error: err } = await supabase
        .from('complimentary_types')
        .update({ name: name.trim() })
        .eq('id', editing.id)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      const { error: err } = await supabase
        .from('complimentary_types')
        .insert({ name: name.trim(), sort_order: types.length + 1, is_active: true })
      if (err) { setError(err.message); setSaving(false); return }
    }

    setSaving(false)
    setShowModal(false)
    await load()
  }

  const toggleActive = async (t: CompType) => {
    const supabase = createClient()
    await supabase.from('complimentary_types').update({ is_active: !t.is_active }).eq('id', t.id)
    setTypes(prev => prev.map(x => x.id === t.id ? { ...x, is_active: !x.is_active } : x))
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Complimentary Types</h1>
          <p className="text-sm text-gray-500 mt-0.5">ประเภท Complimentary สำหรับ POS</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
        >
          <Plus size={15} /> เพิ่มใหม่
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : types.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400">ยังไม่มีประเภท Complimentary</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-center px-4 py-3 font-semibold text-gray-500 text-xs w-12">No.</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">ชื่อ</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">หมวด</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">สถานะ</th>
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {types.map((t, idx) => (
                <tr key={t.id} className={`hover:bg-gray-50 transition-colors ${!t.is_active ? 'opacity-40' : ''}`}>
                  <td className="px-4 py-3 text-center text-gray-400 text-xs font-mono">{idx + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{t.name}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
                      Complimentary
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleActive(t)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        t.is_active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      {t.is_active ? <><Check size={10} /> Active</> : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(t)} className="text-gray-400 hover:text-purple-600 transition-colors">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="mt-3 text-xs text-gray-400">ตัวอย่าง: Marketing, Special, NO DF, VIP</p>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-bold text-gray-900">{editing ? 'แก้ไข' : 'เพิ่มใหม่'}</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อ *</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && save()}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="เช่น Marketing, VIP"
                  autoFocus
                />
              </div>
              {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            </div>
            <div className="flex gap-2 px-5 pb-5">
              <button onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-40"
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
