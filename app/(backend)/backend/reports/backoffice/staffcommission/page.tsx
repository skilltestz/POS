'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO } from '../../_components/report-utils'

interface Row {
  id: string
  confirmed_at: string | null
  job_order_no: string
  staff_name: string
  staff_code: string | null
  service_name: string
  qty_used: number
  task_name: string
  task_amount: number
  task_unit: string
  commission_mode: string | null
}

interface RawTask {
  id: string
  task_amount: number
  task_unit: string
  commission_mode: string | null
  job_order_id: string
  clinic_staff: { name: string; code: string | null } | null
  service_tasks: { name: string } | null
  job_order_items: {
    qty_used: number
    service_balance: { skus: { name: string; display_name: string | null } | null } | null
  } | null
}

function ModeBadge({ mode }: { mode: string | null }) {
  if (!mode) return <span className="text-gray-300 text-[10px]">—</span>
  const map: Record<string, { label: string; cls: string }> = {
    equal: { label: 'หารเท่ากัน', cls: 'bg-violet-100 text-violet-700' },
    per_person: { label: 'รายคน', cls: 'bg-indigo-100 text-indigo-700' },
  }
  const s = map[mode] ?? { label: mode, cls: 'bg-gray-100 text-gray-500' }
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.cls}`}>{s.label}</span>
}

export default function BackofficeStaffCommissionPage() {
  const { from: initFrom, to: initTo } = currentMonthRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Row[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = async () => {
    setSearching(true)
    setSearched(true)
    const supabase = createClient()

    // 2-step: fetch confirmed job_order IDs in date range first
    const { data: jobOrdersRaw , error: __e6 } = await supabase
      .from('job_orders')
      .select('id, job_order_no, confirmed_at')
      .eq('status', 'confirmed')
      .gte('confirmed_at', toISO(dateFrom))
      .lte('confirmed_at', toISO(dateTo, true))

    if (handleDbError(__e6, 'ดึงรายงาน')) return
    const jobOrders = jobOrdersRaw ?? []
    if (jobOrders.length === 0) { setRows([]); setSearching(false); return }

    const jobOrderMap = new Map(jobOrders.map(j => [j.id, j]))
    const jobOrderIds = jobOrders.map(j => j.id)

    const { data: tasksRaw , error: __e7 } = await supabase
      .from('job_order_item_tasks')
      .select(`
        id, task_amount, task_unit, commission_mode, job_order_id,
        clinic_staff(name, code),
        service_tasks(name),
        job_order_items(qty_used, service_balance(skus(name, display_name)))
      `)
      .eq('staff_role', 'therapist')
      .in('job_order_id', jobOrderIds) as { data: RawTask[] | null }

    if (handleDbError(__e7, 'ดึงรายงาน')) return
    const mapped: Row[] = (tasksRaw ?? []).map(r => {
      const jo = jobOrderMap.get(r.job_order_id)
      const skus = r.job_order_items?.service_balance?.skus
      return {
        id: r.id,
        confirmed_at: jo?.confirmed_at ?? null,
        job_order_no: jo?.job_order_no ?? '—',
        staff_name: r.clinic_staff?.name ?? '—',
        staff_code: r.clinic_staff?.code ?? null,
        service_name: skus?.display_name ?? skus?.name ?? '—',
        qty_used: r.job_order_items?.qty_used ?? 0,
        task_name: r.service_tasks?.name ?? '—',
        task_amount: r.task_amount,
        task_unit: r.task_unit,
        commission_mode: r.commission_mode,
      }
    }).sort((a, b) => (a.confirmed_at ?? '').localeCompare(b.confirmed_at ?? ''))

    setRows(mapped)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(rows.map(r => ({
      'วันที่ Confirm': fmtDate(r.confirmed_at),
      'Job Order No': r.job_order_no,
      'ผู้ช่วยแพทย์': r.staff_name,
      'รหัส': r.staff_code ?? '',
      'บริการ': r.service_name,
      'จำนวน': r.qty_used,
      'Task': r.task_name,
      'ค่ามือ': r.task_amount,
      'หน่วย': r.task_unit === 'percent' ? '%' : 'บาท',
      'รูปแบบ': r.commission_mode ?? '',
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'ค่ามือ-Staff')
    XLSX.writeFile(wb, `ค่ามือ_Staff_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  const totalBaht = rows.filter(r => r.task_unit === 'baht').reduce((s, r) => s + r.task_amount, 0)

  return (
    <ReportShell
      title="ค่ามือ Staff (ผู้ช่วยแพทย์)"
      description="Commission ผู้ช่วยแพทย์จาก Job Order ที่ Confirm แล้ว"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={rows.length} searched={searched}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <Th>วันที่ Confirm</Th><Th>Job Order No</Th><Th>ผู้ช่วยแพทย์</Th>
            <Th>บริการ</Th><Th>จำนวน</Th><Th>Task</Th><Th>ค่ามือ</Th><Th>รูปแบบ</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {rows.map(r => (
            <tr key={r.id} className="hover:bg-gray-50 transition-colors">
              <Td>{fmtDate(r.confirmed_at)}</Td>
              <Td mono>{r.job_order_no}</Td>
              <Td>
                <span className="font-medium text-emerald-700">{r.staff_name}</span>
                {r.staff_code && <span className="ml-1.5 text-[10px] text-gray-400 font-mono">{r.staff_code}</span>}
              </Td>
              <Td><span className="block max-w-[160px] truncate" title={r.service_name}>{r.service_name}</span></Td>
              <Td right>{r.qty_used}</Td>
              <Td>
                {r.task_name !== '—'
                  ? <span className="text-violet-700 font-medium">{r.task_name}</span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td right>
                {r.task_amount > 0
                  ? <span className="font-semibold text-indigo-700">
                      {r.task_unit === 'percent' ? `${fmt(r.task_amount)}%` : `฿${fmt(r.task_amount)}`}
                    </span>
                  : <span className="text-gray-300">—</span>}
              </Td>
              <Td><ModeBadge mode={r.commission_mode} /></Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-gray-200 bg-gray-50">
          <tr>
            <td colSpan={6} className="px-3 py-2 text-xs font-semibold text-gray-500">รวม {rows.length} รายการ</td>
            <td className="px-3 py-2 text-xs font-bold text-right tabular-nums text-indigo-700">
              ฿{fmt(totalBaht)}<span className="text-gray-400 font-normal ml-1 text-[10px]">(บาทเท่านั้น)</span>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
