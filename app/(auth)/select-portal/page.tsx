'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Monitor, Settings, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import { loadUserPermissions, canAccessBackend, canAccessFrontend } from '@/lib/permissions'

export default function SelectPortalPage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)
  const [canBackend, setCanBackend] = useState(false)
  const [canFrontend, setCanFrontend] = useState(false)

  useEffect(() => {
    const check = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const perms = await loadUserPermissions(supabase, user.id)
      const hasBackend = canAccessBackend(perms)
      const hasFrontend = canAccessFrontend(perms)

      // Backend-only → skip portal selection, go straight to backend
      if (hasBackend && !hasFrontend) {
        router.replace('/backend')
        return
      }
      // Frontend-only (or no perms) → go to frontend
      if (!hasBackend) {
        router.replace('/frontend')
        return
      }

      setCanBackend(hasBackend)
      setCanFrontend(hasFrontend)
      setChecking(false)
    }
    check()
  }, [router])

  if (checking) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg flex flex-col items-center gap-3">
        <Loader2 className="animate-spin text-indigo-500" size={28} />
        <p className="text-sm text-gray-400">กำลังตรวจสิทธิ์...</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
      <div className="mb-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">เลือกระบบ</h1>
        <p className="mt-1 text-sm text-gray-500">กรุณาเลือกระบบที่ต้องการเข้าใช้งาน</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => { router.refresh(); router.push('/frontend') }}
          className="flex flex-col items-center gap-3 rounded-xl border-2 border-indigo-100 bg-indigo-50 p-6 text-center hover:border-indigo-400 hover:bg-indigo-100 transition-all"
        >
          <Monitor className="h-10 w-10 text-indigo-600" />
          <div>
            <p className="font-semibold text-gray-900">Frontend</p>
            <p className="mt-0.5 text-xs text-gray-500">ระบบหน้าร้าน</p>
          </div>
        </button>

        {canBackend && (
          <button
            onClick={() => { router.refresh(); router.push('/backend') }}
            className="flex flex-col items-center gap-3 rounded-xl border-2 border-slate-100 bg-slate-50 p-6 text-center hover:border-slate-400 hover:bg-slate-100 transition-all"
          >
            <Settings className="h-10 w-10 text-slate-600" />
            <div>
              <p className="font-semibold text-gray-900">Backend</p>
              <p className="mt-0.5 text-xs text-gray-500">ระบบหลังบ้าน</p>
            </div>
          </button>
        )}
      </div>
    </div>
  )
}
