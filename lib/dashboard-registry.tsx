'use client'

import { ReactNode, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
  LineChart, Line,
} from 'recharts'

export interface DashboardContext {
  dateFrom: string
  dateTo: string
  branchId: string
  loading: boolean
  // Stat cards
  hnCount: number | null
  opdCount: number | null
  totalRevenue: number | null
  totalTx: number | null
  newMemberCount: number | null
  // Bar chart data
  branchData: { branch: string; revenue: number; count: number }[]
  branchAllocData: { branch: string; revenue: number; count: number }[]
  branchCashData: { branch: string; revenue: number; count: number }[]
  sellerData: { seller: string; revenue: number; count: number }[]
  serviceCategoryData: { category: string; revenue: number; count: number }[]
  productCategoryData: { category: string; revenue: number; count: number }[]
  // New chart data
  paymentBreakdownData: { channel: string; amount: number; count: number }[]
  revenueTrendData: { date: string; cash: number; transfer: number; credit: number; wallet: number }[]
  agencyData: { agency: string; revenue: number; count: number }[]
}

const BAR_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#14b8a6']
const PIE_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#14b8a6', '#f97316', '#06b6d4']
const LINE_COLORS = { cash: '#10b981', transfer: '#6366f1', credit: '#f59e0b', wallet: '#8b5cf6' }

function fmt(n: number): string {
  return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n)
}

// ─── Base card shells ────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color = 'indigo' }: {
  label: string; value: string; sub?: string; color?: string
}) {
  const textColor =
    color === 'emerald' ? 'text-emerald-600' :
    color === 'violet'  ? 'text-violet-600'  :
    'text-indigo-600'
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
      {payload[0].payload.count !== undefined && (
        <p className="text-gray-400 text-xs">{payload[0].payload.count} รายการ</p>
      )}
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
                {data.map((_, i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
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
                    <span className="w-2.5 h-2.5 rounded-sm inline-block flex-shrink-0"
                      style={{ background: BAR_COLORS[i % BAR_COLORS.length] }} />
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

// ─── Pie Chart ───────────────────────────────────────────────────────────────

const RADIAN = Math.PI / 180
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) {
  if (percent < 0.05) return null
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5
  const x = cx + radius * Math.cos(-midAngle * RADIAN)
  const y = cy + radius * Math.sin(-midAngle * RADIAN)
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central"
      fontSize={11} fontWeight={600}>
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  )
}

function PieChartCard({ title, data, nameField, valueField, loading, emptyText }: {
  title: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[]
  nameField: string
  valueField: string
  loading: boolean
  emptyText?: string
}) {
  const total = data.reduce((s, r) => s + (r[valueField] ?? 0), 0)
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 h-full">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
        <span className="text-xs text-gray-400">รวม ฿{fmt(total)}</span>
      </div>
      {loading ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">กำลังโหลด...</div>
      ) : data.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">{emptyText ?? 'ไม่มีข้อมูล'}</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={PieLabel}
                outerRadius={88}
                dataKey={valueField}
                nameKey={nameField}
              >
                {data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(val) => [`฿${fmt(Number(val ?? 0))}`, '']} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
          <table className="w-full text-sm mt-3">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left text-xs text-gray-500 font-medium pb-1.5">Category</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">%</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">ยอด (฿)</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r, i) => (
                <tr key={r[nameField]} className="border-b border-gray-50">
                  <td className="py-1.5 flex items-center gap-2 text-gray-700">
                    <span className="w-2.5 h-2.5 rounded-full inline-block flex-shrink-0"
                      style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    {r[nameField]}
                  </td>
                  <td className="py-1.5 text-right text-gray-400 text-xs">
                    {total > 0 ? ((r[valueField] / total) * 100).toFixed(1) : 0}%
                  </td>
                  <td className="py-1.5 text-right font-medium text-gray-900">{fmt(r[valueField])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

// ─── Line Chart ──────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function LineTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-4 py-2 text-sm">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }} className="text-xs">
          {p.name}: ฿{fmt(p.value)}
        </p>
      ))}
    </div>
  )
}

function LineChartCard({ title, data, loading, emptyText }: {
  title: string
  data: { date: string; cash: number; transfer: number; credit: number; wallet: number }[]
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
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6b7280' }} />
            <YAxis tick={{ fontSize: 11, fill: '#6b7280' }}
              tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip content={<LineTooltip />} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="cash" name="Cash"
              stroke={LINE_COLORS.cash} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="transfer" name="Transfer"
              stroke={LINE_COLORS.transfer} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="credit" name="Credit"
              stroke={LINE_COLORS.credit} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="wallet" name="Wallet (Deposit)"
              stroke={LINE_COLORS.wallet} strokeWidth={2} dot={false} strokeDasharray="5 5" />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}

// ─── Payment Breakdown Bar ───────────────────────────────────────────────────

function PaymentBreakdownCard({ ctx }: { ctx: DashboardContext }) {
  const d = ctx.paymentBreakdownData
  const colorMap: Record<string, string> = {
    Cash: LINE_COLORS.cash,
    Transfer: LINE_COLORS.transfer,
    Credit: LINE_COLORS.credit,
    Wallet: LINE_COLORS.wallet,
  }
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 h-full">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">ช่องทางการชำระเงิน</h2>
      {ctx.loading ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">กำลังโหลด...</div>
      ) : d.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">ไม่มีข้อมูล</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={d} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="channel" tick={{ fontSize: 12, fill: '#6b7280' }} />
              <YAxis tick={{ fontSize: 11, fill: '#6b7280' }}
                tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip
                formatter={(val, name) => [`฿${fmt(Number(val ?? 0))}`, String(name ?? '')]}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                content={({ active, payload, label }: any) => {
                  if (!active || !payload?.length) return null
                  return (
                    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-4 py-2 text-sm">
                      <p className="font-semibold text-gray-700 mb-0.5">{label}</p>
                      <p style={{ color: colorMap[label] ?? '#6366f1' }}>฿{fmt(payload[0].value)}</p>
                      <p className="text-gray-400 text-xs">{payload[0].payload.count} รายการ</p>
                    </div>
                  )
                }}
              />
              <Bar dataKey="amount" radius={[4, 4, 0, 0]} maxBarSize={60}>
                {d.map((r) => (
                  <Cell key={r.channel} fill={colorMap[r.channel] ?? BAR_COLORS[0]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <table className="w-full text-sm mt-4">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left text-xs text-gray-500 font-medium pb-1.5">ช่องทาง</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">รายการ</th>
                <th className="text-right text-xs text-gray-500 font-medium pb-1.5">ยอด (฿)</th>
              </tr>
            </thead>
            <tbody>
              {d.map((r) => (
                <tr key={r.channel} className="border-b border-gray-50">
                  <td className="py-1.5 flex items-center gap-2 text-gray-700">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block flex-shrink-0"
                      style={{ background: colorMap[r.channel] ?? BAR_COLORS[0] }} />
                    {r.channel}
                  </td>
                  <td className="py-1.5 text-right text-gray-500">{r.count}</td>
                  <td className="py-1.5 text-right font-medium text-gray-900">{fmt(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

// ─── Exported widget components ───────────────────────────────────────────────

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
export function NewMemberCount({ ctx }: { ctx: DashboardContext }) {
  return <StatCard label="สมาชิกใหม่" value={ctx.loading ? '—' : fmt(ctx.newMemberCount ?? 0)} sub="ในช่วงเวลาที่เลือก" color="violet" />
}
export function RevenueBranch({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="รายได้ตามสาขาที่คีย์ (Overall)" data={ctx.branchData} keyField="branch" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function RevenueBranchAlloc({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="รายได้ตามสัดส่วนสาขา (Overall)" data={ctx.branchAllocData} keyField="branch" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function BranchCashPerformance({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="รายได้สัดส่วนสาขา (Cash only)" data={ctx.branchCashData} keyField="branch" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function RevenueSeller({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="Performance เซลล์ (Cash)" data={ctx.sellerData} keyField="seller" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function ServiceCategoryChart({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="ยอดขายบริการตาม Category (Bar)" data={ctx.serviceCategoryData} keyField="category" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function ProductCategoryChart({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="ยอดขายสินค้าตาม Category" data={ctx.productCategoryData} keyField="category" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function ServiceCategoryPie({ ctx }: { ctx: DashboardContext }) {
  return <PieChartCard title="Category บริการขายดี (Pie — Cash)" data={ctx.serviceCategoryData} nameField="category" valueField="revenue" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}
export function PaymentBreakdownBar({ ctx }: { ctx: DashboardContext }) {
  return <PaymentBreakdownCard ctx={ctx} />
}
export function RevenueTrendLine({ ctx }: { ctx: DashboardContext }) {
  return <LineChartCard title="แนวโน้มรายได้รายวัน — Cash / Transfer / Credit / Wallet" data={ctx.revenueTrendData} loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}

// ─── Service Category Combo (Bar ↔ Pie toggle) ────────────────────────────────

export function ServiceCategoryCombo({ ctx }: { ctx: DashboardContext }) {
  const [view, setView] = useState<'bar' | 'pie'>('bar')
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 h-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-gray-700">ยอดขายบริการตาม Category (Cash)</h2>
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
          <button onClick={() => setView('bar')}
            className={`px-3 py-1 font-medium transition-colors ${view === 'bar' ? 'bg-indigo-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
            Bar
          </button>
          <button onClick={() => setView('pie')}
            className={`px-3 py-1 font-medium transition-colors ${view === 'pie' ? 'bg-indigo-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
            Pie
          </button>
        </div>
      </div>
      {view === 'bar' ? (
        <ChartCard title="" data={ctx.serviceCategoryData} keyField="category"
          loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
      ) : (
        <PieChartCard title="" data={ctx.serviceCategoryData} nameField="category"
          valueField="revenue" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
      )}
    </div>
  )
}

// ─── Agency Revenue ────────────────────────────────────────────────────────────

export function RevenueAgency({ ctx }: { ctx: DashboardContext }) {
  return <ChartCard title="Performance Agency (Cash)" data={ctx.agencyData} keyField="agency" loading={ctx.loading} emptyText="ไม่มีข้อมูลในช่วงเวลาที่เลือก" />
}

// ─── Registry ─────────────────────────────────────────────────────────────────

export interface DashboardEntry {
  key: string
  label: string
  description: string
  component: (props: { ctx: DashboardContext }) => ReactNode
  fullWidth?: boolean
}

export const REGISTRY_ENTRIES: DashboardEntry[] = [
  // StatCards
  { key: 'hn_total',         label: 'จำนวน HN ในระบบ',                    description: 'นับสมาชิกทั้งหมดในระบบ',                                        component: HnTotal },
  { key: 'opd_count',        label: 'จำนวน OPD ที่เปิด',                   description: 'OPD ภายในช่วงเวลาที่เลือก',                                    component: OpdCount },
  { key: 'revenue_total',    label: 'ยอดขายรวม',                           description: 'รวมยอด confirmed transactions',                                 component: RevenueTotal },
  { key: 'tx_count',         label: 'จำนวน Transaction',                   description: 'นับ transaction ที่อนุมัติ',                                    component: TxCount },
  { key: 'new_member_count', label: 'สมาชิกใหม่',                          description: 'นับสมาชิกที่สร้างในช่วงเวลาที่เลือก',                          component: NewMemberCount },
  // Bar / combo charts
  { key: 'revenue_branch',            label: 'รายได้ตามสาขาที่คีย์ (Overall)',    description: 'Bar chart ยอดต่อสาขาที่คีย์บิล',                      component: RevenueBranch,         fullWidth: true },
  { key: 'revenue_branch_alloc',      label: 'รายได้ตามสัดส่วนสาขา (Overall)',    description: 'Bar chart ยอดตาม % split ใน transaction_branches',    component: RevenueBranchAlloc,    fullWidth: true },
  { key: 'branch_cash_performance',   label: 'รายได้สัดส่วนสาขา (Cash only)',     description: 'Bar chart ยอด Cash only ตาม branch split',            component: BranchCashPerformance, fullWidth: true },
  { key: 'revenue_seller',            label: 'Performance เซลล์ (Cash)',           description: 'Bar chart cashRatio × net_amount × share_pct ต่อเซลล์', component: RevenueSeller,         fullWidth: true },
  { key: 'revenue_agency',            label: 'Performance Agency (Cash)',          description: 'Bar chart cashRatio × net_amount × share_pct ต่อ Agency', component: RevenueAgency,       fullWidth: true },
  { key: 'service_category_chart',    label: 'Category บริการ (Bar)',              description: 'Bar chart ยอดบริการ Cash ต่อ Category',               component: ServiceCategoryChart,  fullWidth: true },
  { key: 'service_category_pie',      label: 'Category บริการ (Pie)',              description: 'Pie chart ยอดบริการ Cash ต่อ Category',               component: ServiceCategoryPie,    fullWidth: true },
  { key: 'service_category_combo',    label: 'Category บริการ (Bar / Pie)',        description: 'Toggle Bar ↔ Pie ยอดบริการ Cash ต่อ Category',        component: ServiceCategoryCombo,  fullWidth: true },
  { key: 'product_category_chart',    label: 'Category สินค้า (Bar)',              description: 'Bar chart ยอดสินค้าต่อ Category',                     component: ProductCategoryChart,  fullWidth: true },
  { key: 'revenue_payment_breakdown', label: 'ช่องทางการชำระเงิน',                description: 'Bar chart Cash / Transfer / Credit / Wallet',         component: PaymentBreakdownBar,   fullWidth: true },
  { key: 'revenue_trend_line',        label: 'แนวโน้มรายได้รายวัน (Line)',         description: 'Line chart รายวัน แยก Cash/Transfer/Credit/Wallet',   component: RevenueTrendLine,      fullWidth: true },
]

export const DashboardRegistry: Record<string, (props: { ctx: DashboardContext }) => ReactNode> =
  Object.fromEntries(REGISTRY_ENTRIES.map(e => [e.key, e.component]))

export const FULL_WIDTH_KEYS = new Set(REGISTRY_ENTRIES.filter(e => e.fullWidth).map(e => e.key))
