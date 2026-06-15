'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase-browser'
import { useRouter, usePathname } from 'next/navigation'
import {
  UserCircle, ChevronDown, ChevronRight, ChevronLeft,
  LayoutGrid, BarChart2, GitBranch, Package,
  Boxes, Users, LogOut, Menu,
  ClipboardCheck, SlidersHorizontal, Upload, Ban,
} from 'lucide-react'
import {
  loadUserPermissions, can, canAccessBackend, canAccessFrontend, BACKEND_FEATURES,
  type AnyFeature,
} from '@/lib/permissions'

interface NavLeaf { label: string; href: string }
interface NavParent { label: string; children: NavLeaf[] }
type NavItem = NavLeaf | NavParent
interface NavGroup { label: string; items: NavItem[] }
interface NavSection { label: string; icon: React.ElementType; groups: NavGroup[] }

function buildReportNav(perms: Set<AnyFeature>): NavSection[] {
  if (!can(perms, BACKEND_FEATURES.REPORTS)) return []
  const groups: NavGroup[] = []

  if (can(perms, BACKEND_FEATURES.REPORT_GENERAL)) {
    const items: NavLeaf[] = []
    if (can(perms, BACKEND_FEATURES.REPORT_GENERAL_BRANCH_SALE))
      items.push({ label: 'ยอดขายสาขา', href: '/backend/reports/general/branch-sale' })
    if (can(perms, BACKEND_FEATURES.REPORT_GENERAL_COUNSELOR))
      items.push({ label: 'ผลงานพนักงานขาย', href: '/backend/reports/general/sale-counselor' })
    if (can(perms, BACKEND_FEATURES.REPORT_GENERAL_DAILY))
      items.push({ label: 'รับชำระเงินรายวัน', href: '/backend/reports/general/daily-payment' })
    if (items.length > 0) groups.push({ label: 'General Report', items })
  }

  groups.push({ label: 'Tools', items: [{ label: 'Report Builder', href: '/backend/reports/customize' }] })

  if (can(perms, BACKEND_FEATURES.REPORT_BACKOFFICE)) {
    groups.push({
      label: 'Backoffice Report',
      items: [
        { label: 'ยอดขายแยกตามสาขา', href: '/backend/reports/backoffice/branch-sale' },
        { label: 'ผลงานพนักงานขาย', href: '/backend/reports/backoffice/sale-counselor' },
        { label: 'Complimentary', href: '/backend/reports/backoffice/complimentary' },
        { label: 'ผลงาน Agent', href: '/backend/reports/backoffice/agent' },
        { label: 'ค่ามือแพทย์ (Consult)', href: '/backend/reports/backoffice/doctor-consult' },
        { label: 'ค่ามือแพทย์ (DF)', href: '/backend/reports/backoffice/doctor-df' },
        { label: 'ค่ามือผู้ช่วยแพทย์ (Therapist)', href: '/backend/reports/backoffice/therapist-task' },
        { label: 'รับชำระเงินรายวัน', href: '/backend/reports/backoffice/daily-payment' },
        { label: 'ประวัติการยกเลิกใบเสร็จ', href: '/backend/reports/backoffice/receipt-void-history' },
        { label: 'ประวัติการ Convert', href: '/backend/reports/backoffice/convert-history' },
      ],
    })
  }

  if (can(perms, BACKEND_FEATURES.REPORT_SPECIAL)) {
    const items: NavLeaf[] = []
    if (can(perms, BACKEND_FEATURES.REPORT_SPECIAL_CUSTOMERS))
      items.push({ label: 'ข้อมูลลูกค้า', href: '/backend/reports/special/customers' })
    items.push({ label: 'คงเหลือบริการ', href: '/backend/reports/special/servicebalance' })
    if (items.length > 0) groups.push({ label: 'Special Report', items })
  }

  if (groups.length === 0) return []
  return [{ label: 'รายงาน', icon: BarChart2, groups }]
}

function buildProductNav(perms: Set<AnyFeature>): NavSection[] {
  const sections: NavSection[] = []

  const skuGroups: NavGroup[] = [
    can(perms, BACKEND_FEATURES.SKU_SERVICE) ? {
      label: 'Service Type',
      items: [
        { label: 'Service Category', href: '/backend/skus/service/categories' },
        { label: 'Service Group', href: '/backend/skus/service/groups' },
        { label: 'Service Type', href: '/backend/skus/service/types' },
        { label: 'Service Management', href: '/backend/skus/service' },
        { label: 'Service Unit', href: '/backend/skus/service/units' },
        { label: 'Task Group', href: '/backend/skus/service/task-groups' },
        { label: 'Task Management', href: '/backend/skus/service/tasks' },
      ],
    } : null,
    can(perms, BACKEND_FEATURES.SKU_PRODUCT) ? {
      label: 'Product Type',
      items: [
        { label: 'Product Category', href: '/backend/skus/product/categories' },
        { label: 'Product Group', href: '/backend/skus/product/groups' },
        { label: 'Product Type', href: '/backend/skus/product/types' },
        { label: 'Product Management', href: '/backend/skus/product' },
        { label: 'Product Unit', href: '/backend/skus/product/units' },
      ],
    } : null,
    can(perms, BACKEND_FEATURES.SKU_AMOUNT) ? {
      label: 'Amount Type',
      items: [
        { label: 'Amount Category', href: '/backend/skus/amount/categories' },
        { label: 'Amount Group', href: '/backend/skus/amount/groups' },
        { label: 'Amount Type', href: '/backend/skus/amount/types' },
        { label: 'Amount Management', href: '/backend/skus/amount' },
      ],
    } : null,
  ].filter(Boolean) as NavGroup[]

  if (skuGroups.length > 0) sections.push({ label: 'SKU', icon: Package, groups: skuGroups })

  if (can(perms, BACKEND_FEATURES.BUNDLE)) {
    sections.push({
      label: 'Bundle', icon: Boxes, groups: [
        {
          label: 'จัดการ Bundle',
          items: [
            { label: 'Bundle Management', href: '/backend/bundle/management' },
          ],
        },
        {
          label: 'หมวดหมู่',
          items: [
            { label: 'Bundle Category', href: '/backend/bundle/categories' },
            { label: 'Bundle Group', href: '/backend/bundle/groups' },
            { label: 'Bundle Type', href: '/backend/bundle/types' },
          ],
        },
      ],
    })
  }

  if (can(perms, BACKEND_FEATURES.POS_SETTINGS)) {
    sections.push({
      label: 'ตั้งค่า POS', icon: SlidersHorizontal, groups: [{
        label: 'POS',
        items: [
          { label: 'Therapist', href: '/backend/settings/clinic-staff/therapist' },
          { label: 'Agency', href: '/backend/settings/clinic-staff/agency' },
          {
            label: 'Doctor', children: [
              { label: 'Doctor Group', href: '/backend/settings/clinic-staff/doctor/doctorgroup' },
              { label: 'Doctor Management', href: '/backend/settings/clinic-staff/doctor/doctormanagement' },
            ],
          },
          { label: 'Payment Channels', href: '/backend/settings/payment-channels' },
          { label: 'Complimentary Types', href: '/backend/settings/complimentary-types' },
          { label: 'ตั้งค่าใบเสร็จ', href: '/backend/settings/receipt' },
        ],
      }],
    })
  }

  return sections
}

function buildImportNav(perms: Set<AnyFeature>): NavSection[] {
  if (!can(perms, BACKEND_FEATURES.IMPORT)) return []
  const items: NavLeaf[] = []
  if (can(perms, BACKEND_FEATURES.IMPORT_HN)) items.push({ label: 'Import HN', href: '/backend/import/hn' })
  if (can(perms, BACKEND_FEATURES.IMPORT_SERVICE)) items.push({ label: 'Import Service Type', href: '/backend/import/service-type' })
  if (can(perms, BACKEND_FEATURES.IMPORT_PRODUCT)) items.push({ label: 'Import Product Type', href: '/backend/import/product-type' })
  if (can(perms, BACKEND_FEATURES.IMPORT_AMOUNT)) items.push({ label: 'Import Amount Type', href: '/backend/import/amount-type' })
  if (items.length === 0) return []
  return [{ label: 'Import', icon: Upload, groups: [{ label: 'นำเข้าข้อมูล', items }] }]
}

function buildCustomerNav(perms: Set<AnyFeature>): NavSection[] {
  if (!can(perms, BACKEND_FEATURES.CUSTOMER_MANAGEMENT)) return []
  const items: NavLeaf[] = []
  if (can(perms, BACKEND_FEATURES.CUSTOMER_VOID)) items.push({ label: 'Void ธุรกรรม', href: '/backend/customer/void' })
  if (can(perms, BACKEND_FEATURES.CUSTOMER_CONVERT)) items.push({ label: 'Convert ธุรกรรม', href: '/backend/customer/convert' })
  if (items.length === 0) return []
  return [{ label: 'Customer System', icon: Ban, groups: [{ label: 'Transaction Management', items }] }]
}

function ExpandableSection({ section, pathname }: { section: NavSection; pathname: string }) {
  const itemActive = (item: NavItem) =>
    'href' in item ? pathname.startsWith(item.href) : item.children.some(c => pathname.startsWith(c.href))
  const isUnderSection = section.groups.some(g => g.items.some(itemActive))
  const [open, setOpen] = useState(isUnderSection)
  const activeGroup = section.groups.find(g => g.items.some(itemActive))?.label ?? ''

  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
          isUnderSection ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        }`}
      >
        <section.icon size={16} className="flex-shrink-0" />
        <span className="flex-1 text-left">{section.label}</span>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>

      {open && (
        <div className="mt-1 ml-4 space-y-1">
          {section.groups.map(group => (
            <ExpandableGroup key={group.label} group={group} pathname={pathname} defaultOpen={group.label === activeGroup} />
          ))}
        </div>
      )}
    </div>
  )
}

function NavParentItem({ item, pathname }: { item: NavParent; pathname: string }) {
  const isActive = item.children.some(c => pathname.startsWith(c.href))
  const [open, setOpen] = useState(isActive)
  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
          isActive ? 'text-white font-medium' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
        }`}
      >
        <span className="flex-1 text-left">{item.label}</span>
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {open && (
        <div className="ml-3 mt-0.5 space-y-0.5">
          {item.children.map(child => {
            const active = pathname === child.href
            return (
              <Link
                key={child.href}
                href={child.href}
                className={`block rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  active ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {child.label}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ExpandableGroup({ group, pathname, defaultOpen }: { group: NavGroup; pathname: string; defaultOpen: boolean }) {
  const isActive = group.items.some(item =>
    'href' in item ? pathname.startsWith(item.href) : item.children.some(c => pathname.startsWith(c.href))
  )
  const [open, setOpen] = useState(defaultOpen || isActive)

  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold tracking-wide uppercase transition-colors ${
          isActive ? 'text-indigo-300' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <span className="flex-1 text-left">{group.label}</span>
        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
      </button>

      {open && (
        <div className="ml-2 space-y-0.5">
          {group.items.map(item => {
            if ('children' in item) {
              return <NavParentItem key={item.label} item={item} pathname={pathname} />
            }
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-lg px-3 py-2 text-sm transition-colors ${
                  active ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function BackendLayout({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<{ full_name: string; username: string } | null>(null)
  const [perms, setPerms] = useState<Set<AnyFeature> | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [desktopCollapsed, setDesktopCollapsed] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (cancelled) return
      if (!user) { router.replace('/login'); return }

      const [{ data: userRow }, userPerms] = await Promise.all([
        supabase.from('users').select('full_name, username').eq('id', user.id).single(),
        loadUserPermissions(supabase, user.id),
      ])
      if (cancelled) return

      if (userRow) setProfile(userRow)

      if (!canAccessBackend(userPerms)) {
        router.replace('/frontend')
        return
      }
      setPerms(userPerms)
    }
    init()

    // React to sign-out / token refresh from other tabs or session expiry.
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

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  useEffect(() => {
    if (!perms || !can(perms, BACKEND_FEATURES.APPROVALS)) return
    const fetchCount = async () => {
      const res = await fetch('/api/approvals/pending-count')
      if (res.ok) {
        const d = await res.json()
        setPendingCount(d.count ?? 0)
      }
    }
    fetchCount()
    // Realtime push: any insert/update/delete on transactions refreshes the badge
    // instantly across users. Poll stays as a fallback if the socket drops.
    const supabase = createClient()
    const channel = supabase
      .channel('approvals-badge')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => fetchCount())
      .subscribe()
    const interval = setInterval(fetchCount, 60_000)
    // Instant badge update when approvals page approves/rejects, and on tab refocus
    const onFocus = () => { if (document.visibilityState === 'visible') fetchCount() }
    window.addEventListener('approvals-refresh', fetchCount)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(interval)
      supabase.removeChannel(channel)
      window.removeEventListener('approvals-refresh', fetchCount)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [perms])

  const reportSections = perms ? buildReportNav(perms) : []
  const sections = perms ? buildProductNav(perms) : []
  const importSections = perms ? buildImportNav(perms) : []
  const customerSections = perms ? buildCustomerNav(perms) : []

  const staticLinks = perms ? [
    { href: '/backend', label: 'ภาพรวม', icon: LayoutGrid },
    can(perms, BACKEND_FEATURES.BRANCHES) ? { href: '/backend/branches', label: 'สาขา', icon: GitBranch } : null,
    can(perms, BACKEND_FEATURES.APPROVALS) ? { href: '/backend/approvals', label: 'รออนุมัติ', icon: ClipboardCheck } : null,
  ].filter(Boolean) as { href: string; label: string; icon: React.ElementType }[] : []

  const permissionLinks = perms ? [
    can(perms, BACKEND_FEATURES.SALES_STAFF) ? { href: '/backend/sales-staff/usermanagement', label: 'จัดการข้อมูล User', icon: Users } : null,
    can(perms, BACKEND_FEATURES.USERS) ? { href: '/backend/users', label: 'จัดการสิทธิ์เข้าถึง', icon: Users } : null,
    can(perms, BACKEND_FEATURES.SALES_STAFF) ? { href: '/backend/sales-staff/userrole', label: 'จัดการ Role', icon: Users } : null,
  ].filter(Boolean) as { href: string; label: string; icon: React.ElementType }[] : []

  const Sidebar = () => (
    <aside className={`print:hidden ${desktopCollapsed ? 'w-12' : 'w-64'} bg-slate-900 text-white flex flex-col h-full overflow-hidden transition-[width] duration-200`}>
      <div className={`flex h-16 items-center ${desktopCollapsed ? 'justify-center' : 'justify-between'} px-4 border-b border-slate-700 flex-shrink-0`}>
        {!desktopCollapsed && (
          <div>
            <h2 className="text-lg font-bold">Medis Cloud</h2>
            <span className="text-xs text-slate-400">Backend</span>
          </div>
        )}
        <div className={`flex items-center ${desktopCollapsed ? '' : 'gap-1.5 text-xs text-slate-400'}`}>
          {!desktopCollapsed && (
            <>
              <UserCircle size={15} />
              <span className="truncate max-w-[80px]">{profile?.full_name ?? '...'}</span>
            </>
          )}
          <button
            onClick={() => setDesktopCollapsed(c => !c)}
            className={`${desktopCollapsed ? '' : 'ml-2'} p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors`}
          >
            {desktopCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </div>

      {!desktopCollapsed && (
        <>
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {staticLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href
              const isApprovals = href === '/backend/approvals'
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    active ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon size={16} />
                  <span className="flex-1">{label}</span>
                  {isApprovals && pendingCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-full bg-red-500 text-white text-xs font-bold">
                      {pendingCount > 99 ? '99+' : pendingCount}
                    </span>
                  )}
                </Link>
              )
            })}

            {reportSections.length > 0 && (
              <>
                <div className="pt-2 pb-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">รายงาน</p>
                </div>
                {reportSections.map(section => (
                  <ExpandableSection key={section.label} section={section} pathname={pathname} />
                ))}
              </>
            )}

            {sections.length > 0 && (
              <>
                <div className="pt-2 pb-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">สินค้า &amp; บริการ</p>
                </div>
                {sections.map(section => (
                  <ExpandableSection key={section.label} section={section} pathname={pathname} />
                ))}
              </>
            )}

            {importSections.length > 0 && (
              <>
                <div className="pt-2 pb-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">นำเข้าข้อมูล</p>
                </div>
                {importSections.map(section => (
                  <ExpandableSection key={section.label} section={section} pathname={pathname} />
                ))}
              </>
            )}

            {customerSections.length > 0 && (
              <>
                <div className="pt-2 pb-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Customer System</p>
                </div>
                {customerSections.map(section => (
                  <ExpandableSection key={section.label} section={section} pathname={pathname} />
                ))}
              </>
            )}

            {permissionLinks.length > 0 && (
              <>
                <div className="pt-2 pb-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Permission</p>
                </div>
                {permissionLinks.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon size={16} />
                      {label}
                    </Link>
                  )
                })}
              </>
            )}
          </nav>

          <div className="border-t border-slate-700 p-3 space-y-2 flex-shrink-0">
            {canAccessFrontend(perms) && (
            <button
              onClick={() => router.push('/select-portal')}
              className="w-full rounded-lg bg-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-600 transition-colors"
            >
              เปลี่ยนระบบ
            </button>
            )}
            <button
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-900/40 px-4 py-2 text-sm text-red-400 hover:bg-red-900/60 transition-colors"
            >
              <LogOut size={14} />
              ออกจากระบบ
            </button>
          </div>
        </>
      )}
    </aside>
  )

  return (
    <div className="flex h-screen bg-gray-100 overflow-hidden">
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <div className="hidden md:flex flex-shrink-0">
        <Sidebar />
      </div>

      {sidebarOpen && (
        <div className="fixed inset-y-0 left-0 z-30 flex md:hidden">
          <Sidebar />
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="print:hidden flex md:hidden h-14 items-center gap-3 border-b bg-slate-900 px-4">
          <button onClick={() => setSidebarOpen(true)} className="text-white">
            <Menu size={20} />
          </button>
          <span className="text-sm font-bold text-white">Medis Cloud Backend</span>
        </header>

        <main className="flex-1 overflow-auto">
          {perms === null ? (
            <div className="flex h-full items-center justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
            </div>
          ) : children}
        </main>
      </div>
    </div>
  )
}
