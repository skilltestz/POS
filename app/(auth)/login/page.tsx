'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { X } from 'lucide-react'

const AUTH_DOMAIN = process.env.NEXT_PUBLIC_AUTH_DOMAIN ?? 'longme.local'

function LoginForm() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [changeOpen, setChangeOpen] = useState(false)
  const [cpUsername, setCpUsername] = useState('')
  const [cpOld, setCpOld] = useState('')
  const [cpNew, setCpNew] = useState('')
  const [cpError, setCpError] = useState('')
  const [cpSuccess, setCpSuccess] = useState(false)
  const [cpLoading, setCpLoading] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()
  const expired = searchParams.get('expired')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      // Brute-force guard: block before hitting auth if too many recent failures
      const check = await fetch('/api/auth/login-attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, action: 'check' }),
      })
      if (check.status === 429) {
        const body = await check.json().catch(() => ({}))
        setError(body.error ?? 'พยายามเข้าสู่ระบบผิดเกินกำหนด กรุณารอสักครู่')
        return
      }

      const supabase = createClient()
      const email = `${username.trim().toLowerCase()}@${AUTH_DOMAIN}`
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })

      if (authError) {
        // Record the failed attempt so repeated tries trip the limit
        await fetch('/api/auth/login-attempt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, action: 'record', success: false }),
        }).catch(() => {})
        setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
        return
      }

      await fetch('/api/auth/log-login', { method: 'POST' })
      localStorage.removeItem('longme_branch')
      window.location.href = '/select-portal'
    } catch {
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่')
    } finally {
      setLoading(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setCpError('')
    setCpLoading(true)

    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cpUsername, old_password: cpOld, new_password: cpNew }),
    })

    const data = await res.json()
    setCpLoading(false)

    if (data.error) {
      setCpError(data.error)
    } else {
      setCpSuccess(true)
    }
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Medis Cloud</h1>
        <p className="mt-1 text-sm text-gray-500">ระบบจัดการคลินิก</p>
      </div>

      {expired && (
        <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-700">
          Session หมดอายุ (30 วัน) กรุณาเข้าสู่ระบบใหม่
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Username</label>
          <input
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="รหัสพนักงาน"
            required
            autoFocus
            autoComplete="username"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">รหัสผ่าน</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="••••••••"
            required
          />
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-600">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
        </button>
      </form>

      <div className="mt-6 flex justify-between items-center">
        <button
          onClick={() => { setChangeOpen(true); setCpSuccess(false); setCpError(''); setCpUsername(''); setCpOld(''); setCpNew('') }}
          className="text-sm text-indigo-600 hover:text-indigo-800 transition-colors"
        >
          เปลี่ยนรหัสผ่าน
        </button>
        <button disabled className="text-sm text-gray-400 cursor-not-allowed" title="Coming soon">
          ลืมรหัสผ่าน? (เร็วๆ นี้)
        </button>
      </div>

      {changeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-900">เปลี่ยนรหัสผ่าน</h2>
              <button onClick={() => setChangeOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-4">
              {cpSuccess ? (
                <div className="text-center py-4 space-y-3">
                  <p className="text-sm text-green-700 font-medium">เปลี่ยนรหัสผ่านสำเร็จ</p>
                  <p className="text-xs text-gray-500">ใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งต่อไป</p>
                  <button
                    onClick={() => setChangeOpen(false)}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
                  >
                    ปิด
                  </button>
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Username</label>
                    <input
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none"
                      value={cpUsername}
                      onChange={e => setCpUsername(e.target.value)}
                      placeholder="username"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">รหัสผ่านเดิม</label>
                    <input
                      type="password"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none"
                      value={cpOld}
                      onChange={e => setCpOld(e.target.value)}
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">รหัสผ่านใหม่</label>
                    <input
                      type="password"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none"
                      value={cpNew}
                      onChange={e => setCpNew(e.target.value)}
                      placeholder="อย่างน้อย 6 ตัวอักษร"
                      required
                      minLength={6}
                    />
                  </div>

                  {cpError && (
                    <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-600">{cpError}</div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setChangeOpen(false)}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={cpLoading}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                    >
                      {cpLoading ? 'กำลังเปลี่ยน...' : 'ยืนยัน'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="rounded-2xl border bg-white p-8 text-center text-gray-400">กำลังโหลด...</div>}>
      <LoginForm />
    </Suspense>
  )
}
