'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO, cashSum, type PaymentForRatio } from '../../_components/report-utils'

interface DoctorRow {
  key: string
  kind: 'Consult' | 'DF'
  date: string | null
  refNo: string
  doctor: string
  skuCode: string
  category: string
  base: number
  rate: string
  net: number
}

// Consult source: transactions + transaction_consult (doctor share captured at POS).
interface RawConsultTx {
  id: string
  created_at: string | null
  transaction_no: string
  transaction_payments: PaymentForRatio[]
  transaction_consult: { staff_name: string; share_pct: number; staff_id: string | null }[]
}

export default function DoctorConsultDfReportPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = currentMonthRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<DoctorRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const round2 = (n: number) => Math.round(n * 100) / 100

  const loadConsult = async (): Promise<DoctorRow[]> => {
    const supabase = createClient()
    let query = supabase
      .from('transactions')
      .select(`
        id, created_at, transaction_no, contract_no,
        transaction_payments(channel_type, is_complimentary, amount),
        transaction_consult(staff_name, share_pct, staff_id)
      `)
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })
    if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)

    const { data, error } = await query
    if (error) { handleDbError(error, 'ดึง Consult'); return [] }

    const out: DoctorRow[] = []
    for (const tx of (data ?? []) as unknown as RawConsultTx[]) {
      const base = cashSum(tx.transaction_payments ?? [])
      for (const c of tx.transaction_consult ?? []) {
        if (!c.share_pct) continue
        out.push({
          key: `c-${tx.id}-${c.staff_id ?? c.staff_name}`,
          kind: 'Consult',
          date: tx.created_at,
          refNo: tx.contract_no ?? tx.transaction_no,
          doctor: c.staff_name,
          skuCode: '—',
          category: '—',
          base: round2(base),
          rate: `${c.share_pct}%`,
          net: round2(base * (Number(c.share_pct) / 100)),
        })
      }
    }
    return out
  }

  const loadDf = async (): Promise<DoctorRow[]> => {
    const supabase = createClient()
    let joQuery = supabase
      .from('job_orders')
      .select('id, job_order_no, created_at, branch_id')
      .eq('status', 'confirmed')
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
    if (selectedBranchId) joQuery = joQuery.eq('branch_id', selectedBranchId)

    const { data: jos, error: joErr } = await joQuery
    if (joErr) { handleDbError(joErr, 'ดึง Job Order'); return [] }
    const joList = jos ?? []
    if (joList.length === 0) return []
    const joMap = new Map(joList.map(j => [j.id, j]))
    const joIds = joList.map(j => j.id)

    const { data: tasks, error: tErr } = await supabase
      .from('job_order_item_tasks')
      .select('id, job_order_id, job_order_item_id, staff_id, staff_role, task_amount, task_unit')
      .in('job_order_id', joIds)
      .eq('staff_role', 'doctor')
    if (tErr) { handleDbError(tErr, 'ดึงค่ามือแพทย์'); return [] }
    const taskList = tasks ?? []
    if (taskList.length === 0) return []

    // Resolve sku/category via job_order_items -> service_balance -> skus.
    const itemIds = [...new Set(taskList.map(t => t.job_order_item_id).filter(Boolean))] as string[]
    const { data: items } = await supabase
      .from('job_order_items').select('id, service_balance_id').in('id', itemIds)
    const itemToSb = new Map((items ?? []).map(i => [i.id, i.service_balance_id]))
    const sbIds = [...new Set((items ?? []).map(i => i.service_balance_id).filter(Boolean))] as string[]
    const { data: balances } = await supabase
      .from('service_balance').select('id, sku_id').in('id', sbIds)
    const sbToSku = new Map((balances ?? []).map(b => [b.id, b.sku_id]))
    const skuIds = [...new Set((balances ?? []).map(b => b.sku_id).filter(Boolean))] as string[]
    const { data: skus } = await supabase
      .from('skus').select('id, internal_id, service_id, category_id').in('id', skuIds)
    const skuMap = new Map((skus ?? []).map(s => [s.id, s]))

    // Lookups for doctor + rate.
    const staffIds = [...new Set(taskList.map(t => t.staff_id).filter(Boolean))] as string[]
    const { data: staff } = await supabase
      .from('clinic_staff').select('id, name, doctor_group_id').in('id', staffIds)
    const staffMap = new Map((staff ?? []).map(s => [s.id, s]))
    const { data: groups } = await supabase.from('doctor_groups').select('id, df_pct, df_unit')
    const groupMap = new Map((groups ?? []).map(g => [g.id, g]))
    const { data: catRates } = await supabase
      .from('doctor_group_category_rates').select('doctor_group_id, category_id, df_value, df_unit')
    const catRateMap = new Map((catRates ?? []).map(r => [`${r.doctor_group_id}:${r.category_id}`, r]))
    const { data: cats } = await supabase.from('sku_categories').select('id, name')
    const catMap = new Map((cats ?? []).map(c => [c.id, c.name]))

    const out: DoctorRow[] = []
    for (const t of taskList) {
      const jo = joMap.get(t.job_order_id)
      const sb = t.job_order_item_id ? itemToSb.get(t.job_order_item_id) : null
      const skuId = sb ? sbToSku.get(sb) : null
      const sku = skuId ? skuMap.get(skuId) : null
      const doc = t.staff_id ? staffMap.get(t.staff_id) : null
      const groupId = doc?.doctor_group_id ?? null
      const catId = sku?.category_id ?? null
      const special = groupId && catId ? catRateMap.get(`${groupId}:${catId}`) : null
      const grp = groupId ? groupMap.get(groupId) : null
      const rateVal = special ? Number(special.df_value) : (grp ? Number(grp.df_pct) : 0)
      const rateUnit = special ? special.df_unit : (grp ? grp.df_unit : 'percent')
      const net = round2(Number(t.task_amount))
      const base = rateUnit === 'percent' && rateVal > 0 ? round2(net / (rateVal / 100)) : net
      const rateLabel = special
        ? `${rateVal}${rateUnit === 'percent' ? '%' : '฿'} (พิเศษ)`
        : `${rateVal}${rateUnit === 'percent' ? '%' : '฿'}`
      out.push({
        key: `d-${t.id}`,
        kind: 'DF',
        date: jo?.created_at ?? null,
        refNo: jo?.job_order_no ?? '—',
        doctor: doc?.name ?? '—',
        skuCode: sku?.internal_id ?? sku?.service_id ?? '—',
        category: catId ? (catMap.get(catId) ?? '—') : '—',
        base,
        rate: rateLabel,
        net,
      })
    }
    return out
  }

  const handleSearch = async () => {
    setSearching(true)
    const [consult, df] = await Promise.all([loadConsult(), loadDf()])
    const merged = [...consult, ...df].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    setRows(merged)
    setSearched(true)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = rows.map(r => ({
        'ประเภท': r.kind,
        'วันที่': fmtDate(r.date),
        'เลขที่ธุรกรรม/JO': r.refNo,
        'ชื่อแพทย์': r.doctor,
        'รหัสสินค้า': r.skuCode,
        'หมวดหมู่': r.category,
        'ผลงานฐาน': Number(r.base),
        'อัตราเรท': r.rate,
        'ยอดสุทธิแพทย์': Number(r.net),
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'ค่ามือแพทย์')
      XLSX.writeFile(wb, `doctor_consult_df_${dateFrom}_${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const total = rows.reduce((s, r) => s + r.net, 0)

  return (
    <ReportShell
      title="ผลงานและค่ามือแพทย์ (Consult & DF)"
      description="% Consult ตอนซื้อ (POS) + % DF ตอนทำหัตถการ (Job Order) พร้อมเรทพิเศษรายหมวดหมู่"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching}
      onExport={handleExport}
      exporting={exporting}
      rowCount={rows.length}
      searched={searched}
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <Th>ประเภท</Th>
            <Th>วันที่</Th>
            <Th>ธุรกรรม/JO</Th>
            <Th>ชื่อแพทย์</Th>
            <Th>รหัสสินค้า</Th>
            <Th>หมวดหมู่</Th>
            <Th>ผลงานฐาน</Th>
            <Th>อัตราเรท</Th>
            <Th>ยอดสุทธิแพทย์</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${r.kind === 'Consult' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {r.kind}
                </span>
              </Td>
              <Td>{fmtDate(r.date)}</Td>
              <Td mono>{r.refNo}</Td>
              <Td>{r.doctor}</Td>
              <Td mono>{r.skuCode}</Td>
              <Td>{r.category}</Td>
              <Td right>{fmt(r.base)}</Td>
              <Td>{r.rate}</Td>
              <Td right>{fmt(r.net)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(total)}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
