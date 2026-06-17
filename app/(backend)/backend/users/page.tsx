'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Users, X, Save, ShieldCheck, Search } from 'lucide-react'
import {
  ALL_FEATURES, FEATURE_LABELS, FEATURE_GROUPS, FEATURE_CHILDREN, FEATURE_PARENT,
  BACKEND_FEATURES, FRONTEND_FEATURES,
  type AnyFeature,
} from '@/lib/permissions'
import type { Tables } from '@/types/database'

type User = Tables<'users'>
type PermRow = { feature: string; granted: boolean | null }

function getDescendants(feature: AnyFeature): AnyFeature[] {
  const children = FEATURE_CHILDREN[feature]
  if (!children || children.length === 0) return []
  const result: AnyFeature[] = []
  for (const child of children) {
    result.push(child)
    result.push(...getDescendants(child))
  }
  return result
}

function getAncestors(feature: AnyFeature): AnyFeature[] {
  const result: AnyFeature[] = []
  let current: AnyFeature | undefined = feature
  while (current) {
    const parent: AnyFeature | undefined = FEATURE_PARENT[current]
    if (parent) { result.push(parent); current = parent }
    else break
  }
  return result
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [userPerms, setUserPerms] = useState<Record<AnyFeature, boolean>>({} as Record<AnyFeature, boolean>)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveOk, setSaveOk] = useState(false)
  const [expandedFeatures, setExpandedFeatures] = useState<Set<AnyFeature>>(
    new Set(['backend_reports' as AnyFeature])
  )

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data } = await supabase
      .from('users')
      .select('*')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true })
    setUsers(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = users.filter(u => {
    if (!search) return true
    const q = search.toLowerCase()
    return u.full_name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q)
  })

  const openUser = async (user: User) => {
    setSelectedUser(user)
    setSaveOk(false)
    const supabase = createClient()
    const { data } = await supabase
      .from('user_permissions')
      .select('feature, granted')
      .eq('user_id', user.id)

    const rows: PermRow[] = data ?? []
    setIsSuperAdmin(rows.some(r => r.feature === 'backend_super_admin' && r.granted === true))

    const map = {} as Record<AnyFeature, boolean>
    for (const f of ALL_FEATURES) map[f] = false
    for (const row of rows) {
      if (ALL_FEATURES.includes(row.feature as AnyFeature)) {
        map[row.feature as AnyFeature] = row.granted === true
      }
    }
    setUserPerms(map)
  }

  const toggleSuperAdmin = () => {
    const next = !isSuperAdmin
    if (next) {
      const map = {} as Record<AnyFeature, boolean>
      for (const f of ALL_FEATURES) map[f] = true
      setUserPerms(map)
      setIsSuperAdmin(true)
    } else {
      setUserPerms(prev => ({ ...prev, backend_super_admin: false }))
      setIsSuperAdmin(false)
    }
  }

  const togglePerm = (feature: AnyFeature) => {
    if (feature === 'backend_super_admin') { toggleSuperAdmin(); return }
    if (isSuperAdmin) return
    const next = !userPerms[feature]
    const updates: Partial<Record<AnyFeature, boolean>> = { [feature]: next }
    for (const desc of getDescendants(feature)) updates[desc] = next
    if (next) {
      // Bottom-up: checking -> auto-check all ancestors
      for (const anc of getAncestors(feature)) updates[anc] = true
    } else {
      // Bottom-up: unchecking -> auto-uncheck ancestors when no sibling remains checked
      const merged = { ...userPerms, ...updates } as Record<AnyFeature, boolean>
      for (const anc of getAncestors(feature)) {
        const children = FEATURE_CHILDREN[anc] ?? []
        const anyChildChecked = children.some(c => merged[c as AnyFeature])
        if (!anyChildChecked) {
          updates[anc] = false
          merged[anc] = false
        } else {
          break
        }
      }
    }
    setUserPerms(prev => ({ ...prev, ...updates }))
  }

  const savePerms = async () => {
    if (!selectedUser) return
    setSaving(true)
    const supabase = createClient()
    const upserts = ALL_FEATURES.map(f => ({
      user_id: selectedUser.id,
      feature: f,
      granted: userPerms[f],
    }))
    await supabase.from('user_permissions').upsert(upserts, { onConflict: 'user_id,feature' })
    setSaving(false)
    setSaveOk(true)
    setTimeout(() => setSaveOk(false), 2000)
  }

  const setAllPerms = (granted: boolean) => {
    const map = {} as Record<AnyFeature, boolean>
    for (const f of ALL_FEATURES) map[f] = granted
    map['backend_super_admin'] = false
    setUserPerms(map)
    setIsSuperAdmin(false)
  }

  const setSectionPerms = (section: 'backend' | 'frontend', granted: boolean) => {
    const features = (section === 'backend'
      ? Object.values(BACKEND_FEATURES) as AnyFeature[]
      : Object.values(FRONTEND_FEATURES) as AnyFeature[]
    ).filter(f => f !== 'backend_super_admin')
    setUserPerms(prev => {
      const next = { ...prev }
      for (const f of features) next[f] = granted
      return next
    })
    setIsSuperAdmin(false)
  }

  const toggleExpanded = (feature: AnyFeature) => {
    setExpandedFeatures(prev => {
      const next = new Set(prev)
      if (next.has(feature)) next.delete(feature)
      else next.add(feature)
      return next
    })
  }

  const renderFeature = (feature: AnyFeature, depth = 0): React.ReactNode => {
    const isSuperAdminFeature = feature === 'backend_super_admin'
    const checked = isSuperAdmin ? true : (userPerms[feature] ?? false)
    const isDisabled = isSuperAdmin && !isSuperAdminFeature
    const subs = FEATURE_CHILDREN[feature]
    const hasChildren = subs && subs.length > 0
    const isExpanded = expandedFeatures.has(feature)

    return (
      <div key={feature} style={{ marginLeft: depth * 14 }}>
        <div className={`flex items-center gap-1 rounded-lg px-3 py-1.5 border transition-colors ${
          checked ? 'bg-indigo-50 border-indigo-200' : 'bg-gray-50 border-gray-100 hover:bg-gray-100'
        }`}>
          <input
            type="checkbox"
            checked={checked}
            onChange={() => togglePerm(feature)}
            disabled={isDisabled}
            className="w-3.5 h-3.5 rounded text-indigo-600 border-gray-300 focus:ring-indigo-500 flex-shrink-0 cursor-pointer"
          />
          <span
            onClick={() => !isDisabled && togglePerm(feature)}
            className={`flex-1 text-xs leading-tight select-none ${isDisabled ? 'text-gray-400 cursor-not-allowed' : 'cursor-pointer'} ${checked ? 'font-semibold text-indigo-700' : 'text-gray-600'}`}
          >
            {FEATURE_LABELS[feature]}
          </span>
          {hasChildren && (
            <button
              onClick={() => toggleExpanded(feature)}
              className={`flex-shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold transition-colors ${
                isExpanded ? 'bg-indigo-200 text-indigo-700 hover:bg-indigo-300' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'
              }`}
            >
              {isExpanded ? '▲ ซ่อน' : '▼ แสดง'}
            </button>
          )}
        </div>
        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {subs!.map(sub => renderFeature(sub, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const renderGroup = (group: typeof FEATURE_GROUPS[number]) => (
    <div key={group.label}>
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1">{group.label}</p>
      <div className="space-y-1">
        {group.features.map(f => renderFeature(f, 0))}
      </div>
    </div>
  )

  const backendGroups = FEATURE_GROUPS.filter(g => g.section === 'backend')
  const frontendGroups = FEATURE_GROUPS.filter(g => g.section === 'frontend')

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-indigo-100 rounded-lg">
          <Users size={16} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900">จัดการสิทธิ์เข้าถึง</h1>
          <p className="text-xs text-gray-400">คลิก User เพื่อกำหนดสิทธิ์</p>
        </div>
      </div>

      <div className="flex gap-4">
        <div className="w-52 flex-shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-3 py-2 border-b bg-gray-50">
              <div className="relative">
                <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหา..."
                  className="w-full pl-6 pr-2 py-1 text-xs rounded-lg border border-gray-200 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>
            </div>
            {loading ? (
              <div className="py-8 text-center text-xs text-gray-400">กำลังโหลด...</div>
            ) : filtered.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">ไม่พบ User</div>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[calc(100vh-200px)] overflow-y-auto">
                {filtered.map(u => (
                  <button
                    key={u.id}
                    onClick={() => openUser(u)}
                    className={`w-full text-left px-3 py-2 hover:bg-indigo-50 transition-colors ${
                      selectedUser?.id === u.id ? 'bg-indigo-50 border-l-2 border-indigo-500' : ''
                    }`}
                  >
                    <p className="text-xs font-semibold text-gray-900 truncate">{u.full_name}</p>
                    <p className="text-[10px] text-gray-400 font-mono truncate">{u.username}</p>
                    <span className={`inline-block mt-0.5 text-[9px] px-1.5 py-0.5 rounded-full font-medium ${
                      u.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'
                    }`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          {!selectedUser ? (
            <div className="bg-white rounded-xl border border-gray-200 flex items-center justify-center py-16">
              <div className="text-center">
                <ShieldCheck size={32} className="mx-auto text-gray-200 mb-2" />
                <p className="text-xs text-gray-400">เลือก User เพื่อกำหนดสิทธิ์</p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b bg-gray-50">
                <div>
                  <p className="text-sm font-bold text-gray-900">{selectedUser.full_name}</p>
                  <p className="text-[10px] text-gray-400 font-mono">{selectedUser.username}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => setSectionPerms('backend', true)}
                    className="text-[10px] font-semibold text-slate-600 border border-slate-200 rounded px-2 py-1 hover:bg-slate-50 transition-colors"
                  >
                    เลือก Backend
                  </button>
                  <button
                    onClick={() => setSectionPerms('frontend', true)}
                    className="text-[10px] font-semibold text-indigo-600 border border-indigo-200 rounded px-2 py-1 hover:bg-indigo-50 transition-colors"
                  >
                    เลือก Frontend
                  </button>
                  <button
                    onClick={() => setAllPerms(false)}
                    className="text-[10px] font-semibold text-red-500 border border-red-200 rounded px-2 py-1 hover:bg-red-50 transition-colors"
                  >
                    ล้างทั้งหมด
                  </button>
                  <button onClick={() => setSelectedUser(null)} className="text-gray-400 hover:text-gray-600 ml-1">
                    <X size={14} />
                  </button>
                </div>
              </div>

              {isSuperAdmin && (
                <div className="mx-4 mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
                  <strong>Super Admin</strong> — ได้รับสิทธิ์ทั้งหมดรวมถึงข้ามสาขา ปิด Super Admin เพื่อกำหนดสิทธิ์เอง
                </div>
              )}

              <div className="p-4 max-h-[calc(100vh-200px)] overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 pb-1 border-b border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Backend</span>
                    </div>
                    {backendGroups.map(renderGroup)}
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 pb-1 border-b border-indigo-200">
                      <span className="text-[11px] font-bold text-indigo-400 uppercase tracking-widest">Frontend</span>
                    </div>
                    {frontendGroups.map(renderGroup)}
                  </div>
                </div>
              </div>

              <div className="px-4 pb-4">
                <button
                  onClick={savePerms}
                  disabled={saving}
                  className={`w-full flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors ${
                    saveOk
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40'
                  }`}
                >
                  <Save size={13} />
                  {saving ? 'กำลังบันทึก...' : saveOk ? 'บันทึกแล้ว ✓' : 'บันทึกสิทธิ์'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
