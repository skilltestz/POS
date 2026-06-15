'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmt, toISO, useTableSort, useReportPage } from '../../_components/report-utils'
import { enqueueReport } from '@/lib/report-queue'

// ── Types ─────────────────────────────────────────────────────────────────────

interface TherapistRow {
  key: string
  datetime: string | null
  jobOrderNo: string
  branchName: string
  receiptNo: string | null
  therapistId: string
  therapistName: string
  categoryName: string | null
  groupName: string | null
  typeName: string | null
  bundleCode: string | null
  serviceId: string | null
  skuName: string | null
  taskName: string | null
  qtyUsed: number
  commissionMode: string | null
  taskAmount: number
}

interface StaffOption { id: string; name: string }

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDatetime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function modeLabel(mode: string | null): string {
  if (mode === 'equal') return 'หารเท่ากัน'
  if (mode === 'per_person') return 'รายคน'
  return '—'
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function TherapistTaskPage() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = todayRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [therapistFilter, setTherapistFilter] = useState<string>('all')
  const [therapistOptions, setTherapistOptions] = useState<StaffOption[]>([])
  const [allRows, setAllRows] = useState<TherapistRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)

  const supabase = createClient()

  useEffect(() => {
    supabase
      .from('clinic_staff')
      .select('id, name')
      .eq('role', 'therapist')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => setTherapistOptions(data ?? []))
  }, []) // eslint-disable-line

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      // Step 1: job_orders in date range + branch
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let joQ = (supabase as any)
        .from('job_orders')
        .select('id, job_order_no, confirmed_at, branch_id, branches(name)')
        .eq('status', 'finish')
        .gte('confirmed_at', toISO(dateFrom))
        .lte('confirmed_at', toISO(dateTo, true))
        .order('confirmed_at', { ascending: false })
      if (selectedBranchId) joQ = joQ.eq('branch_id', selectedBranchId)

      const { data: jos, error: joErr } = await joQ
      if (joErr) { handleDbError(joErr, 'ดึง Job Orders'); return }

      type JoRow = { id: string; job_order_no: string; confirmed_at: string | null; branch_id: string; branches: { name: string } | null }
      const joList = (jos ?? []) as JoRow[]
      const joMap = new Map(joList.map(j => [j.id, j]))
      const joIds = joList.map(j => j.id)

      if (joIds.length === 0) {
        setAllRows([])
        setSearched(true)
        return
      }

      // Step 2: therapist task rows for those JOs
      const { data: tasks, error: taskErr } = await supabase
        .from('job_order_item_tasks')
        .select(`
          id, task_amount, commission_mode, staff_id, task_id, job_order_id,
          clinic_staff!job_order_item_tasks_staff_id_fkey(name),
          service_tasks(name),
          job_order_items!job_order_item_tasks_job_order_item_id_fkey(
            qty_used, sku_name, service_id,
            category_name, group_name, type_name, bundle_code, service_balance_id
          )
        `)
        .in('job_order_id', joIds)
        .eq('staff_role', 'therapist')

      if (taskErr) { handleDbError(taskErr, 'ดึง Task'); return }

      // Step 3: batch-fetch receipt_no via service_balance → transaction
      const sbIds = [...new Set(
        (tasks ?? [])
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map(r => (r.job_order_items as any)?.service_balance_id)
          .filter(Boolean) as string[]
      )]
      const receiptMap = new Map<string, string | null>()
      if (sbIds.length > 0) {
        const { data: sbRows } = await supabase
          .from('service_balance')
          .select('id, transaction_id, transactions(receipt_no)')
          .in('id', sbIds)
        for (const sb of sbRows ?? []) {
          const tx = sb.transactions as { receipt_no: string | null } | null
          receiptMap.set(sb.id, tx?.receipt_no ?? null)
        }
      }

      const result: TherapistRow[] = []
      for (const r of tasks ?? []) {
        const jo = joMap.get(r.job_order_id)
        if (!jo) continue
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const joi = r.job_order_items as any
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const staff = r.clinic_staff as any
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const task = r.service_tasks as any
        const sbId = joi?.service_balance_id ?? null

        result.push({
          key: r.id,
          datetime: jo.confirmed_at,
          jobOrderNo: jo.job_order_no,
          branchName: jo.branches?.name ?? '—',
          receiptNo: sbId ? (receiptMap.get(sbId) ?? null) : null,
          therapistId: r.staff_id,
          therapistName: staff?.name ?? r.staff_id,
          categoryName: joi?.category_name ?? null,
          groupName: joi?.group_name ?? null,
          typeName: joi?.type_name ?? null,
          bundleCode: joi?.bundle_code ?? null,
          serviceId: joi?.service_id ?? null,
          skuName: joi?.sku_name ?? null,
          taskName: task?.name ?? null,
          qtyUsed: joi?.qty_used ?? 0,
          commissionMode: r.commission_mode ?? null,
          taskAmount: Number(r.task_amount ?? 0),
        })
      }

      // Sort by confirmed_at desc, then job_order_no, then therapist
      result.sort((a, b) => {
        if (!a.datetime || !b.datetime) return 0
        return b.datetime.localeCompare(a.datetime)
      })

      setAllRows(result)
      setSearched(true)
    }) } finally {
      setSearching(false)
    }
  }

  const dropdownFiltered = therapistFilter === 'all'
    ? allRows
    : allRows.filter(r => r.therapistId === therapistFilter)

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(dropdownFiltered, 'datetime', 'desc')
  const { paged, filtered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const totalAmount = filtered.reduce((s, r) => s + r.taskAmount, 0)

  const handleExport = () => {
    if (exporting || filtered.length === 0) return
    setExporting(true)
    try {
      const wsData = [
        ['วันที่/เวลา', 'Job Order No.', 'สาขา', 'Receipt No.', 'ผู้ช่วยแพทย์',
          'Category', 'Group', 'Type', 'Bundle Code', 'Service Code', 'บริการ',
          'Task', 'จำนวน', 'วิธีแบ่ง', 'ค่ามือ (บาท)'],
        ...filtered.map(r => [
          fmtDatetime(r.datetime),
          r.jobOrderNo,
          r.branchName,
          r.receiptNo ?? '',
          r.therapistName,
          r.categoryName ?? '',
          r.groupName ?? '',
          r.typeName ?? '',
          r.bundleCode ?? '',
          r.serviceId ?? '',
          r.skuName ?? '',
          r.taskName ?? '',
          r.qtyUsed,
          modeLabel(r.commissionMode),
          r.taskAmount,
        ]),
        ['', '', '', '', '', '', '', '', '', '', '', '', '', 'รวม', totalAmount],
      ]
      const ws = XLSX.utils.aoa_to_sheet(wsData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Therapist Task')
      XLSX.writeFile(wb, `therapist-task-${dateFrom}-${dateTo}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <ReportShell
      title="ค่ามือผู้ช่วยแพทย์ (Therapist)"
      dateFrom={dateFrom} dateTo={dateTo}
      onDateFromChange={setDateFrom} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={filtered.length} searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
      filters={
        <select
          value={therapistFilter}
          onChange={e => setTherapistFilter(e.target.value)}
          className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-violet-400"
        >
          <option value="all">ผู้ช่วยแพทย์ทั้งหมด</option>
          {therapistOptions.map(t => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      }
    >
      {paged.length > 0 && (
        <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <SortableTh active={sortKey === 'datetime'} dir={sortDir} onClick={() => toggleSort('datetime')}>วันที่/เวลา</SortableTh>
                  <SortableTh active={sortKey === 'jobOrderNo'} dir={sortDir} onClick={() => toggleSort('jobOrderNo')}>Job Order No.</SortableTh>
                  <SortableTh active={sortKey === 'branchName'} dir={sortDir} onClick={() => toggleSort('branchName')}>สาขา</SortableTh>
                  <Th>Receipt No.</Th>
                  <SortableTh active={sortKey === 'therapistName'} dir={sortDir} onClick={() => toggleSort('therapistName')}>ผู้ช่วยแพทย์</SortableTh>
                  <SortableTh active={sortKey === 'categoryName'} dir={sortDir} onClick={() => toggleSort('categoryName')}>Category</SortableTh>
                  <Th>Group</Th>
                  <Th>Type</Th>
                  <Th>Bundle</Th>
                  <Th>Service Code</Th>
                  <SortableTh active={sortKey === 'skuName'} dir={sortDir} onClick={() => toggleSort('skuName')}>บริการ</SortableTh>
                  <Th>Task</Th>
                  <SortableTh active={sortKey === 'qtyUsed'} dir={sortDir} onClick={() => toggleSort('qtyUsed')}>จำนวน</SortableTh>
                  <Th>วิธีแบ่ง</Th>
                  <SortableTh active={sortKey === 'taskAmount'} dir={sortDir} onClick={() => toggleSort('taskAmount')}>ค่ามือ (฿)</SortableTh>
                </tr>
              </thead>
              <tbody>
                {paged.map(r => (
                  <tr key={r.key} className="border-b border-gray-100 hover:bg-gray-50/50">
                    <Td>{fmtDatetime(r.datetime)}</Td>
                    <Td mono>{r.jobOrderNo}</Td>
                    <Td>{r.branchName}</Td>
                    <Td mono>{r.receiptNo ?? '—'}</Td>
                    <Td>{r.therapistName}</Td>
                    <Td>{r.categoryName ?? '—'}</Td>
                    <Td>{r.groupName ?? '—'}</Td>
                    <Td>{r.typeName ?? '—'}</Td>
                    <Td mono>{r.bundleCode ?? '—'}</Td>
                    <Td mono>{r.serviceId ?? '—'}</Td>
                    <Td>{r.skuName ?? '—'}</Td>
                    <Td>{r.taskName ?? '—'}</Td>
                    <Td right>{r.qtyUsed}</Td>
                    <Td>{modeLabel(r.commissionMode)}</Td>
                    <Td right>{fmt(r.taskAmount)}</Td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-violet-50 font-semibold text-xs">
                  <td colSpan={14} className="px-3 py-2 text-right text-gray-700">รวมค่ามือทั้งหมด</td>
                  <td className="px-3 py-2 text-right tabular-nums text-violet-700">฿{fmt(totalAmount)}</td>
                </tr>
              </tfoot>
            </table>
        </div>
      )}
    </ReportShell>
  )
}
