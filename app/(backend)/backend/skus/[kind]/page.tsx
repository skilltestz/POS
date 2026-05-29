'use client'

import { useEffect, useState, useCallback, use } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useRouter } from 'next/navigation'
import { Plus, Search, ChevronRight, CheckCircle, XCircle, Eye, EyeOff, Link2, X } from 'lucide-react'
import { isValidKind, KIND_TITLES, KIND_DB, KIND_LABEL, type SkuKind } from '@/lib/sku-helpers'
import type { Tables } from '@/types/database'

type ServiceTask = {
  id: string
  group_id: string | null
  name: string
  amount: number
  unit: string
  is_active: boolean
  service_task_groups?: { name: string } | null
}

type Cat = Tables<'sku_categories'>
type Grp = Tables<'sku_groups'>
type Typ = Tables<'sku_types'>
type Sku = Tables<'skus'> & {
  sku_categories: Pick<Cat, 'name' | 'unique_code'>
  sku_groups: Pick<Grp, 'name' | 'unique_code'>
  sku_types: Pick<Typ, 'name' | 'unique_code'>
}

function tokenSearch(q: string) {
  return q.trim().split(/\s+/).filter(Boolean).map(t => t.toLowerCase())
}

function matches(sku: Sku, tokens: string[]) {
  if (tokens.length === 0) return true
  const sid = sku.service_id.toLowerCase()
  const name = sku.name.toLowerCase()
  return tokens.every(t => sid.includes(t) || name.includes(t))
}

function isLive(sku: Sku) {
  if (!sku.is_active || !sku.is_visible) return false
  const now = new Date()
  if (sku.visible_from && new Date(sku.visible_from) > now) return false
  if (sku.visible_until && new Date(sku.visible_until) < now) return false
  return true
}

function TaskLinkPopup({ sku, onClose }: { sku: Sku; onClose: () => void }) {
  const [tasks, setTasks] = useState<ServiceTask[]>([])
  const [linked, setLinked] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const init = async () => {
      const supabase = createClient()
      const [{ data: taskData }, { data: linkData }] = await Promise.all([
        supabase.from('service_tasks').select('*, service_task_groups(name)').eq('is_active', true).eq('calc_by_qty_therapist', true).order('name'),
        supabase.from('sku_service_tasks').select('task_id').eq('sku_id', sku.id),
      ])
      setTasks(taskData ?? [])
      setLinked(new Set((linkData ?? []).map(r => r.task_id)))
      setLoading(false)
    }
    init()
  }, [sku.id])

  const toggle = async (taskId: string) => {
    const supabase = createClient()
    if (linked.has(taskId)) {
      await supabase.from('sku_service_tasks').delete().eq('sku_id', sku.id).eq('task_id', taskId)
      setLinked(prev => { const s = new Set(prev); s.delete(taskId); return s })
    } else {
      await supabase.from('sku_service_tasks').insert({ sku_id: sku.id, task_id: taskId })
      setLinked(prev => new Set([...prev, taskId]))
    }
  }

  const filtered = tasks.filter(t => {
    const q = search.toLowerCase()
    return t.name.toLowerCase().includes(q) || (t.service_task_groups?.name ?? '').toLowerCase().includes(q)
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <p className="font-semibold text-gray-800">Tasks ของ {sku.display_name ?? sku.name}</p>
            <p className="text-xs text-gray-400 mt-0.5">{sku.service_id}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"><X size={16} /></button>
        </div>
        <div className="px-5 py-3 border-b border-gray-100">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ค้นหา Task..."
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">ไม่พบ Task</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase w-24">Code</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Group</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อ Task</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">จำนวน</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase w-16">หน่วย</th>
                  <th className="w-14"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(t => {
                  const isLinked = linked.has(t.id)
                  return (
                    <tr key={t.id} className={`hover:bg-gray-50 transition-colors ${isLinked ? 'bg-indigo-50/40' : ''}`}>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-gray-400">{t.id.slice(0, 8).toUpperCase()}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">{t.service_task_groups?.name ?? '—'}</td>
                      <td className="px-4 py-2.5 text-gray-800">{t.name}</td>
                      <td className="px-4 py-2.5 text-right text-gray-700">{t.amount.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-gray-500">{t.unit === 'percent' ? '%' : 'บาท'}</td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          onClick={() => toggle(t.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold transition-colors ${
                            isLinked
                              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                              : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                          }`}
                        >
                          {isLinked ? '✓' : '+'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-400">
          เชื่อมแล้ว {linked.size} Task
        </div>
      </div>
    </div>
  )
}

export default function SkuManagementPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind: rawKind } = use(params)
  const router = useRouter()

  if (!isValidKind(rawKind)) { router.push('/backend'); return null }
  const kind = rawKind as SkuKind
  const dbKind = KIND_DB[kind]
  const titles = KIND_TITLES[kind]

  const [skus, setSkus] = useState<Sku[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [types, setTypes] = useState<Typ[]>([])
  const [filteredGroups, setFilteredGroups] = useState<Grp[]>([])
  const [filteredTypes, setFilteredTypes] = useState<Typ[]>([])
  const [catFilter, setCatFilter] = useState('')
  const [groupFilter, setGroupFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [taskSku, setTaskSku] = useState<Sku | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const supabase = createClient()
    const [{ data: skuData }, { data: catData }, { data: grpData }, { data: typData }] = await Promise.all([
      supabase
        .from('skus')
        .select('*, sku_categories(name, unique_code), sku_groups(name, unique_code), sku_types(name, unique_code)')
        .eq('sku_kind', dbKind)
        .order('service_id'),
      supabase.from('sku_categories').select('*').eq('kind', dbKind).order('unique_code'),
      supabase.from('sku_groups').select('*').eq('kind', dbKind).order('unique_code'),
      supabase.from('sku_types').select('*').eq('kind', dbKind).order('unique_code'),
    ])
    setSkus((skuData as Sku[]) ?? [])
    setCats(catData ?? [])
    setGroups(grpData ?? [])
    setTypes(typData ?? [])
    setFilteredGroups(grpData ?? [])
    setFilteredTypes(typData ?? [])
    setLoading(false)
  }, [dbKind])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (catFilter) {
      const fg = groups.filter(g => g.category_id === catFilter)
      setFilteredGroups(fg)
      setGroupFilter('')
      setTypeFilter('')
      setFilteredTypes(types.filter(t => fg.some(g => g.id === t.group_id)))
    } else {
      setFilteredGroups(groups)
      setFilteredTypes(types)
    }
  }, [catFilter, groups, types])

  useEffect(() => {
    if (groupFilter) {
      setFilteredTypes(types.filter(t => t.group_id === groupFilter))
      setTypeFilter('')
    } else if (catFilter) {
      const gids = groups.filter(g => g.category_id === catFilter).map(g => g.id)
      setFilteredTypes(types.filter(t => gids.includes(t.group_id)))
    } else {
      setFilteredTypes(types)
    }
  }, [groupFilter, catFilter, groups, types])

  const tokens = tokenSearch(search)
  const displayed = skus.filter(s => {
    if (catFilter && s.category_id !== catFilter) return false
    if (groupFilter && s.group_id !== groupFilter) return false
    if (typeFilter && s.type_id !== typeFilter) return false
    return matches(s, tokens)
  })

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="border-b bg-white px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{titles.management}</h1>
          <p className="text-xs text-gray-400 mt-0.5">{KIND_LABEL[kind]} ทั้งหมดในระบบ</p>
        </div>
        <button
          onClick={() => router.push(`/backend/skus/${kind}/new`)}
          className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
        >
          <Plus size={15} />
          สร้าง{KIND_LABEL[kind]}ใหม่
        </button>
      </div>

      {/* Filters */}
      <div className="border-b bg-gray-50 px-6 py-3 flex flex-wrap gap-3 items-center">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="รหัส / ชื่อ..."
            className="pl-8 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-slate-500 w-56"
          />
        </div>
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-slate-500">
          <option value="">Category: ALL</option>
          {cats.map(c => <option key={c.id} value={c.id}>{c.unique_code} · {c.name}</option>)}
        </select>
        <ChevronRight size={14} className="text-gray-300" />
        <select value={groupFilter} onChange={e => setGroupFilter(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-slate-500">
          <option value="">Group: ALL</option>
          {filteredGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <ChevronRight size={14} className="text-gray-300" />
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-slate-500">
          <option value="">Type: ALL</option>
          {filteredTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {(catFilter || groupFilter || typeFilter || search) && (
          <button onClick={() => { setCatFilter(''); setGroupFilter(''); setTypeFilter(''); setSearch('') }}
            className="text-xs text-red-500 underline underline-offset-2">ล้าง</button>
        )}
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : displayed.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-400">ไม่พบรายการ</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b sticky top-0">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-8">ID</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-28">รหัส</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ชื่อ</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-24">Category</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-24">Group</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-24">Type</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-32">ราคา</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-16">POS</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-20">สถานะ</th>
                <th className="w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {displayed.map(s => (
                <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-mono text-[10px] text-gray-400">{s.internal_id}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600">{s.service_id}</td>
                  <td className="px-4 py-3">
                    <div className="text-gray-900 font-medium leading-snug">{s.name}</div>
                    {s.display_name !== s.name && (
                      <div className="text-xs text-gray-400 mt-0.5">{s.display_name}</div>
                    )}
                    {s.unit && <div className="text-xs text-gray-400">/ {s.unit}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">{s.sku_categories?.unique_code}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{s.sku_groups?.unique_code}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{s.sku_types?.unique_code}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="text-gray-900 font-medium">{Number(s.price).toLocaleString('th-TH')}</div>
                    {s.price_type === 'open' && s.price_max && (
                      <div className="text-xs text-amber-600">– {Number(s.price_max).toLocaleString('th-TH')}</div>
                    )}
                    <div className="text-[10px] text-gray-400">{s.price_type === 'open' ? 'Open' : 'Fix'}</div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {isLive(s)
                      ? <span className="inline-flex items-center gap-0.5 rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] text-green-700"><Eye size={9} />แสดง</span>
                      : <span className="inline-flex items-center gap-0.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500"><EyeOff size={9} />ซ่อน</span>
                    }
                  </td>
                  <td className="px-4 py-3 text-center">
                    {s.is_active
                      ? <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700"><CheckCircle size={9} />ใช้งาน</span>
                      : <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] text-red-600"><XCircle size={9} />ปิด</span>
                    }
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {kind === 'service' && (
                        <button
                          onClick={() => setTaskSku(s)}
                          title="เชื่อม Task"
                          className="p-1 rounded text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                        >
                          <Link2 size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => router.push(`/backend/skus/${kind}/${s.id}/edit`)}
                        className="text-xs text-indigo-600 hover:underline"
                      >
                        แก้ไข
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <div className="border-t bg-gray-50 px-6 py-2 text-xs text-gray-400">
          พบ {displayed.length} / {skus.length} รายการ
        </div>
      )}

      {taskSku && <TaskLinkPopup sku={taskSku} onClose={() => setTaskSku(null)} />}
    </div>
  )
}
