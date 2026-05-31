'use client'

import { useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'

interface Row {
  id: string
  type: 'consult' | 'treatment'
  date: string | null
  receipt_no: string | null
  job_order_no: string | null
  member_hn: string | null
  doctor_name: string
  doctor_code: string | null
  group_name: string | null
  sku_code: string | null
  sku_name: string
  sku_category_name: string | null
  sku_group_name: string | null
  value: number
  qty: number | null
  consult_rate_label: string | null
  df_rate_label: string | null
  summary_consult: number | null
  summary_df: number | null
}

type TxRecord = {
  id: string; approved_at: string | null; receipt_no: string | null; total: number
  member_id: string | null; members: { member_code: string | null } | null
}

interface RawConsult {
  id: string
  share_pct: number
  split_amount: number | null
  staff_name: string
  transaction_id: string
  consult_fee: number | null
  clinic_staff: {
    code: string | null
    doctor_groups: { id: string; name: string; mode: string | null; consult_pct: number; consult_unit: string | null } | null
  } | null
}

type SkuDetail = {
  id?: string
  name: string
  display_name: string | null
  internal_id: string | null
  service_id: string
  category_id: string | null
  group_id: string | null
  sku_categories: { name: string } | null
  sku_groups: { name: string } | null
}

interface RawTxItem {
  id: string
  transaction_id: string
  qty: number
  unit_price: number
  subtotal: number
  net_amount: number
  sku_name: string
  display_name: string | null
  sku_id: string | null
  skus: SkuDetail | null
}

interface RawJobOrder {
  id: string
  job_order_no: string
  confirmed_at: string | null
  transaction_id: string | null
  doctor_id: string | null
  member_id: string | null
  transactions: { receipt_no: string | null } | null
  members: { member_code: string | null } | null
}

type SkuDetailSimple = {
  name: string
  display_name: string | null
  service_id: string
  internal_id: string | null
  category_id: string | null
  group_id: string | null
  sku_categories: { name: string } | null
  sku_groups: { name: string } | null
}

interface RawJobItem {
  id: string
  job_order_id: string
  qty_used: number
  service_balance: {
    unit_value: number
    skus: SkuDetailSimple | null
  } | null
}

interface RawTask {
  id: string
  job_order_item_id: string
  position: number | null
  task_amount: number
  task_unit: string
  commission_mode: string | null
  job_order_id: string
  clinic_staff: {
    name: string; code: string | null
    doctor_groups: {
      id: string; name: string; mode: string
      consult_pct: number; consult_unit: string
      df_pct: number; df_unit: string
    } | null
  } | null
  service_tasks: { name: string } | null
  job_order_items: {
    qty_used: number
    service_balance: {
      unit_value: number
      skus: SkuDetailSimple | null
    } | null
  } | null
}

function TypeBadge({ type }: { type: Row['type'] }) {
  return type === 'consult'
    ? <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-700">ค่าปรึกษา</span>
    : <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700">ค่าทำหัตถการ</span>
}

function RateBadge({ label }: { label: string | null }) {
  if (!label) return <span className="text-gray-300">—</span>
  return <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700">{label}</span>
}

export default function BackofficeDoctorDFPage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const [dateTo, setDateTo] = useState(initTo)
  const { handleDbError } = useAlert()
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const [filterDoctor, setFilterDoctor] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterGroup, setFilterGroup] = useState('')

  const doctorOptions = useMemo(() =>
    [...new Set(rows.map(r => r.doctor_name))].sort(), [rows])
  const categoryOptions = useMemo(() =>
    [...new Set(rows.map(r => r.sku_category_name).filter(Boolean))].sort() as string[], [rows])
  const groupOptions = useMemo(() =>
    [...new Set(rows.map(r => r.sku_group_name).filter(Boolean))].sort() as string[], [rows])

  const filteredRows = useMemo(() => rows.filter(r => {
    if (filterDoctor && r.doctor_name !== filterDoctor) return false
    if (filterCategory && r.sku_category_name !== filterCategory) return false
    if (filterGroup && r.sku_group_name !== filterGroup) return false
    return true
  }), [rows, filterDoctor, filterCategory, filterGroup])

  const handleSearch = async () => {
    setSearching(true)
    setSearched(true)
    setFilterDoctor('')
    setFilterCategory('')
    setFilterGroup('')
    const supabase = createClient()
    const allRows: Row[] = []

    // Stream 1: ค่าปรึกษา — confirmed transactions → transaction_consult
    const { data: txsRaw, error: e1 } = await supabase
      .from('transactions')
      .select('id, approved_at, receipt_no, total, member_id, members(member_code)')
      .eq('status', 'confirmed')
      .gte('approved_at', toISO(dateFrom))
      .lte('approved_at', toISO(dateTo, true)) as { data: TxRecord[] | null; error: unknown }

    if (handleDbError(e1, 'ดึงรายงาน')) { setSearching(false); return }
    const txs = txsRaw ?? []

    if (txs.length > 0) {
      const txMap = new Map(txs.map(t => [t.id, t]))
      const txIds = txs.map(t => t.id)

      const [{ data: consultsRaw, error: e2 }, { data: txItemsRaw, error: e2b }] = await Promise.all([
        supabase
          .from('transaction_consult')
          .select('id, share_pct, split_amount, staff_name, transaction_id, consult_fee, clinic_staff(code, doctor_groups(id, name, mode, consult_pct, consult_unit))')
          .in('transaction_id', txIds) as Promise<{ data: RawConsult[] | null; error: unknown }>,
        supabase
          .from('transaction_items')
          .select('id, transaction_id, qty, unit_price, subtotal, net_amount, sku_name, display_name, sku_id, skus(id, name, display_name, internal_id, service_id, category_id, group_id, sku_categories(name), sku_groups(name))')
          .in('transaction_id', txIds) as Promise<{ data: RawTxItem[] | null; error: unknown }>,
      ])

      if (handleDbError(e2, 'ดึงรายงาน')) { setSearching(false); return }
      if (handleDbError(e2b, 'ดึงรายงาน')) { setSearching(false); return }

      const txItemsMap = new Map<string, RawTxItem[]>()
      for (const item of txItemsRaw ?? []) {
        const arr = txItemsMap.get(item.transaction_id) ?? []
        arr.push(item)
        txItemsMap.set(item.transaction_id, arr)
      }

      // Fetch per-category rates for by_category groups
      const byCategGroupIds = [...new Set(
        (consultsRaw ?? [])
          .map(c => c.clinic_staff?.doctor_groups)
          .filter((g): g is NonNullable<typeof g> => g?.mode === 'by_category')
          .map(g => g.id)
      )]
      type CatRate = { consult_value: number; consult_unit: string | null }
      const catRatesMap = new Map<string, Map<string, CatRate>>()
      if (byCategGroupIds.length > 0) {
        const { data: catRatesRaw, error: eCat } = await supabase
          .from('doctor_group_category_rates')
          .select('doctor_group_id, category_id, consult_value, consult_unit')
          .in('doctor_group_id', byCategGroupIds) as { data: { doctor_group_id: string; category_id: string; consult_value: number; consult_unit: string | null }[] | null; error: unknown }
        if (handleDbError(eCat, 'ดึงรายงาน')) { setSearching(false); return }
        for (const r of catRatesRaw ?? []) {
          if (!catRatesMap.has(r.doctor_group_id)) catRatesMap.set(r.doctor_group_id, new Map())
          catRatesMap.get(r.doctor_group_id)!.set(r.category_id, { consult_value: r.consult_value, consult_unit: r.consult_unit })
        }
      }

      for (const c of consultsRaw ?? []) {
        const tx = txMap.get(c.transaction_id)
        if (!tx) continue

        const group = c.clinic_staff?.doctor_groups
        const txItems = txItemsMap.get(c.transaction_id) ?? []
        const memberHn = tx.members?.member_code ?? null

        if (txItems.length === 0) {
          // Fallback: no items found — single summary row
          const baseAmount = c.split_amount != null ? c.split_amount : Math.round(tx.total * c.share_pct / 100 * 100) / 100
          let consultRateLabel: string | null = null
          if (group) {
            consultRateLabel = group.mode === 'by_category' ? 'ตามหมวด' : group.consult_unit === 'baht' ? `฿${group.consult_pct}` : `${group.consult_pct}%`
          } else if (c.share_pct > 0) { consultRateLabel = `${c.share_pct}%` }
          let summaryConsult = c.consult_fee
          if (summaryConsult == null && group && group.mode !== 'by_category') {
            summaryConsult = group.consult_unit === 'baht' ? group.consult_pct : Math.round(baseAmount * group.consult_pct / 100 * 100) / 100
          }
          allRows.push({
            id: `consult-${c.id}`,
            type: 'consult',
            date: tx.approved_at,
            receipt_no: tx.receipt_no ?? null,
            job_order_no: null,
            member_hn: memberHn,
            doctor_name: c.staff_name,
            doctor_code: c.clinic_staff?.code ?? null,
            group_name: group?.name ?? null,
            sku_code: null,
            sku_name: 'ค่าปรึกษา',
            sku_category_name: null,
            sku_group_name: null,
            value: baseAmount,
            qty: null,
            consult_rate_label: consultRateLabel,
            df_rate_label: null,
            summary_consult: summaryConsult,
            summary_df: null,
          })
          continue
        }

        // One row per transaction item
        const itemsTotal = txItems.reduce((s, i) => s + i.subtotal, 0)
        for (const item of txItems) {
          const skuData = item.skus
          const itemVal = item.subtotal
          let itemRateLabel: string | null = null
          let itemConsult: number | null = null

          if (group) {
            if (group.mode === 'by_category') {
              const catRates = catRatesMap.get(group.id)
              const categoryId = skuData?.category_id ?? null
              const rate = categoryId ? catRates?.get(categoryId) : undefined
              const effUnit = rate ? rate.consult_unit : group.consult_unit
              const effVal = rate ? rate.consult_value : group.consult_pct
              itemRateLabel = effUnit === 'baht' ? `฿${effVal}` : `${effVal}%`
              const base = effUnit === 'baht' ? effVal : Math.round(itemVal * effVal / 100 * 100) / 100
              itemConsult = Math.round(base * c.share_pct / 100 * 100) / 100
            } else if (group.consult_unit === 'baht') {
              itemRateLabel = `฿${group.consult_pct}`
              itemConsult = itemsTotal > 0 ? Math.round(group.consult_pct * itemVal / itemsTotal * 100) / 100 : 0
            } else {
              itemRateLabel = `${group.consult_pct}%`
              itemConsult = Math.round(itemVal * group.consult_pct / 100 * c.share_pct / 100 * 100) / 100
            }
          } else if (c.share_pct > 0) {
            itemRateLabel = `${c.share_pct}%`
            if (c.consult_fee != null && itemsTotal > 0) {
              itemConsult = Math.round(c.consult_fee * itemVal / itemsTotal * 100) / 100
            }
          }

          allRows.push({
            id: `consult-${c.id}-${item.id}`,
            type: 'consult',
            date: tx.approved_at,
            receipt_no: tx.receipt_no ?? null,
            job_order_no: null,
            member_hn: memberHn,
            doctor_name: c.staff_name,
            doctor_code: c.clinic_staff?.code ?? null,
            group_name: group?.name ?? null,
            sku_code: skuData?.internal_id ?? null,
            sku_name: skuData?.display_name ?? skuData?.name ?? item.display_name ?? item.sku_name,
            sku_category_name: skuData?.sku_categories?.name ?? null,
            sku_group_name: skuData?.sku_groups?.name ?? null,
            value: itemVal,
            qty: item.qty,
            consult_rate_label: itemRateLabel,
            df_rate_label: null,
            summary_consult: itemConsult,
            summary_df: null,
          })
        }
      }
    }

    // Stream 2: ค่าทำหัตถการ — finished job orders (status='finish')
    const { data: jobOrdersRaw, error: e3 } = await supabase
      .from('job_orders')
      .select('id, job_order_no, confirmed_at, transaction_id, doctor_id, member_id, transactions(receipt_no), members(member_code)')
      .eq('status', 'finish')
      .gte('confirmed_at', toISO(dateFrom))
      .lte('confirmed_at', toISO(dateTo, true)) as { data: RawJobOrder[] | null; error: unknown }

    if (handleDbError(e3, 'ดึงรายงาน')) { setSearching(false); return }
    const jobOrders = jobOrdersRaw ?? []

    if (jobOrders.length > 0) {
      const joMap = new Map(jobOrders.map(j => [j.id, j]))
      const joIds = jobOrders.map(j => j.id)

      const { data: tasksRaw, error: e4 } = await supabase
        .from('job_order_item_tasks')
        .select(`
          id, job_order_item_id, position, task_amount, task_unit, commission_mode, job_order_id,
          clinic_staff(name, code, doctor_groups(id, name, mode, consult_pct, consult_unit, df_pct, df_unit)),
          service_tasks(name),
          job_order_items(qty_used, service_balance(unit_value, skus(name, display_name, service_id, internal_id, category_id, group_id, sku_categories(name), sku_groups(name))))
        `)
        .eq('staff_role', 'doctor')
        .in('job_order_id', joIds) as { data: RawTask[] | null; error: unknown }

      if (handleDbError(e4, 'ดึงรายงาน')) { setSearching(false); return }

      // Fetch per-category rates for by_category groups in task-based rows
      const taskByCategGroupIds = [...new Set(
        (tasksRaw ?? [])
          .map(t => t.clinic_staff?.doctor_groups)
          .filter((g): g is NonNullable<typeof g> => g?.mode === 'by_category')
          .map(g => g.id)
      )]
      type TaskCatRate = { doctor_group_id: string; category_id: string; consult_value: number; consult_unit: string; df_value: number; df_unit: string }
      const taskCatRatesMap = new Map<string, Map<string, TaskCatRate>>()
      if (taskByCategGroupIds.length > 0) {
        const { data: taskCatRatesRaw } = await supabase
          .from('doctor_group_category_rates')
          .select('doctor_group_id, category_id, consult_value, consult_unit, df_value, df_unit')
          .in('doctor_group_id', taskByCategGroupIds) as { data: TaskCatRate[] | null; error: unknown }
        for (const r of taskCatRatesRaw ?? []) {
          if (!taskCatRatesMap.has(r.doctor_group_id)) taskCatRatesMap.set(r.doctor_group_id, new Map())
          taskCatRatesMap.get(r.doctor_group_id)!.set(r.category_id, r)
        }
      }

      // Task-based rows (auto-generated doctor DF at confirm time)
      const josWithTasks = new Set((tasksRaw ?? []).map(t => t.job_order_id))

      // Build doctor count + max position per item — for multi-doctor base split
      const doctorCountPerItemId = new Map<string, number>()
      const maxPositionPerItemId = new Map<string, number>()
      for (const r of tasksRaw ?? []) {
        const key = r.job_order_item_id
        doctorCountPerItemId.set(key, (doctorCountPerItemId.get(key) ?? 0) + 1)
        const pos = r.position ?? 1
        if (pos > (maxPositionPerItemId.get(key) ?? 0)) maxPositionPerItemId.set(key, pos)
      }

      for (const r of tasksRaw ?? []) {
        const jo = joMap.get(r.job_order_id)
        if (!jo) continue

        const skuData = r.job_order_items?.service_balance?.skus
        const unitValue = r.job_order_items?.service_balance?.unit_value ?? 0
        const qtyUsed = r.job_order_items?.qty_used ?? 1
        const fullBase = unitValue > 0 ? unitValue * qtyUsed : r.task_amount

        // Split base by doctor count — remainder goes to last doctor (highest position)
        const doctorCount = doctorCountPerItemId.get(r.job_order_item_id) ?? 1
        const maxPos = maxPositionPerItemId.get(r.job_order_item_id) ?? 1
        const thisPos = r.position ?? 1
        let perDoctorBase: number
        if (doctorCount <= 1) {
          perDoctorBase = fullBase
        } else {
          const floorBase = Math.floor(fullBase / doctorCount * 10000) / 10000
          const totalFloored = floorBase * (doctorCount - 1)
          perDoctorBase = thisPos === maxPos
            ? Math.round((fullBase - totalFloored) * 10000) / 10000
            : floorBase
        }

        // task_amount = snapshotted DF rate at confirm time
        const dfRateLabel = r.task_unit === 'baht'
          ? `฿${fmt(r.task_amount)}`
          : `${r.task_amount}%`
        const summaryDf = r.task_unit === 'percent'
          ? Math.round(perDoctorBase * r.task_amount / 100 * 100) / 100
          : r.task_amount

        // Setting Consult — from doctor group (display label only, not used in sum)
        const group = r.clinic_staff?.doctor_groups
        const categoryId = skuData?.category_id ?? null
        let consultRateLabel: string | null = null
        if (group) {
          if (group.mode === 'by_category' && categoryId) {
            const catRates = taskCatRatesMap.get(group.id)
            const rate = catRates?.get(categoryId)
            const effUnit = rate ? rate.consult_unit : group.consult_unit
            const effVal  = rate ? rate.consult_value : group.consult_pct
            consultRateLabel = effUnit === 'baht' ? `฿${effVal}` : `${effVal}%`
          } else {
            consultRateLabel = group.consult_unit === 'baht' ? `฿${group.consult_pct}` : `${group.consult_pct}%`
          }
        }

        allRows.push({
          id: `task-${r.id}`,
          type: 'treatment',
          date: jo.confirmed_at,
          receipt_no: jo.transactions?.receipt_no ?? null,
          job_order_no: jo.job_order_no,
          member_hn: jo.members?.member_code ?? null,
          doctor_name: r.clinic_staff?.name ?? '—',
          doctor_code: r.clinic_staff?.code ?? null,
          group_name: group?.name ?? null,
          sku_code: skuData?.internal_id ?? null,
          sku_name: skuData?.display_name ?? skuData?.name ?? '—',
          sku_category_name: skuData?.sku_categories?.name ?? null,
          sku_group_name: skuData?.sku_groups?.name ?? null,
          value: perDoctorBase,
          qty: r.job_order_items?.qty_used ?? null,
          consult_rate_label: consultRateLabel,
          df_rate_label: dfRateLabel,
          summary_consult: null,
          summary_df: summaryDf,
        })
      }

      // Auto-DF rows — legacy JOs without task rows (before feature was implemented)
      const josAutoDF = jobOrders.filter(j => !josWithTasks.has(j.id) && j.doctor_id)
      if (josAutoDF.length > 0) {
        const autoJoIds = josAutoDF.map(j => j.id)
        const doctorIds = [...new Set(josAutoDF.map(j => j.doctor_id as string))]

        type DoctorRow = {
          id: string; name: string; code: string | null
          doctor_groups: { id: string; name: string; mode: string | null; df_pct: number; df_unit: string | null; consult_pct: number; consult_unit: string | null } | null
        }
        const [{ data: doctorsRaw, error: e5 }, { data: joItemsRaw, error: e6 }] = await Promise.all([
          supabase
            .from('clinic_staff')
            .select('id, name, code, doctor_groups(id, name, mode, df_pct, df_unit, consult_pct, consult_unit)')
            .in('id', doctorIds) as Promise<{ data: DoctorRow[] | null; error: unknown }>,
          supabase
            .from('job_order_items')
            .select('id, job_order_id, qty_used, service_balance(unit_value, skus(name, display_name, service_id, internal_id, category_id, group_id, sku_categories(name), sku_groups(name)))')
            .in('job_order_id', autoJoIds) as Promise<{ data: RawJobItem[] | null; error: unknown }>,
        ])

        if (handleDbError(e5, 'ดึงรายงาน')) { setSearching(false); return }
        if (handleDbError(e6, 'ดึงรายงาน')) { setSearching(false); return }

        const doctorMap = new Map<string, DoctorRow>((doctorsRaw ?? []).map(d => [d.id, d]))

        // Fetch category rates for by_category groups in auto-DF path
        const autoByCategGroupIds = [...new Set(
          (doctorsRaw ?? [])
            .map(d => d.doctor_groups)
            .filter((g): g is NonNullable<typeof g> => g?.mode === 'by_category')
            .map(g => g.id)
        )]
        type AutoCatRate = { doctor_group_id: string; category_id: string; df_value: number; df_unit: string; consult_value: number; consult_unit: string }
        const autoCatRatesMap = new Map<string, Map<string, AutoCatRate>>()
        if (autoByCategGroupIds.length > 0) {
          const { data: autoCatRatesRaw } = await supabase
            .from('doctor_group_category_rates')
            .select('doctor_group_id, category_id, df_value, df_unit, consult_value, consult_unit')
            .in('doctor_group_id', autoByCategGroupIds) as { data: AutoCatRate[] | null; error: unknown }
          for (const r of autoCatRatesRaw ?? []) {
            if (!autoCatRatesMap.has(r.doctor_group_id)) autoCatRatesMap.set(r.doctor_group_id, new Map())
            autoCatRatesMap.get(r.doctor_group_id)!.set(r.category_id, r)
          }
        }

        for (const item of joItemsRaw ?? []) {
          const jo = joMap.get(item.job_order_id)
          if (!jo || !jo.doctor_id) continue
          const doctor = doctorMap.get(jo.doctor_id)
          if (!doctor?.doctor_groups) continue
          const group = doctor.doctor_groups

          const skuData = item.service_balance?.skus
          const categoryId = skuData?.category_id ?? null
          const unitValue = item.service_balance?.unit_value ?? 0
          const baseValue = unitValue * item.qty_used

          let dfRateLabel: string
          let summaryDf: number
          let consultRateLabel: string | null = null

          if (group.mode === 'by_category' && categoryId) {
            const catRates = autoCatRatesMap.get(group.id)
            const rate = catRates?.get(categoryId)
            const effDfUnit  = rate?.df_unit  ?? group.df_unit  ?? 'pct'
            const effDfVal   = rate?.df_value ?? group.df_pct
            const effCsUnit  = rate?.consult_unit  ?? group.consult_unit  ?? 'pct'
            const effCsVal   = rate?.consult_value ?? group.consult_pct
            dfRateLabel  = effDfUnit === 'baht' ? `฿${effDfVal}` : `${effDfVal}%`
            summaryDf    = effDfUnit === 'baht' ? effDfVal : Math.round(baseValue * effDfVal / 100 * 100) / 100
            consultRateLabel = effCsUnit === 'baht' ? `฿${effCsVal}` : `${effCsVal}%`
          } else {
            dfRateLabel  = group.df_unit === 'baht' ? `฿${group.df_pct}` : `${group.df_pct}%`
            summaryDf    = group.df_unit === 'baht' ? group.df_pct : Math.round(baseValue * group.df_pct / 100 * 100) / 100
            consultRateLabel = group.consult_unit === 'baht' ? `฿${group.consult_pct}` : `${group.consult_pct}%`
          }

          allRows.push({
            id: `auto-df-${item.id}`,
            type: 'treatment',
            date: jo.confirmed_at,
            receipt_no: jo.transactions?.receipt_no ?? null,
            job_order_no: jo.job_order_no,
            member_hn: jo.members?.member_code ?? null,
            doctor_name: doctor.name,
            doctor_code: doctor.code ?? null,
            group_name: group.name,
            sku_code: skuData?.internal_id ?? null,
            sku_name: skuData?.display_name ?? skuData?.name ?? '—',
            sku_category_name: skuData?.sku_categories?.name ?? null,
            sku_group_name: skuData?.sku_groups?.name ?? null,
            value: baseValue,
            qty: item.qty_used,
            consult_rate_label: consultRateLabel,
            df_rate_label: dfRateLabel,
            summary_consult: null,
            summary_df: summaryDf,
          })
        }
      }
    }

    allRows.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    setRows(allRows)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(filteredRows.map(r => ({
      'ประเภท': r.type === 'consult' ? 'ค่าปรึกษา' : 'ค่าทำหัตถการ',
      'วันที่': fmtDate(r.date),
      'เลขที่อ้างอิง': r.receipt_no ?? '',
      'Job Order': r.job_order_no ?? '',
      'HN': r.member_hn ?? '',
      'ชื่อแพทย์': r.doctor_name,
      'รหัสแพทย์': r.doctor_code ?? '',
      'กลุ่ม': r.group_name ?? '',
      'รหัสบริการ': r.sku_code ?? '',
      'ชื่อบริการ': r.sku_name,
      'มูลค่า': r.value,
      'จำนวน': r.qty ?? '',
      'Setting Consult Rate': r.consult_rate_label ?? '',
      'Setting DF Rate': r.df_rate_label ?? '',
      'สรุป Consult (บาท)': r.summary_consult ?? '',
      'สรุป DF (บาท)': r.summary_df ?? '',
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'DF-แพทย์')
    XLSX.writeFile(wb, `DF_แพทย์_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const totalConsult = filteredRows.reduce((s, r) => s + (r.summary_consult ?? 0), 0)
  const totalDF = filteredRows.reduce((s, r) => s + (r.summary_df ?? 0), 0)

  return (
    <ReportShell
      title="DF แพทย์"
      description="ค่าปรึกษา + ค่าทำหัตถการ (Doctor Fee)"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={filteredRows.length} searched={searched}
    >
      {searched && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 px-2 py-2 bg-gray-50 border-b border-gray-100">
          <span className="text-xs text-gray-500 font-medium">ตัวกรอง:</span>
          <label className="flex items-center gap-1.5 text-xs text-gray-600">
            แพทย์
            <select
              className="border border-gray-200 rounded px-2 py-1 text-xs text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-300"
              value={filterDoctor}
              onChange={e => setFilterDoctor(e.target.value)}
            >
              <option value="">ทั้งหมด</option>
              {doctorOptions.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-600">
            Category
            <select
              className="border border-gray-200 rounded px-2 py-1 text-xs text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-300"
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
            >
              <option value="">ทั้งหมด</option>
              {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-600">
            Group
            <select
              className="border border-gray-200 rounded px-2 py-1 text-xs text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-300"
              value={filterGroup}
              onChange={e => setFilterGroup(e.target.value)}
            >
              <option value="">ทั้งหมด</option>
              {groupOptions.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          {(filterDoctor || filterCategory || filterGroup) && (
            <button
              onClick={() => { setFilterDoctor(''); setFilterCategory(''); setFilterGroup('') }}
              className="text-xs text-red-500 hover:text-red-700 underline ml-1"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      )}
      <table className="w-full text-xs">
        <thead className="sticky top-0">
          <tr>
            <Th>ประเภท</Th>
            <Th>วันที่</Th>
            <Th>เลขอ้างอิง</Th>
            <Th>Job Order</Th>
            <Th>HN</Th>
            <Th>ชื่อแพทย์</Th>
            <Th>รหัสแพทย์</Th>
            <Th>กลุ่ม</Th>
            <Th>รหัสบริการ</Th>
            <Th>ชื่อบริการ</Th>
            <Th>มูลค่า</Th>
            <Th>จำนวน</Th>
            <Th>Setting Consult</Th>
            <Th>Setting DF</Th>
            <Th>สรุป Consult</Th>
            <Th>สรุป DF</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {filteredRows.map(r => (
            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
              <Td><TypeBadge type={r.type} /></Td>
              <Td>{fmtDate(r.date)}</Td>
              <Td mono>{r.receipt_no ?? '—'}</Td>
              <Td mono>{r.job_order_no ?? '—'}</Td>
              <Td mono><span className="text-gray-500">{r.member_hn ?? '—'}</span></Td>
              <Td>
                <span className="font-medium text-blue-700">{r.doctor_name}</span>
              </Td>
              <Td mono><span className="text-gray-400">{r.doctor_code ?? '—'}</span></Td>
              <Td><span className="text-gray-500">{r.group_name ?? '—'}</span></Td>
              <Td mono><span className="text-gray-400">{r.sku_code ?? '—'}</span></Td>
              <Td>
                <span className="block max-w-[140px] truncate" title={r.sku_name}>{r.sku_name}</span>
              </Td>
              <Td right>
                {r.value > 0
                  ? <span className="tabular-nums">฿{fmt(r.value)}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right>{r.qty ?? '—'}</Td>
              <Td><RateBadge label={r.consult_rate_label} /></Td>
              <Td><RateBadge label={r.df_rate_label} /></Td>
              <Td right>
                {r.summary_consult != null && r.summary_consult > 0
                  ? <span className="font-semibold text-purple-700 tabular-nums">฿{fmt(r.summary_consult)}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right>
                {r.summary_df != null && r.summary_df > 0
                  ? <span className="font-semibold text-blue-700 tabular-nums">฿{fmt(r.summary_df)}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-gray-200 bg-gray-50">
          <tr>
            <td colSpan={14} className="px-3 py-2 text-xs font-semibold text-gray-500">
              รวม {filteredRows.length} รายการ{filteredRows.length !== rows.length ? ` (จากทั้งหมด ${rows.length})` : ''}
            </td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-purple-700">
              ฿{fmt(totalConsult)}
            </td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-blue-700">
              ฿{fmt(totalDF)}
            </td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
