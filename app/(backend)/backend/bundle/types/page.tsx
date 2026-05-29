'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, CheckCircle, XCircle } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

type BundleGroup = { id: string; name: string; code: string }
type BundleType = { id: string; name: string; code: string; is_active: boolean; group_id: string | null; bundle_groups: { name: string } | null }

export default function BundleTypesPage() {
  const router = useRouter()
  const { handleDbError } = useAlert()
  const [items, setItems] = useState<BundleType[]>([])
  const [groups, setGroups] = useState<BundleGroup[]>([])
  const [newName, setNewName] = useState('')
  const [newGrp, setNewGrp] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const sb = createClient()
    const [{ data: grpData }, { data: typeData, error }] = await Promise.all([
      (sb as any).from('bundle_groups').select('id,name,code').eq('is_active', true).order('code'),
      (sb as any).from('bundle_types').select('*, bundle_groups(name)').order('code'),
    ])
    if (handleDbError(error, 'โหลด Bundle Type')) return
    setGroups(grpData ?? [])
    setItems(typeData ?? [])
    setLoading(false)
  }, [handleDbError])

  useEffect(() => { load() }, [load])

  const nextCode = (list: BundleType[]) => {
    const max = list.reduce((m, i) => Math.max(m, parseInt(i.code.replace(/\D/g, '') || '0')), 0)
    return `BT${String(max + 1).padStart(3, '0')}`
  }

  const handleCreate = async () => {
    if (!newName.trim() || !newGrp) return
    setSaving(true)
    const sb = createClient()
    const { error } = await (sb as any).from('bundle_types').insert({ name: newName.trim(), code: nextCode(items), group_id: newGrp, is_active: true })
    if (!handleDbError(error, 'สร้าง Bundle Type')) { setNewName(''); setNewGrp(''); await load() }
    setSaving(false)
  }

  const toggle = async (id: string, current: boolean) => {
    const sb = createClient()
    await (sb as any).from('bundle_types').update({ is_active: !current }).eq('id', id)
    await load()
  }

  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors"><ArrowLeft size={18} /></button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Bundle Type</h1>
          <p className="text-xs text-gray-400 mt-0.5">ประเภทย่อยของ Bundle Group</p>
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-6 space-y-5">
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-700">เพิ่ม Type ใหม่</h2>
          <div className="grid grid-cols-2 gap-2">
            <select value={newGrp} onChange={e => setNewGrp(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <option value="">เลือก Group...</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.code} — {g.name}</option>)}
            </select>
            <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleCreate()}
              placeholder="ชื่อ Type..." className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div className="flex justify-end">
            <button onClick={handleCreate} disabled={saving || !newName.trim() || !newGrp}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
              <Plus size={14} /> เพิ่ม
            </button>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {loading ? <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
            : items.length === 0 ? <div className="p-8 text-center text-sm text-gray-400">ยังไม่มี Type</div>
            : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-28">Code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Group</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อ Type</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase w-28">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {items.map(item => (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.code}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{item.bundle_groups?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-900">{item.name}</td>
                      <td className="px-4 py-3 text-center">
                        <button onClick={() => toggle(item.id, item.is_active)} className="inline-flex items-center gap-1 text-xs font-medium">
                          {item.is_active ? <CheckCircle size={15} className="text-green-500" /> : <XCircle size={15} className="text-gray-400" />}
                          <span className={item.is_active ? 'text-green-600' : 'text-gray-400'}>{item.is_active ? 'ใช้งาน' : 'ปิด'}</span>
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
