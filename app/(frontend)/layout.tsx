'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase-browser'
import { useRouter, usePathname } from 'next/navigation'
import { Menu, X, Users, ShoppingCart, FileText, LogOut, LayoutGrid, UserCircle, ClipboardPlus } from 'lucide-react'
import { BranchProvider, useBranch } from '@/lib/branch-context'
import { loadUserPermissions, can, canAccessBackend, FRONTEND_FEATURES, type AnyFeature } from '@/lib/permissions'

const PROTECTED_PATHS: [string, AnyFeature][] = [
  ['/frontend/members', FRONTEND_FEATURES.CREATE_MEMBER],
  ['/frontend/customers', FRONTEND_FEATURES.CUSTOMERS],
  ['/frontend/pos', FRONTEND_FEATURES.POS],
  ['/frontend/job-orders', FRONTEND_FEATURES.JOB_ORDER],
  ['/frontend/opd', FRONTEND_FEATURES.OPD],
]

function FrontendLayoutInner({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true)
  const [profile, setProfile] = useState<{ full_name: string; username: string } | null>(null)
  const [perms, setPerms] = useState<Set<AnyFeature> | null>(null)
  const [pendingJoCount, setPendingJoCount] = useState(0)
  const router = useRouter()
  const pathname = usePathname()
  const { selectedBranchId } = useBranch()

  const fetchPendingCount = useCallback((branchId: string, signal: AbortSignal) => {
    const url = branchId
      ? `/api/job-orders/count?branch_id=${branchId}`
      : '/api/job-orders/count'
    fetch(url, { signal })
      .then(r => r.ok ? r.json() : { count: 0 })
      .then(({ count }) => { if (!signal.aborted) setPendingJoCount(count ?? 0) })
      .catch(() => {/* ignore aborts and network errors */})
  }, [])

  // Re-fetch whenever branch changes — clear immediately so stale badge never lingers
  useEffect(() => {
    setPendingJoCount(0)
    if (!selectedBranchId) return
    const ctrl = new AbortController()
    fetchPendingCount(selectedBranchId, ctrl.signal)
    // Fallback poll — realtime handles immediate updates; this catches missed events
    const interval = setInterval(() => fetchPendingCount(selectedBranchId, ctrl.signal), 60_000)
    return () => { ctrl.abort(); clearInterval(interval) }
  }, [selectedBranchId, fetchPendingCount])

  // Realtime: re-count on any job_orders INSERT or UPDATE (status change)
  // Each event aborts the previous in-flight fetch to avoid race conditions
  useEffect(() => {
    if (!selectedBranchId) return
    const supabase = createClient()
    let currentCtrl: AbortController | null = null

    const refresh = () => {
      currentCtrl?.abort()
      currentCtrl = new AbortController()
      fetchPendingCount(selectedBranchId, currentCtrl.signal)
    }

    const channel = supabase
      .channel(`jo-badge-${selectedBranchId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'job_orders' }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'job_orders' }, refresh)
      .subscribe()

    return () => {
      currentCtrl?.abort()
      supabase.removeChannel(channel)
    }
  }, [selectedBranchId, fetchPendingCount])

  useEffect(() => {
    // Refresh count whenever navigating away from job-orders (confirm/cancel may have changed it)
    if (!pathname.startsWith('/frontend/job-orders') && selectedBranchId) {
      const ctrl = new AbortController()
      fetchPendingCount(selectedBranchId, ctrl.signal)
      return () => ctrl.abort()
    }
  }, [pathname, selectedBranchId, fetchPendingCount])

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (cancelled) return
      if (!user) { router.replace('/login'); return }
      const [{ data: userRow }, loadedPerms] = await Promise.all([
        supabase.from('users').select('full_name, username').eq('id', user.id).single(),
        loadUserPermissions(supabase, user.id),
      ])
      if (cancelled) return
      if (userRow) setProfile(userRow)
      setPerms(loadedPerms)
    }
    init()

    // React to sign-out / token refresh from other tabs.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setPerms(null)
        setProfile(null)
        router.replace('/login')
      }
    })

    // bfcache restore is handled globally by <BFCacheGuard /> in app/layout.tsx
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [router])

  useEffect(() => {
    if (!perms) return
    for (const [path, feature] of PROTECTED_PATHS) {
      if (pathname.startsWith(path) && !can(perms, feature)) {
        router.replace('/frontend')
        return
      }
    }
  }, [perms, pathname, router])

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  const allNavItems = [
    { href: '/frontend', label: 'แดชบอร์ด', icon: LayoutGrid, feature: null as AnyFeature | null },
    { href: '/frontend/customers', label: 'ลูกค้า', icon: Users, feature: FRONTEND_FEATURES.CUSTOMERS as AnyFeature },
    { href: '/frontend/members/new', label: 'เปิด HN', icon: FileText, feature: FRONTEND_FEATURES.CREATE_MEMBER as AnyFeature },
    { href: '/frontend/pos', label: 'POS', icon: ShoppingCart, feature: FRONTEND_FEATURES.POS as AnyFeature },
    { href: '/frontend/opd', label: 'OPD', icon: ClipboardPlus, feature: FRONTEND_FEATURES.OPD as AnyFeature },
    { href: '/frontend/job-orders', label: 'Job Order', icon: FileText, feature: FRONTEND_FEATURES.JOB_ORDER as AnyFeature },
  ]

  // hide protected items while loading — prevents 1-2s flash
  const navItems = allNavItems.filter(item =>
    item.feature === null || (perms !== null && can(perms, item.feature))
  )

  const isProtectedPath = PROTECTED_PATHS.some(([path]) => pathname.startsWith(path))
  const matchedProtected = PROTECTED_PATHS.find(([path]) => pathname.startsWith(path))
  const blockedByPerm = !!matchedProtected && perms !== null && !can(perms, matchedProtected[1])

  return (
    <div className="flex h-screen bg-gray-50">
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={`print:hidden fixed inset-y-0 left-0 z-30 w-64 transform bg-white shadow-lg transition-transform duration-300 ${
          desktopSidebarOpen ? 'md:relative md:translate-x-0' : 'md:hidden'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center justify-between border-b px-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Medis Cloud</h2>
            <span className="text-xs text-indigo-600 font-medium">Frontend</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden text-gray-500">
            <X size={20} />
          </button>
        </div>

        <nav className="space-y-1 p-4">
          {navItems.map(({ href, label, icon: Icon }) => {
            const isActive = href === '/frontend'
              ? pathname === '/frontend'
              : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setSidebarOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-gray-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                <Icon size={18} />
                <span className="text-sm font-medium flex-1">{label}</span>
                {href === '/frontend/job-orders' && pendingJoCount > 0 && (
                  <span className="bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 leading-none">
                    {pendingJoCount}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className="absolute bottom-0 w-full border-t p-4 space-y-2">
          {canAccessBackend(perms) && (
          <button
            onClick={() => router.push('/select-portal')}
            className="w-full rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 transition-colors"
          >
            เปลี่ยนระบบ
          </button>
          )}
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600 hover:bg-red-100 transition-colors"
          >
            <LogOut size={15} />
            ออกจากระบบ
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="print:hidden flex h-16 items-center justify-between border-b bg-white px-4 md:px-6 shadow-sm gap-3">
          <button onClick={() => setSidebarOpen(true)} className="md:hidden text-gray-600">
            <Menu size={20} />
          </button>
          <button
            onClick={() => setDesktopSidebarOpen(o => !o)}
            className="hidden md:block p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          >
            <Menu size={20} />
          </button>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <UserCircle size={18} className="text-gray-400" />
              <span className="font-medium">{profile?.full_name ?? '...'}</span>
              <span className="text-xs text-gray-400">({profile?.username})</span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          {(isProtectedPath && perms === null) || blockedByPerm ? (
            <div className="flex h-full items-center justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
            </div>
          ) : children}
        </main>
      </div>
    </div>
  )
}

export default function FrontendLayout({ children }: { children: React.ReactNode }) {
  return (
    <BranchProvider>
      <FrontendLayoutInner>{children}</FrontendLayoutInner>
    </BranchProvider>
  )
}
