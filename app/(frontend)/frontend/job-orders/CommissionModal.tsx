'use client'

import { useState, useEffect } from 'react'
import { X, CheckCircle2, ChevronRight, Lock, UserPlus } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'

// ─── Types ────────────────────────────────────────────────────────────────────

export type CommissionEntry = {
  item_id: string
  staff_id: string
  staff_role: 'doctor' | 'therapist'
  task_id: string | null
  task_amount: number
  task_unit: string
  commission_mode: 'equal' | 'per_person' | null
  position: number
}

type ClinicStaff = { id: string; name: string; role: string }

type TaskOption = {
  id: string
  name: string
  amount: number
  unit: string
  group_name: string | null
  calc_by_qty: boolean
}

type JOItem = {
  id: string
  qty_used: number
  service_balance: {
    sku_id: string
    unit_value: number
    skus: { name: string; display_name: string | null; unit: string | null } | null
  } | null
}

type ItemState = {
  item_therapist_ids: string[]       // ordered — index+1 = position
  therapist_mode: 'equal' | 'per_person'
  equal_task_id: string | null
  per_person_tasks: Record<string, string | null>
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number) { return n.toLocaleString('th-TH', { minimumFractionDigits: 0 }) }

function effectiveMode(s: ItemState): 'equal' | 'per_person' {
  return s.item_therapist_ids.length <= 1 ? 'per_person' : s.therapist_mode
}

// ─── TaskPicker ───────────────────────────────────────────────────────────────

function TaskPicker({ tasks, value, onChange, splitBy, qty }: {
  tasks: TaskOption[]
  value: string | null
  onChange: (v: string | null) => void
  splitBy?: number
  qty?: number
}) {
  if (tasks.length === 0) {
    return <p className="text-xs text-gray-400 italic py-1">ไม่มี Task ที่ผูกกับบริการนี้</p>
  }
  const baseAmt = (t: TaskOption) => t.calc_by_qty ? t.amount * (qty ?? 1) : t.amount
  const perAmt = (t: TaskOption) => (splitBy && splitBy > 1) ? baseAmt(t) / splitBy : baseAmt(t)

  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2 p-2 rounded-lg border border-gray-100 hover:bg-gray-50 cursor-pointer">
        <input type="radio" checked={!value} onChange={() => onChange(null)} className="accent-violet-600" />
        <span className="text-xs text-gray-400">— ไม่เลือก Task</span>
      </label>
      {tasks.map(t => {
        const per = perAmt(t)
        const base = baseAmt(t)
        return (
          <label key={t.id} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${value === t.id ? 'border-violet-300 bg-violet-50' : 'border-gray-100 hover:bg-gray-50'}`}>
            <input type="radio" checked={value === t.id} onChange={() => onChange(t.id)} className="accent-violet-600" />
            <div className="flex-1 min-w-0">
              <span className="text-sm text-gray-800">{t.name}</span>
              {t.group_name && <span className="text-xs text-gray-400 ml-1">({t.group_name})</span>}
              {t.calc_by_qty && qty && qty > 1 && (
                <span className="text-[10px] text-gray-400 ml-1">×{qty} หน่วย</span>
              )}
            </div>
            <div className="text-right flex-shrink-0">
              {splitBy && splitBy > 1 ? (
                <>
                  <div className="text-xs font-semibold text-indigo-600">
                    {t.unit === 'percent' ? `${per.toFixed(1)}%` : `฿${fmt(per)}`}/คน
                  </div>
                  <div className="text-[10px] text-gray-400">
                    รวม {t.unit === 'percent' ? `${base}%` : `฿${fmt(base)}`}
                  </div>
                </>
              ) : (
                <span className="text-xs font-semibold text-indigo-600">
                  {t.unit === 'percent' ? `${per.toFixed(1)}%` : `฿${fmt(per)}`}
                </span>
              )}
            </div>
          </label>
        )
      })}
    </div>
  )
}

// ─── CommissionModal ──────────────────────────────────────────────────────────

export default function CommissionModal({
  joNo, items, therapistIds, allTherapists, staffMap, onConfirm, onClose, confirming,
}: {
  joNo: string
  items: JOItem[]
  therapistIds: string[]
  allTherapists: ClinicStaff[]
  staffMap: Record<string, string>
  onConfirm: (commissions: CommissionEntry[]) => void
  onClose: () => void
  confirming?: boolean
}) {
  const [tab, setTab] = useState(0)
  const [skuTasks, setSkuTasks] = useState<Record<string, TaskOption[]>>({})
  const [states, setStates] = useState<Record<string, ItemState>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const init = async () => {
      const initStates: Record<string, ItemState> = {}
      for (const item of items) {
        const pp: Record<string, string | null> = {}
        for (const tid of therapistIds) pp[tid] = null
        initStates[item.id] = {
          item_therapist_ids: [...therapistIds],
          therapist_mode: therapistIds.length <= 1 ? 'per_person' : 'equal',
          equal_task_id: null,
          per_person_tasks: pp,
        }
      }

      const skuIds = [...new Set(
        items.map(i => i.service_balance?.sku_id).filter(Boolean) as string[]
      )]

      if (skuIds.length === 0) {
        setStates(initStates)
        setLoading(false)
        return
      }

      const supabase = createClient()
      const { data: links } = await supabase
        .from('sku_service_tasks')
        .select('sku_id, task_id')
        .in('sku_id', skuIds)

      const taskIds = [...new Set((links ?? []).map(r => r.task_id))]
      const map: Record<string, TaskOption[]> = {}

      if (taskIds.length > 0) {
        const { data: tasks } = await supabase
          .from('service_tasks')
          .select('id, name, amount, unit, calc_by_qty_therapist, service_task_groups(name)')
          .in('id', taskIds)
          .eq('is_active', true)

        const taskById = new Map((tasks ?? []).map(t => [t.id, t]))
        for (const link of links ?? []) {
          const t = taskById.get(link.task_id)
          if (!t) continue
          if (!map[link.sku_id]) map[link.sku_id] = []
          const grp = t.service_task_groups as { name: string } | null
          map[link.sku_id].push({
            id: t.id, name: t.name, amount: Number(t.amount), unit: t.unit,
            group_name: grp?.name ?? null,
            calc_by_qty: t.calc_by_qty_therapist ?? false,
          })
        }
      }

      // Default task = first in list (not null)
      for (const item of items) {
        const skuId = item.service_balance?.sku_id ?? ''
        const firstTaskId = (map[skuId] ?? [])[0]?.id ?? null
        if (firstTaskId) {
          const pp: Record<string, string | null> = {}
          for (const tid of therapistIds) pp[tid] = firstTaskId
          initStates[item.id] = {
            ...initStates[item.id],
            equal_task_id: firstTaskId,
            per_person_tasks: pp,
          }
        }
      }

      setSkuTasks(map)
      setStates(initStates)
      setLoading(false)
    }
    init()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (itemId: string, p: Partial<ItemState>) =>
    setStates(prev => ({ ...prev, [itemId]: { ...prev[itemId], ...p } }))

  const removeItemTherapist = (itemId: string, tid: string) => {
    const s = states[itemId]
    if (!s) return
    const next = s.item_therapist_ids.filter(x => x !== tid)
    const pp: Record<string, string | null> = {}
    next.forEach(t => { pp[t] = s.per_person_tasks[t] ?? null })
    patch(itemId, {
      item_therapist_ids: next,
      per_person_tasks: pp,
      therapist_mode: next.length <= 1 ? 'per_person' : s.therapist_mode,
    })
  }

  const addItemTherapist = (itemId: string, tid: string) => {
    const s = states[itemId]
    if (!s || s.item_therapist_ids.includes(tid)) return
    const skuId = items.find(i => i.id === itemId)?.service_balance?.sku_id ?? ''
    const defaultTask = (skuTasks[skuId] ?? [])[0]?.id ?? null
    const next = [...s.item_therapist_ids, tid]
    patch(itemId, {
      item_therapist_ids: next,
      per_person_tasks: { ...s.per_person_tasks, [tid]: defaultTask },
      therapist_mode: next.length <= 1 ? 'per_person' : s.therapist_mode,
    })
  }

  const r2 = (n: number) => Math.round(n * 100) / 100

  const buildCommissions = (): CommissionEntry[] => {
    const out: CommissionEntry[] = []
    for (const item of items) {
      const s = states[item.id]
      if (!s) continue
      const tasks = skuTasks[item.service_balance?.sku_id ?? ''] ?? []
      const mode = effectiveMode(s)
      const qty = item.qty_used

      if (mode === 'equal') {
        const t = tasks.find(x => x.id === s.equal_task_id)
        const base = t ? (t.calc_by_qty ? t.amount * qty : t.amount) : 0
        const n = s.item_therapist_ids.length
        // Floor each share to 2dp, give remainder to last person
        const perFloor = n > 0 ? Math.floor(base / n * 100) / 100 : 0
        const totalFloor = Math.round(perFloor * n * 100) / 100
        const remainder = r2(base - totalFloor)
        s.item_therapist_ids.forEach((tid, idx) => {
          const isLast = idx === n - 1
          const taskAmt = isLast ? r2(perFloor + remainder) : perFloor
          out.push({
            item_id: item.id, staff_id: tid, staff_role: 'therapist',
            task_id: s.equal_task_id, task_amount: taskAmt,
            task_unit: t?.unit ?? 'baht', commission_mode: 'equal',
            position: idx + 1,
          })
        })
      } else {
        s.item_therapist_ids.forEach((tid, idx) => {
          const taskId = s.per_person_tasks[tid] ?? null
          const t = tasks.find(x => x.id === taskId)
          const taskAmt = t ? r2(t.calc_by_qty ? t.amount * qty : t.amount) : 0
          out.push({
            item_id: item.id, staff_id: tid, staff_role: 'therapist',
            task_id: taskId, task_amount: taskAmt,
            task_unit: t?.unit ?? 'baht', commission_mode: 'per_person',
            position: idx + 1,
          })
        })
      }
    }
    return out
  }

  const item = items[tab]
  const s = item ? states[item.id] : null
  const tasks = skuTasks[item?.service_balance?.sku_id ?? ''] ?? []
  const mode = s ? effectiveMode(s) : 'equal'
  const isAutoLocked = s ? s.item_therapist_ids.length <= 1 : false
  const addableTherapists = s
    ? allTherapists.filter(t => t.role === 'therapist' && !s.item_therapist_ids.includes(t.id))
    : []

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <div>
            <p className="font-bold text-gray-900">เลือก Task ค่ามือ</p>
            <p className="font-mono text-xs text-violet-600">{joNo}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Service tabs */}
        <div className="flex border-b overflow-x-auto flex-shrink-0 bg-gray-50">
          {items.map((it, i) => {
            const label = it.service_balance?.skus?.display_name ?? it.service_balance?.skus?.name ?? `บริการ ${i + 1}`
            return (
              <button key={it.id} onClick={() => setTab(i)} title={label}
                className={`flex-shrink-0 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors max-w-[130px] truncate ${tab === i ? 'border-violet-500 text-violet-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                {i + 1}. {label}
              </button>
            )
          })}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {loading ? (
            <p className="text-center text-sm text-gray-400 py-8">กำลังโหลด...</p>
          ) : item && s ? (
            <>
              {/* Service info */}
              <div className="bg-violet-50 rounded-xl px-4 py-3 border border-violet-100">
                <p className="font-semibold text-gray-900 leading-snug">
                  {item.service_balance?.skus?.display_name ?? item.service_balance?.skus?.name ?? '—'}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {item.qty_used} {item.service_balance?.skus?.unit ?? 'ครั้ง'}
                  {' '}• ฿{fmt(item.service_balance?.unit_value ?? 0)}/ครั้ง
                  {' '}= ฿{fmt((item.service_balance?.unit_value ?? 0) * item.qty_used)} รวม
                </p>
              </div>

              {/* Therapists */}
              <section>
                <p className="text-xs font-bold text-emerald-600 mb-2 uppercase tracking-wide">
                  💆 ผู้ช่วยแพทย์ — รับผิดชอบรายการนี้
                </p>

                {/* Assigned rows */}
                <div className="mb-2 space-y-1.5">
                  {s.item_therapist_ids.length === 0 ? (
                    <p className="text-xs text-gray-400 italic px-1 py-1">ยังไม่มีผู้ช่วยแพทย์</p>
                  ) : (
                    s.item_therapist_ids.map((tid, idx) => (
                      <div key={tid} className="flex items-center gap-2 px-3 py-2 bg-emerald-50 rounded-xl border border-emerald-100">
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 rounded px-1.5 py-0.5 flex-shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-sm text-gray-800 flex-1">{staffMap[tid] ?? tid}</span>
                        <button
                          type="button"
                          onClick={() => removeItemTherapist(item.id, tid)}
                          className="p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Add therapist */}
                {addableTherapists.length > 0 && (
                  <div className="flex items-center gap-2 mb-3">
                    <UserPlus size={13} className="text-gray-400 flex-shrink-0" />
                    <select
                      className="flex-1 text-sm rounded-lg border border-gray-200 px-2 py-1.5 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      defaultValue=""
                      onChange={e => {
                        if (e.target.value) { addItemTherapist(item.id, e.target.value); e.target.value = '' }
                      }}
                    >
                      <option value="" disabled>+ เพิ่มผู้ช่วยแพทย์</option>
                      {addableTherapists.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {s.item_therapist_ids.length > 0 && (
                  <>
                    {isAutoLocked ? (
                      <div className="flex items-center gap-2 mb-3 px-3 py-2.5 bg-amber-50 rounded-xl border border-amber-100">
                        <Lock size={13} className="text-amber-500 flex-shrink-0" />
                        <span className="text-xs text-amber-700 font-semibold">
                          Auto-Lock: รายคน (ตามอัตรา) — ผู้ช่วยแพทย์ 1 คน
                        </span>
                      </div>
                    ) : (
                      <div className="flex gap-4 mb-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                        {([['equal', 'แบ่งหารเท่ากัน'], ['per_person', 'รายคน (ตามอัตรา)']] as const).map(([v, lbl]) => (
                          <label key={v} className="flex items-center gap-1.5 cursor-pointer">
                            <input type="radio" checked={s.therapist_mode === v}
                              onChange={() => patch(item.id, { therapist_mode: v })} className="accent-violet-600" />
                            <span className="text-sm text-gray-700">{lbl}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {mode === 'equal' ? (
                      <div>
                        <p className="text-xs text-gray-400 mb-2">
                          Task เดียวหาร <span className="font-semibold text-gray-600">{s.item_therapist_ids.length} คน</span> เท่าๆ กัน
                        </p>
                        <TaskPicker tasks={tasks} value={s.equal_task_id}
                          onChange={v => patch(item.id, { equal_task_id: v })}
                          splitBy={s.item_therapist_ids.length}
                          qty={item.qty_used} />
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {s.item_therapist_ids.map((tid, idx) => (
                          <div key={tid} className="border border-gray-100 rounded-xl p-3 bg-gray-50/50">
                            <p className="text-xs font-semibold text-gray-700 mb-2">
                              #{idx + 1} 👤 {staffMap[tid] ?? tid}
                            </p>
                            <TaskPicker tasks={tasks} value={s.per_person_tasks[tid] ?? null}
                              onChange={v => patch(item.id, {
                                per_person_tasks: { ...s.per_person_tasks, [tid]: v },
                              })}
                              qty={item.qty_used} />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="border-t px-5 py-3 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex gap-1 items-center">
            {items.map((_, i) => (
              <button key={i} onClick={() => setTab(i)}
                className={`rounded-full transition-all ${tab === i ? 'bg-violet-500 w-5 h-2' : 'bg-gray-200 w-2 h-2 hover:bg-gray-300'}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {tab < items.length - 1 ? (
              <button onClick={() => setTab(t => t + 1)}
                className="flex items-center gap-1 rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-200 transition-colors">
                ถัดไป <ChevronRight size={14} />
              </button>
            ) : (
              <button
                onClick={() => { if (!confirming) onConfirm(buildCommissions()) }}
                disabled={!!confirming}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                <CheckCircle2 size={15} />
                ยืนยัน Confirm
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
