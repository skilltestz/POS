'use client'

import { Download, Loader2, Search, FileBarChart, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'

export interface ReportShellProps {
  title: string
  description?: string
  dateFrom: string
  onDateFromChange: (v: string) => void
  dateTo: string
  onDateToChange: (v: string) => void
  onSearch: () => void
  searching: boolean
  onExport: () => void
  exporting: boolean
  rowCount: number
  searched: boolean
  filters?: React.ReactNode
  children: React.ReactNode
}

export function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-3 py-2.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap bg-gray-50">
      {children}
    </th>
  )
}

export function SortableTh({ children, active, dir, onClick }: {
  children: React.ReactNode; active?: boolean; dir?: 'asc' | 'desc'; onClick?: () => void
}) {
  return (
    <th onClick={onClick}
      className="px-3 py-2.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap bg-gray-50 cursor-pointer select-none hover:bg-gray-100">
      <span className="inline-flex items-center gap-1">
        {children}
        {active ? (dir === 'asc' ? <ChevronUp size={11} /> : <ChevronDown size={11} />) : <ChevronsUpDown size={11} className="text-gray-300" />}
      </span>
    </th>
  )
}

export function Td({ children, right, mono }: { children: React.ReactNode; right?: boolean; mono?: boolean }) {
  return (
    <td className={`px-3 py-2 text-xs text-gray-900 whitespace-nowrap ${right ? 'text-right tabular-nums' : ''} ${mono ? 'font-mono' : ''}`}>
      {children}
    </td>
  )
}

export default function ReportShell({
  title,
  description,
  dateFrom, onDateFromChange,
  dateTo, onDateToChange,
  onSearch, searching,
  onExport, exporting,
  rowCount, searched,
  filters,
  children,
}: ReportShellProps) {
  return (
    <div className="p-4 max-w-7xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-indigo-100 rounded-lg flex-shrink-0">
          <FileBarChart size={16} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900">{title}</h1>
          {description && <p className="text-xs text-gray-400">{description}</p>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b bg-gray-50">
          <label className="text-xs text-gray-700 font-medium">ตั้งแต่</label>
          <input
            type="date"
            value={dateFrom}
            onChange={e => onDateFromChange(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <label className="text-xs text-gray-700 font-medium">ถึง</label>
          <input
            type="date"
            value={dateTo}
            onChange={e => onDateToChange(e.target.value)}
            className="text-xs text-gray-900 border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
          <button
            onClick={onSearch}
            disabled={searching}
            className="flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg px-3 py-1.5 hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {searching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
            Search
          </button>

          {filters && <div className="flex items-center gap-2">{filters}</div>}

          <div className="flex-1" />

          {searched && <span className="text-xs text-gray-400">{rowCount} รายการ</span>}

          <button
            onClick={onExport}
            disabled={exporting || rowCount === 0}
            className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-lg px-3 py-1.5 hover:bg-emerald-50 transition-colors disabled:opacity-40"
          >
            <Download size={12} />
            Export Excel
          </button>
        </div>

        {/* Content */}
        <div className="overflow-x-auto max-h-[calc(100vh-240px)] overflow-y-auto">
          {searching ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="animate-spin text-indigo-400" size={24} />
            </div>
          ) : !searched ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2">
              <Search size={32} className="text-gray-200" />
              <p className="text-xs text-gray-400">กรอกช่วงวันที่แล้วกด Search</p>
            </div>
          ) : rowCount === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2">
              <FileBarChart size={32} className="text-gray-200" />
              <p className="text-xs text-gray-400">ไม่พบข้อมูลในช่วงเวลาที่เลือก</p>
            </div>
          ) : children}
        </div>
      </div>
    </div>
  )
}
