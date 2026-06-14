'use client'

import { useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { currentMonthRange, fmt, fmtDate, toISO, useTableSort } from '../../_components/report-utils'

interface RawSb {
  id: string
  qty_total: number
  qty_used: number
  qty_locked: number
  unit_value: number
  created_at: string | null
  bundle_id: string | null
  members: { id: string; member_code: string | null; first_name: string | null; last_name: string | null; phone: string | null; phone_alt: string | null } | null
  skus: { service_id: string | null; name: string | null; display_name: string | null } | null
  bundles: { code: string | null; name: string | null } | null
}

interface SbRow {
  key: string
  created_at: string | null
  member_code: string | null
  member_name: string
  phone: string | null
  phone_alt: string | null
  bundle_code: string | null
  service_id: string | null
  service_name: string | null
  qty_remaining: number
  unit_value: number
  value_remaining: number
}

export default function ServiceBalanceReportPage() {
  const { handleDbError } = useAlert()
  const { from: defFrom, to: defTo } = currentMonthRange()

  const [dateFrom, setDateFrom] = useState(defFrom)
  const [dateTo, setDateTo] = useState(defTo)
  const [rows, setRows] = useState<SbRow[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const [memberFilter, setMemberFilter] = useState('')

  const filtered = useMemo(() => {
    const q = memberFilter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(r =>
      (r.member_name?.toLowerCase().includes(q))
      || (r.member_code?.toLowerCase().includes(q))
      || (r.phone?.includes(q)) || (r.phone_alt?.includes(q)),
    )
  }, [rows, memberFilter])

  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(filtered, 'created_at', 'desc')

  const handleSearch = async () => {
    setSearching(true)
    const supabase = createClient()
    // PostgREST cannot filter computed (qty_total-qty_used-qty_locked) → filter client-side.
    // service_balance has no branch_id column → no branch isolation here.
    const { data, error } = await supabase
      .from('service_balance')
      .select(`
        id, qty_total, qty_used, qty_locked, unit_value, created_at, bundle_id,
        members(id, member_code, first_name, last_name, phone, phone_alt),
        skus(service_id, name, display_name),
        bundles(code, name)
      `)
      .eq('is_voided', false)
      .eq('converted_to_wallet', false)
      .gte('created_at', toISO(dateFrom))
      .lte('created_at', toISO(dateTo, true))
      .order('created_at', { ascending: false })
    if (error) { handleDbError(error, 'ดึงรายงาน Service Balance'); setSearching(false); return }

    const out: SbRow[] = ((data ?? []) as unknown as RawSb[])
      .map(sb => {
        const qtyRemaining = Number(sb.qty_total) - Number(sb.qty_used) - Number(sb.qty_locked)
        return {
          key: sb.id,
          created_at: sb.created_at,
          member_code: sb.members?.member_code ?? null,
          member_name: [sb.members?.first_name, sb.members?.last_name].filter(Boolean).join(' ') || '—',
          phone: sb.members?.phone ?? null,
          phone_alt: sb.members?.phone_alt ?? null,
          bundle_code: sb.bundle_id ? (sb.bundles?.code ?? sb.bundles?.name ?? null) : null,
          service_id: sb.skus?.service_id ?? null,
          service_name: sb.skus?.display_name ?? sb.skus?.name ?? null,
          qty_remaining: qtyRemaining,
          unit_value: Number(sb.unit_value),
          value_remaining: qtyRemaining * Number(sb.unit_value),
        }
      })
      .filter(r => r.qty_remaining > 0)
    setRows(out)
    setSearched(true)
    setSearching(false)
  }

  const handleExport = () => {
    setExporting(true)
    try {
      const exportData = sorted.map(r => ({
        'วันที่': fmtDate(r.created_at),
        'รหัสสมาชิก': r.member_code ?? '',
        'ชื่อ-นามสกุล': r.member_name,
        'เบอร์โทร': r.phone ?? '',
        'เบอร์สำรอง': r.phone_alt ?? '',
        'Bundle Code': r.bundle_code ?? '',
        'Service ID': r.service_id ?? '',
        'บริการ': r.service_name ?? '',
        'คงเหลือ (qty)': r.qty_remaining,
        'หน่วยค่า': r.unit_value,
        'มูลค่าคงเหลือ': r.value_remaining,
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Service Balance')
      XLSX.writeFile(wb, `service_balance_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  const totalValue = filtered.reduce((s, r) => s + r.value_remaining, 0)

  return (
    <ReportShell
      title="คงเหลือบริการ (Service Balance)"
      description="ยอดบริการคงเหลือต่อสมาชิก (ตัด voided / converted ออก)"
      dateFrom={dateFrom}
      onDateFromChange={setDateFrom}
      dateTo={dateTo}
      onDateToChange={setDateTo}
      onSearch={handleSearch}
      searching={searching}
      onExport={handleExport}
      exporting={exporting}
      rowCount={filtered.length}
      searched={searched}
      filters={
        <input value={memberFilter} onChange={e => setMemberFilter(e.target.value)}
          placeholder="ค้นหาสมาชิก / รหัส / เบอร์"
          className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white w-56" />
      }
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>วันที่</SortableTh>
            <SortableTh active={sortKey === 'member_code'} dir={sortDir} onClick={() => toggleSort('member_code')}>รหัสสมาชิก</SortableTh>
            <SortableTh active={sortKey === 'member_name'} dir={sortDir} onClick={() => toggleSort('member_name')}>ชื่อ-นามสกุล</SortableTh>
            <Th>เบอร์โทร</Th>
            <Th>เบอร์สำรอง</Th>
            <Th>Bundle Code</Th>
            <Th>Service ID</Th>
            <SortableTh active={sortKey === 'service_name'} dir={sortDir} onClick={() => toggleSort('service_name')}>บริการ</SortableTh>
            <SortableTh active={sortKey === 'qty_remaining'} dir={sortDir} onClick={() => toggleSort('qty_remaining')}>คงเหลือ</SortableTh>
            <Th>หน่วยค่า</Th>
            <SortableTh active={sortKey === 'value_remaining'} dir={sortDir} onClick={() => toggleSort('value_remaining')}>มูลค่าคงเหลือ</SortableTh>
          </tr>
        </thead>
        <tbody>
          {sorted.map(r => (
            <tr key={r.key} className="border-b border-gray-50 hover:bg-gray-50">
              <Td>{fmtDate(r.created_at)}</Td>
              <Td mono>{r.member_code ?? '—'}</Td>
              <Td>{r.member_name}</Td>
              <Td mono>{r.phone ?? '—'}</Td>
              <Td mono>{r.phone_alt ?? '—'}</Td>
              <Td mono>{r.bundle_code ?? '—'}</Td>
              <Td mono>{r.service_id ?? '—'}</Td>
              <Td>{r.service_name ?? '—'}</Td>
              <Td right>{r.qty_remaining}</Td>
              <Td right>{fmt(r.unit_value)}</Td>
              <Td right>{fmt(r.value_remaining)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
            <Td>รวม</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td>
            <Td right>{fmt(totalValue)}</Td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
