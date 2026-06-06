'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { DashboardRegistry, FULL_WIDTH_KEYS, type DashboardContext } from '@/lib/dashboard-registry'

interface Branch { id: string; name: string; code: string }
interface UserLayout { id: string; sort_order: number; dashboard_key: string; dashboard_name: string }

function today(): string { return new Date().toISOString().slice(0, 10) }
function firstOfMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
function bkkDate(isoStr: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(isoStr))
}
function fmtDate(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export default function BackendDashboard() {
  const [dateFrom, setDateFrom] = useState(firstOfMonth())
  const [dateTo, setDateTo] = useState(today())
  const [branchId, setBranchId] = useState('')
  const [branches, setBranches] = useState<Branch[]>([])
  const [layouts, setLayouts] = useState<UserLayout[] | null>(null)
  const [loading, setLoading] = useState(true)

  // Stat cards
  const [hnCount, setHnCount] = useState<number | null>(null)
  const [opdCount, setOpdCount] = useState<number | null>(null)
  const [totalRevenue, setTotalRevenue] = useState<number | null>(null)
  const [totalTx, setTotalTx] = useState<number | null>(null)
  const [newMemberCount, setNewMemberCount] = useState<number | null>(null)

  // Bar charts
  const [branchData, setBranchData] = useState<{ branch: string; revenue: number; count: number }[]>([])
  const [branchAllocData, setBranchAllocData] = useState<{ branch: string; revenue: number; count: number }[]>([])
  const [branchCashData, setBranchCashData] = useState<{ branch: string; revenue: number; count: number }[]>([])
  const [sellerData, setSellerData] = useState<{ seller: string; revenue: number; count: number }[]>([])
  const [serviceCategoryData, setServiceCategoryData] = useState<{ category: string; revenue: number; count: number }[]>([])
  const [productCategoryData, setProductCategoryData] = useState<{ category: string; revenue: number; count: number }[]>([])
  const [paymentBreakdownData, setPaymentBreakdownData] = useState<{ channel: string; amount: number; count: number }[]>([])
  const [agencyData, setAgencyData] = useState<{ agency: string; revenue: number; count: number }[]>([])

  // Line chart
  const [revenueTrendData, setRevenueTrendData] = useState<{ date: string; cash: number; transfer: number; credit: number; wallet: number }[]>([])

  // ── Mount: load layouts + branches + HN ───────────────────────────────────
  useEffect(() => {
    const sb = createClient()
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLayouts([]); return }
      const { data: layoutRows } = await sb
        .from('user_dashboard_layouts')
        .select('id, sort_order, dashboards(dashboard_key, name)')
        .eq('user_id', user.id)
        .order('sort_order', { ascending: true })

      const mapped = (layoutRows ?? []).map((r: {
        id: string; sort_order: number
        dashboards: { dashboard_key: string; name: string } | { dashboard_key: string; name: string }[] | null
      }) => {
        const d = Array.isArray(r.dashboards) ? r.dashboards[0] : r.dashboards
        return { id: r.id, sort_order: r.sort_order, dashboard_key: d?.dashboard_key ?? '', dashboard_name: d?.name ?? '' }
      }).filter(r => r.dashboard_key)
      setLayouts(mapped)
    })
    sb.from('branches').select('id, name, code').order('name').then(({ data }) => setBranches(data ?? []))
    sb.from('members').select('id', { count: 'exact', head: true }).then(({ count }) => setHnCount(count ?? 0))
  }, [])

  // ── Filter change: reload chart data ─────────────────────────────────────
  useEffect(() => {
    if (!layouts) return
    const sb = createClient()
    const from = `${dateFrom}T00:00:00+00:00`
    const to = `${dateTo}T23:59:59+00:00`
    setLoading(true)

    const vis = new Set(layouts.map(l => l.dashboard_key))
    const promises: PromiseLike<void>[] = []

    // ── OPD count ──────────────────────────────────────────────────────────
    if (vis.has('opd_count')) {
      let q = sb.from('opd_visits').select('member_id', { count: 'exact', head: true })
        .is('cancelled_at', null).gte('created_at', from).lte('created_at', to)
      if (branchId) q = q.eq('branch_id', branchId)
      promises.push(q.then(({ count }) => { setOpdCount(count ?? 0) }))
    }

    // ── New members ────────────────────────────────────────────────────────
    if (vis.has('new_member_count')) {
      promises.push(
        sb.from('members').select('id', { count: 'exact', head: true })
          .gte('created_at', from).lte('created_at', to)
          .then(({ count }) => { setNewMemberCount(count ?? 0) })
      )
    }

    // ── Revenue block (needs confirmed transactions) ───────────────────────
    const needRevenue =
      vis.has('revenue_total') || vis.has('tx_count') ||
      vis.has('revenue_branch') || vis.has('revenue_seller') || vis.has('revenue_branch_alloc') ||
      vis.has('service_category_chart') || vis.has('service_category_pie') ||
      vis.has('product_category_chart') || vis.has('branch_cash_performance') ||
      vis.has('revenue_payment_breakdown') || vis.has('revenue_trend_line')

    if (needRevenue) {
      promises.push((async () => {
        // ── 1. Fetch transactions ──────────────────────────────────────────
        type TxRow = { id: string; total: number; created_at: string; branches: { name: string } | null }
        let q = sb.from('transactions')
          .select('id, total, created_at, branches(name)')
          .eq('status', 'confirmed').gte('created_at', from).lte('created_at', to)
        if (branchId) q = q.eq('branch_id', branchId)
        const { data } = await q
        const rows = (data ?? []) as TxRow[]

        setTotalRevenue(rows.reduce((s, r) => s + (r.total ?? 0), 0))
        setTotalTx(rows.length)

        // รายได้ตามสาขาที่คีย์
        const branchMap = new Map<string, { branch: string; revenue: number; count: number }>()
        for (const r of rows) {
          const name = r.branches?.name ?? 'Unknown'
          const prev = branchMap.get(name) ?? { branch: name, revenue: 0, count: 0 }
          branchMap.set(name, { ...prev, revenue: prev.revenue + (r.total ?? 0), count: prev.count + 1 })
        }
        setBranchData([...branchMap.values()].sort((a, b) => b.revenue - a.revenue))

        const txIds = rows.map(r => r.id)
        if (txIds.length === 0) {
          setSellerData([]); setAgencyData([]); setBranchAllocData([]); setServiceCategoryData([])
          setProductCategoryData([]); setBranchCashData([]); setPaymentBreakdownData([])
          setRevenueTrendData([])
          return
        }

        // ── 2. Parallel: items + payments ─────────────────────────────────
        const needItems =
          vis.has('revenue_seller') || vis.has('revenue_agency') || vis.has('service_category_combo') ||
          vis.has('service_category_chart') || vis.has('service_category_pie') ||
          vis.has('product_category_chart')
        const needPayments =
          vis.has('branch_cash_performance') || vis.has('revenue_payment_breakdown') ||
          vis.has('revenue_trend_line') || vis.has('revenue_seller') || vis.has('revenue_agency')
        const needBranchAllocs =
          vis.has('revenue_branch_alloc') || vis.has('branch_cash_performance')

        type ItemRow = {
          id: string; transaction_id: string
          net_amount: number; subtotal: number
          category_name: string; sku_kind: string; payment_cash: number
        }
        type PayRow = { transaction_id: string; channel_type: string; amount: number }
        type BranchAllocRow = { transaction_id: string; branch_name: string; share_pct: number }

        const [itemResult, payResult, branchAllocResult] = await Promise.all([
          needItems
            ? sb.from('transaction_items')
                .select('id, transaction_id, net_amount, subtotal, category_name, sku_kind, payment_cash')
                .in('transaction_id', txIds)
            : Promise.resolve({ data: null as ItemRow[] | null }),
          needPayments
            ? sb.from('transaction_payments')
                .select('transaction_id, channel_type, amount')
                .in('transaction_id', txIds)
                .not('is_complimentary', 'eq', true)
            : Promise.resolve({ data: null as PayRow[] | null }),
          needBranchAllocs
            ? sb.from('transaction_branches')
                .select('transaction_id, branch_name, share_pct')
                .in('transaction_id', txIds)
            : Promise.resolve({ data: null as BranchAllocRow[] | null }),
        ])

        const items = (itemResult.data ?? []) as ItemRow[]
        const payments = (payResult.data ?? []) as PayRow[]
        const branchAllocs = (branchAllocResult.data ?? []) as BranchAllocRow[]

        // Group branchAllocs by txId
        const branchAllocByTx = new Map<string, BranchAllocRow[]>()
        for (const b of branchAllocs) {
          const arr = branchAllocByTx.get(b.transaction_id) ?? []
          arr.push(b); branchAllocByTx.set(b.transaction_id, arr)
        }

        // Cash ratio per tx: cashSum(cash/credit/transfer) / allPaid  (same as report-utils)
        const CASH_TYPES_SET = new Set(['cash', 'credit', 'transfer'])
        const txCashRatioMap = new Map<string, number>()
        if (needPayments) {
          const txPayMap = new Map<string, { all: number; cash: number }>()
          for (const p of payments) {
            const prev = txPayMap.get(p.transaction_id) ?? { all: 0, cash: 0 }
            txPayMap.set(p.transaction_id, {
              all: prev.all + p.amount,
              cash: prev.cash + (CASH_TYPES_SET.has(p.channel_type) ? p.amount : 0),
            })
          }
          for (const [txId, { all, cash }] of txPayMap) {
            txCashRatioMap.set(txId, all > 0 ? cash / all : 0)
          }
        }

        // ── 3. Process items ───────────────────────────────────────────────

        // Service Category (Cash only via payment_cash)
        if (vis.has('service_category_chart') || vis.has('service_category_pie') || vis.has('service_category_combo')) {
          const catMap = new Map<string, { category: string; revenue: number; count: number }>()
          for (const r of items) {
            if (r.sku_kind !== 'service') continue
            const name = r.category_name || 'ไม่ระบุ'
            const prev = catMap.get(name) ?? { category: name, revenue: 0, count: 0 }
            catMap.set(name, { ...prev, revenue: prev.revenue + (r.payment_cash ?? 0), count: prev.count + 1 })
          }
          setServiceCategoryData(
            [...catMap.values()].filter(v => v.revenue > 0).sort((a, b) => b.revenue - a.revenue)
          )
        }

        // Product Category (net_amount)
        if (vis.has('product_category_chart')) {
          const catMap = new Map<string, { category: string; revenue: number; count: number }>()
          for (const r of items) {
            if (r.sku_kind !== 'product') continue
            const name = r.category_name || 'ไม่ระบุ'
            const prev = catMap.get(name) ?? { category: name, revenue: 0, count: 0 }
            catMap.set(name, { ...prev, revenue: prev.revenue + (r.net_amount ?? 0), count: prev.count + 1 })
          }
          setProductCategoryData([...catMap.values()].sort((a, b) => b.revenue - a.revenue))
        }

        // Seller + Agency data — uses cashRatio × net_amount × share_pct
        const needStaff = (vis.has('revenue_seller') || vis.has('revenue_agency')) && items.length > 0
        if (needStaff) {
          const itemMap = new Map(items.map(i => [i.id, i]))
          const itemIds = items.map(i => i.id)

          type StaffRow = { staff_name: string; share_pct: number; transaction_item_id: string; agency_id: string | null }
          const { data: staffData } = await sb.from('transaction_item_staff')
            .select('staff_name, share_pct, transaction_item_id, agency_id')
            .in('role', ['sales', 'agency'])
            .in('transaction_item_id', itemIds)

          const staffByItem = new Map<string, StaffRow[]>()
          for (const s of (staffData ?? []) as StaffRow[]) {
            const arr = staffByItem.get(s.transaction_item_id) ?? []
            arr.push(s); staffByItem.set(s.transaction_item_id, arr)
          }

          const sellerMap = new Map<string, { seller: string; revenue: number; txSet: Set<string> }>()
          const agencyMap = new Map<string, { agency: string; revenue: number; count: number }>()

          for (const [itemId, entries] of staffByItem) {
            const item = itemMap.get(itemId)
            if (!item) continue
            const cashRatio = txCashRatioMap.get(item.transaction_id) ?? 0
            const itemPerf = (item.net_amount > 0 ? item.net_amount : item.subtotal) * cashRatio
            const txId = item.transaction_id

            for (const s of entries) {
              const perf = Math.round(itemPerf * s.share_pct / 100 * 100) / 100
              if (s.agency_id) {
                // Agency entry
                if (vis.has('revenue_agency')) {
                  const name = s.staff_name || 'Unknown'
                  const prev = agencyMap.get(name) ?? { agency: name, revenue: 0, count: 0 }
                  agencyMap.set(name, { ...prev, revenue: Math.round((prev.revenue + perf) * 100) / 100, count: prev.count + 1 })
                }
              } else {
                // Staff entry
                if (vis.has('revenue_seller')) {
                  const prev = sellerMap.get(s.staff_name) ?? { seller: s.staff_name, revenue: 0, txSet: new Set<string>() }
                  const txSet = new Set(prev.txSet); txSet.add(txId)
                  sellerMap.set(s.staff_name, { seller: s.staff_name, revenue: Math.round((prev.revenue + perf) * 100) / 100, txSet })
                }
              }
            }
          }

          if (vis.has('revenue_seller'))
            setSellerData([...sellerMap.values()].map(v => ({ seller: v.seller, revenue: v.revenue, count: v.txSet.size })).sort((a, b) => b.revenue - a.revenue))
          if (vis.has('revenue_agency'))
            setAgencyData([...agencyMap.values()].sort((a, b) => b.revenue - a.revenue))
        }

        // Branch alloc (total × share_pct)
        if (vis.has('revenue_branch_alloc')) {
          const txTotalMap = new Map(rows.map(r => [r.id, r.total ?? 0]))
          const totals = new Map<string, { branch: string; revenue: number; count: number }>()
          for (const [txId, branches] of branchAllocByTx) {
            const txTotal = txTotalMap.get(txId) ?? 0
            const floored = branches.map(b => Math.floor(txTotal * b.share_pct / 100 * 100) / 100)
            const rem = Math.round((txTotal - floored.reduce((a, x) => a + x, 0)) * 100) / 100
            let maxIdx = 0
            branches.forEach((b, i) => { if (b.share_pct > branches[maxIdx].share_pct) maxIdx = i })
            floored[maxIdx] = Math.round((floored[maxIdx] + rem) * 100) / 100
            branches.forEach((b, i) => {
              const prev = totals.get(b.branch_name) ?? { branch: b.branch_name, revenue: 0, count: 0 }
              totals.set(b.branch_name, { branch: b.branch_name, revenue: Math.round((prev.revenue + floored[i]) * 100) / 100, count: prev.count + 1 })
            })
          }
          setBranchAllocData([...totals.values()].sort((a, b) => b.revenue - a.revenue))
        }

        // ── 4. Process payments ────────────────────────────────────────────

        if (payments.length > 0) {
          const txDateMap = new Map(rows.map(r => [r.id, bkkDate(r.created_at)]))

          // Branch cash performance: SUM(cash) × share_pct per branch
          if (vis.has('branch_cash_performance')) {
            // cash paid per transaction
            const txCashMap = new Map<string, number>()
            for (const p of payments) {
              if (p.channel_type !== 'cash') continue
              txCashMap.set(p.transaction_id, (txCashMap.get(p.transaction_id) ?? 0) + p.amount)
            }
            const cashMap = new Map<string, { branch: string; revenue: number; count: number }>()
            for (const [txId, branches] of branchAllocByTx) {
              const cashTotal = txCashMap.get(txId) ?? 0
              if (!cashTotal) continue
              const floored = branches.map(b => Math.floor(cashTotal * b.share_pct / 100 * 100) / 100)
              const rem = Math.round((cashTotal - floored.reduce((a, x) => a + x, 0)) * 100) / 100
              let maxIdx = 0
              branches.forEach((b, i) => { if (b.share_pct > branches[maxIdx].share_pct) maxIdx = i })
              floored[maxIdx] = Math.round((floored[maxIdx] + rem) * 100) / 100
              branches.forEach((b, i) => {
                const bn = b.branch_name || 'Unknown'
                const prev = cashMap.get(bn) ?? { branch: bn, revenue: 0, count: 0 }
                cashMap.set(bn, { ...prev, revenue: Math.round((prev.revenue + floored[i]) * 100) / 100, count: prev.count + 1 })
              })
            }
            setBranchCashData([...cashMap.values()].sort((a, b) => b.revenue - a.revenue))
          }

          // Payment breakdown
          if (vis.has('revenue_payment_breakdown')) {
            const typeMap = new Map<string, { channel: string; amount: number; count: number }>()
            const labels: Record<string, string> = { cash: 'Cash', transfer: 'Transfer', credit: 'Credit', wallet: 'Wallet' }
            for (const p of payments) {
              const key = p.channel_type
              const label = labels[key] ?? key
              const prev = typeMap.get(key) ?? { channel: label, amount: 0, count: 0 }
              typeMap.set(key, { ...prev, amount: prev.amount + p.amount, count: prev.count + 1 })
            }
            const order = ['cash', 'transfer', 'credit', 'wallet']
            setPaymentBreakdownData([
              ...order.filter(k => typeMap.has(k)).map(k => typeMap.get(k)!),
              ...[...typeMap.entries()].filter(([k]) => !order.includes(k)).map(([, v]) => v),
            ])
          }

          // Revenue trend line
          if (vis.has('revenue_trend_line')) {
            type DayData = { date: string; cash: number; transfer: number; credit: number; wallet: number }
            const dayMap = new Map<string, DayData>()
            for (const p of payments) {
              const iso = txDateMap.get(p.transaction_id)
              if (!iso) continue
              const d = dayMap.get(iso) ?? { date: iso, cash: 0, transfer: 0, credit: 0, wallet: 0 }
              const u = { ...d }
              if (p.channel_type === 'cash') u.cash += p.amount
              else if (p.channel_type === 'transfer') u.transfer += p.amount
              else if (p.channel_type === 'credit') u.credit += p.amount
              else if (p.channel_type === 'wallet') u.wallet += p.amount
              dayMap.set(iso, u)
            }
            setRevenueTrendData(
              [...dayMap.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([iso, d]) => ({ ...d, date: fmtDate(iso) }))
            )
          }
        }
      })())
    }

    Promise.all(promises).finally(() => setLoading(false))
  }, [dateFrom, dateTo, branchId, layouts])

  const ctx: DashboardContext = {
    dateFrom, dateTo, branchId, loading,
    hnCount, opdCount, totalRevenue, totalTx, newMemberCount,
    branchData, branchAllocData, branchCashData,
    sellerData, serviceCategoryData, productCategoryData,
    paymentBreakdownData, revenueTrendData, agencyData,
  }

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

      {/* Loading skeleton */}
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
