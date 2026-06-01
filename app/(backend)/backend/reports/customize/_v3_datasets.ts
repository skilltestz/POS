// Live datasets for the V3 Report Tool.
// Each dataset runs a real (but row-limited) Supabase query, pre-joins every
// table reachable for that source, and flattens into FlatRow[] at the chosen
// granularity. Cross-table "lookup" logic (e.g. doctor-group rate matched by
// category) is resolved here so the UI only needs safe Field/Computed/
// Conditional columns — no client-side eval against the DB.

import type { createClient } from '@/lib/supabase-browser'
import { toISO, cashSum } from '../_components/report-utils'

type SB = ReturnType<typeof createClient>

export type FieldType = 'string' | 'number' | 'date' | 'bool'
export type Granularity = 'tx' | 'item'

export interface DatasetColumn {
  key: string
  label: string
  table: string
  type: FieldType
  granularity: Granularity
  note?: string
}

export type Primitive = string | number | boolean | null
export type FlatRow = Record<string, Primitive>

export interface DatasetFilters {
  from: string
  to: string
  statuses: string[]
  branchId?: string | null
  limit: number
}

export interface DatasetDef {
  id: string
  label: string
  desc: string
  tables: string[]
  statuses: string[]
  columns: DatasetColumn[]
  fetch: (sb: SB, f: DatasetFilters, granularity: Granularity) => Promise<FlatRow[]>
}

const round2 = (n: number) => Math.round(n * 100) / 100

// ─── POS dataset ────────────────────────────────────────────────────────────

const POS_COLUMNS: DatasetColumn[] = [
  { key: 'created_at', label: 'วัน/เวลาคีย์', table: 'transactions', type: 'date', granularity: 'tx' },
  { key: 'branch', label: 'สาขาคีย์', table: 'branches', type: 'string', granularity: 'tx' },
  { key: 'transaction_no', label: 'Transaction / Contract No', table: 'transactions', type: 'string', granularity: 'tx' },
  { key: 'receipt_no', label: 'Receipt No', table: 'transactions', type: 'string', granularity: 'tx', note: 'ออกหลัง confirmed' },
  { key: 'status', label: 'Status', table: 'transactions', type: 'string', granularity: 'tx' },
  { key: 'tx_subtotal', label: 'ยอดก่อนลด', table: 'transactions', type: 'number', granularity: 'tx' },
  { key: 'tx_discount', label: 'ส่วนลดบิล', table: 'transactions', type: 'number', granularity: 'tx' },
  { key: 'tx_total', label: 'ยอดสุทธิ TX', table: 'transactions', type: 'number', granularity: 'tx' },
  { key: 'tx_cash', label: 'เงินสด-กลุ่ม (cashSum)', table: 'transaction_payments', type: 'number', granularity: 'tx', note: 'cash+credit+transfer ตัด comp' },
  { key: 'created_by', label: 'ผู้คีย์', table: 'transactions', type: 'string', granularity: 'tx' },
  { key: 'item_sku_name', label: 'SKU name', table: 'transaction_items', type: 'string', granularity: 'item' },
  { key: 'item_display_name', label: 'SKU display', table: 'transaction_items', type: 'string', granularity: 'item' },
  { key: 'item_kind', label: 'SKU kind', table: 'transaction_items', type: 'string', granularity: 'item' },
  { key: 'item_qty', label: 'จำนวน', table: 'transaction_items', type: 'number', granularity: 'item' },
  { key: 'item_unit_price', label: 'ราคา/หน่วย', table: 'transaction_items', type: 'number', granularity: 'item' },
  { key: 'item_subtotal', label: 'ยอดรายการ', table: 'transaction_items', type: 'number', granularity: 'item' },
  { key: 'item_net_amount', label: 'ยอดสุทธิรายการ', table: 'transaction_items', type: 'number', granularity: 'item' },
  { key: 'item_seller_name', label: 'เซลล์ (รายแรก)', table: 'transaction_item_staff', type: 'string', granularity: 'item' },
  { key: 'item_seller_pct', label: 'เซลล์ %', table: 'transaction_item_staff', type: 'number', granularity: 'item' },
  { key: 'item_count', label: 'จำนวนรายการในบิล', table: 'transaction_items', type: 'number', granularity: 'tx' },
  { key: 'items_concat', label: 'รายการ (รวม)', table: 'transaction_items', type: 'string', granularity: 'tx' },
]

interface RawPosItemStaff { staff_name: string; role: string; share_pct: number }
interface RawPosItem {
  sku_name: string; display_name: string | null; sku_kind: string | null
  unit: string | null; qty: number; unit_price: number
  subtotal: number; net_amount: number
  transaction_item_staff: RawPosItemStaff[]
}
interface RawPosPayment { channel_type: string; is_complimentary: boolean | null; amount: number }
interface RawPosTx {
  id: string; created_at: string; transaction_no: string; contract_no: string | null
  receipt_no: string | null; status: string; subtotal: number; discount: number
  total: number; created_by_username: string | null
  branches: { code: string | null; name: string | null } | null
  transaction_items: RawPosItem[]
  transaction_payments: RawPosPayment[]
}

async function fetchPos(sb: SB, f: DatasetFilters, granularity: Granularity): Promise<FlatRow[]> {
  let query = sb
    .from('transactions')
    .select(`
      id, created_at, transaction_no, contract_no, receipt_no, status,
      subtotal, discount, total, created_by_username,
      branches(code, name),
      transaction_items(sku_name, display_name, sku_kind, unit, qty, unit_price, subtotal, net_amount,
        transaction_item_staff(staff_name, role, share_pct)),
      transaction_payments(channel_type, is_complimentary, amount)
    `)
    .gte('created_at', toISO(f.from))
    .lte('created_at', toISO(f.to, true))
    .order('created_at', { ascending: false })
    .limit(f.limit)

  if (f.statuses.length > 0) query = query.in('status', f.statuses)
  if (f.branchId) query = query.eq('branch_id', f.branchId)

  const { data, error } = await query
  if (error) throw error

  const out: FlatRow[] = []
  for (const tx of (data ?? []) as unknown as RawPosTx[]) {
    const branch = tx.branches?.code ?? tx.branches?.name ?? '—'
    const cash = cashSum(tx.transaction_payments ?? [])
    const items = tx.transaction_items ?? []

    const txBase: FlatRow = {
      created_at: tx.created_at,
      branch,
      transaction_no: tx.contract_no ?? tx.transaction_no,
      receipt_no: tx.receipt_no,
      status: tx.status,
      tx_subtotal: Number(tx.subtotal),
      tx_discount: Number(tx.discount),
      tx_total: Number(tx.total),
      tx_cash: cash,
      created_by: tx.created_by_username,
    }

    if (granularity === 'tx') {
      out.push({
        ...txBase,
        item_count: items.length,
        items_concat: items.map(i => i.display_name || i.sku_name).join(', '),
      })
    } else {
      for (const it of items) {
        const seller = (it.transaction_item_staff ?? []).find(s => s.role === 'sales')
        out.push({
          ...txBase,
          item_sku_name: it.sku_name,
          item_display_name: it.display_name,
          item_kind: it.sku_kind,
          item_qty: Number(it.qty),
          item_unit_price: Number(it.unit_price),
          item_subtotal: Number(it.subtotal),
          item_net_amount: Number(it.net_amount),
          item_seller_name: seller?.staff_name ?? null,
          item_seller_pct: seller ? Number(seller.share_pct) : null,
        })
      }
    }
  }
  return out
}

// ─── Job Orders dataset (DF / doctor-group rate) ──────────────────────────────

const JO_COLUMNS: DatasetColumn[] = [
  { key: 'job_order_no', label: 'Job Order No', table: 'job_orders', type: 'string', granularity: 'tx' },
  { key: 'created_at', label: 'วันที่สร้าง', table: 'job_orders', type: 'date', granularity: 'tx' },
  { key: 'status', label: 'Status', table: 'job_orders', type: 'string', granularity: 'tx' },
  { key: 'task_staff_name', label: 'ผู้ทำ task', table: 'clinic_staff', type: 'string', granularity: 'item' },
  { key: 'task_staff_role', label: 'role (doctor/therapist)', table: 'job_order_item_tasks', type: 'string', granularity: 'item' },
  { key: 'task_amount', label: 'ฐานค่ามือ (task_amount)', table: 'job_order_item_tasks', type: 'number', granularity: 'item' },
  { key: 'task_unit', label: 'หน่วย task', table: 'job_order_item_tasks', type: 'string', granularity: 'item' },
  { key: 'sku_service_id', label: 'Service ID (SKU)', table: 'skus', type: 'string', granularity: 'item' },
  { key: 'category_id', label: 'Category ID', table: 'skus', type: 'string', granularity: 'item' },
  { key: 'category_name', label: 'Category', table: 'sku_categories', type: 'string', granularity: 'item' },
  { key: 'doctor_group_df_pct', label: 'เรท default (doctor group)', table: 'doctor_groups', type: 'number', granularity: 'item', note: 'เรทกลุ่มถ้าไม่มีเรทเฉพาะ category' },
  { key: 'doctor_group_df_unit', label: 'หน่วยเรท default', table: 'doctor_groups', type: 'string', granularity: 'item' },
  { key: 'cat_rate_matched', label: 'มีเรทเฉพาะ category?', table: 'doctor_group_category_rates', type: 'bool', granularity: 'item', note: 'true = group+category ตรง' },
  { key: 'cat_rate_df_value', label: 'เรทพิเศษ (category)', table: 'doctor_group_category_rates', type: 'number', granularity: 'item' },
  { key: 'cat_rate_df_unit', label: 'หน่วยเรทพิเศษ', table: 'doctor_group_category_rates', type: 'string', granularity: 'item' },
]

interface RawTask {
  id: string; job_order_id: string; job_order_item_id: string | null
  staff_id: string | null; staff_role: string; task_amount: number; task_unit: string | null
}

async function fetchJobOrders(sb: SB, f: DatasetFilters, _granularity: Granularity): Promise<FlatRow[]> {
  let joQuery = sb
    .from('job_orders')
    .select('id, job_order_no, created_at, status, branch_id')
    .gte('created_at', toISO(f.from))
    .lte('created_at', toISO(f.to, true))
    .order('created_at', { ascending: false })
    .limit(f.limit)
  if (f.statuses.length > 0) joQuery = joQuery.in('status', f.statuses)
  if (f.branchId) joQuery = joQuery.eq('branch_id', f.branchId)

  const { data: jos, error: joErr } = await joQuery
  if (joErr) throw joErr
  const joList = jos ?? []
  if (joList.length === 0) return []
  const joMap = new Map(joList.map(j => [j.id, j]))
  const joIds = joList.map(j => j.id)

  const { data: tasks, error: tErr } = await sb
    .from('job_order_item_tasks')
    .select('id, job_order_id, job_order_item_id, staff_id, staff_role, task_amount, task_unit')
    .in('job_order_id', joIds)
  if (tErr) throw tErr
  const taskList = (tasks ?? []) as RawTask[]
  if (taskList.length === 0) return []

  // job_order_items -> service_balance -> skus (category)
  const itemIds = [...new Set(taskList.map(t => t.job_order_item_id).filter(Boolean))] as string[]
  const { data: items } = await sb.from('job_order_items').select('id, service_balance_id').in('id', itemIds)
  const itemToSb = new Map((items ?? []).map(i => [i.id, i.service_balance_id]))
  const sbIds = [...new Set((items ?? []).map(i => i.service_balance_id).filter(Boolean))] as string[]
  const { data: balances } = await sb.from('service_balance').select('id, sku_id').in('id', sbIds)
  const sbToSku = new Map((balances ?? []).map(b => [b.id, b.sku_id]))
  const skuIds = [...new Set((balances ?? []).map(b => b.sku_id).filter(Boolean))] as string[]
  const { data: skus } = await sb.from('skus').select('id, service_id, category_id').in('id', skuIds)
  const skuMap = new Map((skus ?? []).map(s => [s.id, s]))

  // doctor + group rate lookups
  const staffIds = [...new Set(taskList.map(t => t.staff_id).filter(Boolean))] as string[]
  const { data: staff } = await sb.from('clinic_staff').select('id, name, doctor_group_id').in('id', staffIds)
  const staffMap = new Map((staff ?? []).map(s => [s.id, s]))
  const { data: groups } = await sb.from('doctor_groups').select('id, df_pct, df_unit')
  const groupMap = new Map((groups ?? []).map(g => [g.id, g]))
  const { data: catRates } = await sb
    .from('doctor_group_category_rates').select('doctor_group_id, category_id, df_value, df_unit')
  const catRateMap = new Map((catRates ?? []).map(r => [`${r.doctor_group_id}:${r.category_id}`, r]))
  const { data: cats } = await sb.from('sku_categories').select('id, name')
  const catMap = new Map((cats ?? []).map(c => [c.id, c.name]))

  const out: FlatRow[] = []
  for (const t of taskList) {
    const jo = joMap.get(t.job_order_id)
    if (!jo) continue
    const sbId = t.job_order_item_id ? itemToSb.get(t.job_order_item_id) : null
    const skuId = sbId ? sbToSku.get(sbId) : null
    const sku = skuId ? skuMap.get(skuId) : null
    const categoryId = sku?.category_id ?? null
    const st = t.staff_id ? staffMap.get(t.staff_id) : null
    const groupId = st?.doctor_group_id ?? null
    const group = groupId ? groupMap.get(groupId) : null
    const catRate = groupId && categoryId ? catRateMap.get(`${groupId}:${categoryId}`) : null

    out.push({
      job_order_no: jo.job_order_no,
      created_at: jo.created_at,
      status: jo.status,
      task_staff_name: st?.name ?? null,
      task_staff_role: t.staff_role,
      task_amount: Number(t.task_amount),
      task_unit: t.task_unit,
      sku_service_id: sku?.service_id ?? null,
      category_id: categoryId,
      category_name: categoryId ? (catMap.get(categoryId) ?? null) : null,
      doctor_group_df_pct: group ? Number(group.df_pct) : null,
      doctor_group_df_unit: group?.df_unit ?? null,
      cat_rate_matched: !!catRate,
      cat_rate_df_value: catRate ? Number(catRate.df_value) : null,
      cat_rate_df_unit: catRate?.df_unit ?? null,
    })
  }
  return out
}

// ─── Registry ─────────────────────────────────────────────────────────────────

export const DATASETS: DatasetDef[] = [
  {
    id: 'pos',
    label: 'POS — ขายสินค้า/บริการ',
    desc: 'transactions + items + staff + payments',
    tables: ['transactions', 'transaction_items', 'transaction_item_staff', 'transaction_payments', 'branches'],
    statuses: ['confirmed', 'pending_approval', 'cancelled', 'voided'],
    columns: POS_COLUMNS,
    fetch: fetchPos,
  },
  {
    id: 'job-orders',
    label: 'Job Orders — ค่ามือ/DF',
    desc: 'job_order_item_tasks + doctor group rate (lookup by category)',
    tables: ['job_orders', 'job_order_item_tasks', 'skus', 'clinic_staff', 'doctor_groups', 'doctor_group_category_rates'],
    statuses: ['confirmed', 'draft', 'cancelled'],
    columns: JO_COLUMNS,
    fetch: fetchJobOrders,
  },
]

export function findDataset(id: string): DatasetDef | undefined {
  return DATASETS.find(d => d.id === id)
}

export { round2 }
