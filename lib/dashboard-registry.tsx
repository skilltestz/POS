'use client'

import { ReactNode } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts'

export interface DashboardContext {
  dateFrom: string
  dateTo: string
  branchId: string
  loading: boolean
  hnCount: number | null
  opdCount: number | null
  totalRevenue: number | null
  totalTx: number | null
  branchData: { branch: string; revenue: number; count: number }[]
  branchAllocData: { branch: string; revenue: number; count: number }[]
  sellerData: { seller: string; revenue: number; count: number }[]
  serviceCategoryData: { category: string; revenue: number; count: number }[]
  productCategoryData: { category: string; revenue: number; count: number }[]
}

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#14b8a6']

function fmt(n: number): string {
  return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n)
}

function StatCard({ label, value, sub, color = 'indigo' }: { label: string; value: string; sub?: string; color?: string }) {
  const textColor = color === 'emerald' ? 'text-emerald-600' : 'text-indigo-600'
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 h-full">
      <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${textColor}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BarTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-4 py-2 text-sm">
      <p className="font-semibold text-gray-700 mb-0.5">{label}</p>
      <p className="text-indigo-600">฿{fmt(payload[0].value)}</p>
      <p className="text-gray-400 text-xs">{payload[0].payload.count} รายการ</p>
    </div>
  )
}

function ChartCard({ title, data, keyField, loading, emptyText }: {
  title: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[]
  keyField: string
  loading: boolean
  emptyText?: string
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 h-full">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">{title}</h2>
      {loading ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">กำลังโหลด...</div>
      ) : data.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">{emptyText ?? 'ไม่มีข้อมูล'}</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey={keyField} tick={{ fontSize: 12, fill: '#6b7280' }} />
              <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<BarTooltip />} />
              <Bar dataKey="revenue" radius={[4, 4, 0, 0]} maxBarSize={60}>
                {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <table className="w-full text-sm mt-4">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left text-xs text-gray-500 font-medium pb-1.5">ชื่อ</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">รายการ</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">ยอด (฿)</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r, i) => (
                <tr key={r[keyField]} className="border-b border-gray-50">
                  <td className="py-1.5 flex items-center gap-2 text-gray-700">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                    {r[keyField]}
                  </td>
                  <td className="py-1.5 text-right text-gray-500">{r.count}</td>
                  <td className="py-1.5 text-right font-medium text-gray-900">{fmt(r.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

export function HnTotal({ ctx }: { ctx: DashboardContext }) {
  return <StatCard label="จำนวน HN ในระบบ" value={ctx.hnCount !== null ? fmt(ctx.hnCount) : '—'} sub="สมาชิกทั้งหมด" color="emerald" />
}

export function OpdCount({ ctx }: { ctx: DashboardContext }) {
  return <StatCard label="จำนวนลูกค้าเปิด OPD" value={ctx.loading ? '—' : fmt(ctx.opdCount ?? 0)} sub="ในช่วงเวลาที่เลือก" />
}

export function RevenueTotal({ ctx }: { ctx: DashboardContext }) {
  return <StatCard label="ยอดขายรวม" value={ctx.loading ? '—' : `฿${fmt(ctx.totalRevenue ?? 0)}`} />
}

export function TxCount({ ctx }: { ctx: DashboardContext }) {
  return <StatCard label="จำนวน Transaction" value={ctx.loading ? '—' : fmt(ctx.totalTx ?? 0)} />
}

export function RevenueBranch({ ctx }: { ctx: DashboardContext }) {
  return (
    <ChartCard title="รายได้ตามสาขาที่คีย์" data={ctx.branchData} keyField="branch" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
  )
}

export function RevenueBranchAlloc({ ctx }: { ctx: DashboardContext }) {
  return (
    <ChartCard title="รายได้ตามสัดส่วนสาขา" data={ctx.branchAllocData} keyField="branch" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
  )
}

export function RevenueSeller({ ctx }: { ctx: DashboardContext }) {
  return (
    <ChartCard title="รายได้ตามเซลล์ (POS)" data={ctx.sellerData} keyField="seller" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
  )
}

export function ServiceCategoryChart({ ctx }: { ctx: DashboardContext }) {
  return (
    <ChartCard title="ยอดขายบริการตาม Category" data={ctx.serviceCategoryData} keyField="category" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
  )
}

export function ProductCategoryChart({ ctx }: { ctx: DashboardContext }) {
  return (
    <ChartCard title="ยอดขายสินค้าตาม Category" data={ctx.productCategoryData} keyField="category" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
  )
}

// Registry entry: dashboard_key → { label (Thai), component, default sort order }
export interface DashboardEntry {
  key: string
  label: string
  description: string
  component: (props: { ctx: DashboardContext }) => ReactNode
  fullWidth?: boolean
}

export const REGISTRY_ENTRIES: DashboardEntry[] = [
  { key: 'hn_total', label: 'จำนวน HN ในระบบ', description: 'นับสมาชิกทั้งหมดในระบบ', component: HnTotal },
  { key: 'opd_count', label: 'จำนวน OPD ที่เปิด', description: 'OPD ภายในช่วงเวลาที่เลือก', component: OpdCount },
  { key: 'revenue_total', label: 'ยอดขายรวม', description: 'รวมยอด confirmed transactions', component: RevenueTotal },
  { key: 'tx_count', label: 'จำนวน Transaction', description: 'นับ transaction ที่อนุมัติ', component: TxCount },
  { key: 'revenue_branch', label: 'รายได้ตามสาขาที่คีย์', description: 'Bar chart ยอดต่อสาขาที่คีย์บิล', component: RevenueBranch, fullWidth: true },
  { key: 'revenue_branch_alloc', label: 'รายได้ตามสัดส่วนสาขา', description: 'Bar chart ยอดตาม % split ใน transaction_branches', component: RevenueBranchAlloc, fullWidth: true },
  { key: 'revenue_seller', label: 'รายได้ตามเซลล์', description: 'Bar chart ยอดต่อเซลล์', component: RevenueSeller, fullWidth: true },
  { key: 'service_category_chart', label: 'ยอดขายบริการตาม Category', description: 'Bar chart ยอดบริการ ต่อ SKU Service category', component: ServiceCategoryChart, fullWidth: true },
  { key: 'product_category_chart', label: 'ยอดขายสินค้าตาม Category', description: 'Bar chart ยอดสินค้า ต่อ SKU Product category', component: ProductCategoryChart, fullWidth: true },
]

export const DashboardRegistry: Record<string, (props: { ctx: DashboardContext }) => ReactNode> =
  Object.fromEntries(REGISTRY_ENTRIES.map(e => [e.key, e.component]))

export const FULL_WIDTH_KEYS = new Set(REGISTRY_ENTRIES.filter(e => e.fullWidth).map(e => e.key))
