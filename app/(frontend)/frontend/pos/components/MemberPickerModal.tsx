'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Search, X } from 'lucide-react'
import type { MemberSnap } from '../pos-types'

function MaleAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#EFF6FF" />
      <circle cx="40" cy="32" r="14" fill="#93C5FD" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#BFDBFE" />
    </svg>
  )
}
function FemaleAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#FDF2F8" />
      <circle cx="40" cy="32" r="14" fill="#F9A8D4" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#FBCFE8" />
    </svg>
  )
}
function NeutralAvatar() {
  return (
    <svg viewBox="0 0 80 80" fill="none" className="w-full h-full">
      <circle cx="40" cy="40" r="40" fill="#F3F4F6" />
      <circle cx="40" cy="32" r="14" fill="#D1D5DB" />
      <path d="M10 72c0-16.569 13.431-30 30-30s30 13.431 30 30" fill="#E5E7EB" />
    </svg>
  )
}
export function MemberAvatar({ gender }: { gender: string | null }) {
  if (gender === 'male') return <MaleAvatar />
  if (gender === 'female') return <FemaleAvatar />
  return <NeutralAvatar />
}

interface Props {
  selected: MemberSnap | null
  onSelect: (m: MemberSnap) => void
  onClose: () => void
}

export default function MemberPickerModal({ selected, onSelect, onClose }: Props) {
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [members, setMembers] = useState<MemberSnap[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (q: string, all: boolean) => {
    setLoading(true)
    const sb = createClient()
    let query = sb
      .from('members')
      .select('id, member_code, first_name, last_name, nickname, phone, gender')
      .order('created_at', { ascending: false })
    if (q.trim()) {
      query = query.or(
        `first_name.ilike.%${q}%,last_name.ilike.%${q}%,nickname.ilike.%${q}%,member_code.ilike.%${q}%,phone.ilike.%${q}%`
      )
    } else if (!all) {
      const start = new Date(); start.setHours(0, 0, 0, 0)
      query = query.gte('created_at', start.toISOString())
    }
    const { data } = await query.limit(100)
    setMembers((data ?? []) as MemberSnap[])
    setLoading(false)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => load(search, showAll), 250)
    return () => clearTimeout(t)
  }, [search, showAll, load])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '80vh' }}>
        <div className="flex items-center justify-between px-5 py-4 border-b flex-shrink-0">
          <h3 className="text-base font-bold text-gray-900">เลือกสมาชิก</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>
        <div className="px-5 py-3 border-b flex-shrink-0 space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              autoFocus
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="ค้นหา ชื่อ / รหัส / เบอร์โทร..."
              className="w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
            <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} className="rounded border-gray-300" />
            แสดงสมาชิกทั้งหมด (ค่าเริ่มต้น: วันนี้)
          </label>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-center text-sm text-gray-400 py-10">กำลังโหลด...</p>
          ) : members.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-10">ไม่พบสมาชิก</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {members.map(m => (
                <button
                  key={m.id}
                  onClick={() => { onSelect(m); onClose() }}
                  className={`flex flex-col items-center rounded-2xl p-3 text-center border transition-all hover:border-indigo-300 hover:shadow-md ${
                    selected?.id === m.id ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 bg-white'
                  }`}
                >
                  <div className="w-12 h-12 rounded-full overflow-hidden mb-2 ring-2 ring-white shadow">
                    <MemberAvatar gender={m.gender} />
                  </div>
                  <p className="text-[9px] font-mono text-indigo-500 font-medium leading-none mb-1 truncate w-full">{m.member_code}</p>
                  <p className="text-xs font-semibold text-gray-900 leading-snug line-clamp-1">{m.first_name} {m.last_name}</p>
                  {m.nickname && <p className="text-[10px] text-gray-400 mt-0.5">({m.nickname})</p>}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="border-t px-5 py-2.5 flex-shrink-0 text-xs text-gray-400">พบ {members.length} รายการ</div>
      </div>
    </div>
  )
}
