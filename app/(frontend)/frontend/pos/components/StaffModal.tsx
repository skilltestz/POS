'use client'

import { useState } from 'react'
import { X, Search, Plus, Trash2 } from 'lucide-react'
import type { ClinicStaff, ItemStaffEntry } from '../pos-types'

type StaffRole = 'staff' | 'agency' | 'doctor'

interface Props {
  skuName: string
  currentStaff: ItemStaffEntry[]
  allStaff: ClinicStaff[]
  onChange: (staff: ItemStaffEntry[]) => void
  onClose: () => void
}

const ROLE_LABELS: Record<StaffRole, string> = {
  staff: 'Staff',
  agency: 'Agency',
  doctor: 'Doctor',
}

const ROLE_COLORS: Record<StaffRole, string> = {
  staff: 'text-blue-600 bg-blue-50 border-blue-200',
  agency: 'text-amber-600 bg-amber-50 border-amber-200',
  doctor: 'text-emerald-600 bg-emerald-50 border-emerald-200',
}

export default function StaffModal({ skuName, currentStaff, allStaff, onChange, onClose }: Props) {
  const [localStaff, setLocalStaff] = useState<ItemStaffEntry[]>(currentStaff)
  const [activeRole, setActiveRole] = useState<StaffRole>('staff')
  const [search, setSearch] = useState('')

  const byRole = (role: StaffRole) => localStaff.filter(s => s.role === role)
  const countByRole = (role: StaffRole) => byRole(role).length

  const addStaff = (cs: ClinicStaff) => {
    const alreadyInRole = localStaff.filter(s => s.role === cs.role)
    if (alreadyInRole.some(s => s.staffId === cs.id)) return
    const newCount = alreadyInRole.length + 1
    const evenPct = parseFloat((100 / newCount).toFixed(2))
    const updated = localStaff
      .filter(s => s.role !== cs.role)
      .concat(alreadyInRole.map(s => ({ ...s, sharePct: evenPct })))
      .concat([{ staffId: cs.id, staffName: cs.name, role: cs.role, sharePct: evenPct, amount: 0 }])
    setLocalStaff(updated)
  }

  const removeStaff = (staffId: string | null, role: StaffRole) => {
    const remaining = localStaff.filter(s => !(s.staffId === staffId && s.role === role))
    const sameRole = remaining.filter(s => s.role === role)
    if (sameRole.length > 0) {
      const evenPct = parseFloat((100 / sameRole.length).toFixed(2))
      const rebalanced = remaining.filter(s => s.role !== role).concat(sameRole.map(s => ({ ...s, sharePct: evenPct })))
      setLocalStaff(rebalanced)
    } else {
      setLocalStaff(remaining)
    }
  }

  const updatePct = (staffId: string | null, role: StaffRole, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0 || n > 100) return
    setLocalStaff(prev => prev.map(s => s.staffId === staffId && s.role === role ? { ...s, sharePct: n } : s))
  }

  const availableForRole = allStaff.filter(
    cs => cs.role === activeRole
      && !localStaff.some(s => s.staffId === cs.id && s.role === activeRole)
      && cs.name.toLowerCase().includes(search.toLowerCase())
  )

  const selectedForRole = byRole(activeRole)
  const roleTotalPct = selectedForRole.reduce((sum, s) => sum + s.sharePct, 0)
  const roleValid = selectedForRole.length === 0 || Math.abs(roleTotalPct - 100) < 0.01

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '85vh' }}>
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b flex-shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-900">เลือก Staff / Agency / Doctor</h3>
            <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{skuName}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 ml-4"><X size={20} /></button>
        </div>

        {/* Role tabs */}
        <div className="flex border-b flex-shrink-0">
          {(['staff', 'agency', 'doctor'] as StaffRole[]).map(role => (
            <button
              key={role}
              onClick={() => { setActiveRole(role); setSearch('') }}
              className={`flex-1 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                activeRole === role ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {ROLE_LABELS[role]}
              {countByRole(role) > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-indigo-100 text-indigo-600 text-[10px] font-bold">
                  {countByRole(role)}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left: Selected for active role */}
          <div className="w-1/2 border-r flex flex-col">
            <div className={`px-4 py-2 border-b flex-shrink-0 ${ROLE_COLORS[activeRole]}`}>
              <span className="text-xs font-semibold uppercase tracking-wide">Selected {ROLE_LABELS[activeRole]}</span>
              {selectedForRole.length > 0 && (
                <span className={`ml-2 text-xs font-bold ${roleValid ? '' : 'text-red-500'}`}>
                  {roleTotalPct.toFixed(0)}%
                </span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {selectedForRole.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ยังไม่ได้เลือก</p>
              ) : (
                selectedForRole.map(s => (
                  <div key={s.staffId ?? s.staffName} className="flex items-center gap-2 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{s.staffName}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <input
                        type="number" min={0.01} max={100} step={1}
                        value={s.sharePct}
                        onChange={e => updatePct(s.staffId, activeRole, e.target.value)}
                        className="w-14 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                      <span className="text-xs text-gray-400">%</span>
                      <button onClick={() => removeStaff(s.staffId, activeRole)} className="text-gray-300 hover:text-red-500 ml-1">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Available staff */}
          <div className="w-1/2 flex flex-col">
            <div className="px-4 py-2 bg-gray-50 border-b flex-shrink-0">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">All {ROLE_LABELS[activeRole]}</span>
            </div>
            <div className="px-4 py-2 border-b flex-shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหา..."
                  className="w-full rounded-lg border border-gray-200 pl-8 pr-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {availableForRole.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ไม่มีให้เลือกเพิ่ม</p>
              ) : (
                availableForRole.map(cs => (
                  <button
                    key={cs.id}
                    onClick={() => addStaff(cs)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-left transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{cs.name}</p>
                      {cs.code && <p className="text-[10px] text-gray-400">{cs.code}</p>}
                    </div>
                    <Plus size={15} className="text-indigo-500 flex-shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="border-t px-5 py-3 flex gap-2 flex-shrink-0">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
          <button
            onClick={() => { onChange(localStaff); onClose() }}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
          >
            บันทึก
          </button>
        </div>
      </div>
    </div>
  )
}
