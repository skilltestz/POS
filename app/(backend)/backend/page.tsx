'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { DashboardRegistry, FULL_WIDTH_KEYS, type DashboardContext } from '@/lib/dashboard-registry'

interface Branch { id: string; name: string; code: string }
interface UserLayout { id: string; sort_order: number; dashboard_key: string; dashboard_name: string }

function today(): string {
  return new Date().toISOString().slice(0, 10)
}
function firstOfMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

export default function BackendDashboard() {
  const [dateFrom, setDateFrom] = useState(firstOfMonth())
  const [dateTo, setDateTo] = useState(today())
  const [branchId, setBranchId] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])

  const [layouts, setLayouts] = useState<UserLayout[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [hnCount, setHnCount] = useState<number | null>(null)
  const [opdCount, setOpdCount] = useState<number | null>(null)
  const [totalRevenue, setTotalRevenue] = useState<number | null>(null)
  const [totalTx, setTotalTx] = useState<number | null>(null)
  const [branchData, setBranchData] = useState<{ branch: string; revenue: number; count: number }[]>([])
  const [branchAllocData, setBranchAllocData] = useState<{ branch: string; revenue: number; count: number }[]>([])
  const [sellerData, setSellerData] = useState<{ seller: string; revenue: number; count: number }[]>([])

  // Initial mount: load user layouts + branches + HN
  useEffect(() => {
    const sb = createClient()
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLayouts([]); return }
      const { data: layoutRows } = await sb
        .from('user_dashboard_layouts')
        .select('id, sort_order, dashboards(dashboard_key, name)')
        .eq('user_id', user.id)
        .order('sort_order', { ascending: true })

      const mapped = (layoutRows ?? []).map((r: { id: string; sort_order: number; dashboards: { dashboard_key: string; name: string } | { dashboard_key: string; name: string }[] | null }) => {
        const d = Array.isArray(r.dashboards) ? r.dashboards[0] : r.dashboards
        return { id: r.id, sort_order: r.sort_order, dashboard_key: d?.dashboard_key ?? '', dashboard_name: d?.name ?? '' }
      }).filter(r => r.dashboard_key)
      setLayouts(mapped)
    })

    sb.from('branches').select('id, name, code').order('name').then(({ data }) => {
      setBranches(data ?? [])
    })
    sb.from('members').select('id', { count: 'exact', head: true }).then(({ count }) => {
      setHnCount(count ?? 0)
    })
  }, [])

  // Reload date-filtered data on filter change
  useEffect(() => {
    if (!layouts) return
    const sb = createClient()
    const from = `${dateFrom}T00:00:00+00:00`
    const to = `${dateTo}T23:59:59+00:00`
    setLoading(true)

    const visibleKeys = new Set(layouts.map(l => l.dashboard_key))
    const promises: Promise<void>[] = []

    if (visibleKeys.has('opd_count')) {
      let q = sb.from('opd_visits').select('member_id', { count: 'exact', head: true })
        .is('cancelled_at', null).gte('created_at', from).lte('created_at', to)
      if (branchId) q = q.eq('branch_id', branchId)
      promises.push(q.then(({ count }) => { setOpdCount(count ?? 0) }))
    }

    const needRevenue = visibleKeys.has('revenue_total') || visibleKeys.has('tx_count') ||
                        visibleKeys.has('revenue_branch') || visibleKeys.has('revenue_seller') ||
                        visibleKeys.has('revenue_branch_alloc')
    if (needRevenue) {
      promises.push((async () => {
        type TxRow = { id: string; total: number; branches: { name: string } | null }
        let q = sb.from('transactions')
          .select('id, total, branches(name)')
          .eq('status', 'confirmed').gte('created_at', from).lte('created_at', to)
        if (branchId) q = q.eq('branch_id', branchId)
        const { data } = await q
        const rows = (data ?? []) as TxRow[]

        setTotalRevenue(rows.reduce((s, r) => s + (r.total ?? 0), 0))
        setTotalTx(rows.length)

        // รายได้ตามสาขาที่คีย์ — by transactions.branch_id
        const branchMap = new Map<string, { branch: string; revenue: number; count: number }>()
        for (const r of rows) {
          const name = r.branches?.name ?? 'Unknown'
          const prev = branchMap.get(name) ?? { branch: name, revenue: 0, count: 0 }
          branchMap.set(name, { ...prev, revenue: prev.revenue + (r.total ?? 0), count: prev.count + 1 })
        }
        setBranchData(Array.from(branchMap.values()).sort((a, b) => b.revenue - a.revenue))

        const txIds = rows.map(r => r.id)
        const txTotalMap = new Map(rows.map(r => [r.id, r.total ?? 0]))

        if (txIds.length === 0) {
          setSellerData([])
          setBranchAllocData([])
          return
        }

        // Fetch transaction_items for alloc base amounts
        type ItemRow = { id: string; transaction_id: string; net_amount: number; subtotal: number }
        const { data: itemData } = await sb.from('transaction_items')
          .select('id, transaction_id, net_amount, subtotal')
          .in('transaction_id', txIds)
        const itemMap = new Map((itemData ?? []).map(i => [i.id, i as ItemRow]))
        const itemIds = (itemData ?? []).map(i => i.id)

        // รายได้ตามเซลล์ (POS) — by transaction_item_staff where role='sales'
        type StaffRow = { staff_name: string; share_pct: number; transaction_item_id: string }
        const sellerAllocMap = new Map<string, { seller: string; revenue: number; txIds: Set<string> }>()
        if (itemIds.length > 0) {
          const { data: staffData } = await sb.from('transaction_item_staff')
            .select('staff_name, share_pct, transaction_item_id')
            .eq('role', 'sales')
            .in('transaction_item_id', itemIds)

          const staffByItem = new Map<string, StaffRow[]>()
          for (const s of (staffData ?? []) as StaffRow[]) {
            const arr = staffByItem.get(s.transaction_item_id) ?? []
            arr.push(s)
            staffByItem.set(s.transaction_item_id, arr)
          }

          for (const [itemId, entries] of staffByItem) {
            const item = itemMap.get(itemId)
            if (!item) continue
            const itemTotal = item.net_amount > 0 ? item.net_amount : item.subtotal
            const txId = item.transaction_id

            // Largest Remainder Method — floor to 2dp, assign remainder to highest share_pct
            const floored = entries.map(s => Math.floor(itemTotal * s.share_pct / 100 * 100) / 100)
            const sumFloored = floored.reduce((a, b) => a + b, 0)
            const remainder = Math.round((itemTotal - sumFloored) * 100) / 100
            let maxIdx = 0
            entries.forEach((s, i) => { if (s.share_pct > entries[maxIdx].share_pct) maxIdx = i })
            floored[maxIdx] = Math.round((floored[maxIdx] + remainder) * 100) / 100

            entries.forEach((s, i) => {
              const prev = sellerAllocMap.get(s.staff_name) ?? { seller: s.staff_name, revenue: 0, txIds: new Set<string>() }
              const newTxIds = new Set(prev.txIds)
              newTxIds.add(txId)
              sellerAllocMap.set(s.staff_name, {
                seller: s.staff_name,
                revenue: Math.round((prev.revenue + floored[i]) * 100) / 100,
                txIds: newTxIds,
              })
            })
          }
        }
        setSellerData(
          Array.from(sellerAllocMap.values())
            .map(v => ({ seller: v.seller, revenue: v.revenue, count: v.txIds.size }))
            .sort((a, b) => b.revenue - a.revenue)
        )

        // รายได้ตามสัดส่วนสาขา — by transaction_branches.share_pct × transactions.total
        type BranchAllocRow = { branch_name: string; share_pct: number; transaction_id: string }
        const { data: branchAllocRows } = await sb.from('transaction_branches')
          .select('branch_name, share_pct, transaction_id')
          .in('transaction_id', txIds)

        const branchAllocByTx = new Map<string, BranchAllocRow[]>()
        for (const b of (branchAllocRows ?? []) as BranchAllocRow[]) {
          const arr = branchAllocByTx.get(b.transaction_id) ?? []
          arr.push(b)
          branchAllocByTx.set(b.transaction_id, arr)
        }

        const branchAllocTotals = new Map<string, { branch: string; revenue: number; count: number }>()
        for (const [txId, branches] of branchAllocByTx) {
          const txTotal = txTotalMap.get(txId) ?? 0
          const floored = branches.map(b => Math.floor(txTotal * b.share_pct / 100 * 100) / 100)
          const sumFloored = floored.reduce((a, b) => a + b, 0)
          const remainder = Math.round((txTotal - sumFloored) * 100) / 100
          let maxIdx = 0
          branches.forEach((b, i) => { if (b.share_pct > branches[maxIdx].share_pct) maxIdx = i })
          floored[maxIdx] = Math.round((floored[maxIdx] + remainder) * 100) / 100

          branches.forEach((b, i) => {
            const prev = branchAllocTotals.get(b.branch_name) ?? { branch: b.branch_name, revenue: 0, count: 0 }
            branchAllocTotals.set(b.branch_name, {
              branch: b.branch_name,
              revenue: Math.round((prev.revenue + floored[i]) * 100) / 100,
              count: prev.count + 1,
            })
          })
        }
        setBranchAllocData(Array.from(branchAllocTotals.values()).sort((a, b) => b.revenue - a.revenue))
      })())
    }

    Promise.all(promises).finally(() => setLoading(false))
  }, [dateFrom, dateTo, branchId, layouts])

  const ctx: DashboardContext = {
    dateFrom, dateTo, branchId, loading,
    hnCount, opdCount, totalRevenue, totalTx,
    newMemberCount: null,
    branchData, branchAllocData, branchCashData: [],
    sellerData,
    serviceCategoryData: [], productCategoryData: [],
    paymentBreakdownData: [], revenueTrendData: [],
  }

  // No dashboards configured → render a completely blank page.
  // Header, filters, and any UI chrome only appear once the user
  // (or their role) has at least one dashboard assigned.
  if (layouts !== null && layouts.length === 0) {
    return <div className="h-full" />
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header + Filters */}
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">ยอดขายที่อนุมัติแล้ว</p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">วันเริ่ม</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">วันสิ้นสุด</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">สาขา</label>
            <select value={branchId} onChange={e => setBranchId(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <option value="">ทุกสาขา</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <button onClick={() => { setDateFrom(firstOfMonth()); setDateTo(today()); setBranchId('') }}
            className="px-3 py-1.5 text-sm text-gray-500 border border-gray-300 rounded-md hover:bg-gray-50">MTD</button>
        </div>
      </div>

      {/* Loading state */}
      {layouts === null && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-32 bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {/* Dynamic grid */}
      {layouts !== null && layouts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {layouts.map(layout => {
            const Renderer = DashboardRegistry[layout.dashboard_key]
            if (!Renderer) return null
            const isFullWidth = FULL_WIDTH_KEYS.has(layout.dashboard_key)
            return (
              <div key={layout.id} className={isFullWidth ? 'md:col-span-2' : ''}>
                <Renderer ctx={ctx} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
