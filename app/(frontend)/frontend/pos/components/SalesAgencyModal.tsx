'use client'

import { useState } from 'react'
import { X, Search, Plus, Trash2, UserCheck } from 'lucide-react'
import type { CartItem, Agency, UserSnap, AllocationUnit } from '../pos-types'

export interface SalespersonEntry {
  userId: string | null
  username: string
  fullName: string | null
  sharePct: number
  amount: number
}

export interface AgencyEntry {
  agencyId: string
  agencyName: string
  agencyCode: string
  sharePct: number
  amount: number
}

export interface ItemSalesAssignment {
  salespeople: SalespersonEntry[]
  agencies: AgencyEntry[]
}

export type SalesAssignment = Record<string, ItemSalesAssignment>

interface Props {
  cart: CartItem[]
  currentUserId: string | null
  currentUsername: string
  users: UserSnap[]
  agencies: Agency[]
  initialByItem: SalesAssignment
  onApply: (byItem: SalesAssignment) => void
  onClose: () => void
}

function round4(n: number): number { return Math.round(n * 10000) / 10000 }
function round2(n: number): number { return Math.round(n * 100) / 100 }

// Distribute `pool` percent evenly among rows using LRM, recompute amounts.
function splitPool<T extends { sharePct: number; amount: number }>(rows: T[], pool: number, lineTotal: number): T[] {
  if (rows.length === 0) return rows
  const poolClamped = Math.max(0, Math.min(100, pool))
  const base = Math.floor(poolClamped / rows.length * 100) / 100
  const pcts = Array(rows.length).fill(base) as number[]
  const remainder = round2(poolClamped - round2(base * rows.length))
  pcts[pcts.length - 1] = round2(pcts[pcts.length - 1] + remainder)
  return rows.map((r, i) => ({ ...r, sharePct: pcts[i], amount: round4(lineTotal * pcts[i] / 100) }))
}

export default function SalesAgencyModal({
  cart, currentUserId, currentUsername, users, agencies, initialByItem, onApply, onClose,
}: Props) {
  const itemTotalOf = (lineId: string): number => {
    const i = cart.find(c => c.lineId === lineId)
    return i ? round4(i.unitPrice * i.qty) : 0
  }

  const defaultAssignment = (lineTotal: number): ItemSalesAssignment => ({
    salespeople: currentUsername
      ? [{ userId: currentUserId, username: currentUsername, fullName: null, sharePct: 100, amount: lineTotal }]
      : [],
    agencies: [],
  })

  const initByItem = (): SalesAssignment => {
    const result: SalesAssignment = { ...initialByItem }
    cart.forEach(item => {
      if (!result[item.lineId]) result[item.lineId] = defaultAssignment(itemTotalOf(item.lineId))
    })
    return result
  }

  const [byItem, setByItem] = useState<SalesAssignment>(initByItem)
  const [activeItem, setActiveItem] = useState<string>(cart[0]?.lineId ?? '')
  const [activeSaleTab, setActiveSaleTab] = useState<'sale' | 'agency'>('sale')
  const [unit, setUnit] = useState<AllocationUnit>('pct')
  const [searchSale, setSearchSale] = useState('')
  const [searchAgency, setSearchAgency] = useState('')

  const itemTotal = itemTotalOf(activeItem)
  const current = byItem[activeItem] ?? defaultAssignment(itemTotal)

  const sumSalePct = current.salespeople.reduce((s, p) => s + p.sharePct, 0)
  const sumSaleAmt = current.salespeople.reduce((s, p) => s + p.amount, 0)
  const sumAgyPct = current.agencies.reduce((s, a) => s + a.sharePct, 0)
  const sumAgyAmt = current.agencies.reduce((s, a) => s + a.amount, 0)
  // Sale% + Agency% combined must not exceed 100%
  const combinedPct = round2(sumSalePct + sumAgyPct)
  const overCombined = combinedPct > 100 + 0.01

  const canSave = cart.every(item => {
    const a = byItem[item.lineId] ?? defaultAssignment(itemTotalOf(item.lineId))
    const sp = a.salespeople.reduce((s, p) => s + p.sharePct, 0)
    const ap = a.agencies.reduce((s, x) => s + x.sharePct, 0)
    return round2(sp + ap) <= 100 + 0.01
  })

  const updateCurrent = (patch: Partial<ItemSalesAssignment>) =>
    setByItem(prev => ({ ...prev, [activeItem]: { ...current, ...patch } }))

  // Sale handlers — auto-adjust agencies when sale changes
  const addSale = (u: UserSnap) => {
    if (current.salespeople.some(p => p.userId === u.id)) return
    const salePool = round2(100 - sumAgyPct)
    const next = [...current.salespeople, { userId: u.id, username: u.username, fullName: u.full_name ?? null, sharePct: 0, amount: 0 }]
    updateCurrent({ salespeople: splitPool(next, salePool, itemTotal) })
  }
  const removeSale = (userId: string | null) => {
    const filtered = current.salespeople.filter(p => p.userId !== userId)
    const salePool = round2(100 - sumAgyPct)
    updateCurrent({ salespeople: splitPool(filtered, salePool, itemTotal) })
  }
  const updateSalePct = (userId: string | null, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    const updatedSales = current.salespeople.map(p => p.userId === userId ? { ...p, sharePct: n, amount: round4(itemTotal * n / 100) } : p)
    const totalSale = updatedSales.reduce((s, p) => s + p.sharePct, 0)
    const agyPool = Math.max(0, round2(100 - totalSale))
    const adjustedAgencies = current.agencies.length > 0 ? splitPool(current.agencies, agyPool, itemTotal) : current.agencies
    setByItem(prev => ({ ...prev, [activeItem]: { salespeople: updatedSales, agencies: adjustedAgencies } }))
  }
  const updateSaleAmt = (userId: string | null, val: string) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return
    const pct = itemTotal > 0 ? round2(n / itemTotal * 100) : 0
    const updatedSales = current.salespeople.map(p => p.userId === userId ? { ...p, amount: round4(n), sharePct: pct } : p)
    const totalSale = updatedSales.reduce((s, p) => s + p.sharePct, 0)
    const agyPool = Math.max(0, round2(100 - totalSale))
    const adjustedAgencies = current.agencies.length > 0 ? splitPool(current.agencies, agyPool, itemTotal) : current.agencies
    setByItem(prev => ({ ...prev, [activeItem]: { salespeople: updatedSales, agencies: adjustedAgencies } }))
  }

  // Agency handlers — auto-adjust salespeople when agency changes
  const addAgency = (a: Agency) => {
    if (current.agencies.some(x => x.agencyId === a.id)) return
    const agyPool = round2(100 - sumSalePct)
    const next = [...current.agencies, { agencyId: a.id, agencyName: `${a.first_name} ${a.last_name}`, agencyCode: a.agency_code, sharePct: 0, amount: 0 }]
    updateCurrent({ agencies: splitPool(next, agyPool, itemTotal) })
  }
  const removeAgency = (agencyId: string) => {
    const filtered = current.agencies.filter(x => x.agencyId !== agencyId)
    const agyPool = round2(100 - sumSalePct)
    updateCurrent({ agencies: splitPool(filtered, agyPool, itemTotal) })
  }
  const updateAgencyPct = (agencyId: string, val: string) => {
    const n = Math.min(100, Math.max(0, parseFloat(val) || 0))
    const updatedAgencies = current.agencies.map(x => x.agencyId === agencyId ? { ...x, sharePct: n, amount: round4(itemTotal * n / 100) } : x)
    const totalAgy = updatedAgencies.reduce((s, a) => s + a.sharePct, 0)
    const salePool = Math.max(0, round2(100 - totalAgy))
    const adjustedSales = current.salespeople.length > 0 ? splitPool(current.salespeople, salePool, itemTotal) : current.salespeople
    setByItem(prev => ({ ...prev, [activeItem]: { salespeople: adjustedSales, agencies: updatedAgencies } }))
  }
  const updateAgencyAmt = (agencyId: string, val: string) => {
    const n = Math.max(0, parseFloat(val) || 0)
    const pct = itemTotal > 0 ? Math.min(100, round2(n / itemTotal * 100)) : 0
    const updatedAgencies = current.agencies.map(x => x.agencyId === agencyId ? { ...x, amount: round4(itemTotal * pct / 100), sharePct: pct } : x)
    const totalAgy = updatedAgencies.reduce((s, a) => s + a.sharePct, 0)
    const salePool = Math.max(0, round2(100 - totalAgy))
    const adjustedSales = current.salespeople.length > 0 ? splitPool(current.salespeople, salePool, itemTotal) : current.salespeople
    setByItem(prev => ({ ...prev, [activeItem]: { salespeople: adjustedSales, agencies: updatedAgencies } }))
  }

  const handleApply = () => {
    if (!canSave) return
    const partials: string[] = []
    cart.forEach(item => {
      const a = byItem[item.lineId] ?? defaultAssignment(itemTotalOf(item.lineId))
      const sp = a.salespeople.reduce((s, p) => s + p.sharePct, 0)
      const ap = a.agencies.reduce((s, p) => s + p.sharePct, 0)
      const combined = round2(sp + ap)
      if ((a.salespeople.length > 0 || a.agencies.length > 0) && combined < 100 - 0.01) {
        partials.push(`${item.sku.name} (รวม ${combined.toFixed(2)}%)`)
      }
    })
    if (partials.length > 0) {
      const ok = window.confirm(`รายการต่อไปนี้ไม่ครบ 100%:\n\n${partials.join('\n')}\n\nต้องการบันทึกแบบบางส่วน?`)
      if (!ok) return
    }
    onApply(byItem)
    onClose()
  }

  const availableUsers = users.filter(
    u => !current.salespeople.some(p => p.userId === u.id) &&
      (u.username.toLowerCase().includes(searchSale.toLowerCase()) ||
       (u.full_name ?? '').toLowerCase().includes(searchSale.toLowerCase()))
  )
  const availableAgencies = agencies.filter(
    a => !current.agencies.some(x => x.agencyId === a.id) &&
      `${a.first_name} ${a.last_name} ${a.agency_code}`.toLowerCase().includes(searchAgency.toLowerCase())
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '90vh' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <div className="flex items-center gap-2">
            <UserCheck size={18} className="text-amber-600" />
            <div>
              <h3 className="text-base font-bold text-gray-900">เซลล์ / Agency</h3>
              <p className="text-[11px] text-gray-500">ยอดต่อรายการ {itemTotal.toFixed(2)} ฿</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-gray-300 overflow-hidden text-[10px] font-bold">
              <button onClick={() => setUnit('pct')} className={`px-2 py-1 ${unit === 'pct' ? 'bg-indigo-600 text-white' : 'bg-white text-gray-500'}`}>%</button>
              <button onClick={() => setUnit('thb')} className={`px-2 py-1 ${unit === 'thb' ? 'bg-indigo-600 text-white' : 'bg-white text-gray-500'}`}>฿</button>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
          </div>
        </div>

        {/* Combined allocation bar — Sale% + Agency% must total ≤ 100% */}
        <div className={`px-5 py-2 border-b flex-shrink-0 flex items-center gap-3 ${overCombined ? 'bg-red-50' : 'bg-gray-50'}`}>
          <div className="flex-1 flex items-center gap-2 text-[11px]">
            <span className="text-indigo-600 font-semibold">เซลล์ {sumSalePct.toFixed(0)}%</span>
            <span className="text-gray-400">+</span>
            <span className="text-amber-600 font-semibold">Agency {sumAgyPct.toFixed(0)}%</span>
            <span className="text-gray-400">=</span>
            <span className={`font-bold ${overCombined ? 'text-red-600' : combinedPct >= 100 - 0.01 ? 'text-emerald-600' : 'text-gray-600'}`}>
              {combinedPct.toFixed(0)}% / 100%
            </span>
            {overCombined && <span className="text-red-500 text-[10px] font-semibold">เกิน!</span>}
          </div>
          <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden flex-shrink-0">
            <div className="h-full flex">
              <div className="h-full bg-indigo-400 transition-all" style={{ width: `${Math.min(100, sumSalePct)}%` }} />
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.min(100 - Math.min(100, sumSalePct), sumAgyPct)}%` }} />
            </div>
          </div>
        </div>

        {/* Item tabs */}
        <div className="flex overflow-x-auto border-b flex-shrink-0 bg-gray-50">
          {cart.map(item => {
            const a = byItem[item.lineId] ?? defaultAssignment(itemTotalOf(item.lineId))
            const hasSale = a.salespeople.length > 0
            const hasAgency = a.agencies.length > 0
            return (
              <button key={item.lineId}
                onClick={() => { setActiveItem(item.lineId); setSearchSale(''); setSearchAgency('') }}
                className={`flex-shrink-0 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors max-w-[160px] truncate ${
                  activeItem === item.lineId ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
                title={item.sku.name}>
                {item.sku.name}
                {(hasSale || hasAgency) && (<span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-indigo-400 align-middle" />)}
              </button>
            )
          })}
        </div>

        {/* Sale / Agency tabs */}
        <div className="flex border-b flex-shrink-0">
          <button onClick={() => setActiveSaleTab('sale')}
            className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeSaleTab === 'sale' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500'
            }`}>
            Sale ผู้ขาย {current.salespeople.length > 0 && (
              <span className={`ml-1 text-[10px] rounded-full px-1.5 ${overCombined ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-700'}`}>
                {sumSalePct.toFixed(0)}%
              </span>
            )}
          </button>
          <button onClick={() => setActiveSaleTab('agency')}
            className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeSaleTab === 'agency' ? 'border-amber-500 text-amber-600' : 'border-transparent text-gray-500'
            }`}>
            Agency {current.agencies.length > 0 && (
              <span className={`ml-1 text-[10px] rounded-full px-1.5 ${overCombined ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'}`}>
                {sumAgyPct.toFixed(0)}%
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">
          {activeSaleTab === 'sale' ? (
            <>
              <div className="w-full md:w-1/2 md:border-r flex flex-col">
                <div className="px-4 py-2 bg-indigo-50 border-b flex-shrink-0 flex items-center gap-2">
                  <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Selected</span>
                  {current.salespeople.length > 0 && (
                    <span className={`text-xs font-bold ${overCombined ? 'text-red-500' : 'text-indigo-600'}`}>
                      {sumSalePct.toFixed(2)}% · {sumSaleAmt.toFixed(2)} ฿
                    </span>
                  )}
                </div>
                <div className="max-h-[30vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
                  {current.salespeople.length === 0 ? (
                    <p className="text-center text-xs text-gray-400 py-8">ไม่ระบุเซลล์</p>
                  ) : current.salespeople.map(p => (
                    <div key={p.userId ?? 'null'} className="flex items-center gap-2 px-4 py-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{p.username}</p>
                        <p className="text-[10px] text-gray-400">{p.sharePct.toFixed(2)}% · {p.amount.toFixed(2)} ฿</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {unit === 'pct' ? (
                          <>
                            <input type="number" min={0} step={0.01} value={p.sharePct}
                              onFocus={e => e.currentTarget.select()}
                              onChange={e => updateSalePct(p.userId, e.target.value)}
                              className="w-16 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
                            <span className="text-xs text-gray-400">%</span>
                          </>
                        ) : (
                          <>
                            <input type="number" min={0} step={0.01} value={p.amount}
                              onFocus={e => e.currentTarget.select()}
                              onChange={e => updateSaleAmt(p.userId, e.target.value)}
                              className="w-20 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
                            <span className="text-xs text-gray-400">฿</span>
                          </>
                        )}
                        <button onClick={() => removeSale(p.userId)} className="text-gray-300 hover:text-red-500 ml-1"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
                {overCombined && (
                  <p className="px-4 py-2 text-xs text-red-600 border-t bg-red-50 flex-shrink-0">รวมเกิน 100% (เซลล์+Agency = {combinedPct.toFixed(2)}%)</p>
                )}
              </div>
              <div className="w-full md:w-1/2 flex flex-col border-t md:border-t-0">
                <div className="px-4 py-2 bg-gray-50 border-b flex-shrink-0">
                  <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">เซลล์ทั้งหมด</span>
                </div>
                <div className="px-4 py-2 border-b flex-shrink-0">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <input value={searchSale} onChange={e => setSearchSale(e.target.value)} placeholder="ค้นหาเซลล์..."
                      className="w-full rounded-lg border border-gray-200 pl-8 pr-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none" />
                  </div>
                </div>
                <div className="max-h-[30vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
                  {availableUsers.length === 0 ? (
                    <p className="text-center text-xs text-gray-400 py-8">ไม่มีเซลล์ให้เลือก</p>
                  ) : availableUsers.map(u => (
                    <button key={u.id} onClick={() => addSale(u)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-left">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{u.username}</p>
                        {u.full_name && <p className="text-xs text-gray-400">{u.full_name}</p>}
                      </div>
                      <Plus size={15} className="text-indigo-500 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="w-full md:w-1/2 md:border-r flex flex-col">
                <div className="px-4 py-2 bg-amber-50 border-b flex-shrink-0 flex items-center gap-2">
                  <span className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Selected</span>
                  {current.agencies.length > 0 && (
                    <span className={`text-xs font-bold ${overCombined ? 'text-red-500' : 'text-amber-600'}`}>
                      {sumAgyPct.toFixed(2)}% · {sumAgyAmt.toFixed(2)} ฿
                    </span>
                  )}
                </div>
                <div className="max-h-[30vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
                  {current.agencies.length === 0 ? (
                    <p className="text-center text-xs text-gray-400 py-8">ไม่ระบุ Agency</p>
                  ) : current.agencies.map(x => (
                    <div key={x.agencyId} className="flex items-center gap-2 px-4 py-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{x.agencyName}</p>
                        <p className="text-[10px] text-gray-400">{x.sharePct.toFixed(2)}% · {x.amount.toFixed(2)} ฿</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {unit === 'pct' ? (
                          <>
                            <input type="number" min={0} step={0.01} value={x.sharePct}
                              onFocus={e => e.currentTarget.select()}
                              onChange={e => updateAgencyPct(x.agencyId, e.target.value)}
                              className="w-16 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-amber-500" />
                            <span className="text-xs text-gray-400">%</span>
                          </>
                        ) : (
                          <>
                            <input type="number" min={0} step={0.01} value={x.amount}
                              onFocus={e => e.currentTarget.select()}
                              onChange={e => updateAgencyAmt(x.agencyId, e.target.value)}
                              className="w-20 rounded border border-gray-300 text-right text-sm px-1.5 py-0.5 text-gray-900 focus:outline-none focus:ring-1 focus:ring-amber-500" />
                            <span className="text-xs text-gray-400">฿</span>
                          </>
                        )}
                        <button onClick={() => removeAgency(x.agencyId)} className="text-gray-300 hover:text-red-500 ml-1"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
                {overCombined && (
                  <p className="px-4 py-2 text-xs text-red-600 border-t bg-red-50 flex-shrink-0">รวมเกิน 100% (เซลล์+Agency = {combinedPct.toFixed(2)}%)</p>
                )}
              </div>
              <div className="w-full md:w-1/2 flex flex-col border-t md:border-t-0">
                <div className="px-4 py-2 bg-gray-50 border-b flex-shrink-0">
                  <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Agency ทั้งหมด</span>
                </div>
                <div className="px-4 py-2 border-b flex-shrink-0">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <input value={searchAgency} onChange={e => setSearchAgency(e.target.value)} placeholder="ค้นหา Agency..."
                      className="w-full rounded-lg border border-gray-200 pl-8 pr-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none" />
                  </div>
                </div>
                <div className="max-h-[30vh] md:max-h-none md:flex-1 overflow-y-auto divide-y divide-gray-100">
                  {agencies.length === 0 ? (
                    <p className="text-center text-xs text-gray-400 py-8">ยังไม่มี Agency</p>
                  ) : availableAgencies.length === 0 ? (
                    <p className="text-center text-xs text-gray-400 py-8">ไม่มี Agency ให้เลือก</p>
                  ) : availableAgencies.map(a => (
                    <button key={a.id} onClick={() => addAgency(a)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 text-left">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{a.first_name} {a.last_name}</p>
                        <span className="text-[10px] font-mono text-gray-400">{a.agency_code}</span>
                      </div>
                      <Plus size={15} className="text-amber-500 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="border-t px-5 py-3 flex gap-2 flex-shrink-0">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
          <button disabled={!canSave} onClick={handleApply}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40">
            บันทึก
          </button>
        </div>
      </div>
    </div>
  )
}
