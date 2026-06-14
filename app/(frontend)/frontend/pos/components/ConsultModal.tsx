'use client'

import { useState } from 'react'
import { X, Search, Plus, Trash2 } from 'lucide-react'
import type {
  ClinicStaff, ConsultEntry, AllocationUnit,
  ConsultItem, DoctorGroupRate, DoctorGroupDefault,
} from '../pos-types'

interface Props {
  consults: ConsultEntry[]
  allDoctors: ClinicStaff[]
  consultItems: ConsultItem[]          // per-item { categoryId, netAmount } from cart
  doctorGroupRates: DoctorGroupRate[]  // doctor_group_category_rates rows
  doctorGroupDefaults: DoctorGroupDefault[]  // doctor_groups fallback rows
  onChange: (consults: ConsultEntry[]) => void
  onClose: () => void
}

function round4(n: number): number { return Math.round(n * 10000) / 10000 }
function round2(n: number): number { return Math.round(n * 100) / 100 }

function distributePercent(n: number): number[] {
  if (n === 0) return []
  const base = Math.floor(10000 / n) / 100
  const arr: number[] = Array(n).fill(base)
  const used = round2(base * n)
  arr[n - 1] = round2(arr[n - 1] + (100 - used))
  return arr
}

/**
 * Calculate consult pool for a doctor from their group's category rates.
 * pool = Σ(item.netAmount × category_consult_rate)
 * Falls back to doctor_groups.consult_pct when no specific category rate is found.
 * Stored as a snapshot at TX time — future group config changes have no retroactive effect.
 */
function calcPool(
  doctorId: string,
  allDoctors: ClinicStaff[],
  consultItems: ConsultItem[],
  rates: DoctorGroupRate[],
  defaults: DoctorGroupDefault[],
): number {
  const doctor = allDoctors.find(d => d.id === doctorId)
  const groupId = doctor?.doctorGroupId ?? null
  const groupDefault = defaults.find(g => g.id === groupId) ?? null

  let pool = consultItems.reduce((sum, item) => {
    const specific = (groupId && item.categoryId)
      ? rates.find(r => r.doctor_group_id === groupId && r.category_id === item.categoryId)
      : null

    let rate = 0
    if (specific) {
      rate = specific.consult_unit === 'percent' ? specific.consult_value / 100 : 0
    } else if (groupDefault && groupDefault.consult_unit === 'percent') {
      rate = (groupDefault.consult_pct ?? 0) / 100
    }

    return round4(sum + item.netAmount * rate)
  }, 0)

  // Fallback: if no category rates are configured (pool=0), use net total of transaction
  if (pool <= 0) {
    pool = consultItems.reduce((sum, item) => sum + (item.netAmount ?? 0), 0)
  }

  return pool
}

export default function ConsultModal({
  consults, allDoctors, consultItems, doctorGroupRates, doctorGroupDefaults, onChange, onClose,
}: Props) {
  const [unit, setUnit] = useState<AllocationUnit>('pct')
  const [local, setLocal] = useState<ConsultEntry[]>(consults)
  const [search, setSearch] = useState('')

  // Shared pool = first selected doctor's group rates applied to all cart items
  const sharedPool = local.length > 0
    ? calcPool(local[0].staffId, allDoctors, consultItems, doctorGroupRates, doctorGroupDefaults)
    : 0

  const totalAmt = local.reduce((s, c) => s + c.amount, 0)
  const totalPct = local.reduce((s, c) => s + c.sharePct, 0)
  const isPartial = local.length > 0 && Math.abs(totalPct - 100) > 0.01

  const redistribute = (rows: ConsultEntry[]): ConsultEntry[] => {
    if (rows.length === 0) return rows
    const pool = calcPool(rows[0].staffId, allDoctors, consultItems, doctorGroupRates, doctorGroupDefaults)
    const pcts = distributePercent(rows.length)
    const amts = pcts.map(p => round4(pool * p / 100))
    if (pool > 0) {
      const sumExceptLast = amts.slice(0, -1).reduce((s, a) => s + a, 0)
      amts[amts.length - 1] = round4(pool - sumExceptLast)
    }
    return rows.map((r, i) => ({ ...r, sharePct: pcts[i], amount: amts[i], pool }))
  }

  const add = (cs: ClinicStaff) => {
    if (local.some(c => c.staffId === cs.id)) return
    setLocal(redistribute([...local, { staffId: cs.id, staffName: cs.name, sharePct: 0, amount: 0, pool: 0 }]))
  }

  const remove = (id: string) => {
    setLocal(redistribute(local.filter(c => c.staffId !== id)))
  }

  const updatePct = (id: string, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    setLocal(prev => prev.map(c =>
      c.staffId === id ? { ...c, sharePct: n, amount: round4(sharedPool * n / 100), pool: sharedPool } : c
    ))
  }

  const updateAmt = (id: string, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    const pct = sharedPool > 0 ? round2(n / sharedPool * 100) : 0
    setLocal(prev => prev.map(c =>
      c.staffId === id ? { ...c, amount: round4(n), sharePct: pct, pool: sharedPool } : c
    ))
  }

  const handleApply = () => {
    if (isPartial) {
      const ok = window.confirm(
        `รวมแล้วเป็น ${totalPct.toFixed(2)}% · ฿${totalAmt.toFixed(2)}\nPool: ฿${sharedPool.toFixed(2)}\n\nต้องการบันทึกแบบบางส่วน?`
      )
      if (!ok) return
    }
    onChange(local.map(c => ({ ...c, pool: sharedPool }))); onClose()
  }

  const available = allDoctors.filter(
    d => !local.some(c => c.staffId === d.id) && d.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '85vh' }}>
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-900">Doctor Consult</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Pool ฿{sharedPool.toFixed(2)}
              {sharedPool === 0 && local.length > 0 && (
                <span className="ml-1 text-amber-500">(ยังไม่มี Doctor Group / Category Rate)</span>
              )}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">
          <div className="w-full md:w-1/2 md:border-r flex flex-col">
            <div className="px-4 py-2 bg-purple-50 border-b flex-shrink-0 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Selected</span>
                {local.length > 0 && (
                  <span className={`text-xs font-bold ${isPartial ? 'text-amber-600' : 'text-purple-600'}`}>
                    {totalPct.toFixed(2)}% · ฿{totalAmt.toFixed(2)}
                  </span>
                )}
              </div>
              <div className="flex rounded-md border border-gray-300 overflow-hidden text-[10px] font-bold">
                <button onClick={() => setUnit('pct')} className={`px-2 py-1 ${unit === 'pct' ? 'bg-purple-600 text-white' : 'bg-white text-gray-500'}`}>%</button>
                <button onClick={() => setUnit('thb')} className={`px-2 py-1 ${unit === 'thb' ? 'bg-purple-600 text-white' : 'bg-white text-gray-500'}`}>฿</button>
              </div>
            </div>
            <div className="max-h-[35vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
              {local.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ยังไม่ได้เลือก</p>
              ) : (
                local.map(c => (
                  <div key={c.staffId} className="flex items-center gap-2 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{c.staffName}</p>
                      <p className="text-[10px] text-gray-400">{c.sharePct.toFixed(2)}% · ฿{c.amount.toFixed(2)}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {unit === 'pct' ? (
                        <>
                          <input type="number" min={0} step={0.01} value={c.sharePct}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => updatePct(c.staffId, e.target.value)}
                            className="w-20 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-purple-500" />
                          <span className="text-xs text-gray-400">%</span>
                        </>
                      ) : (
                        <>
                          <input type="number" min={0} step={0.01} value={c.amount}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => updateAmt(c.staffId, e.target.value)}
                            className="w-24 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-purple-500" />
                          <span className="text-xs text-gray-400">฿</span>
                        </>
                      )}
                      <button onClick={() => remove(c.staffId)} className="text-gray-300 hover:text-red-500 ml-1">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="w-full md:w-1/2 flex flex-col border-t md:border-t-0">
            <div className="px-4 py-2 bg-gray-50 border-b flex-shrink-0">
              <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">All Doctors</span>
            </div>
            <div className="px-4 py-2 border-b flex-shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  autoFocus value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหาหมอ..."
                  className="w-full rounded-lg border border-gray-200 pl-8 pr-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="max-h-[35vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
              {available.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ไม่มีหมอให้เลือก</p>
              ) : (
                available.map(d => (
                  <button key={d.id} onClick={() => add(d)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-left">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{d.name}</p>
                      {d.code && <p className="text-[10px] text-gray-400">{d.code}</p>}
                    </div>
                    <Plus size={15} className="text-purple-500 flex-shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="border-t px-5 py-3 flex gap-2 flex-shrink-0">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
          <button onClick={handleApply}
            className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-bold text-white hover:bg-purple-700">
            บันทึก
          </button>
        </div>
      </div>
    </div>
  )
}
