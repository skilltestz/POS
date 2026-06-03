'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Edit2, Trash2, X, Shield, Eye } from 'lucide-react'
import { DashboardRegistry, type DashboardContext } from '@/lib/dashboard-registry'
import { useAlert } from '@/lib/alert-context'

const MOCK_CTX: DashboardContext = {
  dateFrom: '2026-05-01', dateTo: '2026-05-31', branchId: '', loading: false,
  hnCount: 1234, opdCount: 56, totalRevenue: 250000, totalTx: 42,
  newMemberCount: 28,
  branchData: [
    { branch: 'Main Store', revenue: 150000, count: 25 },
    { branch: 'BKK', revenue: 70000, count: 12 },
    { branch: 'PHUKET', revenue: 30000, count: 5 },
  ],
  branchAllocData: [
    { branch: 'Main Store', revenue: 145000, count: 24 },
    { branch: 'BKK', revenue: 72000, count: 13 },
    { branch: 'PHUKET', revenue: 33000, count: 5 },
  ],
  branchCashData: [
    { branch: 'Main Store', revenue: 120000, count: 20 },
    { branch: 'BKK', revenue: 48000, count: 8 },
    { branch: 'PHUKET', revenue: 22000, count: 4 },
  ],
  sellerData: [
    { seller: 'admin1234', revenue: 200000, count: 35 },
    { seller: 'sales01', revenue: 50000, count: 7 },
  ],
  serviceCategoryData: [
    { category: 'Ulthera', revenue: 120000, count: 10 },
    { category: 'Treatment', revenue: 85000, count: 20 },
    { category: 'Filler', revenue: 60000, count: 8 },
    { category: 'Aesthetic', revenue: 40000, count: 12 },
    { category: 'Consult', revenue: 25000, count: 10 },
  ],
  productCategoryData: [
    { category: 'Cream', revenue: 25000, count: 8 },
    { category: 'Serum', revenue: 18000, count: 5 },
    { category: 'Supplement', revenue: 12000, count: 4 },
  ],
  paymentBreakdownData: [
    { channel: 'Cash',     amount: 175000, count: 28 },
    { channel: 'Transfer', amount: 45000,  count: 8  },
    { channel: 'Credit',   amount: 18000,  count: 4  },
    { channel: 'Wallet',   amount: 12000,  count: 2  },
  ],
  agencyData: [], revenueTrendData: [
    { date: '01/05', cash: 8500,  transfer: 2000, credit: 500,  wallet: 300  },
    { date: '05/05', cash: 12000, transfer: 3500, credit: 1200, wallet: 500  },
    { date: '10/05', cash: 9800,  transfer: 2800, credit: 800,  wallet: 400  },
    { date: '15/05', cash: 15000, transfer: 4200, credit: 1500, wallet: 800  },
    { date: '20/05', cash: 11200, transfer: 3100, credit: 900,  wallet: 600  },
    { date: '25/05', cash: 18500, transfer: 5200, credit: 2000, wallet: 1200 },
    { date: '31/05', cash: 14000, transfer: 3800, credit: 1200, wallet: 700  },
  ],
}

interface Role { id: string; name: string; description: string | null; created_at: string }
interface Dashboard { id: string; name: string; dashboard_key: string; description: string | null; is_active: boolean }
interface RoleDashboard { role_id: string; dashboard_id: string }

export default function UserRolePage() {
  const [roles, setRoles] = useState<Role[]>([])
  const [dashboards, setDashboards] = useState<Dashboard[]>([])
  const [roleDashboards, setRoleDashboards] = useState<RoleDashboard[]>([])
  const [loading, setLoading] = useState(true)
  const [modalRole, setModalRole] = useState<Role | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedDashboardIds, setSelectedDashboardIds] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [previewDashboard, setPreviewDashboard] = useState<Dashboard | null>(null)
  const { handleDbError } = useAlert()

  const loadData = async () => {
    const sb = createClient()
    setLoading(true)
    const [r1, r2, r3] = await Promise.all([
      sb.from('roles').select('*').order('name'),
      sb.from('dashboards').select('*').eq('is_active', true).order('name'),
      sb.from('role_dashboards').select('*'),
    ])
    if (handleDbError(r1.error, 'โหลด Roles')) { setLoading(false); return }
    if (handleDbError(r2.error, 'โหลด Dashboards')) { setLoading(false); return }
    if (handleDbError(r3.error, 'โหลด Role-Dashboards')) { setLoading(false); return }
    setRoles((r1.data ?? []) as Role[])
    setDashboards((r2.data ?? []) as Dashboard[])
    setRoleDashboards((r3.data ?? []) as RoleDashboard[])
    setLoading(false)
  }

  useEffect(() => { loadData() }, [])

  const openNew = () => {
    setModalRole(null); setName(''); setDescription('')
    setSelectedDashboardIds(new Set()); setError(''); setModalOpen(true)
  }
  const openEdit = (role: Role) => {
    setModalRole(role); setName(role.name); setDescription(role.description ?? '')
    const ids = new Set(roleDashboards.filter(rd => rd.role_id === role.id).map(rd => rd.dashboard_id))
    setSelectedDashboardIds(ids); setError(''); setModalOpen(true)
  }
  const toggleDashboard = (id: string) => {
    const next = new Set(selectedDashboardIds)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelectedDashboardIds(next)
  }

  const save = async () => {
    if (!name.trim()) { setError('กรุณาระบุชื่อ Role'); return }
    setSaving(true); setError('')
    const sb = createClient()

    let roleId = modalRole?.id
    if (modalRole) {
      const { error: e } = await sb.from('roles').update({ name: name.trim(), description: description.trim() || null }).eq('id', modalRole.id)
      if (handleDbError(e, 'แก้ไข Role')) { setSaving(false); return }
    } else {
      const { data, error: e } = await sb.from('roles').insert({ name: name.trim(), description: description.trim() || null }).select('id').single()
      if (handleDbError(e, 'สร้าง Role')) { setSaving(false); return }
      if (!data) { handleDbError('ไม่ได้รับข้อมูล Role', 'สร้าง Role'); setSaving(false); return }
      roleId = data.id
    }

    if (roleId) {
      const { error: delErr } = await sb.from('role_dashboards').delete().eq('role_id', roleId)
      if (handleDbError(delErr, 'ลบ Dashboard เดิม')) { setSaving(false); return }
      const rows = Array.from(selectedDashboardIds).map(did => ({ role_id: roleId, dashboard_id: did }))
      if (rows.length > 0) {
        const { error: insErr } = await sb.from('role_dashboards').insert(rows)
        if (handleDbError(insErr, 'บันทึก Dashboard')) { setSaving(false); return }
      }
    }

    setModalOpen(false); setSaving(false)
    await loadData()
  }

  const remove = async (role: Role) => {
    if (!confirm(`ลบ Role "${role.name}"?`)) return
    const sb = createClient()
    const { error } = await sb.from('roles').delete().eq('id', role.id)
    if (handleDbError(error, 'ลบ Role')) return
    await loadData()
  }

  const dashboardCountForRole = (roleId: string) =>
    roleDashboards.filter(rd => rd.role_id === roleId).length

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">จัดการ Role</h1>
          <p className="text-sm text-gray-500 mt-0.5">Role และ Dashboard ที่กำหนดให้แต่ละ Role</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-md text-sm font-medium">
          <Plus size={16} /> สร้าง Role
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400 text-sm">กำลังโหลด...</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500">ชื่อ</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500">คำอธิบาย</th>
                <th className="px-4 py-2.5 text-center text-xs font-medium text-gray-500">Dashboard</th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {roles.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-400">ยังไม่มี Role</td></tr>
              ) : roles.map(r => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                    <div className="flex items-center gap-2">
                      <Shield size={14} className="text-indigo-500" />
                      {r.name}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{r.description || '—'}</td>
                  <td className="px-4 py-3 text-center text-sm text-gray-600">
                    <span className="inline-block bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md text-xs font-medium">
                      {dashboardCountForRole(r.id)} dashboards
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(r)} className="text-gray-500 hover:text-indigo-600 mr-3"><Edit2 size={15} /></button>
                    <button onClick={() => remove(r)} className="text-gray-500 hover:text-red-600"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Preview layer — stacked above role modal */}
      {previewDashboard && (() => {
        const Renderer = DashboardRegistry[previewDashboard.dashboard_key]
        return (
          <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" onClick={() => setPreviewDashboard(null)}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="px-5 py-4 border-b flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-gray-900">ตัวอย่าง: {previewDashboard.name}</h3>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">{previewDashboard.dashboard_key}</p>
                </div>
                <button onClick={() => setPreviewDashboard(null)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 bg-gray-50">
                {Renderer ? (
                  <Renderer ctx={MOCK_CTX} />
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700">
                    ยังไม่ได้ register component สำหรับ key &quot;{previewDashboard.dashboard_key}&quot;
                  </div>
                )}
              </div>
              <div className="px-5 py-3 border-t bg-gray-50 text-xs text-gray-400 text-center">
                * ข้อมูลตัวอย่างเท่านั้น
              </div>
            </div>
          </div>
        )
      })()}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">{modalRole ? 'แก้ไข Role' : 'สร้าง Role'}</h2>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 overflow-y-auto space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-500 block mb-1">ชื่อ Role</label>
                <input value={name} onChange={e => setName(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="เช่น Sales Manager" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 block mb-1">คำอธิบาย</label>
                <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 block mb-2">
                  Dashboard ที่อนุญาต ({selectedDashboardIds.size}/{dashboards.length})
                </label>
                <div className="border border-gray-200 rounded-md divide-y divide-gray-100 max-h-64 overflow-y-auto">
                  {dashboards.map(d => (
                    <div key={d.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50">
                      <input type="checkbox" checked={selectedDashboardIds.has(d.id)} onChange={() => toggleDashboard(d.id)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer" id={`dash-${d.id}`} />
                      <label htmlFor={`dash-${d.id}`} className="flex-1 min-w-0 cursor-pointer">
                        <p className="text-sm font-medium text-gray-900">{d.name}</p>
                        <p className="text-xs text-gray-400 font-mono">{d.dashboard_key}</p>
                      </label>
                      <button type="button" onClick={() => setPreviewDashboard(d)}
                        className="text-gray-400 hover:text-indigo-600 p-1 rounded hover:bg-indigo-50"
                        title="ดูตัวอย่าง">
                        <Eye size={14} />
                      </button>
                      <span className="text-[10px] font-mono text-gray-300">{d.id.slice(0, 8)}</span>
                    </div>
                  ))}
                </div>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
            <div className="px-5 py-3 border-t flex gap-2 justify-end">
              <button onClick={() => setModalOpen(false)} disabled={saving}
                className="px-4 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">ยกเลิก</button>
              <button onClick={save} disabled={saving}
                className="px-4 py-1.5 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50">
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
