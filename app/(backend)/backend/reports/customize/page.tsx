'use client'

import { useState, useRef, useMemo } from 'react'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import { aggregateRows, bkkDateKey, compositeKey, type AggregatedRow } from '@/lib/report-aggregation'
import * as XLSX from 'xlsx'
import { GripVertical, X, Plus, Save, Play, Download } from 'lucide-react'
import {
  currentMonthRange, fmt, fmtDate, toISO,
  cashRatio, itemPerformanceValue, type PaymentForRatio,
} from '../_components/report-utils'

// ─── Row type ─────────────────────────────────────────────────────────────────
interface V4Row {
  key: string
  item_id: string
  created_at: string | null
  transaction_no: string
  receipt_no: string | null
  member_code: string | null
  category_name: string | null
  group_name: string | null
  type_name: string | null
  bundle_code: string | null
  sku_id: string | null
  service_id: string | null
  service_name: string | null
  discount: number
  subtotal: number
  net_amount: number
  payment_cash: number
  payment_deposit: number
  payment_channel: string
  payment_sub_type: string
  role: string
  staff_name: string
  share_pct: number
  cash_ratio: number
  perf_value: number
}

// ─── Field definitions ────────────────────────────────────────────────────────
interface FieldDef {
  key: string
  label: string
  group: string
  mono?: boolean
  right?: boolean
  numeric?: boolean
  render: (row: V4Row) => ReactNode
}

const FIELDS: FieldDef[] = [
  { key: 'created_at',       label: 'วันที่คีย์',       group: 'ธุรกรรม',                         render: r => fmtDate(r.created_at) },
  { key: 'transaction_no',   label: 'เลขที่สัญญา',      group: 'ธุรกรรม', mono: true,              render: r => r.transaction_no },
  { key: 'receipt_no',       label: 'เลขที่ใบเสร็จ',    group: 'ธุรกรรม', mono: true,              render: r => r.receipt_no ?? '—' },
  { key: 'member_code',      label: 'รหัสสมาชิก',       group: 'ธุรกรรม', mono: true,              render: r => r.member_code ?? '—' },
  { key: 'category_name',    label: 'Category',          group: 'สินค้า',                           render: r => r.category_name ?? '—' },
  { key: 'group_name',       label: 'Group',             group: 'สินค้า',                           render: r => r.group_name ?? '—' },
  { key: 'type_name',        label: 'Type',              group: 'สินค้า',                           render: r => r.type_name ?? '—' },
  { key: 'bundle_code',      label: 'Bundle Code',       group: 'สินค้า',  mono: true,              render: r => r.bundle_code ?? '—' },
  { key: 'sku_id',           label: 'Service Code ID',   group: 'สินค้า',  mono: true,              render: r => r.sku_id ?? '—' },
  { key: 'service_id',       label: 'Service Code',      group: 'สินค้า',  mono: true,              render: r => r.service_id ?? '—' },
  { key: 'service_name',     label: 'Service Name',      group: 'สินค้า',                           render: r => r.service_name ?? '—' },
  { key: 'subtotal',         label: 'Subtotal',          group: 'มูลค่า',  right: true, numeric: true, render: r => fmt(r.subtotal) },
  { key: 'discount',         label: 'Discount',          group: 'มูลค่า',  right: true, numeric: true, render: r => fmt(r.discount) },
  { key: 'net_amount',       label: 'Net Amount',        group: 'มูลค่า',  right: true, numeric: true, render: r => fmt(r.net_amount) },
  { key: 'payment_cash',     label: 'Payment Cash',      group: 'มูลค่า',  right: true, numeric: true, render: r => fmt(r.payment_cash) },
  { key: 'payment_deposit',  label: 'Payment Deposit',   group: 'มูลค่า',  right: true, numeric: true, render: r => fmt(r.payment_deposit) },
  { key: 'role',             label: 'Role',              group: 'พนักงาน', mono: true,              render: r => r.role },
  { key: 'staff_name',       label: 'พนักงาน/Agency',   group: 'พนักงาน',                          render: r => r.staff_name },
  { key: 'share_pct',        label: '% Share',           group: 'พนักงาน', right: true,             render: r => `${r.share_pct}%` },
  { key: 'cash_ratio',       label: 'Cash Ratio',        group: 'การคำนวณ', right: true,            render: r => `${(r.cash_ratio * 100).toFixed(4)}%` },
  { key: 'perf_value',       label: 'Performance Cash',  group: 'การคำนวณ', right: true, numeric: true, render: r => fmt(r.perf_value) },
  { key: 'payment_channel',  label: 'ช่องทางชำระ',      group: 'การชำระ',                          render: r => r.payment_channel || '—' },
  { key: 'payment_sub_type', label: 'Sub Type',          group: 'การชำระ',                          render: r => r.payment_sub_type || '—' },
]

const FIELD_MAP = Object.fromEntries(FIELDS.map(f => [f.key, f]))
const GROUPS = [...new Set(FIELDS.map(f => f.group))]

const STAFF_KEYS = new Set(['role', 'staff_name', 'share_pct', 'cash_ratio', 'perf_value'])
function getDisplayRows(rs: V4Row[], cols: string[]): V4Row[] {
  if (cols.some(k => STAFF_KEYS.has(k))) return rs
  const seen = new Set<string>()
  return rs.filter(r => {
    if (seen.has(r.item_id)) return false
    seen.add(r.item_id)
    return true
  })
}

// ─── Summary (Group By) ───────────────────────────────────────────────────────
type ReportMode = 'detail' | 'summary'
type PaymentView = 'joined' | 'split'
const DIMENSION_KEYS = ['created_at', 'role', 'staff_name', 'payment_channel', 'payment_sub_type', 'category_name', 'group_name', 'type_name']
const MAX_DIMENSIONS = 3

function dimValue(row: V4Row, key: string): string {
  if (key === 'created_at') return bkkDateKey(row.created_at)
  const v = (row as unknown as Record<string, unknown>)[key]
  return v == null || v === '' ? '—' : String(v)
}

// ─── Saved config ─────────────────────────────────────────────────────────────
interface SavedConfig {
  name: string
  columns: string[]
  roleFilter: string
  mode?: ReportMode
  groupBy?: string[]
  paymentView?: PaymentView
}
const STORAGE_KEY = 'v4_report_configs'
function loadConfigs(): SavedConfig[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') } catch { return [] }
}
function persistConfigs(cfg: SavedConfig[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
}

// ─── Supabase raw types ───────────────────────────────────────────────────────
interface RawPayment extends PaymentForRatio { sub_type: string | null }
interface RawStaff {
  staff_name: string; role: string; share_pct: number; agency_id: string | null
  agencies: { agency_code: string | null; first_name: string | null; last_name: string | null } | null
}
interface RawItem {
  id: string; net_amount: number; subtotal: number; item_discount: number
  payment_cash: number; payment_deposit: number
  service_id: string | null; sku_id: string | null; sku_name: string | null; display_name: string | null
  bundle_code: string | null; category_name: string | null; group_name: string | null; type_name: string | null
  transaction_item_staff: RawStaff[]
}
interface RawTx {
  id: string; created_at: string | null; transaction_no: string; contract_no: string | null; receipt_no: string | null
  members: { member_code: string | null } | null
  transaction_payments: RawPayment[]
  transaction_items: RawItem[]
}

// ─── Row building ─────────────────────────────────────────────────────────────
// Splits a money total across payment ratios; rounds to 2dp and pushes the
// rounding remainder onto the last allocation so the parts always sum to total.
function allocate(total: number, ratios: number[]): number[] {
  if (ratios.length === 1) return [total]
  const out: number[] = []
  let used = 0
  for (let i = 0; i < ratios.length; i++) {
    if (i === ratios.length - 1) {
      out.push(Math.round((total - used) * 100) / 100)
    } else {
      const v = Math.round(total * ratios[i] * 100) / 100
      out.push(v)
      used += v
    }
  }
  return out
}

function buildRows(txs: RawTx[], roleFilter: string, paymentView: PaymentView): V4Row[] {
  const out: V4Row[] = []
  for (const tx of txs) {
    const ratio = cashRatio(tx.transaction_payments ?? [])
    const pays = (tx.transaction_payments ?? []).filter(p => !p.is_complimentary)
    const totalPaid = pays.reduce((s, p) => s + Number(p.amount), 0)
    const joinedChannels = [...new Set(pays.map(p => p.channel_type))].join(', ')
    const joinedSubTypes = [...new Set(pays.filter(p => p.sub_type).map(p => p.sub_type!))].join(', ') || '—'
    const split = paymentView === 'split' && pays.length > 0 && totalPaid > 0
    const ratios = split ? pays.map(p => Number(p.amount) / totalPaid) : [1]
    for (const item of tx.transaction_items ?? []) {
      const itemPerf = itemPerformanceValue(item.net_amount, ratio)
      for (const s of item.transaction_item_staff ?? []) {
        if (roleFilter !== 'all' && s.role !== roleFilter) continue
        const agencyName = s.agencies
          ? (s.agencies.agency_code ?? [s.agencies.first_name, s.agencies.last_name].filter(Boolean).join(' '))
          : null
        const value = Math.round(itemPerf * (Number(s.share_pct) / 100) * 100) / 100
        const subtotals = allocate(item.subtotal, ratios)
        const discounts = allocate(item.item_discount ?? 0, ratios)
        const nets = allocate(item.net_amount, ratios)
        const cashes = allocate(item.payment_cash ?? 0, ratios)
        const deposits = allocate(item.payment_deposit ?? 0, ratios)
        const perfs = allocate(value, ratios)
        for (let pi = 0; pi < ratios.length; pi++) {
          const pay = split ? pays[pi] : null
          out.push({
            key: `${item.id}-${s.role}-${s.staff_name}${split ? `-${pi}` : ''}`,
            // payment suffix keeps per-channel rows distinct through item-level dedupe
            item_id: split ? `${item.id}#${pi}` : item.id,
            created_at: tx.created_at,
            transaction_no: tx.contract_no ?? tx.transaction_no,
            receipt_no: tx.receipt_no,
            member_code: tx.members?.member_code ?? null,
            category_name: item.category_name ?? null,
            group_name: item.group_name ?? null,
            type_name: item.type_name ?? null,
            bundle_code: item.bundle_code ?? null,
            sku_id: item.sku_id ?? null,
            service_id: item.service_id ?? null,
            service_name: item.display_name ?? item.sku_name ?? null,
            discount: discounts[pi],
            subtotal: subtotals[pi],
            net_amount: nets[pi],
            payment_cash: cashes[pi],
            payment_deposit: deposits[pi],
            payment_channel: pay ? pay.channel_type : joinedChannels,
            payment_sub_type: pay ? (pay.sub_type ?? '—') : joinedSubTypes,
            role: s.role,
            staff_name: agencyName ?? s.staff_name,
            share_pct: Number(s.share_pct),
            cash_ratio: ratio,
            perf_value: perfs[pi],
          })
        }
      }
    }
  }
  return out
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function V4ReportBuilderPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = currentMonthRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [roleFilter, setRoleFilter] = useState('all')
  const [columns, setColumns] = useState<string[]>(['created_at', 'transaction_no', 'staff_name', 'role', 'service_name', 'perf_value'])
  const [rawTxs, setRawTxs] = useState<RawTx[]>([])
  const [appliedRoleFilter, setAppliedRoleFilter] = useState('all')
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [configs, setConfigs] = useState<SavedConfig[]>(() => loadConfigs())
  const [saveName, setSaveName] = useState('')
  const [showSave, setShowSave] = useState(false)
  const [mode, setMode] = useState<ReportMode>('detail')
  const [groupBy, setGroupBy] = useState<string[]>([])
  const [paymentView, setPaymentView] = useState<PaymentView>('joined')

  const rows = useMemo<V4Row[]>(
    () => buildRows(rawTxs, appliedRoleFilter, paymentView),
    [rawTxs, appliedRoleFilter, paymentView]
  )

  const dragKey = useRef<string | null>(null)
  const dragOverKey = useRef<string | null>(null)

  const addColumn = (key: string) => setColumns(p => p.includes(key) ? p : [...p, key])
  const removeColumn = (key: string) => setColumns(p => p.filter(k => k !== key))

  const onDragStart = (key: string) => { dragKey.current = key }
  const onDragOver = (e: React.DragEvent, key: string) => { e.preventDefault(); dragOverKey.current = key }
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const from = dragKey.current; const to = dragOverKey.current
    if (!from || !to || from === to) return
    setColumns(prev => {
      const next = [...prev]
      const fi = next.indexOf(from); const ti = next.indexOf(to)
      next.splice(fi, 1); next.splice(ti, 0, from)
      return next
    })
    dragKey.current = null; dragOverKey.current = null
  }

  const handleSearch = async () => {
    setSearching(true)
    const supabase = createClient()
    let q = supabase
      .from('transactions')
      .select(`
        id, created_at, transaction_no, contract_no, receipt_no,
        members(member_code),
        transaction_payments(channel_type, is_complimentary, amount, sub_type),
        transaction_items(
          id, net_amount, subtotal, item_discount, payment_cash, payment_deposit,
          service_id, sku_id, sku_name, display_name,
          bundle_code, category_name, group_name, type_name,
          transaction_item_staff(
            staff_name, role, share_pct, agency_id,
            agencies(agency_code, first_name, last_name)
          )
        )
      `)
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })
    if (selectedBranchId) q = q.eq('branch_id', selectedBranchId)

    const { data, error } = await q
    if (error) { handleDbError(error, 'V4 Report'); setSearching(false); return }

    setRawTxs((data ?? []) as unknown as RawTx[])
    setAppliedRoleFilter(roleFilter)
    setSearched(true)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = mode === 'summary' ? buildSummaryExport() : buildDetailExport()
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, mode === 'summary' ? 'Summary' : 'Report')
      XLSX.writeFile(wb, `v4_report_${mode}_${dateFrom}_${dateTo}.xlsx`)
    } finally { setExporting(false) }
  }

  const buildSummaryExport = () =>
    summaryRows.map(a => {
      const obj: Record<string, unknown> = {}
      for (const k of groupBy) obj[FIELD_MAP[k]?.label ?? k] = a.dims[k]
      for (const k of numericKeys) if (k in a.sums) obj[FIELD_MAP[k]?.label ?? k] = a.sums[k]
      obj['จำนวนรายการ'] = a.count
      return obj
    })

  const buildDetailExport = () =>
    getDisplayRows(rows, columns).map(r => {
        const obj: Record<string, unknown> = {}
        for (const key of columns) {
          const f = FIELD_MAP[key]
          if (!f) continue
          if (key === 'cash_ratio') obj[f.label] = `${(r.cash_ratio * 100).toFixed(4)}%`
          else if (key === 'created_at') obj[f.label] = fmtDate(r.created_at)
          else obj[f.label] = (r as unknown as Record<string, unknown>)[key]
        }
        return obj
      })

  const handleSave = () => {
    if (!saveName.trim()) return
    const updated: SavedConfig[] = [
      { name: saveName.trim(), columns, roleFilter, mode, groupBy, paymentView },
      ...configs.filter(c => c.name !== saveName.trim()),
    ]
    setConfigs(updated); persistConfigs(updated)
    setSaveName(''); setShowSave(false)
  }

  const handleLoad = (cfg: SavedConfig) => {
    setColumns(cfg.columns)
    setRoleFilter(cfg.roleFilter)
    setMode(cfg.mode ?? 'detail')
    setGroupBy(cfg.groupBy ?? [])
    setPaymentView(cfg.paymentView ?? 'joined')
  }
  const handleDeleteConfig = (name: string) => {
    const updated = configs.filter(c => c.name !== name)
    setConfigs(updated); persistConfigs(updated)
  }

  const displayRows = getDisplayRows(rows, columns)
  const numericKeys = useMemo(() => columns.filter(k => FIELD_MAP[k]?.numeric), [columns])

  const toggleDimension = (key: string) => setGroupBy(p =>
    p.includes(key) ? p.filter(k => k !== key) : p.length >= MAX_DIMENSIONS ? p : [...p, key]
  )

  // Summary aggregation — perf_value is per-staff so it must be summed from full
  // rows; other measures double-count across staff so they need deduped rows.
  const summaryRows = useMemo<AggregatedRow[]>(() => {
    if (mode !== 'summary' || rows.length === 0) return []
    const hasStaffDim = groupBy.some(k => STAFF_KEYS.has(k))
    if (hasStaffDim) return aggregateRows(rows, groupBy, numericKeys, dimValue)
    const deduped = getDisplayRows(rows, [])
    const agg = aggregateRows(deduped, groupBy, numericKeys.filter(k => !STAFF_KEYS.has(k)), dimValue)
    if (!numericKeys.includes('perf_value')) return agg
    const perfAgg = aggregateRows(rows, groupBy, ['perf_value'], dimValue)
    const perfMap = new Map(perfAgg.map(a => [compositeKey(a.dims, groupBy), a.sums.perf_value]))
    return agg.map(a => ({ ...a, sums: { ...a.sums, perf_value: perfMap.get(compositeKey(a.dims, groupBy)) ?? 0 } }))
  }, [mode, rows, groupBy, numericKeys])

  const summaryTotals = useMemo(() => {
    const sums: Record<string, number> = {}
    for (const k of numericKeys) sums[k] = summaryRows.reduce((s, a) => s + (a.sums[k] ?? 0), 0)
    const count = summaryRows.reduce((s, a) => s + a.count, 0)
    return { sums, count }
  }, [summaryRows, numericKeys])

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">

      {/* Header */}
      <div>
        <h1 className="text-lg font-bold text-gray-900">Report Builder V4</h1>
        <p className="text-sm text-gray-400 mt-0.5">คลิก field เพื่อเพิ่ม · ลากเพื่อเรียงลำดับ · กด Run · บันทึก layout ได้</p>
      </div>

      {/* Saved configs */}
      {configs.length > 0 && (
        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Layout บันทึกไว้</p>
          <div className="flex flex-wrap gap-2">
            {configs.map(c => (
              <div key={c.name} className="flex items-center gap-1 bg-white border border-gray-200 rounded-full px-3 py-1">
                <button onClick={() => handleLoad(c)} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">{c.name}</button>
                <button onClick={() => handleDeleteConfig(c.name)} className="text-gray-300 hover:text-red-400 ml-1 flex items-center"><X size={11} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left — palette + filters */}
        <div className="lg:col-span-1 space-y-4">

          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-3">Fields ที่ใช้ได้</p>
            {GROUPS.map(group => (
              <div key={group} className="mb-3 last:mb-0">
                <p className="text-[9px] font-bold text-gray-300 uppercase tracking-wider mb-1.5">{group}</p>
                <div className="flex flex-wrap gap-1.5">
                  {FIELDS.filter(f => f.group === group).map(f => {
                    const on = columns.includes(f.key)
                    return (
                      <button key={f.key} onClick={() => on ? removeColumn(f.key) : addColumn(f.key)}
                        className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                          on ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-200 text-gray-600 hover:border-indigo-300 hover:text-indigo-600'
                        }`}>
                        {on ? <X size={9} /> : <Plus size={9} />}
                        {f.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Filters</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-1">จากวันที่</label>
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                  className="w-full text-xs rounded-lg border border-gray-300 px-2 py-1.5 text-gray-900" />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-1">ถึงวันที่</label>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                  className="w-full text-xs rounded-lg border border-gray-300 px-2 py-1.5 text-gray-900" />
              </div>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-gray-500 block mb-1">Role</label>
              <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
                className="w-full text-xs rounded-lg border border-gray-300 px-2 py-1.5 text-gray-900">
                <option value="all">ทุก Role</option>
                <option value="sales">Sales</option>
                <option value="agency">Agency</option>
                <option value="doctor">Doctor</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-gray-500 block mb-1">โหมดแสดงผล</label>
              <div className="grid grid-cols-2 gap-1 bg-gray-100 rounded-lg p-1">
                {([['detail', 'รายละเอียด'], ['summary', 'สรุป (Group By)']] as const).map(([m, label]) => (
                  <button key={m} onClick={() => setMode(m)}
                    className={`text-xs font-semibold rounded-md py-1.5 transition-colors ${
                      mode === m ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                    }`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-gray-500 block mb-1">ช่องทางชำระ</label>
              <div className="grid grid-cols-2 gap-1 bg-gray-100 rounded-lg p-1">
                {([['joined', 'รวมช่องทาง'], ['split', 'แยกรายช่องทาง']] as const).map(([v, label]) => (
                  <button key={v} onClick={() => setPaymentView(v)}
                    className={`text-xs font-semibold rounded-md py-1.5 transition-colors ${
                      paymentView === v ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                    }`}>
                    {label}
                  </button>
                ))}
              </div>
              {paymentView === 'split' && (
                <p className="text-[10px] text-gray-400 mt-1">บิลจ่ายหลายช่องทางจะถูกแยกเป็นหลายแถว ยอดเงินแบ่งตามสัดส่วนที่จ่ายจริง</p>
              )}
            </div>
            {mode === 'summary' && (
              <div>
                <label className="text-[10px] font-semibold text-gray-500 block mb-1">
                  Group By ({groupBy.length}/{MAX_DIMENSIONS}) — เรียงตามลำดับที่เลือก
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DIMENSION_KEYS.map(key => {
                    const on = groupBy.includes(key)
                    const order = groupBy.indexOf(key)
                    return (
                      <button key={key} onClick={() => toggleDimension(key)}
                        disabled={!on && groupBy.length >= MAX_DIMENSIONS}
                        className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-colors disabled:opacity-40 ${
                          on ? 'bg-amber-500 text-white border-amber-500' : 'border-gray-200 text-gray-600 hover:border-amber-400 hover:text-amber-600'
                        }`}>
                        {on && <span className="text-[9px] font-bold">{order + 1}.</span>}
                        {FIELD_MAP[key]?.label ?? key}
                        {on && <X size={9} />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <button onClick={handleSearch} disabled={searching}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors">
              <Play size={14} />
              {searching ? 'กำลังดึง...' : 'Run Query'}
            </button>
          </div>
        </div>

        {/* Right — column builder + results */}
        <div className="lg:col-span-2 space-y-4">

          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                Columns ({columns.length}) — ลากเพื่อเรียงลำดับ
              </p>
              <div className="flex gap-2">
                {searched && rows.length > 0 && (
                  <>
                    <button onClick={() => setShowSave(s => !s)}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors">
                      <Save size={12} /> บันทึก Layout
                    </button>
                    <button onClick={handleExport} disabled={exporting}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors">
                      <Download size={12} /> Export XLSX
                    </button>
                  </>
                )}
              </div>
            </div>

            {showSave && (
              <div className="flex gap-2 mb-3">
                <input value={saveName} onChange={e => setSaveName(e.target.value)}
                  placeholder="ชื่อ layout..." onKeyDown={e => e.key === 'Enter' && handleSave()}
                  className="flex-1 text-xs rounded-lg border border-gray-300 px-2 py-1.5 text-gray-900" />
                <button onClick={handleSave} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">บันทึก</button>
                <button onClick={() => setShowSave(false)} className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50">ยกเลิก</button>
              </div>
            )}

            {columns.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-6">คลิก field ทางซ้ายเพื่อเพิ่ม column</p>
            ) : (
              <div className="flex flex-wrap gap-1.5" onDrop={onDrop} onDragOver={e => e.preventDefault()}>
                {columns.map(key => {
                  const f = FIELD_MAP[key]
                  return (
                    <div key={key} draggable
                      onDragStart={() => onDragStart(key)}
                      onDragOver={e => onDragOver(e, key)}
                      className="flex items-center gap-1 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs px-2.5 py-1 rounded-full cursor-grab active:cursor-grabbing select-none">
                      <GripVertical size={10} className="text-indigo-400" />
                      {f?.label ?? key}
                      <button onClick={() => removeColumn(key)} className="text-indigo-300 hover:text-indigo-600 ml-0.5 flex items-center"><X size={10} /></button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {searched && mode === 'summary' && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-xs font-bold text-gray-600">
                  {summaryRows.length.toLocaleString()} groups
                  <span className="text-gray-400 font-normal ml-1">(จาก {rows.length.toLocaleString()} รายการ)</span>
                </p>
              </div>
              {groupBy.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">เลือก dimension อย่างน้อย 1 ตัวเพื่อสรุปข้อมูล</p>
              ) : numericKeys.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">เลือก column ตัวเลข (เช่น Net Amount, Performance Cash) ทางซ้ายเพื่อใช้เป็นยอดรวม</p>
              ) : (
                <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-white z-10 shadow-sm">
                      <tr className="border-b border-gray-200">
                        {groupBy.map(key => (
                          <th key={key} className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap text-left">
                            {FIELD_MAP[key]?.label ?? key}
                          </th>
                        ))}
                        {numericKeys.map(key => (
                          <th key={key} className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap text-right">
                            {FIELD_MAP[key]?.label ?? key}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap text-right">จำนวน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryRows.map(a => (
                        <tr key={compositeKey(a.dims, groupBy)} className="border-b border-gray-50 hover:bg-gray-50">
                          {groupBy.map(key => (
                            <td key={key} className="px-3 py-2 text-xs whitespace-nowrap text-gray-800">{a.dims[key]}</td>
                          ))}
                          {numericKeys.map(key => (
                            <td key={key} className="px-3 py-2 text-xs whitespace-nowrap text-right text-gray-800">
                              {key in a.sums ? fmt(a.sums[key]) : '—'}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-xs whitespace-nowrap text-right text-gray-500">{a.count.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                    {summaryRows.length > 0 && (
                      <tfoot className="sticky bottom-0 bg-gray-50">
                        <tr className="border-t border-gray-200 font-semibold">
                          <td className="px-3 py-2 text-xs text-gray-500" colSpan={groupBy.length}>รวมทั้งหมด</td>
                          {numericKeys.map(key => (
                            <td key={key} className="px-3 py-2 text-xs text-right">{fmt(summaryTotals.sums[key] ?? 0)}</td>
                          ))}
                          <td className="px-3 py-2 text-xs text-right">{summaryTotals.count.toLocaleString()}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </div>
          )}

          {searched && mode === 'detail' && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-xs font-bold text-gray-600">
                {displayRows.length.toLocaleString()} rows
                {rows.length !== displayRows.length && <span className="text-gray-400 font-normal ml-1">(ทั้งหมด {rows.length.toLocaleString()} รายการ)</span>}
              </p>
              </div>
              <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white z-10 shadow-sm">
                    <tr className="border-b border-gray-200">
                      {columns.map(key => {
                        const f = FIELD_MAP[key]
                        return (
                          <th key={key} className={`px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap ${f?.right ? 'text-right' : 'text-left'}`}>
                            {f?.label ?? key}
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {displayRows.map(r => (
                      <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
                        {columns.map(key => {
                          const f = FIELD_MAP[key]
                          return (
                            <td key={key} className={`px-3 py-2 text-xs whitespace-nowrap ${f?.mono ? 'font-mono text-gray-600' : 'text-gray-800'} ${f?.right ? 'text-right' : ''}`}>
                              {f?.render(r)}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                  {numericKeys.length > 0 && displayRows.length > 0 && (
                    <tfoot className="sticky bottom-0 bg-gray-50">
                      <tr className="border-t border-gray-200 font-semibold">
                        {columns.map((key, i) => {
                          if (!FIELD_MAP[key]?.numeric) {
                            return <td key={key} className="px-3 py-2 text-xs text-gray-500">{i === 0 ? 'รวม' : ''}</td>
                          }
                          const total = displayRows.reduce((s, r) => s + (Number((r as unknown as Record<string, unknown>)[key]) || 0), 0)
                          return <td key={key} className="px-3 py-2 text-xs text-right">{fmt(total)}</td>
                        })}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
