'use client'

import { Download, Loader2, Search, FileBarChart, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react'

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
  // search + pagination
  searchText?: string
  onSearchTextChange?: (v: string) => void
  pageSize?: number
  onPageSizeChange?: (n: number) => void
  page?: number
  onPageChange?: (n: number) => void
  totalPages?: number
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
  searchText = '',
  onSearchTextChange,
  pageSize = 10,
  onPageSizeChange,
  page = 1,
  onPageChange,
  totalPages = 1,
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
        {/* Top toolbar: date range + search + filters */}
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

          {/* Search field - right side */}
          {onSearchTextChange && (
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchText}
                onChange={e => onSearchTextChange(e.target.value)}
                placeholder="ค้นหาในตาราง..."
                className="text-xs text-gray-900 border border-gray-300 rounded-lg pl-7 pr-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 w-52"
              />
            </div>
          )}
        </div>

        {/* Sub-toolbar: export + page size + row count */}
        {searched && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b bg-white">
            <button
              onClick={onExport}
              disabled={exporting || rowCount === 0}
              className="flex items-center gap-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg px-3 py-1.5 hover:bg-emerald-700 transition-colors disabled:opacity-40"
            >
              <Download size={12} />
              {exporting ? 'กำลัง Export...' : 'Export Excel'}
            </button>

            <div className="flex-1" />

            <span className="text-xs text-gray-400">{rowCount} รายการ</span>

            {onPageSizeChange && (
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-gray-500">แสดง</label>
                <select
                  value={pageSize}
                  onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange?.(1) }}
                  className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <label className="text-xs text-gray-500">รายการ/หน้า</label>
              </div>
            )}
          </div>
        )}

        {/* Content */}
        <div className="overflow-x-auto max-h-[calc(100vh-280px)] overflow-y-auto">
          {searching ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="animate-spin text-indigo-400" size={28} />
              <p className="text-xs text-gray-400">กำลังโหลดข้อมูล...</p>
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

        {/* Pagination */}
        {searched && rowCount > 0 && onPageChange && totalPages > 1 && (
          <div className="flex items-center justify-center gap-1 px-4 py-3 border-t bg-gray-50">
            <button
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 disabled:opacity-30 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
              .reduce<Array<number | 'ellipsis'>>((acc, p, idx, arr) => {
                if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis')
                acc.push(p)
                return acc
              }, [])
              .map((p, i) =>
                p === 'ellipsis' ? (
                  <span key={`e${i}`} className="px-1 text-xs text-gray-400">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => onPageChange(p as number)}
                    className={`min-w-[28px] h-7 rounded-lg text-xs font-medium transition-colors ${
                      p === page ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}
            <button
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 disabled:opacity-30 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
