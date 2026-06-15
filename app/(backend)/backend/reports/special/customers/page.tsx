'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import * as XLSX from 'xlsx'
import { enqueueReport } from '@/lib/report-queue'
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { todayRange, fmtDate, toISO, useTableSort, useReportPage } from '../../_components/report-utils'
import type { Tables } from '@/types/database'

type Member = Tables<'members'> & {
  branches: { code: string; name: string } | null
  date_of_birth?: string | null
}

function fmtDOB(dob: string | null | undefined) {
  if (!dob) return '—'
  const [y, mo, d] = dob.split('-')
  return `${d}/${mo}/${y}`
}

function calcAge(dob: string | null | undefined): string {
  if (!dob) return '—'
  const birth = new Date(dob)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return `${age} ปี`
}

function fullName(m: Member) {
  return [m.first_name, m.middle_name, m.last_name].filter(Boolean).join(' ')
}

function fullAddress(m: Member) {
  return [m.address_no, m.address_tambon, m.address_province, m.address_zip]
    .filter(Boolean).join(' ')
}

export default function SpecialCustomersPage() {
  const { from: initFrom, to: initTo } = todayRange()
  const [dateFrom, setDateFrom] = useState(initFrom)
  const { handleDbError } = useAlert()
  const [dateTo, setDateTo] = useState(initTo)
  const [rows, setRows] = useState<Member[]>([])
  const [searching, setSearching] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [searched, setSearched] = useState(false)
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(rows, 'created_at', 'desc')
  const { paged, filtered: searchFiltered, page, setPage, pageSize, setPageSize, searchText, setSearchText, totalPages } = useReportPage(sorted)

  const handleSearch = async () => {
    if (searching) return
    setSearching(true)
    try { await enqueueReport(async () => {
      const supabase = createClient()
      const { data, error: __dbErr } = await supabase
        .from('members')
        .select(`
          id, created_at, member_code,
          first_name, middle_name, last_name, nickname,
          gender, date_of_birth, phone, phone_alt, email, line_id,
          nationality,
          address_no, address_tambon, address_province, address_zip,
          source_channel, appointment_channel,
          branches(code, name)
        `)
        .gte('created_at', toISO(dateFrom))
        .lte('created_at', toISO(dateTo, true))
        .order('created_at', { ascending: false })

      if (handleDbError(__dbErr, 'ดึงรายงาน')) return
      setRows((data ?? []) as Member[])
      setSearched(true)
    }) } finally { setSearching(false) }
  }

  const handleExport = () => {
    setExporting(true)
    const ws = XLSX.utils.json_to_sheet(searchFiltered.map(m => ({
      'สร้างเมื่อ': fmtDate(m.created_at),
      'MemberID': m.member_code ?? '—',
      'สาขา': m.branches?.code ?? '—',
      'ชื่อ-นามสกุล': fullName(m),
      'เพศ': m.gender ?? '—',
      'เบอร์โทรหลัก': m.phone ?? '—',
      'เบอร์โทรสำรอง': m.phone_alt ?? '—',
      'E-mail': m.email ?? '—',
      'Line ID': m.line_id ?? '—',
      'วันเกิด (ค.ศ.)': fmtDOB(m.date_of_birth),
      'อายุ': calcAge(m.date_of_birth),
      'สัญชาติ': m.nationality ?? '—',
      'ที่อยู่': fullAddress(m) || '—',
      'รู้จักผ่าน': m.source_channel ?? '—',
      'จองผ่าน': m.appointment_channel ?? '—',
    })))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Special-ข้อมูลลูกค้า')
    XLSX.writeFile(wb, `Special_ข้อมูลลูกค้า_${dateFrom}_${dateTo}.xlsx`)
    setExporting(false)
  }

  return (
    <ReportShell
      title="ข้อมูลลูกค้า" description="สมาชิกที่สร้างในช่วงเวลาที่เลือก"
      dateFrom={dateFrom} onDateFromChange={setDateFrom}
      dateTo={dateTo} onDateToChange={setDateTo}
      onSearch={handleSearch} searching={searching}
      onExport={handleExport} exporting={exporting}
      rowCount={searchFiltered.length} searched={searched}
      searchText={searchText} onSearchTextChange={setSearchText}
      pageSize={pageSize} onPageSizeChange={setPageSize}
      page={page} onPageChange={setPage} totalPages={totalPages}
    >
      <table className="w-full">
        <thead className="sticky top-0">
          <tr>
            <SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>สร้างเมื่อ</SortableTh>
            <SortableTh active={sortKey === 'member_code'} dir={sortDir} onClick={() => toggleSort('member_code')}>MemberID</SortableTh>
            <Th>สาขา</Th>
            <SortableTh active={sortKey === 'first_name'} dir={sortDir} onClick={() => toggleSort('first_name')}>ชื่อ-นามสกุล</SortableTh>
            <SortableTh active={sortKey === 'gender'} dir={sortDir} onClick={() => toggleSort('gender')}>เพศ</SortableTh>
            <Th>วันเกิด</Th>
            <Th>อายุ</Th>
            <SortableTh active={sortKey === 'phone'} dir={sortDir} onClick={() => toggleSort('phone')}>เบอร์โทรหลัก</SortableTh>
            <Th>เบอร์โทรสำรอง</Th>
            <Th>E-mail</Th>
            <Th>Line ID</Th>
            <SortableTh active={sortKey === 'nationality'} dir={sortDir} onClick={() => toggleSort('nationality')}>สัญชาติ</SortableTh>
            <Th>ที่อยู่</Th>
            <Th>รู้จักผ่าน</Th>
            <Th>จองผ่าน</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {paged.map(m => (
            <tr key={m.id} className="hover:bg-gray-50 transition-colors">
              <Td>{fmtDate(m.created_at)}</Td>
              <Td mono>{m.member_code ?? '—'}</Td>
              <Td>
                <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-mono font-semibold">
                  {m.branches?.code ?? '—'}
                </span>
              </Td>
              <Td>
                <span className="font-medium">{fullName(m)}</span>
                {m.nickname && (
                  <span className="ml-1.5 text-[10px] text-gray-400">({m.nickname})</span>
                )}
              </Td>
              <Td>{m.gender ?? '—'}</Td>
              <Td>{fmtDOB(m.date_of_birth)}</Td>
              <Td>{calcAge(m.date_of_birth)}</Td>
              <Td mono>{m.phone ?? '—'}</Td>
              <Td mono>{m.phone_alt ?? '—'}</Td>
              <Td>{m.email ?? '—'}</Td>
              <Td>{m.line_id ?? '—'}</Td>
              <Td>{m.nationality ?? '—'}</Td>
              <Td>
                <span className="block max-w-[200px] truncate text-gray-700" title={fullAddress(m)}>
                  {fullAddress(m) || '—'}
                </span>
              </Td>
              <Td>{m.source_channel ?? '—'}</Td>
              <Td>{m.appointment_channel ?? '—'}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t bg-gray-50">
          <tr>
            <td colSpan={15} className="px-3 py-2 text-xs font-semibold text-gray-500">
              {rows.length} สมาชิก
            </td>
          </tr>
        </tfoot>
      </table>
    </ReportShell>
  )
}
