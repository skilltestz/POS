import { useMemo, useState, useCallback } from 'react'

export type SortDir = 'asc' | 'desc'

export function useTableSort<T>(rows: T[], initialKey: keyof T | null = null, initialDir: SortDir = 'desc') {
  const [sortKey, setSortKey] = useState<keyof T | null>(initialKey)
  const [sortDir, setSortDir] = useState<SortDir>(initialDir)

  const toggleSort = (key: keyof T) => {
    if (sortKey === key) { setSortDir(d => d === 'asc' ? 'desc' : 'asc') }
    else { setSortKey(key); setSortDir('asc') }
  }

  const sorted = useMemo(() => {
    if (!sortKey) return rows
    const copy = [...rows]
    copy.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey]
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      let cmp: number
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv
      else cmp = String(av).localeCompare(String(bv), 'th')
      return sortDir === 'asc' ? cmp : -cmp
    })
    return copy
  }, [rows, sortKey, sortDir])

  return { sorted, sortKey, sortDir, toggleSort }
}

export function currentMonthRange() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const lastDay = new Date(y, now.getMonth() + 1, 0).getDate()
  return {
    from: `${y}-${m}-01`,
    to: `${y}-${m}-${String(lastDay).padStart(2, '0')}`,
  }
}

export function todayRange() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const today = `${y}-${m}-${d}`
  return { from: today, to: today }
}

export function useReportPage<T>(rows: T[], defaultPageSize = 10) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)
  const [searchText, setSearchText] = useState('')

  const filtered = useMemo(() => {
    if (!searchText.trim()) return rows
    const q = searchText.trim().toLowerCase()
    return rows.filter(row =>
      Object.values(row as Record<string, unknown>).some(v =>
        v != null && String(v).toLowerCase().includes(q)
      )
    )
  }, [rows, searchText])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  )

  const handlePageSizeChange = useCallback((n: number) => {
    setPageSize(n)
    setPage(1)
  }, [])

  const handleSearchTextChange = useCallback((v: string) => {
    setSearchText(v)
    setPage(1)
  }, [])

  return {
    paged,
    filtered,
    page: safePage,
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    searchText,
    setSearchText: handleSearchTextChange,
    totalPages,
  }
}

export function fmt(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

export function toISO(date: string, endOfDay = false) {
  return `${date}T${endOfDay ? '23:59:59' : '00:00:00'}+07:00`
}

export const CASH_TYPES = new Set(['cash', 'credit', 'transfer'])

export interface SellerValue {
  staff_name: string
  value: number
}

interface RawItemStaff {
  staff_name: string
  role: string
  share_pct: number
}

interface RawItemForCalc {
  subtotal: number
  transaction_item_staff: RawItemStaff[]
}

interface RawPaymentForCalc {
  channel_type: string
  is_complimentary: boolean | null
  amount: number
}

interface RawTxnForCalc {
  subtotal: number
  total: number
  transaction_items: RawItemForCalc[]
  transaction_payments: RawPaymentForCalc[]
}

// Computes per-seller cash-weighted value after bill discount.
// billRatio spreads discount; cashRatio strips wallet/complimentary.
export function computeSellerValues(tx: RawTxnForCalc): Record<string, SellerValue> {
  const allPaid = tx.transaction_payments.reduce((s, p) => s + Number(p.amount), 0)
  const cashPaid = tx.transaction_payments
    .filter(p => CASH_TYPES.has(p.channel_type) && !p.is_complimentary)
    .reduce((s, p) => s + Number(p.amount), 0)

  if (allPaid === 0 || cashPaid === 0) return {}

  const cashRatio = cashPaid / allPaid
  const billRatio = Number(tx.subtotal) > 0 ? Number(tx.total) / Number(tx.subtotal) : 1
  const result: Record<string, SellerValue> = {}

  // Key by staff_name: transaction_item_staff.staff_id is NULL in this schema,
  // staff_name holds the seller's username.
  for (const item of tx.transaction_items) {
    const itemCash = Number(item.subtotal) * billRatio * cashRatio
    for (const s of item.transaction_item_staff) {
      if (s.role !== 'sales') continue
      const share = Math.round(itemCash * (Number(s.share_pct) / 100) * 10000) / 10000
      if (!result[s.staff_name]) result[s.staff_name] = { staff_name: s.staff_name, value: 0 }
      result[s.staff_name].value = Math.round((result[s.staff_name].value + share) * 10000) / 10000
    }
  }
  return result
}

const round4 = (n: number) => Math.round(n * 10000) / 10000

export interface PaymentForRatio {
  channel_type: string
  is_complimentary: boolean | null
  amount: number
}

// Sum of cash-group payments (cash + credit + transfer), excluding complimentary.
export function cashSum(payments: PaymentForRatio[]): number {
  return round4(
    payments
      .filter(p => CASH_TYPES.has(p.channel_type) && !p.is_complimentary)
      .reduce((s, p) => s + Number(p.amount), 0),
  )
}

// Cash Ratio = cash-group total / total paid (incl. wallet) = Cash / (Subtotal - Discount + Wallet).
export function cashRatio(payments: PaymentForRatio[]): number {
  const allPaid = payments.reduce((s, p) => s + Number(p.amount), 0)
  if (allPaid === 0) return 0
  return cashSum(payments) / allPaid
}

// Item Performance Value = item net amount * cash ratio.
export function itemPerformanceValue(netAmount: number, ratio: number): number {
  return round4(Number(netAmount) * ratio)
}

export interface PaymentLevels {
  category: string
  group: string
  type: string
}

// Hierarchical payment channel mapping: Category -> Group -> Type.
export function paymentLevels(p: {
  channel_type: string | null
  channel_name: string | null
  sub_type: string | null
}): PaymentLevels {
  return {
    category: p.channel_type ?? '',
    group: p.channel_name ?? '',
    type: p.sub_type ?? '',
  }
}
