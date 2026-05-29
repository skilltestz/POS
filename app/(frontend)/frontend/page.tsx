'use client'

import { Building2, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useBranch } from '@/lib/branch-context'

function BranchCard() {
  const { branches, selectedBranch, setSelectedBranchId } = useBranch()
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 p-6 text-white shadow-lg relative">
      <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 80% 20%, white 0%, transparent 60%)' }} />
      <div className="relative">
        <div className="flex items-center gap-2 text-indigo-200 text-sm mb-3">
          <Building2 size={15} />
          <span>สาขาที่ประจำการ</span>
        </div>

        <button onClick={() => setOpen(o => !o)} className="flex items-center gap-3 group">
          <div>
            <p className="text-3xl font-bold tracking-wide">{selectedBranch?.code ?? '—'}</p>
            <p className="text-indigo-200 text-base mt-0.5">{selectedBranch?.name ?? 'กำลังโหลด...'}</p>
          </div>
          <ChevronDown size={22} className={`text-indigo-300 ml-2 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute left-0 top-full mt-2 z-20 w-64 rounded-xl border border-gray-200 bg-white shadow-xl overflow-hidden">
              <p className="px-4 py-2.5 text-xs font-semibold text-gray-400 border-b">เลือกสาขา</p>
              {branches.map(b => (
                <button
                  key={b.id}
                  onClick={() => { setSelectedBranchId(b.id); setOpen(false) }}
                  className={`w-full text-left px-4 py-3 text-sm transition-colors flex items-center gap-3 ${
                    selectedBranch?.id === b.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span className="font-mono text-xs font-bold text-gray-400 w-10 flex-shrink-0">{b.code}</span>
                  <span className="font-medium">{b.name}</span>
                  {selectedBranch?.id === b.id && <span className="ml-auto w-2 h-2 rounded-full bg-indigo-500" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <p className="relative text-indigo-300 text-xs mt-4">กดที่ชื่อสาขาเพื่อเปลี่ยน • ค่านี้จะใช้เป็นค่า default ในทุกหน้า</p>
    </div>
  )
}

export default function FrontendDashboard() {
  return (
    <div className="p-6 max-w-lg">
      <h1 className="text-xl font-bold text-gray-900 mb-5">หน้าร้าน</h1>
      <BranchCard />
    </div>
  )
}
