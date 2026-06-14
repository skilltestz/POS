'use client'

import { useState } from 'react'
import { X, Search, Plus, Trash2 } from 'lucide-react'
import type { BranchSnap, BranchSplit, AllocationUnit } from '../pos-types'

interface Props {
  splits: BranchSplit[]
  allBranches: BranchSnap[]
  total: number
  onChange: (splits: BranchSplit[]) => void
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

export default function BranchModal({ splits, allBranches, total: totalProp, onChange, onClose }: Props) {
  const total = Number.isFinite(totalProp) ? totalProp : 0
  const [unit, setUnit] = useState<AllocationUnit>('pct')
  const [localSplits, setLocalSplits] = useState<BranchSplit[]>(() =>
    total > 0
      ? splits.map(s => ({ ...s, amount: round4(total * s.sharePct / 100) }))
      : splits
  )
  const [search, setSearch] = useState('')

  const totalPct = localSplits.reduce((sum, s) => sum + s.sharePct, 0)
  const totalAmt = localSplits.reduce((sum, s) => sum + s.amount, 0)
  const overLimit = totalAmt - total > 0.01
  const isPartial = localSplits.length > 0 && Math.abs(totalPct - 100) > 0.01 && !overLimit
  const canApply = !overLimit

  // Last row absorbs rounding remainder so SUM(amount) == total exactly when full split.
  const redistribute = (rows: BranchSplit[]): BranchSplit[] => {
    if (rows.length === 0) return rows
    const pcts = distributePercent(rows.length)
    const amts = pcts.map(p => round4(total * p / 100))
    const sumExceptLast = amts.slice(0, -1).reduce((s, a) => s + a, 0)
    amts[amts.length - 1] = round4(total - sumExceptLast)
    return rows.map((r, i) => ({ ...r, sharePct: pcts[i], amount: amts[i] }))
  }

  const addBranch = (b: BranchSnap) => {
    if (localSplits.some(s => s.branchId === b.id)) return
    setLocalSplits(redistribute([...localSplits, { branchId: b.id, branchName: b.name, branchCode: b.code, sharePct: 0, amount: 0 }]))
  }

  const removeBranch = (id: string) => {
    setLocalSplits(redistribute(localSplits.filter(s => s.branchId !== id)))
  }

  const updatePct = (id: string, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    setLocalSplits(prev => prev.map(s => s.branchId === id ? { ...s, sharePct: n, amount: round4(total * n / 100) } : s))
  }

  const updateAmt = (id: string, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    const pct = total > 0 ? round2(n / total * 100) : 0
    setLocalSplits(prev => prev.map(s => s.branchId === id ? { ...s, amount: round4(n), sharePct: pct } : s))
  }

  const handleApply = () => {
    if (overLimit) return
    if (isPartial) {
      const ok = window.confirm(`รวมแล้วเป็น ${totalPct.toFixed(2)}% (${totalAmt.toFixed(2)} ฿) ไม่ครบ 100% / ${total.toFixed(2)} ฿\n\nต้องการบันทึกแบบบางส่วน?`)
      if (!ok) return
    }
    onChange(localSplits); onClose()
  }

  const availableBranches = allBranches.filter(
    b => !localSplits.some(s => s.branchId === b.id) &&
      b.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '85vh' }}>
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-900">Branch Sales</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">ยอดสุทธิ {total.toFixed(2)} ฿</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">
          <div className="w-full md:w-1/2 md:border-r flex flex-col">
            <div className="px-4 py-2 bg-emerald-50 border-b flex-shrink-0 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Selected</span>
                {localSplits.length > 0 && (
                  <span className={`text-xs font-bold ${overLimit ? 'text-red-500' : isPartial ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {totalPct.toFixed(2)}% · {totalAmt.toFixed(2)} ฿
                  </span>
                )}
              </div>
              <div className="flex rounded-md border border-gray-300 overflow-hidden text-[10px] font-bold">
                <button onClick={() => setUnit('pct')} className={`px-2 py-1 ${unit === 'pct' ? 'bg-emerald-600 text-white' : 'bg-white text-gray-500'}`}>%</button>
                <button onClick={() => setUnit('thb')} className={`px-2 py-1 ${unit === 'thb' ? 'bg-emerald-600 text-white' : 'bg-white text-gray-500'}`}>฿</button>
              </div>
            </div>
            <div className="max-h-[35vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
              {localSplits.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ไม่ระบุสาขา</p>
              ) : (
                localSplits.map(s => (
                  <div key={s.branchId} className="flex items-center gap-2 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">[{s.branchCode}] {s.branchName}</p>
                      <p className="text-[10px] text-gray-400">{s.sharePct.toFixed(2)}% · {s.amount.toFixed(2)} ฿</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {unit === 'pct' ? (
                        <>
                          <input type="number" min={0} step={0.01} value={s.sharePct}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => updatePct(s.branchId, e.target.value)}
                            className="w-20 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
                          <span className="text-xs text-gray-400">%</span>
                        </>
                      ) : (
                        <>
                          <input type="number" min={0} step={0.01} value={s.amount}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => updateAmt(s.branchId, e.target.value)}
                            className="w-24 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
                          <span className="text-xs text-gray-400">฿</span>
                        </>
                      )}
                      <button onClick={() => removeBranch(s.branchId)} className="text-gray-300 hover:text-red-500 transition-colors ml-1">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            {overLimit && (
              <p className="px-4 py-2 text-xs text-red-600 border-t bg-red-50 flex-shrink-0">
                เกินยอดสุทธิ ({totalAmt.toFixed(2)} ฿ / {total.toFixed(2)} ฿)
              </p>
            )}
          </div>

          <div className="w-full md:w-1/2 flex flex-col border-t md:border-t-0">
            <div className="px-4 py-2 bg-indigo-50 border-b flex-shrink-0">
              <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Branch</span>
            </div>
            <div className="px-4 py-2 border-b flex-shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหาสาขา..."
                  className="w-full rounded-lg border border-gray-200 pl-8 pr-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="max-h-[35vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
              {availableBranches.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-8">ไม่มีสาขาเพิ่ม</p>
              ) : (
                availableBranches.map(b => (
                  <button key={b.id} onClick={() => addBranch(b)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-left transition-colors">
                    <p className="text-sm font-semibold text-gray-900">[{b.code}] {b.name}</p>
                    <Plus size={15} className="text-indigo-500 flex-shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="border-t px-5 py-3 flex gap-2 flex-shrink-0">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors">ยกเลิก</button>
          <button
            disabled={!canApply}
            onClick={handleApply}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
          >
            ตกลง
          </button>
        </div>
      </div>
    </div>
  )
}
