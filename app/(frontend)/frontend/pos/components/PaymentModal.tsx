'use client'

import { useState } from 'react'
import { X, Plus, Trash2, Wallet } from 'lucide-react'
import type { PaymentLine, PaymentChannel, ComplimentaryType } from '../pos-types'

interface Props {
  total: number
  lines: PaymentLine[]
  channels: PaymentChannel[]
  complimentaryTypes: ComplimentaryType[]
  walletBalances: { deposit: number; convert: number } | null
  onChange: (lines: PaymentLine[]) => void
  onClose: () => void
}

type WalletKind = 'deposit' | 'convert'
const WALLET_KIND_LABELS: Record<WalletKind, string> = { deposit: 'วงเงินมัดจำ (Deposit)', convert: 'วงเงิน Convert' }

type Tab = 'multi' | 'complimentary'
type ChannelType = 'cash' | 'credit' | 'transfer' | 'wallet'

const TYPE_LABELS: Record<ChannelType, string> = {
  cash: 'Cash', credit: 'Credit', transfer: 'Transfer', wallet: 'Wallet',
}

function fmt(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function PaymentModal({ total, lines, channels, complimentaryTypes, walletBalances, onChange, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('multi')
  const [localLines, setLocalLines] = useState<PaymentLine[]>(lines)

  const [selType, setSelType] = useState<ChannelType>('cash')
  const [selChannelId, setSelChannelId] = useState('')
  const [selSubTypeId, setSelSubTypeId] = useState('')
  const [addAmount, setAddAmount] = useState('')

  const [compTypeId, setCompTypeId] = useState('')

  const paid = localLines.reduce((sum, l) => sum + l.amount, 0)
  const remaining = total - paid
  const isComplete = Math.abs(remaining) < 0.01

  const channelsOfType = (type: ChannelType) => channels.filter(c => c.type === type)

  const selectedChannel = selChannelId ? channels.find(c => c.id === selChannelId) : null
  const channelSubTypes = selectedChannel?.sub_types ?? []

  // Wave 11: wallet pool is decided by the selected channel's sub_type (deposit | convert)
  const selectedWalletKind = (selType === 'wallet' ? (selectedChannel?.sub_type as WalletKind | null | undefined) : null) ?? null
  const walletPoolBalance = selectedWalletKind && walletBalances ? walletBalances[selectedWalletKind] : null
  const alreadyWalletPaid = selectedWalletKind
    ? localLines.filter(l => l.channelType === 'wallet' && (l.subType ?? 'deposit') === selectedWalletKind).reduce((s, l) => s + l.amount, 0)
    : 0
  const availableWallet = walletPoolBalance !== null ? Math.max(0, walletPoolBalance - alreadyWalletPaid) : Infinity

  const requiresChannel = (type: ChannelType) => type !== 'cash'
  const parsedAmount = parseFloat(addAmount)
  const effectiveAmount = !isNaN(parsedAmount) ? parsedAmount : (remaining > 0 ? remaining : 0)
  const walletExceeded = selType === 'wallet' && walletPoolBalance !== null && effectiveAmount > availableWallet
  const canAdd = effectiveAmount >= 1
    && (!requiresChannel(selType) || (!!selChannelId && (channelSubTypes.length === 0 || !!selSubTypeId)))
    && !walletExceeded

  const selectType = (type: ChannelType) => {
    setSelType(type)
    setSelChannelId('')
    setSelSubTypeId('')
  }

  const selectChannel = (id: string) => {
    setSelChannelId(id)
    setSelSubTypeId('')
  }

  const addLine = () => {
    if (!canAdd) return
    const amount = effectiveAmount
    if (amount < 1) return

    let ch: PaymentChannel | undefined
    if (selType === 'cash') {
      ch = channels.find(c => c.type === 'cash') ?? { id: '', name: 'เงินสด', type: 'cash', sub_type: null, sub_types: [] }
    } else {
      ch = channels.find(c => c.id === selChannelId)
    }
    if (!ch) return

    const pickedSubType = (ch.sub_types ?? []).find(s => s.id === selSubTypeId)

    const subType = pickedSubType?.name ?? ch.sub_type
    const line: PaymentLine = {
      tempId: Math.random().toString(36).slice(2),
      channelId: ch.id,
      channelName: ch.name,
      channelType: ch.type,
      subType,
      amount,
      isComplimentary: false,
      complimentaryTypeId: null,
      complimentaryTypeName: null,
    }
    // Merge into an existing line of the same channel type + sub type.
    // Transfer/SCB and Transfer/Kbank stay separate (different sub type).
    setLocalLines(prev => {
      const idx = prev.findIndex(l =>
        !l.isComplimentary &&
        l.channelType === line.channelType &&
        l.channelId === line.channelId &&
        (l.subType ?? '') === (line.subType ?? '')
      )
      if (idx >= 0) return prev.map((l, i) => i === idx ? { ...l, amount: l.amount + amount } : l)
      return [...prev, line]
    })
    setAddAmount('')
  }

  const addComplimentary = () => {
    const ct = complimentaryTypes.find(t => t.id === compTypeId)
    if (!ct) return
    const line: PaymentLine = {
      tempId: Math.random().toString(36).slice(2),
      channelId: '',
      channelName: 'Complimentary',
      channelType: 'complimentary',
      subType: ct.name,
      amount: remaining > 0 ? remaining : total,
      isComplimentary: true,
      complimentaryTypeId: ct.id,
      complimentaryTypeName: ct.name,
    }
    setLocalLines(prev => [...prev, line])
    setCompTypeId('')
  }

  const removeLine = (tempId: string) => setLocalLines(prev => prev.filter(l => l.tempId !== tempId))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col" style={{ maxHeight: '85vh' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <h3 className="text-base font-bold text-gray-900">Payment</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        {/* Tabs */}
        <div className="flex border-b flex-shrink-0">
          {(['multi', 'complimentary'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                tab === t ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t === 'multi' ? 'Multi Payment' : 'Complimentary'}
            </button>
          ))}
        </div>

        {/* Summary bar */}
        <div className={`px-5 py-3 border-b flex-shrink-0 flex items-center justify-between text-sm ${
          isComplete ? 'bg-emerald-50' : remaining < 0 ? 'bg-red-50' : 'bg-amber-50'
        }`}>
          <span className="text-gray-600">ยอดสุทธิ <strong className="text-gray-900">฿{fmt(total)}</strong></span>
          <span className={`font-bold ${isComplete ? 'text-emerald-600' : remaining < 0 ? 'text-red-600' : 'text-amber-700'}`}>
            {isComplete ? 'ครบแล้ว' : remaining > 0 ? `ค้างอยู่ ฿${fmt(remaining)}` : `เกิน ฿${fmt(-remaining)}`}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Payment lines */}
          {localLines.length > 0 && (
            <div className="divide-y divide-gray-100 border-b">
              {localLines.map(l => (
                <div key={l.tempId} className="flex items-center justify-between px-5 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{l.channelName}</p>
                    {l.subType && <p className="text-[10px] text-gray-400">{l.subType}</p>}
                    {l.isComplimentary && l.complimentaryTypeName && (
                      <p className="text-[10px] text-purple-500">{l.complimentaryTypeName}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-900">฿{fmt(l.amount)}</span>
                    <button onClick={() => removeLine(l.tempId)} className="text-gray-300 hover:text-red-500">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Multi-payment form */}
          {tab === 'multi' && (
            <div className="p-5 space-y-3">
              {/* Type selector */}
              <div className="grid grid-cols-4 gap-1.5">
                {(['cash', 'credit', 'transfer', 'wallet'] as ChannelType[]).map(t => (
                  <button
                    key={t}
                    onClick={() => selectType(t)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                      selType === t ? 'bg-slate-800 text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>

              {/* Credit / Transfer / Wallet: channel dropdown */}
              {(selType === 'credit' || selType === 'transfer' || selType === 'wallet') && channelsOfType(selType).length > 0 && (
                <select
                  value={selChannelId}
                  onChange={e => selectChannel(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 text-sm px-3 py-2 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">— เลือก Payment Channel —</option>
                  {channelsOfType(selType).map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              {/* Wallet balance card — shows the pool of the picked channel (Deposit / Convert) */}
              {selType === 'wallet' && (
                selectedWalletKind && walletPoolBalance !== null ? (
                  <div className="flex items-center gap-2 rounded-xl bg-orange-50 border border-orange-200 px-3 py-2.5">
                    <Wallet size={14} className="text-orange-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-semibold text-orange-500 uppercase tracking-wide">{WALLET_KIND_LABELS[selectedWalletKind]} — คงเหลือใช้ได้</p>
                      <p className="text-sm font-bold text-orange-700">฿{fmt(availableWallet)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 bg-gray-50 rounded-lg px-3 py-2">เลือกก่อนว่าเป็น Deposit หรือ Convert เพื่อดูยอดคงเหลือ</p>
                )
              )}

              {/* Sub type picker — shown when selected channel has active sub_types */}
              {channelSubTypes.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1.5">เลือก Sub Type</p>
                  <div className="flex flex-wrap gap-1.5">
                    {channelSubTypes.map(s => (
                      <button
                        key={s.id}
                        onClick={() => setSelSubTypeId(prev => prev === s.id ? '' : s.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selSubTypeId === s.id
                            ? 'bg-slate-800 text-white'
                            : 'border border-gray-300 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Wallet exceeded warning */}
              {walletExceeded && selectedWalletKind && (
                <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 font-semibold">
                  {WALLET_KIND_LABELS[selectedWalletKind]}ไม่เพียงพอ (คงเหลือ ฿{fmt(availableWallet)})
                </p>
              )}

              {/* Amount + Add */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                  <input
                    type="number" min={0.01}
                    value={addAmount}
                    onChange={e => setAddAmount(e.target.value)}
                    placeholder={remaining > 0 ? fmt(remaining) : '0.00'}
                    className="w-full rounded-lg border border-gray-300 pl-7 pr-3 py-2 text-sm text-right text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={addLine}
                  disabled={!canAdd}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1"
                >
                  <Plus size={15} />เพิ่ม
                </button>
              </div>
            </div>
          )}

          {/* Complimentary form */}
          {tab === 'complimentary' && (
            <div className="p-5 space-y-3">
              <select
                value={compTypeId}
                onChange={e => setCompTypeId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 text-sm px-3 py-2 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">— เลือก Complimentary Type —</option>
                {complimentaryTypes.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <p className="text-xs text-gray-400">ยอดที่จะตัด: ฿{fmt(remaining > 0 ? remaining : total)}</p>
              <button
                disabled={!compTypeId}
                onClick={addComplimentary}
                className="w-full rounded-xl bg-purple-600 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-40"
              >
                เพิ่ม Complimentary
              </button>
            </div>
          )}
        </div>

        <div className="border-t px-5 py-3 flex gap-2 flex-shrink-0">
          <button onClick={onClose} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
          <button
            disabled={localLines.length === 0}
            onClick={() => { onChange(localLines); onClose() }}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            ยืนยัน
          </button>
        </div>
      </div>
    </div>
  )
}
