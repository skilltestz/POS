'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, X, Check } from 'lucide-react'
import type { Tables } from '@/types/database'

type Channel = Tables<'payment_channels'> & {
  payment_channel_sub_types?: Array<{ id: string; name: string }>
}
type ChannelType = 'cash' | 'credit' | 'transfer' | 'wallet'

const TYPE_LABELS: Record<ChannelType, string> = {
  cash: 'Cash', credit: 'Credit', transfer: 'Transfer', wallet: 'Wallet',
}
const TYPE_COLORS: Record<ChannelType, string> = {
  cash: 'bg-green-100 text-green-700 border-green-200',
  credit: 'bg-blue-100 text-blue-700 border-blue-200',
  transfer: 'bg-purple-100 text-purple-700 border-purple-200',
  wallet: 'bg-orange-100 text-orange-700 border-orange-200',
}

const EMPTY_FORM = { name: '', type: 'cash' as ChannelType, sub_type: '' }

interface SubType { id: string; name: string; is_active: boolean }

export default function PaymentChannelsPage() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Channel | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [subTypes, setSubTypes] = useState<SubType[]>([])
  const [newSubTypeName, setNewSubTypeName] = useState('')
  const [addingSubType, setAddingSubType] = useState(false)
  const [pendingSubTypeNames, setPendingSubTypeNames] = useState<string[]>([])
  const [pendingInput, setPendingInput] = useState('')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subTypeTable = () => (createClient() as any).from('payment_channel_sub_types')

  const load = async () => {
    setLoading(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error: err } = await (createClient() as any)
      .from('payment_channels')
      .select('*, payment_channel_sub_types(id, name)')
      .order('type')
      .order('sort_order')
      .order('name')
    if (err) console.error(err)
    setChannels((data ?? []) as Channel[])
    setLoading(false)
  }

  const loadSubTypes = async (channelId: string) => {
    const { data } = await subTypeTable()
      .select('id, name, is_active')
      .eq('channel_id', channelId)
      .order('created_at')
    setSubTypes((data ?? []) as SubType[])
  }

  const addSubType = async () => {
    if (!editing || !newSubTypeName.trim()) return
    setAddingSubType(true)
    const { error: err } = await subTypeTable()
      .insert({ channel_id: editing.id, name: newSubTypeName.trim() })
    if (!err) {
      setNewSubTypeName('')
      await loadSubTypes(editing.id)
    }
    setAddingSubType(false)
  }

  const deleteSubType = async (id: string) => {
    await subTypeTable().delete().eq('id', id)
    setSubTypes(prev => prev.filter(s => s.id !== id))
  }

  const closeModal = () => {
    setShowModal(false)
    load()
  }

  useEffect(() => { load() }, [])

  const openNew = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setError('')
    setSubTypes([])
    setNewSubTypeName('')
    setPendingSubTypeNames([])
    setPendingInput('')
    setShowModal(true)
  }

  const openEdit = (c: Channel) => {
    setEditing(c)
    setForm({ name: c.name, type: (c.type as ChannelType) ?? 'cash', sub_type: c.sub_type ?? '' })
    setError('')
    setSubTypes([])
    setNewSubTypeName('')
    setShowModal(true)
    // Wave 11: wallet sub_types are system-locked (deposit/convert) — never editable
    if (c.type === 'credit') loadSubTypes(c.id)
  }

  // Wave 11: wallet channels are system-defined (Deposit / Convert) — no create/delete/sub_type edits
  const isWallet = (t: ChannelType) => t === 'wallet'

  const save = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อ'); return }
    setSaving(true)
    setError('')
    const supabase = createClient()

    if (editing) {
      const { error: err } = await supabase
        .from('payment_channels')
        .update({ name: form.name.trim(), type: form.type, sub_type: form.sub_type.trim() || null })
        .eq('id', editing.id)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      // Wave 11: wallet channels (Deposit/Convert) are system-defined — block creation
      if (isWallet(form.type)) { setError('สร้างช่องทาง Wallet ใหม่ไม่ได้ (มีแค่ Deposit / Convert)'); setSaving(false); return }
      const typeCount = channels.filter(c => c.type === form.type).length
      const { data: newChannel, error: err } = await supabase
        .from('payment_channels')
        .insert({ name: form.name.trim(), type: form.type, sub_type: form.sub_type.trim() || null, sort_order: typeCount + 1, is_active: true })
        .select('id')
        .single()
      if (err || !newChannel) { setError(err?.message ?? 'Insert failed'); setSaving(false); return }

      if (form.type === 'credit' && pendingSubTypeNames.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('payment_channel_sub_types').insert(
          pendingSubTypeNames.map(name => ({ channel_id: newChannel.id, name }))
        )
      }
    }

    setSaving(false)
    setShowModal(false)
    await load()
  }

  const toggleActive = async (c: Channel) => {
    const supabase = createClient()
    await supabase.from('payment_channels').update({ is_active: !c.is_active }).eq('id', c.id)
    setChannels(prev => prev.map(x => x.id === c.id ? { ...x, is_active: !x.is_active } : x))
  }

  // Running number per type group
  const typeRunningNos: Record<string, number> = {}
  const channelsWithNo = channels.map(c => {
    typeRunningNos[c.type] = (typeRunningNos[c.type] ?? 0) + 1
    return { ...c, runningNo: typeRunningNos[c.type] }
  })

  const grouped = (['cash', 'credit', 'transfer', 'wallet'] as ChannelType[])
    .map(type => ({ type, items: channelsWithNo.filter(c => c.type === type) }))
    .filter(g => g.items.length > 0)

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Payment Channels</h1>
          <p className="text-sm text-gray-500 mt-0.5">ช่องทางชำระเงินสำหรับ POS</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> เพิ่มใหม่
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</div>
      ) : channels.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-400">ยังไม่มี payment channel</div>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ type, items }) => (
            <div key={type} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-2.5 border-b bg-gray-50 flex items-center gap-2">
                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${TYPE_COLORS[type]}`}>
                  {TYPE_LABELS[type]}
                </span>
                <span className="text-xs text-gray-400">{items.length} channel</span>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50/50 border-b border-gray-100">
                  <tr>
                    <th className="text-center px-4 py-2.5 font-semibold text-gray-500 text-xs w-12">No.</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wide">ชื่อ</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wide">หมวด</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wide">Sub Type</th>
                    <th className="text-center px-4 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wide">สถานะ</th>
                    <th className="px-4 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map(c => (
                    <tr key={c.id} className={`hover:bg-gray-50 transition-colors ${!c.is_active ? 'opacity-40' : ''}`}>
                      <td className="px-4 py-3 text-center text-gray-400 text-xs font-mono">{c.runningNo}</td>
                      <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${TYPE_COLORS[c.type as ChannelType]}`}>
                          {TYPE_LABELS[c.type as ChannelType]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {c.type === 'credit'
                          ? (c.payment_channel_sub_types && c.payment_channel_sub_types.length > 0
                              ? <div className="flex flex-wrap gap-1">
                                  {c.payment_channel_sub_types.map(s => (
                                    <span key={s.id} className="inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">{s.name}</span>
                                  ))}
                                </div>
                              : <span className="text-xs text-gray-300">ยังไม่มี</span>)
                          : <span className="text-xs text-gray-500">{c.sub_type ?? '—'}</span>
                        }
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => toggleActive(c)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                            c.is_active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                          }`}
                        >
                          {c.is_active ? <><Check size={10} /> Active</> : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openEdit(c)} className="text-gray-400 hover:text-indigo-600 transition-colors">
                          <Pencil size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-bold text-gray-900">{editing ? 'แก้ไข Channel' : 'เพิ่ม Channel ใหม่'}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อ *</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="เช่น ธนาคารกสิกร, SCB Installment 0%"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-2 block">หมวด *</label>
                {editing && isWallet(form.type) ? (
                  <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-xs font-semibold text-orange-700">
                    Wallet — ช่องทางระบบ ({form.name}) · แก้หมวดและ Sub Type ไม่ได้
                  </div>
                ) : (
                  // Wallet is intentionally absent — wallet channels (Deposit/Convert) cannot be created here
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['cash', 'credit', 'transfer'] as ChannelType[]).map(t => (
                      <button
                        key={t}
                        disabled={!!editing && t !== form.type}
                        onClick={() => setForm(f => ({ ...f, type: t }))}
                        className={`rounded-xl py-2 text-xs font-semibold border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          form.type === t
                            ? TYPE_COLORS[t].replace('border-', '') + ' border-current'
                            : 'border-gray-200 text-gray-500 hover:border-gray-400'
                        }`}
                      >
                        {TYPE_LABELS[t]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* sub_type text field — cash/transfer only */}
              {(form.type === 'cash' || form.type === 'transfer') && (
                <div>
                  <label className="text-xs font-semibold text-gray-700 mb-1 block">Sub Type <span className="font-normal text-gray-400">(ไม่บังคับ)</span></label>
                  <input
                    value={form.sub_type}
                    onChange={e => setForm(f => ({ ...f, sub_type: e.target.value }))}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="เช่น PromptPay, Internet Banking"
                  />
                </div>
              )}

              {/* sub_types list manager — credit only (wallet sub_types are system-locked, Wave 11) */}
              {form.type === 'credit' && (
                <div>
                  <label className="text-xs font-semibold text-gray-700 mb-2 block">
                    Sub Types
                    <span className="font-normal text-gray-400 ml-1">({TYPE_LABELS[form.type]})</span>
                  </label>

                  {editing ? (
                    <>
                      <div className="flex flex-wrap gap-1.5 mb-2 min-h-[28px]">
                        {subTypes.length === 0 && (
                          <span className="text-xs text-gray-400">ยังไม่มี Sub Type</span>
                        )}
                        {subTypes.map(s => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700"
                          >
                            {s.name}
                            <button
                              onClick={() => deleteSubType(s.id)}
                              className="ml-0.5 text-indigo-400 hover:text-red-500 transition-colors"
                            >
                              <X size={10} />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          value={newSubTypeName}
                          onChange={e => setNewSubTypeName(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && addSubType()}
                          placeholder="ชื่อ Sub Type เช่น Visa, 0% 10 เดือน..."
                          className="flex-1 rounded-xl border border-gray-300 px-3 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <button
                          onClick={addSubType}
                          disabled={!newSubTypeName.trim() || addingSubType}
                          className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5 mb-2 min-h-[28px]">
                        {pendingSubTypeNames.length === 0 && (
                          <span className="text-xs text-gray-400">ยังไม่มี Sub Type</span>
                        )}
                        {pendingSubTypeNames.map((name, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700"
                          >
                            {name}
                            <button
                              onClick={() => setPendingSubTypeNames(prev => prev.filter((_, i) => i !== idx))}
                              className="ml-0.5 text-indigo-400 hover:text-red-500 transition-colors"
                            >
                              <X size={10} />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          value={pendingInput}
                          onChange={e => setPendingInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && pendingInput.trim()) {
                              setPendingSubTypeNames(prev => [...prev, pendingInput.trim()])
                              setPendingInput('')
                            }
                          }}
                          placeholder="ชื่อ Sub Type เช่น Visa, 0% 10 เดือน..."
                          className="flex-1 rounded-xl border border-gray-300 px-3 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <button
                          onClick={() => {
                            if (!pendingInput.trim()) return
                            setPendingSubTypeNames(prev => [...prev, pendingInput.trim()])
                            setPendingInput('')
                          }}
                          disabled={!pendingInput.trim()}
                          className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
              {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            </div>
            <div className="flex gap-2 px-5 pb-5">
              <button onClick={closeModal} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
