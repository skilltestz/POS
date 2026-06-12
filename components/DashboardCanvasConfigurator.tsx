'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { X, Plus, ArrowUp, ArrowDown, GripVertical, Trash2 } from 'lucide-react'
import { useAlert } from '@/lib/alert-context'

interface Role { id: string; name: string }
interface Dashboard { id: string; name: string; dashboard_key: string }
interface CanvasItem { dashboardId: string; name: string; key: string }

interface Props {
  userId: string
  username: string
  onClose: () => void
  onSaved?: () => void
}

export default function DashboardCanvasConfigurator({ userId, username, onClose, onSaved }: Props) {
  const [roles, setRoles] = useState<Role[]>([])
  const [allDashboards, setAllDashboards] = useState<Dashboard[]>([])
  const [roleDashboardMap, setRoleDashboardMap] = useState<Map<string, Set<string>>>(new Map())
  const [roleId, setRoleId] = useState<string>('')
  const [allowedDashboardIds, setAllowedDashboardIds] = useState<Set<string>>(new Set())
  const [canvas, setCanvas] = useState<CanvasItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { handleDbError } = useAlert()

  useEffect(() => {
    const sb = createClient()
    setLoading(true)
    Promise.all([
      sb.from('roles').select('id, name').order('name'),
      sb.from('dashboards').select('id, name, dashboard_key').eq('is_active', true).order('name'),
      sb.from('role_dashboards').select('role_id, dashboard_id'),
      sb.from('users').select('role_id').eq('id', userId).single(),
      sb.from('user_dashboard_overrides').select('dashboard_id').eq('user_id', userId),
      sb.from('user_dashboard_layouts').select('dashboard_id, sort_order, dashboards(name, dashboard_key)').eq('user_id', userId).order('sort_order'),
    ]).then(([{ data: rData }, { data: dData }, { data: rdData }, { data: uData }, { data: ovData }, { data: layoutData }]) => {
      setRoles((rData ?? []) as Role[])
      setAllDashboards((dData ?? []) as Dashboard[])

      const rdMap = new Map<string, Set<string>>()
      ;(rdData ?? []).forEach((rd: { role_id: string; dashboard_id: string }) => {
        if (!rdMap.has(rd.role_id)) rdMap.set(rd.role_id, new Set())
        rdMap.get(rd.role_id)!.add(rd.dashboard_id)
      })
      setRoleDashboardMap(rdMap)

      const currentRoleId = (uData as { role_id: string | null } | null)?.role_id ?? ''
      setRoleId(currentRoleId)

      const overrideIds = new Set((ovData ?? []).map((r: { dashboard_id: string }) => r.dashboard_id))
      setAllowedDashboardIds(overrideIds)

      const layouts = (layoutData ?? []) as { dashboard_id: string; sort_order: number; dashboards: { name: string; dashboard_key: string } | { name: string; dashboard_key: string }[] | null }[]
      const canvasItems: CanvasItem[] = layouts.map(l => {
        const d = Array.isArray(l.dashboards) ? l.dashboards[0] : l.dashboards
        return { dashboardId: l.dashboard_id, name: d?.name ?? '', key: d?.dashboard_key ?? '' }
      }).filter(c => c.key)
      setCanvas(canvasItems)
      setLoading(false)
    })
  }, [userId])

  const rolePool = roleId ? (roleDashboardMap.get(roleId) ?? new Set<string>()) : new Set<string>()
  const poolDashboards = allDashboards.filter(d => rolePool.has(d.id))
  const checkedDashboards = poolDashboards.filter(d => allowedDashboardIds.has(d.id))
  const canvasIds = new Set(canvas.map(c => c.dashboardId))
  const availableToAdd = checkedDashboards.filter(d => !canvasIds.has(d.id))

  const toggleAllow = (id: string) => {
    const next = new Set(allowedDashboardIds)
    if (next.has(id)) {
      next.delete(id)
      setCanvas(c => c.filter(x => x.dashboardId !== id))
    } else {
      next.add(id)
    }
    setAllowedDashboardIds(next)
  }

  const onRoleChange = (newRoleId: string) => {
    setRoleId(newRoleId)
    const newPool = newRoleId ? (roleDashboardMap.get(newRoleId) ?? new Set<string>()) : new Set<string>()
    setAllowedDashboardIds(prev => new Set(Array.from(prev).filter(id => newPool.has(id))))
    setCanvas(c => c.filter(x => newPool.has(x.dashboardId)))
  }

  const addToCanvas = (d: Dashboard) => {
    setCanvas(c => [...c, { dashboardId: d.id, name: d.name, key: d.dashboard_key }])
  }
  const removeFromCanvas = (dashboardId: string) => {
    setCanvas(c => c.filter(x => x.dashboardId !== dashboardId))
  }
  const moveUp = (idx: number) => {
    if (idx === 0) return
    setCanvas(c => {
      const next = [...c]
      ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
      return next
    })
  }
  const moveDown = (idx: number) => {
    setCanvas(c => {
      if (idx >= c.length - 1) return c
      const next = [...c]
      ;[next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]
      return next
    })
  }

  const save = async () => {
    setSaving(true); setError('')

    // Writes target another user's rows — must go through the admin API (service role),
    // direct browser writes are blocked by RLS on user_dashboard_overrides/layouts.
    const res = await fetch('/api/admin/dashboard-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        roleId: roleId || null,
        allowedDashboardIds: Array.from(allowedDashboardIds),
        canvas: canvas.map((c, i) => ({ dashboardId: c.dashboardId, sortOrder: i })),
      }),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) {
      handleDbError({ message: data.error ?? 'Unknown error' }, 'บันทึกตั้งค่า Dashboard')
      setError(data.error ?? 'บันทึกไม่สำเร็จ')
      return
    }

    onSaved?.()
    onClose()
  }

  const selectAllPool = () => {
    setAllowedDashboardIds(new Set(poolDashboards.map(d => d.id)))
  }
  const deselectAllPool = () => {
    setAllowedDashboardIds(new Set())
    setCanvas([])
  }
  const addAllToCanvas = () => {
    setCanvas(c => [...c, ...availableToAdd.map(d => ({ dashboardId: d.id, name: d.name, key: d.dashboard_key }))])
  }
  const clearCanvas = () => setCanvas([])

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900">ตั้งค่า Dashboard — {username}</h2>
            <p className="text-xs text-gray-500 mt-0.5">Role → Dashboard ที่อนุญาต → จัดวาง Canvas</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">กำลังโหลด...</div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-gray-700 uppercase">Phase A — Role + Dashboard</label>
                {roleId && poolDashboards.length > 0 && (
                  <div className="flex gap-1.5">
                    <button onClick={selectAllPool}
                      className="rounded-md border border-indigo-200 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors">
                      เลือกทั้งหมด
                    </button>
                    <button onClick={deselectAllPool}
                      className="rounded-md border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-gray-500 hover:bg-gray-50 transition-colors">
                      เอาออกทั้งหมด
                    </button>
                  </div>
                )}
              </div>
              <select value={roleId} onChange={e => onRoleChange(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 mb-3 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">— เลือก Role —</option>
                {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>

              {!roleId ? (
                <p className="text-xs text-gray-400 italic px-2 py-3">เลือก Role ก่อนเพื่อดู Dashboard ที่อนุญาต</p>
              ) : poolDashboards.length === 0 ? (
                <p className="text-xs text-gray-400 italic px-2 py-3">Role นี้ไม่มี Dashboard ที่อนุญาต</p>
              ) : (
                <div className="border border-gray-200 rounded-md divide-y divide-gray-100 max-h-48 overflow-y-auto">
                  {poolDashboards.map(d => (
                    <label key={d.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                      <input type="checkbox" checked={allowedDashboardIds.has(d.id)} onChange={() => toggleAllow(d.id)}
                        className="rounded text-indigo-600 focus:ring-indigo-500" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">{d.name}</p>
                        <p className="text-xs text-gray-400 font-mono">{d.dashboard_key}</p>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-700 uppercase block mb-2">Phase B — Canvas Layout (sort order)</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-gray-200 rounded-md bg-gray-50">
                  <div className="px-3 py-2 border-b text-xs font-semibold text-gray-600 uppercase flex items-center justify-between">
                    พร้อมเพิ่ม
                    {availableToAdd.length > 0 && (
                      <button onClick={addAllToCanvas}
                        className="rounded-md border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors normal-case">
                        เพิ่มทั้งหมด
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-gray-100 max-h-56 overflow-y-auto">
                    {availableToAdd.length === 0 ? (
                      <p className="text-xs text-gray-400 italic px-3 py-4 text-center">ไม่มี dashboard ให้เพิ่ม</p>
                    ) : availableToAdd.map(d => (
                      <button key={d.id} onClick={() => addToCanvas(d)}
                        className="w-full flex items-center justify-between px-3 py-2 hover:bg-white text-left">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{d.name}</p>
                          <p className="text-xs text-gray-400 font-mono">{d.dashboard_key}</p>
                        </div>
                        <Plus size={15} className="text-indigo-500 flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="border-2 border-dashed border-indigo-200 rounded-md bg-indigo-50/30">
                  <div className="px-3 py-2 border-b border-indigo-100 text-xs font-semibold text-indigo-700 uppercase flex items-center justify-between">
                    Canvas
                    <span className="flex items-center gap-1.5">
                      <span className="text-indigo-500">{canvas.length} ชิ้น</span>
                      {canvas.length > 0 && (
                        <button onClick={clearCanvas}
                          className="rounded-md border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-500 hover:bg-red-50 transition-colors normal-case">
                          ล้าง
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="divide-y divide-indigo-100 max-h-56 overflow-y-auto">
                    {canvas.length === 0 ? (
                      <p className="text-xs text-gray-400 italic px-3 py-4 text-center">ยังไม่มี dashboard ใน canvas</p>
                    ) : canvas.map((c, idx) => (
                      <div key={c.dashboardId} className="flex items-center gap-2 px-3 py-2 bg-white/60">
                        <GripVertical size={13} className="text-gray-300" />
                        <span className="w-5 h-5 flex items-center justify-center bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">{idx + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{c.name}</p>
                          <p className="text-[10px] text-gray-400 font-mono truncate">{c.key}</p>
                        </div>
                        <button onClick={() => moveUp(idx)} disabled={idx === 0}
                          className="text-gray-400 hover:text-indigo-600 disabled:opacity-20"><ArrowUp size={13} /></button>
                        <button onClick={() => moveDown(idx)} disabled={idx === canvas.length - 1}
                          className="text-gray-400 hover:text-indigo-600 disabled:opacity-20"><ArrowDown size={13} /></button>
                        <button onClick={() => removeFromCanvas(c.dashboardId)} className="text-gray-400 hover:text-red-500"><Trash2 size={13} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
        )}

        <div className="px-5 py-3 border-t flex gap-2 justify-end">
          <button onClick={onClose} disabled={saving}
            className="px-4 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">ยกเลิก</button>
          <button onClick={save} disabled={saving || loading}
            className="px-4 py-1.5 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50">
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>
    </div>
  )
}
