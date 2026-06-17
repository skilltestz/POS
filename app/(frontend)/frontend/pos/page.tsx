'use client'

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import { useBranch } from '@/lib/branch-context'
import { Search, Plus, Minus, X, ShoppingCart, Printer, Clock, ArrowLeftRight, Users, CreditCard, Building2, Stethoscope, UserCheck, PackageOpen, Pencil, ChevronLeft } from 'lucide-react'
import type { Tables } from '@/types/database'
import type { MemberSnap, SkuRow, CartItem, BranchSplit, ConsultEntry, PaymentLine, ClinicStaff, BranchSnap, PaymentChannel, ComplimentaryType, Agency, UserSnap, BundleRaw, ConsultItem, DoctorGroupRate, DoctorGroupDefault } from './pos-types'
import { bundleToSkuRow } from './pos-types'
import MemberPickerModal, { MemberAvatar } from './components/MemberPickerModal'
import BranchModal from './components/BranchModal'
import ConsultModal from './components/ConsultModal'
import PaymentModal from './components/PaymentModal'
import SalesAgencyModal, { type SalesAssignment } from './components/SalesAgencyModal'

type Cat = Tables<'sku_categories'>
type Grp = Tables<'sku_groups'>
type Typ = Tables<'sku_types'>
type KindFilter = 'service' | 'product' | 'deposit' | 'bundle'
interface BundleCat { id: string; name: string }
interface BundleGrp { id: string; name: string; category_id: string | null }
interface BundleTyp { id: string; name: string; group_id: string | null }

interface PriceModal { sku: SkuRow; price: string; qty: string; priceEditable: boolean; editingLineId: string | null }

// Discount caps: 100% discount = Complimentary, so a baht discount must stay
// strictly below subtotal, and a percent discount below 100%.
const MAX_DISCOUNT_PCT = 99.9999

const KIND_TABS: { key: KindFilter; label: string }[] = [
  { key: 'service', label: 'บริการ' },
  { key: 'product', label: 'สินค้า' },
  { key: 'deposit', label: 'วงเงิน' },
  { key: 'bundle', label: 'Bundle' },
]


function isLive(sku: Tables<'skus'>) {
  if (!sku.is_active || !sku.is_visible) return false
  const now = new Date()
  if (sku.visible_from && new Date(sku.visible_from) > now) return false
  if (sku.visible_until && new Date(sku.visible_until) < now) return false
  return true
}

function fmt(n: number) { return n.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) }

// Build a compact page list: 1 … around-current … last
function pageNumbers(current: number, count: number): (number | '…')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const pages: (number | '…')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(count - 1, current + 1)
  if (start > 2) pages.push('…')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < count - 1) pages.push('…')
  pages.push(count)
  return pages
}

const inputCls = 'text-gray-900 placeholder-gray-400'
const selectCls = 'rounded-lg border border-gray-300 text-sm px-2 py-1.5 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-40'

export default function PosPage() {
  const { selectedBranch } = useBranch()

  // SKU browser
  const [skus, setSkus] = useState<SkuRow[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [groups, setGroups] = useState<Grp[]>([])
  const [types, setTypes] = useState<Typ[]>([])
  const [filteredGroups, setFilteredGroups] = useState<Grp[]>([])
  const [filteredTypes, setFilteredTypes] = useState<Typ[]>([])
  const [bundleCats, setBundleCats] = useState<BundleCat[]>([])
  const [bundleGroups, setBundleGroups] = useState<BundleGrp[]>([])
  const [bundleTypes, setBundleTypes] = useState<BundleTyp[]>([])
  const [filteredBundleGroups, setFilteredBundleGroups] = useState<BundleGrp[]>([])
  const [filteredBundleTypes, setFilteredBundleTypes] = useState<BundleTyp[]>([])
  const [kindFilter, setKindFilter] = useState<KindFilter | null>('service')
  const [catFilter, setCatFilter] = useState('')
  const [groupFilter, setGroupFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [skuSearch, setSkuSearch] = useState('')
  const [priceModal, setPriceModal] = useState<PriceModal | null>(null)
  const [priceModalError, setPriceModalError] = useState('')

  // Reference data
  const [allBranches, setAllBranches] = useState<BranchSnap[]>([])
  const [allStaff, setAllStaff] = useState<ClinicStaff[]>([])
  const [paymentChannels, setPaymentChannels] = useState<PaymentChannel[]>([])
  const [complimentaryTypes, setComplimentaryTypes] = useState<ComplimentaryType[]>([])
  const [doctorGroupRates, setDoctorGroupRates] = useState<DoctorGroupRate[]>([])
  const [doctorGroupDefaults, setDoctorGroupDefaults] = useState<DoctorGroupDefault[]>([])
  // Map<bundleId → sub-items with skus.price as weight base> for per-category consult pool calculation
  const [bundleExpansion, setBundleExpansion] = useState<Map<string, { face_value: number; skus_price: number; qty: number; category_id: string | null }[]>>(new Map())

  // Transaction state
  const [selectedMember, setSelectedMember] = useState<MemberSnap | null>(null)
  const [cart, setCart] = useState<CartItem[]>([])
  const [branchSplits, setBranchSplits] = useState<BranchSplit[]>([])
  const [consultEntries, setConsultEntries] = useState<ConsultEntry[]>([])
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>([])
  const [discountMode, setDiscountMode] = useState<'amount' | 'pct'>('amount')
  const [discountInput, setDiscountInput] = useState('')
  const [notes, setNotes] = useState('')

  // Modal visibility
  const [showMemberModal, setShowMemberModal] = useState(false)
  const [showBranchModal, setShowBranchModal] = useState(false)
  const [showConsultModal, setShowConsultModal] = useState(false)
  const [showPayModal, setShowPayModal] = useState(false)
  const [showSalesAgencyModal, setShowSalesAgencyModal] = useState(false)
  const [bundleDetailSku, setBundleDetailSku] = useState<SkuRow | null>(null)

  // Sales / Agency data
  const [agencies, setAgencies] = useState<Agency[]>([])
  const [allUsers, setAllUsers] = useState<UserSnap[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentUsername, setCurrentUsername] = useState('')
  // undefined = not yet loaded; null = loaded but user has no default branch
  const [userDefaultBranchId, setUserDefaultBranchId] = useState<string | null | undefined>(undefined)
  const [salesAssignment, setSalesAssignment] = useState<SalesAssignment>({})
  // Transaction-level primary seller — defaults to logged-in user, updated when modal is applied
  const [txSellerId, setTxSellerId] = useState<string | null>(null)
  const [txSellerName, setTxSellerName] = useState('')

  // Wallet balance — split into deposit / convert pools (Wave 11), refetched when member changes
  const [walletBalances, setWalletBalances] = useState<{ deposit: number; convert: number } | null>(null)

  // SKU pagination (Wave 16 Task 3.1) + mobile step flow (Task 3.3)
  const [skuPage, setSkuPage] = useState(1)
  const [mobileStep, setMobileStep] = useState<'browse' | 'cart'>('browse')
  const skuScrollRef = useRef<HTMLDivElement>(null)

  // Save
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { handleDbError } = useAlert()

  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const holdDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startHold = (fn: () => void) => { fn(); holdDelayRef.current = setTimeout(() => { holdTimerRef.current = setInterval(fn, 120) }, 400) }
  const stopHold = () => { if (holdDelayRef.current) { clearTimeout(holdDelayRef.current); holdDelayRef.current = null } if (holdTimerRef.current) { clearInterval(holdTimerRef.current); holdTimerRef.current = null } }
  const [savedTx, setSavedTx] = useState<{ id: string; contractNo: string; total: number; memberName: string } | null>(null)
  const [showConsultWarn, setShowConsultWarn] = useState(false)

  // Load everything on mount
  useEffect(() => {
    const sb = createClient()
    Promise.all([
      sb.from('skus').select('*, sku_categories(name,unique_code), sku_groups(name,unique_code), sku_types(name,unique_code)').order('service_id'),
      sb.from('sku_categories').select('*').eq('is_active', true).order('unique_code'),
      sb.from('sku_groups').select('*').eq('is_active', true).order('unique_code'),
      sb.from('sku_types').select('*').eq('is_active', true).order('unique_code'),
      sb.from('branches').select('id, name, code').eq('is_active', true).order('name'),
      sb.from('clinic_staff').select('id, name, code, role, doctor_group_id').eq('is_active', true).order('name'),
      sb.from('payment_channels').select('id, name, type, sub_type, payment_channel_sub_types(id, name, is_active)').eq('is_active', true).order('sort_order'),
      sb.from('complimentary_types').select('id, name').eq('is_active', true).order('sort_order'),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sb as any).from('agencies').select('id, agency_code, first_name, last_name, tax_id, address, is_active').eq('is_active', true).order('agency_code'),
      sb.from('users').select('id, username, full_name').order('username'),
      sb.from('user_permissions').select('user_id').eq('feature', 'frontend_pos').eq('granted', true),
      sb.from('user_permissions').select('user_id'),
      sb.from('bundles').select('id, code, name, price, price_type, price_min, price_max, category_id, group_id, type_id').eq('is_active', true).order('code'),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sb as any).from('bundle_categories').select('id, name').eq('is_active', true).order('name'),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sb as any).from('bundle_groups').select('id, name, category_id').eq('is_active', true).order('name'),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sb as any).from('bundle_types').select('id, name, group_id').eq('is_active', true).order('name'),
    ]).then(([{ data: s }, { data: c }, { data: g }, { data: t }, { data: b }, { data: st }, { data: pc }, { data: ct }, { data: ag }, { data: us }, { data: posPerm }, { data: anyPerm }, { data: bdl }, { data: bc }, { data: bg }, { data: bt }]) => {
      const liveSkus = ((s ?? []) as SkuRow[]).filter(isLive)
      const bundleSkus = ((bdl ?? []) as unknown as BundleRaw[]).map(bundleToSkuRow)
      setSkus([...liveSkus, ...bundleSkus])
      const _g = g ?? [], _t = t ?? [], _svcG = _g.filter(x => x.kind === 'service')
      setCats(c ?? []); setGroups(_g); setFilteredGroups(_svcG); setTypes(_t); setFilteredTypes(_t.filter(x => _svcG.some(sg => sg.id === x.group_id)))
      setAllBranches((b ?? []) as BranchSnap[])
      setAllStaff(((st ?? []) as Array<{ id: string; name: string; code: string | null; role: string; doctor_group_id: string | null }>).map(r => ({
        id: r.id, name: r.name, code: r.code, role: r.role as ClinicStaff['role'], doctorGroupId: r.doctor_group_id,
      })))
      setPaymentChannels((pc ?? []).map((c: Record<string, unknown>) => ({
        id: c.id as string,
        name: c.name as string,
        type: c.type as PaymentChannel['type'],
        sub_type: c.sub_type as string | null,
        sub_types: ((c.payment_channel_sub_types ?? []) as Array<{ id: string; name: string; is_active: boolean }>)
          .filter(s => s.is_active)
          .map(s => ({ id: s.id, name: s.name })),
      })))
      setComplimentaryTypes((ct ?? []) as ComplimentaryType[])
      setAgencies((ag ?? []) as unknown as Agency[])
      const posPermIds = new Set((posPerm ?? []).map((r: { user_id: string }) => r.user_id))
      const anyPermIds = new Set((anyPerm ?? []).map((r: { user_id: string }) => r.user_id))
      setAllUsers(((us ?? []) as UserSnap[]).filter(u => posPermIds.has(u.id) || !anyPermIds.has(u.id)))
      setBundleCats((bc ?? []) as BundleCat[])
      const bgList = (bg ?? []) as BundleGrp[]
      setBundleGroups(bgList); setFilteredBundleGroups(bgList)
      const btList = (bt ?? []) as BundleTyp[]
      setBundleTypes(btList); setFilteredBundleTypes(btList)
    })
    // Doctor group rates for consult pool calculation
    Promise.all([
      sb.from('doctor_group_category_rates').select('doctor_group_id, category_id, consult_value, consult_unit'),
      sb.from('doctor_groups').select('id, consult_pct, consult_unit').eq('is_active', true),
    ]).then(([{ data: dgr }, { data: dg }]) => {
      setDoctorGroupRates((dgr ?? []) as DoctorGroupRate[])
      setDoctorGroupDefaults((dg ?? []) as DoctorGroupDefault[])
    })

    sb.auth.getUser().then(({ data }) => {
      if (data.user) {
        setCurrentUserId(data.user.id)
        sb.from('users').select('username, full_name, default_branch_id').eq('id', data.user.id).single()
          .then(({ data: u }) => {
            const uname = u?.username ?? ''
            setCurrentUsername(uname)
            setTxSellerId(data.user.id)
            setTxSellerName(u?.full_name ?? uname)
            setUserDefaultBranchId(u?.default_branch_id ?? null)
          })
      }
    })
  }, [])

  // Default revenue branch split to user's home branch (default_branch_id).
  // Wait until both userDefaultBranchId is resolved and allBranches is loaded.
  // Falls back to station selectedBranch if user has no default branch configured.
  useEffect(() => {
    if (userDefaultBranchId === undefined || allBranches.length === 0) return
    if (branchSplits.length > 0) return
    const branch = (userDefaultBranchId ? allBranches.find(b => b.id === userDefaultBranchId) : null) ?? selectedBranch
    if (!branch) return
    setBranchSplits([{ branchId: branch.id, branchName: branch.name, branchCode: branch.code, sharePct: 100, amount: Math.round(total * 10000) / 10000 }])
  }, [userDefaultBranchId, allBranches, selectedBranch]) // eslint-disable-line

  // Fetch bundle sub-items (with category_id) when bundles are in cart — used for per-category consult pool
  useEffect(() => {
    const bundles = cart.filter(i => i.sku.sku_kind === 'bundle')
    if (bundles.length === 0) { setBundleExpansion(new Map()); return }
    const sb = createClient()
    Promise.all(
      bundles.map(b =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (sb as any).from('bundle_items')
          .select('qty, face_value, skus(category_id, price)')
          .eq('bundle_id', b.sku.id)
          .then(({ data }: { data: Array<{ qty: number; face_value: number; skus: { category_id: string | null; price: number } | null }> | null }) => ({
            bundleId: b.sku.id,
            items: (data ?? []).map(r => ({ face_value: r.face_value, skus_price: r.skus?.price ?? 0, qty: r.qty, category_id: r.skus?.category_id ?? null })),
          }))
      )
    ).then(results => {
      const map = new Map<string, { face_value: number; skus_price: number; qty: number; category_id: string | null }[]>()
      results.forEach(r => map.set(r.bundleId, r.items))
      setBundleExpansion(map)
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.filter(i => i.sku.sku_kind === 'bundle').map(i => i.sku.id).join(',')])

  // URL param ?member_id pre-fill
  useEffect(() => {
    const memberId = new URLSearchParams(window.location.search).get('member_id')
    if (!memberId) return
    createClient().from('members').select('id, member_code, first_name, last_name, nickname, phone, gender').eq('id', memberId).single()
      .then(({ data }) => { if (data) setSelectedMember(data as MemberSnap) })
  }, [])

  // Fetch live wallet balance via API (service role bypasses RLS)
  const refetchWalletBalance = useCallback((memberId: string) => {
    fetch(`/api/wallet/balance?member_id=${memberId}`)
      .then(r => r.json())
      .then(d => setWalletBalances({ deposit: d.deposit ?? 0, convert: d.convert ?? 0 }))
      .catch(() => setWalletBalances({ deposit: 0, convert: 0 }))
  }, [])

  // showPayModal in deps ensures we get fresh balance after an approval
  useEffect(() => {
    if (!selectedMember) { setWalletBalances(null); return }
    refetchWalletBalance(selectedMember.id)
  }, [selectedMember, showPayModal, refetchWalletBalance])

  // Realtime: another cashier spending the same member's wallet must reflect here,
  // so the balance guard at checkout stays accurate. Subscribe to just this member's wallet row.
  useEffect(() => {
    if (!selectedMember) return
    const sb = createClient()
    const memberId = selectedMember.id
    const channel = sb
      .channel(`pos-wallet-${memberId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deposit_wallets', filter: `member_id=eq.${memberId}` }, () => refetchWalletBalance(memberId))
      .subscribe()
    return () => { sb.removeChannel(channel) }
  }, [selectedMember, refetchWalletBalance])

  // SKU browser filters
  const handleKindFilter = (k: KindFilter) => {
    setKindFilter(k); setCatFilter(''); setGroupFilter(''); setTypeFilter('')
    if (k === 'bundle') {
      setFilteredBundleGroups(bundleGroups); setFilteredBundleTypes(bundleTypes)
    } else {
      const kg = groups.filter(g => g.kind === k)
      setFilteredGroups(kg); setFilteredTypes(types.filter(t => kg.some(g => g.id === t.group_id)))
    }
  }
  const handleCatFilter = (id: string) => {
    setCatFilter(id); setGroupFilter(''); setTypeFilter('')
    if (kindFilter === 'bundle') {
      const fg = bundleGroups.filter(g => !id || g.category_id === id)
      setFilteredBundleGroups(fg); setFilteredBundleTypes(bundleTypes.filter(t => fg.some(g => g.id === t.group_id)))
    } else {
      const kg = kindFilter ? groups.filter(g => g.kind === kindFilter) : groups
      const fg = kg.filter(g => !id || g.category_id === id)
      setFilteredGroups(fg); setFilteredTypes(types.filter(t => fg.some(g => g.id === t.group_id)))
    }
  }
  const handleGroupFilter = (id: string) => {
    setGroupFilter(id); setTypeFilter('')
    if (kindFilter === 'bundle') {
      setFilteredBundleTypes(id ? bundleTypes.filter(t => t.group_id === id) : bundleTypes.filter(t => filteredBundleGroups.some(g => g.id === t.group_id)))
    } else {
      setFilteredTypes(id ? types.filter(t => t.group_id === id) : types.filter(t => filteredGroups.some(g => g.id === t.group_id)))
    }
  }
  const activeCats: Array<{ id: string; name: string }> = kindFilter === 'bundle' ? bundleCats : (kindFilter ? cats.filter(c => c.kind === kindFilter) : cats)
  const visibleSkus = skus.filter(s => {
    if (!kindFilter || s.sku_kind !== kindFilter) return false
    if (catFilter && s.category_id !== catFilter) return false
    if (groupFilter && s.group_id !== groupFilter) return false
    if (typeFilter && s.type_id !== typeFilter) return false
    if (skuSearch.trim()) {
      const tokens = skuSearch.trim().toLowerCase().split(/\s+/)
      return tokens.every(tk => s.service_id.toLowerCase().includes(tk) || s.name.toLowerCase().includes(tk))
    }
    return true
  })
  const SKU_PAGE_SIZE = 20
  const skuPageCount = Math.max(1, Math.ceil(visibleSkus.length / SKU_PAGE_SIZE))
  const pagedSkus = visibleSkus.slice((skuPage - 1) * SKU_PAGE_SIZE, skuPage * SKU_PAGE_SIZE)
  useEffect(() => { setSkuPage(1) }, [kindFilter, catFilter, groupFilter, typeFilter, skuSearch])
  useEffect(() => { skuScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [skuPage])

  // Cart ops
  const addToCart = (sku: SkuRow, qty = 1, unitPrice = sku.price) => {
    setCart(prev => {
      // Open-price: separate line per unique (sku.id + unitPrice); fixed: merge by sku.id
      const idx = sku.price_type === 'open'
        ? prev.findIndex(i => i.sku.id === sku.id && i.unitPrice === unitPrice)
        : prev.findIndex(i => i.sku.id === sku.id)
      if (idx >= 0) return prev.map((item, i) => i === idx ? { ...item, qty: item.qty + qty } : item)
      return [...prev, { lineId: crypto.randomUUID(), sku, qty, unitPrice, staff: [] }]
    })
  }
  const removeFromCart = (lineId: string) => setCart(prev => prev.filter(i => i.lineId !== lineId))
  const updateQty = (lineId: string, qty: number) => {
    if (qty <= 0) { removeFromCart(lineId); return }
    setCart(prev => prev.map(i => i.lineId === lineId ? { ...i, qty } : i))
  }
  const updatePrice = (lineId: string, price: number) => setCart(prev => prev.map(i => i.lineId === lineId ? { ...i, unitPrice: price } : i))
  const handleSalesApply = useCallback((byItem: SalesAssignment) => {
    setSalesAssignment(byItem)
    // Derive transaction-level primary seller: highest aggregate share across items
    const shareMap = new Map<string, { userId: string | null; username: string; fullName: string | null; total: number }>()
    Object.values(byItem).forEach(a => {
      a.salespeople.forEach(p => {
        const prev = shareMap.get(p.username) ?? { userId: p.userId, username: p.username, fullName: p.fullName ?? null, total: 0 }
        shareMap.set(p.username, { ...prev, total: prev.total + p.sharePct })
      })
    })
    if (shareMap.size > 0) {
      const primary = Array.from(shareMap.values()).sort((a, b) => b.total - a.total)[0]
      setTxSellerId(primary.userId)
      setTxSellerName(primary.fullName ?? primary.username)
    }
    const r4 = (n: number) => Math.round(n * 10000) / 10000
    setCart(prev => prev.map(item => {
      const lineTotal = item.unitPrice * item.qty
      const assignment = byItem[item.lineId]
      // Keep doctor + performance (staff) entries; replace only sales/agency entries from SalesAgencyModal
      const nonSalesStaff = item.staff.filter(s => s.role === 'doctor' || s.role === 'staff')
      const newStaff: CartItem['staff'] = [...nonSalesStaff]
      if (assignment) {
        assignment.salespeople.forEach(p => {
          newStaff.push({ staffId: p.userId ?? null, staffName: p.username, role: 'sales', sharePct: p.sharePct, amount: r4(lineTotal * p.sharePct / 100), agencyId: null })
        })
        assignment.agencies.forEach(a => {
          newStaff.push({ staffId: null, staffName: a.agencyName, role: 'agency', sharePct: a.sharePct, amount: r4(lineTotal * a.sharePct / 100), agencyId: a.agencyId })
        })
      }
      return { ...item, staff: newStaff }
    }))
    setShowSalesAgencyModal(false)
  }, [])

  // Open the qty/price modal for a fresh SKU. Open-price → price + qty fields;
  // fixed (product/service/deposit) → qty only. Bundles use their own detail modal.
  const handleSkuClick = (sku: SkuRow) => {
    if (sku.sku_kind === 'bundle') { setBundleDetailSku(sku); return }
    setPriceModalError('')
    setPriceModal({ sku, price: String(sku.price), qty: '1', priceEditable: sku.price_type === 'open', editingLineId: null })
  }
  // Re-open the modal to edit an existing cart line (qty always, price when open).
  const openEditModal = (item: CartItem) => {
    setPriceModalError('')
    setPriceModal({ sku: item.sku, price: String(item.unitPrice), qty: String(item.qty), priceEditable: item.sku.price_type === 'open', editingLineId: item.lineId })
  }
  const handlePriceModalConfirm = () => {
    if (!priceModal) return
    const { sku, priceEditable, editingLineId } = priceModal
    const qty = Math.max(1, parseInt(priceModal.qty) || 1)
    let price = sku.price
    if (priceEditable) {
      price = parseFloat(priceModal.price) || 0
      const min = sku.price
      const max = sku.price_max ?? Infinity
      if (price < min || price > max) {
        setPriceModalError(`ราคาต้องอยู่ในช่วง ฿${fmt(min)} – ฿${fmt(max)}`)
        return
      }
    }
    if (editingLineId) {
      updateQty(editingLineId, qty)
      if (priceEditable) updatePrice(editingLineId, price)
    } else {
      addToCart(sku, qty, price)
    }
    setPriceModal(null)
    setPriceModalError('')
  }

  // Discount calculation — capped so it can never reach or exceed the subtotal.
  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0)
  const maxBahtDiscount = subtotal > 0 ? Math.max(0, subtotal - 0.01) : 0
  const rawDiscount = Math.max(0, parseFloat(discountInput) || 0)
  const discount = discountMode === 'amount'
    ? Math.min(rawDiscount, maxBahtDiscount)
    : subtotal * Math.min(rawDiscount, MAX_DISCOUNT_PCT) / 100
  const discountPct = subtotal > 0 ? (discount / subtotal * 100) : 0
  const total = Math.max(0, subtotal - discount)

  // Clamp discount input on change: % ≤ 99.9999, baht < subtotal (max subtotal − 0.01).
  const handleDiscountInput = (val: string) => {
    if (val === '') { setDiscountInput(''); return }
    const n = parseFloat(val)
    if (isNaN(n)) return
    if (n < 0) { setDiscountInput('0'); return }
    const ceil = discountMode === 'pct' ? MAX_DISCOUNT_PCT : maxBahtDiscount
    setDiscountInput(n > ceil ? String(ceil) : val)
  }
  // Toggle ฿ ⇄ % and auto-convert the current value (e.g. ฿5,000 of ฿10,000 → 50%).
  const toggleDiscountMode = () => {
    const cur = parseFloat(discountInput) || 0
    if (discountMode === 'amount') {
      const pct = subtotal > 0 ? Math.min(MAX_DISCOUNT_PCT, cur / subtotal * 100) : 0
      setDiscountInput(cur ? String(Math.round(pct * 10000) / 10000) : '')
      setDiscountMode('pct')
    } else {
      const amt = Math.min(maxBahtDiscount, subtotal * Math.min(cur, MAX_DISCOUNT_PCT) / 100)
      setDiscountInput(cur ? String(Math.round(amt * 100) / 100) : '')
      setDiscountMode('amount')
    }
  }

  // Sales / Agency counts for the cart button — sellers (blue) and agencies (orange).
  const sellerSet = new Set<string>()
  const agencySet = new Set<string>()
  cart.forEach(i => i.staff.forEach(s => {
    if (s.role === 'sales' && s.sharePct > 0) sellerSet.add(s.staffId ?? s.staffName)
    else if (s.role === 'agency' && s.sharePct > 0) agencySet.add(s.agencyId ?? s.staffName)
  }))
  // Fallback to "1" only when assignment was never explicitly set (modal never opened).
  // If user opened modal and removed all sellers, salesAssignment has keys → skip fallback.
  const salesCount = sellerSet.size > 0 ? sellerSet.size : (cart.length > 0 && txSellerId && Object.keys(salesAssignment).length === 0 ? 1 : 0)
  const agencyCount = agencySet.size

  // Per-item { categoryId, netAmount } for ConsultModal pool calculation.
  // Bundle items are expanded to sub-items using bundleExpansion (fetched async).
  const consultItems = useMemo<ConsultItem[]>(() => {
    const r4 = (n: number) => Math.round(n * 10000) / 10000
    const result: ConsultItem[] = []
    cart.forEach(item => {
      const itemSub = item.unitPrice * item.qty
      const itemDisc = subtotal > 0 ? r4(discount * itemSub / subtotal) : 0
      const itemNet = r4(itemSub - itemDisc)
      if (item.sku.sku_kind === 'bundle') {
        const subItems = bundleExpansion.get(item.sku.id) ?? []
        if (subItems.length === 0) {
          result.push({ categoryId: item.sku.category_id, netAmount: itemNet })
        } else {
          const priceTotal = subItems.reduce((s, bi) => s + bi.skus_price * bi.qty, 0) || 1
          subItems.forEach(bi => {
            result.push({ categoryId: bi.category_id, netAmount: r4(itemNet * bi.skus_price * bi.qty / priceTotal) })
          })
        }
      } else {
        result.push({ categoryId: item.sku.category_id, netAmount: itemNet })
      }
    })
    return result
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, bundleExpansion, discount, subtotal])

  const paid = paymentLines.reduce((sum, l) => sum + l.amount, 0)

  // Confirm
  const handleConfirm = async (forceNoConsult = false) => {
    if (saving) return
    if (!selectedMember) { setError('กรุณาเลือกสมาชิก'); return }
    if (cart.length === 0) { setError('ไม่มีรายการในตะกร้า'); return }
    if (!selectedBranch) { setError('ยังไม่ได้เลือกสาขา'); return }
    if (paymentLines.length === 0) { setError('กรุณาเลือกช่องทางชำระ'); return }
    if (Math.abs(paid - total) > 0.01) { setError(`ยอดชำระไม่ครบ (จ่ายแล้ว ฿${fmt(paid)} / ยอดสุทธิ ฿${fmt(total)})`); return }
    const walletPayByKind = (kind: 'deposit' | 'convert') =>
      paymentLines.filter(l => l.channelType === 'wallet' && (l.subType ?? 'deposit') === kind).reduce((s, l) => s + l.amount, 0)
    const depositPay = walletPayByKind('deposit')
    const convertPay = walletPayByKind('convert')
    if (walletBalances !== null) {
      if (depositPay > walletBalances.deposit + 0.01) {
        setError(`วงเงินมัดจำ (Deposit) ไม่เพียงพอ (มี ฿${fmt(walletBalances.deposit)} / จ่าย ฿${fmt(depositPay)})`); return
      }
      if (convertPay > walletBalances.convert + 0.01) {
        setError(`วงเงิน Convert ไม่เพียงพอ (มี ฿${fmt(walletBalances.convert)} / จ่าย ฿${fmt(convertPay)})`); return
      }
    }
    // Wave 14 Task 1: warn when no consulting doctor selected
    if (!forceNoConsult && consultEntries.filter(c => !!c.staffId).length === 0) {
      setShowConsultWarn(true); return
    }
    setError(''); setSaving(true)
    try {
    const sb = createClient()
    const { data: auth } = await sb.auth.getUser()
    const userId = auth.user?.id ?? null
    let username = ''
    if (userId) { const { data: u } = await sb.from('users').select('username, full_name').eq('id', userId).single(); username = u?.username ?? ''; if (u?.full_name && !txSellerName) setTxSellerName(u.full_name) }

    const allComplimentary = paymentLines.every(l => l.isComplimentary)
    const payMethod = allComplimentary ? 'complimentary' : paymentLines.length === 1 ? paymentLines[0].channelType : 'mixed'

    const r4 = (n: number) => Math.round(n * 10000) / 10000
    const round6 = (n: number) => Math.round(n * 1e6) / 1e6

    // Fetch bundle items for all bundle cart items (needed to breakout into individual rows)
    type BundleSku = { service_id: string; name: string; display_name: string | null; unit: string | null; sku_kind: string; price: number; sku_categories: { name: string } | null; sku_groups: { name: string } | null; sku_types: { name: string } | null }
    type BundleFetchRow = { sku_id: string; qty: number; face_value: number; skus: BundleSku | null }
    const bundleItemsMap = new Map<string, BundleFetchRow[]>()
    for (const ci of cart.filter(i => i.sku.sku_kind === 'bundle')) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: bItems } = await (sb as any)
        .from('bundle_items')
        .select('sku_id, qty, face_value, skus(service_id, name, display_name, unit, sku_kind, price, sku_categories(name), sku_groups(name), sku_types(name))')
        .eq('bundle_id', ci.sku.id)
      bundleItemsMap.set(ci.sku.id, (bItems ?? []) as BundleFetchRow[])
    }

    // Cash ratio = (cash + credit + transfer) / net total; wallet = deposit side
    const cashChannelTotal = paymentLines
      .filter(l => !l.isComplimentary && ['cash', 'credit', 'transfer'].includes(l.channelType))
      .reduce((s, l) => s + l.amount, 0)
    const cashRatio = (allComplimentary || total <= 0) ? 0 : round6(cashChannelTotal / total)

    // Discount distribution: weighted by line subtotal. Stored as negative (Task 1 sign convention).
    const lineSubtotals = cart.map(i => i.unitPrice * i.qty)
    const discountAmts = lineSubtotals.map(ls => subtotal > 0 ? -r4(discount * ls / subtotal) : 0)
    if (cart.length > 0 && discount > 0) {
      const sumExceptLast = discountAmts.slice(0, -1).reduce((a, b) => a + b, 0)
      discountAmts[discountAmts.length - 1] = r4(-discount - sumExceptLast)
    }
    const netAmts = lineSubtotals.map((ls, idx) => r4(ls + discountAmts[idx]))

    // Build flat item list: non-bundle = 1 row each; bundle = 1 row per bundle_item
    interface FlatRow {
      cartSkuId: string
      skuId: string | null
      serviceId: string
      skuName: string
      displayName: string | null
      unit: string | null
      skuKind: string
      unitPrice: number
      qty: number
      lineSubtotal: number
      itemDiscount: number
      netAmount: number
      paymentCash: number
      paymentDeposit: number
      bundleId: string | null
      bundleCode: string | null
      categoryName: string | null
      groupName: string | null
      typeName: string | null
      staff: CartItem['staff']
    }
    const flatRows: FlatRow[] = []

    cart.forEach((item, idx) => {
      const itemDiscount = discountAmts[idx]
      const itemNet = netAmts[idx]

      if (item.sku.sku_kind === 'bundle') {
        const bItems = bundleItemsMap.get(item.sku.id) ?? []
        if (bItems.length === 0) {
          // Bundle not configured — save as single row with bundle_code
          const pc = allComplimentary ? 0 : r4(cashRatio * itemNet)
          flatRows.push({ cartSkuId: item.lineId, skuId: item.sku.id, serviceId: item.sku.service_id, skuName: item.sku.name, displayName: item.sku.display_name ?? null, unit: item.sku.unit ?? null, skuKind: 'bundle', unitPrice: item.unitPrice, qty: item.qty, lineSubtotal: lineSubtotals[idx], itemDiscount, netAmount: itemNet, paymentCash: pc, paymentDeposit: r4(itemNet - pc), bundleId: item.sku.id, bundleCode: item.sku.service_id, categoryName: null, groupName: null, typeName: null, staff: item.staff })
          return
        }
        // Distribute proportionally by weight. Fix: weight = face_value (pre-computed).
        // Open: weight = skus.price (face_value=0 in DB, computed at POS time).
        // Same formula for both; diff (markup/discount) distributes proportionally.
        const isOpenPrice = item.sku.price_type === 'open'
        const totalOrig = isOpenPrice ? (bItems.reduce((s, bi) => s + (bi.skus?.price ?? 0) * bi.qty, 0) || 1) : 0
        const totalFaceWeight = bItems.reduce((s, bi) => {
          const w = isOpenPrice ? (bi.skus?.price ?? 0) : bi.face_value
          return s + w * bi.qty * item.qty
        }, 0) || 1
        const bundleLineSub = lineSubtotals[idx]
        let usedLineSub = 0
        let usedNet = 0
        bItems.forEach((bi, biIdx) => {
          const isLast = biIdx === bItems.length - 1
          const skuPrice = bi.skus?.price ?? 0
          const faceWeight = (isOpenPrice ? skuPrice : bi.face_value) * bi.qty * item.qty
          const biqty = bi.qty * item.qty
          const biNet = isLast ? r4(itemNet - usedNet) : r4(itemNet * faceWeight / totalFaceWeight)
          if (!isLast) usedNet = r4(usedNet + biNet)
          let biLineSub: number
          let unitPriceForRow: number
          if (isOpenPrice) {
            const allocatedUnit = r4(skuPrice * item.unitPrice / totalOrig)
            unitPriceForRow = allocatedUnit
            biLineSub = isLast ? r4(bundleLineSub - usedLineSub) : r4(allocatedUnit * biqty)
            if (!isLast) usedLineSub = r4(usedLineSub + biLineSub)
          } else {
            biLineSub = isLast
              ? r4(bundleLineSub - usedLineSub)
              : r4(bundleLineSub * faceWeight / totalFaceWeight)
            if (!isLast) usedLineSub = r4(usedLineSub + biLineSub)
            unitPriceForRow = biqty > 0 ? r4(biLineSub / biqty) : bi.face_value
          }
          const biDiscount = r4(biNet - biLineSub)
          const pc = allComplimentary ? 0 : r4(cashRatio * biNet)
          flatRows.push({
            cartSkuId: item.lineId,
            skuId: bi.sku_id,
            serviceId: bi.skus?.service_id ?? '',
            skuName: bi.skus?.name ?? '',
            displayName: bi.skus?.display_name ?? null,
            unit: bi.skus?.unit ?? null,
            skuKind: bi.skus?.sku_kind ?? 'service',
            unitPrice: unitPriceForRow,
            qty: biqty,
            lineSubtotal: biLineSub,
            itemDiscount: biDiscount,
            netAmount: biNet,
            paymentCash: pc,
            paymentDeposit: r4(biNet - pc),
            bundleId: item.sku.id,
            bundleCode: item.sku.service_id,
            categoryName: bi.skus?.sku_categories?.name ?? null,
            groupName: bi.skus?.sku_groups?.name ?? null,
            typeName: bi.skus?.sku_types?.name ?? null,
            staff: item.staff,
          })
        })
      } else {
        const pc = allComplimentary ? 0 : r4(cashRatio * itemNet)
        flatRows.push({
          cartSkuId: item.lineId,
          skuId: item.sku.id,
          serviceId: item.sku.service_id,
          skuName: item.sku.name,
          displayName: item.sku.display_name ?? null,
          unit: item.sku.unit ?? null,
          skuKind: item.sku.sku_kind,
          unitPrice: item.unitPrice,
          qty: item.qty,
          lineSubtotal: lineSubtotals[idx],
          itemDiscount,
          netAmount: itemNet,
          paymentCash: pc,
          paymentDeposit: r4(itemNet - pc),
          bundleId: null,
          bundleCode: null,
          categoryName: item.sku.sku_categories?.name ?? null,
          groupName: item.sku.sku_groups?.name ?? null,
          typeName: item.sku.sku_types?.name ?? null,
          staff: item.staff,
        })
      }
    })

    // Build staff per flat item (same logic; no item UUID needed — nested in payload)
    interface StaffEntry { role: string; staff_id: string | null; agency_id: string | null; staff_name: string; share_pct: number; amount_thb: number }
    const computedStaff: StaffEntry[][] = flatRows.map(fr => {
      const eligible = fr.staff.filter(s => s.staffId || s.staffName || s.agencyId)
      const hasSales = eligible.some(s => s.role === 'sales')
      const salesExplicitlySet = fr.cartSkuId in salesAssignment
      if (!hasSales && !salesExplicitlySet && username) {
        eligible.push({ staffId: userId, staffName: username, role: 'sales', sharePct: 100, amount: fr.netAmount, agencyId: null })
      }
      const byRole = new Map<string, typeof eligible>()
      eligible.forEach(s => { const a = byRole.get(s.role) ?? []; a.push(s); byRole.set(s.role, a) })
      const entries: StaffEntry[] = []
      byRole.forEach(group => {
        const sumPct = group.reduce((sum, s) => sum + s.sharePct, 0)
        const amts = group.map(s => r4(fr.netAmount * s.sharePct / 100))
        if (Math.abs(sumPct - 100) < 0.01 && group.length > 0) {
          const sumExL = amts.slice(0, -1).reduce((a, b) => a + b, 0)
          amts[amts.length - 1] = r4(fr.netAmount - sumExL)
        }
        group.forEach((s, i) => {
          entries.push({ role: s.role, staff_id: s.staffId ?? null, agency_id: s.agencyId ?? null, staff_name: s.staffName, share_pct: s.sharePct, amount_thb: amts[i] })
        })
      })
      return entries
    })

    // Branch splits payload
    const branchPayload = branchSplits.length > 0 ? (() => {
      const computed = branchSplits.map(s => ({ ...s, amount: r4(total * s.sharePct / 100) }))
      const sumExL = computed.slice(0, -1).reduce((a, b) => a + b.amount, 0)
      const sumAllPct = computed.reduce((a, b) => a + b.sharePct, 0)
      if (Math.abs(sumAllPct - 100) < 0.01 && computed.length > 0) computed[computed.length - 1].amount = r4(total - sumExL)
      return computed.map(s => ({ branch_id: s.branchId, branch_name: s.branchName, branch_code: s.branchCode, share_pct: s.sharePct, amount_thb: s.amount }))
    })() : []

    const res = await fetch('/api/pos/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: `pos-${userId ?? 'anon'}-${Date.now()}`,
        branch_code: selectedBranch.code,
        is_complimentary: allComplimentary,
        header: {
          member_id: selectedMember.id,
          branch_id: selectedBranch.id,
          created_by: userId,
          created_by_username: username,
          seller_id: txSellerId ?? userId,
          seller_name: txSellerName || username,
          subtotal,
          discount: -discount,
          total,
          payment_method: payMethod,
          notes: notes.trim() || null,
        },
        items: flatRows.map((fr, idx) => ({
          sku_id: fr.skuId,
          service_id: fr.serviceId,
          sku_name: fr.skuName,
          display_name: fr.displayName,
          unit: fr.unit,
          sku_kind: fr.skuKind,
          unit_price: fr.unitPrice,
          qty: fr.qty,
          subtotal: fr.lineSubtotal,
          item_discount: fr.itemDiscount,
          net_amount: fr.netAmount,
          payment_cash: fr.paymentCash,
          payment_deposit: fr.paymentDeposit,
          cash_ratio: cashRatio,
          bundle_id: fr.bundleId,
          bundle_code: fr.bundleCode,
          category_name: fr.categoryName,
          group_name: fr.groupName,
          type_name: fr.typeName,
          staff: computedStaff[idx],
        })),
        branches: branchPayload,
        consult: consultEntries.filter(c => !!c.staffId).map(c => ({ staff_id: c.staffId, staff_name: c.staffName, share_pct: c.sharePct })),
        payments: paymentLines.map(l => ({
          payment_channel_id: l.channelId || null,
          channel_name: l.channelName,
          channel_type: l.channelType,
          sub_type: l.subType || null,
          amount: l.amount,
          is_complimentary: l.isComplimentary,
          complimentary_type_id: l.complimentaryTypeId || null,
          complimentary_type_name: l.complimentaryTypeName || null,
        })),
      }),
    })
    if (!res.ok) {
      const e = await res.json().catch(() => ({ error: 'บันทึกไม่สำเร็จ' }))
      setError(e.error ?? 'บันทึกไม่สำเร็จ')
      setSaving(false); return
    }
    const result = await res.json()
    setSavedTx({ id: result.tx_id, contractNo: result.contract_no, total, memberName: `${selectedMember.first_name} ${selectedMember.last_name}` })
    } catch (err) {
      handleDbError(err, 'บันทึกการขาย')
    } finally {
      setSaving(false)
    }
  }

  const handleNewSale = () => {
    setCart([]); setDiscountInput(''); setDiscountMode('amount'); setNotes('')
    setSelectedMember(null); setConsultEntries([]); setPaymentLines([]); setSavedTx(null)
    setMobileStep('browse')
    const revBranch = (userDefaultBranchId ? allBranches.find(b => b.id === userDefaultBranchId) : null) ?? selectedBranch
    if (revBranch) setBranchSplits([{ branchId: revBranch.id, branchName: revBranch.name, branchCode: revBranch.code, sharePct: 100, amount: Math.round(total * 10000) / 10000 }])
    setSalesAssignment({})
  }

  // Pending approval screen
  if (savedTx) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-100">
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-sm p-8 text-center space-y-5">
          <Clock className="mx-auto text-amber-500" size={52} />
          <div>
            <h2 className="text-xl font-bold text-gray-900">ส่งคำขายแล้ว</h2>
            <p className="text-sm text-gray-500 mt-1">รอการอนุมัติจากผู้มีสิทธิ์</p>
            <p className="text-xs font-mono text-amber-600 mt-2 bg-amber-50 rounded-lg px-3 py-1.5">{savedTx.contractNo}</p>
          </div>
          <div className="bg-gray-50 rounded-xl py-5">
            <p className="text-3xl font-bold text-gray-900">฿{fmt(savedTx.total)}</p>
            <p className="text-sm text-gray-500 mt-1">{savedTx.memberName}</p>
          </div>
          <div className="flex gap-3">
            <button onClick={handleNewSale} className="flex-1 rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700 transition-colors">ขายรายการใหม่</button>
            {!savedTx.contractNo.startsWith('CP') && (
              <button onClick={() => window.open(`/frontend/pos/invoice/${savedTx.id}`, '_blank')} className="flex items-center gap-1.5 rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-600 hover:bg-gray-50 transition-colors"><Printer size={15} />พิมพ์ใบแจ้งหนี้</button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {saving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="rounded-xl bg-white px-6 py-4 text-sm font-semibold text-gray-700 shadow-lg">กำลังบันทึก...</div>
        </div>
      )}
      {showMemberModal && <MemberPickerModal selected={selectedMember} onSelect={setSelectedMember} onClose={() => setShowMemberModal(false)} />}
      {showBranchModal && <BranchModal splits={branchSplits} allBranches={allBranches} total={total} onChange={setBranchSplits} onClose={() => setShowBranchModal(false)} />}
      {showConsultModal && <ConsultModal consults={consultEntries} allDoctors={allStaff.filter(s => s.role === 'doctor')} consultItems={consultItems} doctorGroupRates={doctorGroupRates} doctorGroupDefaults={doctorGroupDefaults} onChange={setConsultEntries} onClose={() => setShowConsultModal(false)} />}
      {showPayModal && <PaymentModal total={total} lines={paymentLines} channels={paymentChannels} complimentaryTypes={complimentaryTypes} walletBalances={walletBalances} onChange={setPaymentLines} onClose={() => setShowPayModal(false)} />}
      {showConsultWarn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-sm p-6 text-center space-y-5">
            <h3 className="text-lg font-bold text-gray-900">ยังไม่ได้เลือกแพทย์ที่ปรึกษา</h3>
            <p className="text-sm text-gray-600">ยังไม่ได้เลือกแพทย์ที่ปรึกษา (Consult) ต้องการส่งธุรกรรมโดยไม่มีแพทย์หรือไม่?</p>
            <div className="flex gap-3">
              <button onClick={() => setShowConsultWarn(false)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors">แก้ไข</button>
              <button onClick={() => { setShowConsultWarn(false); handleConfirm(true) }} className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 transition-colors">ยืนยัน</button>
            </div>
          </div>
        </div>
      )}
      {showSalesAgencyModal && (
        <SalesAgencyModal
          cart={cart}
          currentUserId={currentUserId}
          currentUsername={currentUsername}
          users={allUsers}
          agencies={agencies}
          initialByItem={salesAssignment}
          onApply={handleSalesApply}
          onClose={() => setShowSalesAgencyModal(false)}
        />
      )}
      {priceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-80 p-6 space-y-4">
            <div>
              <p className="text-[10px] font-mono text-indigo-500">{priceModal.sku.service_id}</p>
              <h3 className="text-base font-bold text-gray-900 mt-0.5">{priceModal.sku.name}</h3>
              {priceModal.priceEditable && (
                <p className="text-xs text-amber-600 mt-1">Open Price: ฿{fmt(priceModal.sku.price)} – ฿{fmt(priceModal.sku.price_max ?? 0)}</p>
              )}
            </div>
            <div className="space-y-3">
              {priceModal.priceEditable && (
                <div>
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">ราคา/หน่วย</label>
                  <div className="relative mt-1"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                    <input type="number" min={priceModal.sku.price} max={priceModal.sku.price_max ?? undefined} value={priceModal.price} onChange={e => { setPriceModalError(''); setPriceModal(p => p ? { ...p, price: e.target.value } : p) }} className="w-full rounded-lg border border-gray-300 pl-7 pr-3 py-2 text-sm text-right focus:outline-none focus:ring-1 focus:ring-indigo-500 text-gray-900 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]" autoFocus />
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">จำนวน</label>
                <div className="mt-1 flex items-center gap-2">
                  <button onMouseDown={e => { e.preventDefault(); startHold(() => setPriceModal(p => p ? { ...p, qty: String(Math.max(1, (parseInt(p.qty) || 1) - 1)) } : p)) }} onMouseUp={stopHold} onMouseLeave={stopHold} onTouchStart={e => { e.preventDefault(); startHold(() => setPriceModal(p => p ? { ...p, qty: String(Math.max(1, (parseInt(p.qty) || 1) - 1)) } : p)) }} onTouchEnd={stopHold} className="w-10 h-10 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 flex-shrink-0"><Minus size={15} /></button>
                  <input type="number" min={1} value={priceModal.qty} onChange={e => setPriceModal(p => p ? { ...p, qty: e.target.value } : p)} onFocus={e => e.currentTarget.select()} className="flex-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-center font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 text-gray-900 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]" autoFocus={!priceModal.priceEditable} />
                  <button onMouseDown={e => { e.preventDefault(); startHold(() => setPriceModal(p => p ? { ...p, qty: String((parseInt(p.qty) || 1) + 1) } : p)) }} onMouseUp={stopHold} onMouseLeave={stopHold} onTouchStart={e => { e.preventDefault(); startHold(() => setPriceModal(p => p ? { ...p, qty: String((parseInt(p.qty) || 1) + 1) } : p)) }} onTouchEnd={stopHold} className="w-10 h-10 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 flex-shrink-0"><Plus size={15} /></button>
                </div>
              </div>
            </div>
            {priceModalError && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{priceModalError}</p>}
            <div className="flex gap-2 pt-1">
              <button onClick={() => { setPriceModal(null); setPriceModalError('') }} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handlePriceModalConfirm} className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">{priceModal.editingLineId ? 'บันทึก' : 'เพิ่มในตะกร้า'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex h-full overflow-hidden bg-gray-100">
        {/* SKU Browser */}
        <div className={`${mobileStep === 'cart' ? 'hidden md:flex' : 'flex'} relative flex-col flex-1 overflow-hidden bg-white border-r border-gray-200`}>
          <div className="border-b px-4 py-3 space-y-2.5 flex-shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-lg font-bold text-gray-900 flex-shrink-0">POS</h1>
              {selectedMember ? (
                <button onClick={() => setShowMemberModal(true)} className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 pl-1.5 pr-2.5 py-1 min-w-0 hover:border-indigo-300 transition-colors">
                  <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0"><MemberAvatar gender={selectedMember.gender} /></div>
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-semibold text-gray-900 leading-none truncate">{selectedMember.first_name} {selectedMember.last_name}</p>
                    <p className="text-[9px] font-mono text-indigo-500 mt-0.5 truncate">{selectedMember.member_code}</p>
                  </div>
                  <ArrowLeftRight size={13} className="text-gray-400 flex-shrink-0" />
                </button>
              ) : (
                <button onClick={() => setShowMemberModal(true)} className="flex items-center gap-1.5 rounded-xl border-2 border-dashed border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-400 hover:border-red-300 hover:text-red-500 transition-colors flex-shrink-0">
                  <Users size={14} /> เลือกสมาชิก <span className="text-red-400">*</span>
                </button>
              )}
            </div>
            <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
              {KIND_TABS.map(k => (
                <button key={k.key} onClick={() => handleKindFilter(k.key)} className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${kindFilter === k.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>{k.label}</button>
              ))}
            </div>
            {kindFilter && (
              <>
                <div className="flex gap-2 flex-wrap">
                  <select value={catFilter} onChange={e => handleCatFilter(e.target.value)} className={selectCls}><option value="">ทุก Category</option>{activeCats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  <select value={groupFilter} onChange={e => handleGroupFilter(e.target.value)} disabled={!catFilter} className={selectCls}><option value="">ทุก Group</option>{(kindFilter === 'bundle' ? filteredBundleGroups : filteredGroups).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                  <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} disabled={!groupFilter} className={selectCls}><option value="">ทุก Type</option>{(kindFilter === 'bundle' ? filteredBundleTypes : filteredTypes).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                </div>
                <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" /><input value={skuSearch} onChange={e => setSkuSearch(e.target.value)} placeholder="ค้นหา รหัส / ชื่อ..." className={`w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 ${inputCls}`} /></div>
              </>
            )}
          </div>
          <div ref={skuScrollRef} className="flex-1 overflow-y-auto p-4 pb-24 md:pb-4">
            {!selectedMember ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 select-none">
                <Users size={44} strokeWidth={1.5} className="text-gray-200" />
                <p className="text-sm text-gray-400">เลือกสมาชิกก่อนเริ่มขาย</p>
                <button onClick={() => setShowMemberModal(true)} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 transition-colors flex items-center gap-2"><Users size={16} /> เลือกสมาชิก</button>
              </div>
            ) : !kindFilter ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 select-none"><ShoppingCart size={44} strokeWidth={1.5} className="text-gray-200" /><p className="text-sm text-gray-400">กรุณาเลือกหมวดบริการก่อน</p></div>
            ) : visibleSkus.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-16">ไม่พบรายการ</p>
            ) : (
              <>
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {pagedSkus.map(sku => {
                  const inCart = cart.find(i => i.sku.id === sku.id)
                  return (
                    <button key={sku.id} onClick={() => handleSkuClick(sku)} className={`text-left rounded-xl border p-3 transition-all hover:shadow-md active:scale-95 ${inCart ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 bg-white hover:border-indigo-200 hover:bg-gray-50'}`}>
                      <p className="text-[10px] font-mono font-bold text-indigo-500 leading-none">{sku.service_id}</p>
                      <p className="text-sm font-semibold text-gray-900 mt-1 line-clamp-2 leading-snug">{sku.name}</p>
                      {sku.unit && <p className="text-[10px] text-gray-400 mt-0.5">{sku.unit}</p>}
                      <div className="mt-2">{sku.price_type === 'fixed' ? <p className="text-sm font-bold text-gray-900">฿{fmt(sku.price)}</p> : <p className="text-xs font-medium text-amber-600">Open ฿{fmt(sku.price)}–{fmt(sku.price_max ?? 0)}</p>}</div>
                      {inCart && <p className="mt-1 text-[10px] font-semibold text-indigo-600">× {inCart.qty} ในตะกร้า</p>}
                    </button>
                  )
                })}
              </div>
              {skuPageCount > 1 && (
                <div className="mt-4 flex items-center justify-center gap-1.5 flex-wrap">
                  <button onClick={() => setSkuPage(p => Math.max(1, p - 1))} disabled={skuPage === 1} className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">ก่อนหน้า</button>
                  {pageNumbers(skuPage, skuPageCount).map((p, i) => p === '…' ? (
                    <span key={`gap${i}`} className="px-1.5 text-xs text-gray-400">…</span>
                  ) : (
                    <button key={p} onClick={() => setSkuPage(p as number)} className={`min-w-[2rem] px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${skuPage === p ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>{p}</button>
                  ))}
                  <button onClick={() => setSkuPage(p => Math.min(skuPageCount, p + 1))} disabled={skuPage === skuPageCount} className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">ถัดไป</button>
                </div>
              )}
              </>
            )}
          </div>
          {/* Mobile: floating go-to-cart button (overlays grid bottom) */}
          {cart.length > 0 && (
            <div className="md:hidden absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-white via-white/95 to-transparent pointer-events-none">
              <button onClick={() => setMobileStep('cart')} className="pointer-events-auto w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-700 active:scale-[0.98] transition-all flex items-center justify-center gap-2">
                ถัดไป → ตะกร้า ({cart.length} รายการ · ฿{fmt(total)})
              </button>
            </div>
          )}
        </div>

        {/* Cart */}
        <div className={`${mobileStep === 'browse' ? 'hidden md:flex' : 'flex'} w-full md:w-80 xl:w-96 flex-col bg-white flex-shrink-0`}>
          {/* Mobile: back to browse step */}
          <div className="md:hidden border-b px-4 py-2 flex-shrink-0">
            <button onClick={() => setMobileStep('browse')} className="flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-indigo-600">
              <ChevronLeft size={16} /> เลือกเพิ่ม
            </button>
          </div>

          {/* Action buttons: Branch | เซลล์/Agency | Consult */}
          <div className="border-b px-4 py-2.5 flex gap-2 flex-shrink-0">
            <button onClick={() => setShowBranchModal(true)} className="flex-1 flex flex-col items-center gap-0.5 rounded-xl border border-gray-200 py-2 hover:border-indigo-300 hover:bg-indigo-50 transition-colors">
              <Building2 size={16} className="text-gray-500" />
              <span className="text-[10px] text-gray-500">สาขา</span>
              <span className="text-[9px] text-indigo-600 font-medium">{branchSplits.length > 0 ? `${branchSplits.length} สาขา` : '—'}</span>
            </button>
            <button onClick={() => setShowSalesAgencyModal(true)} className="flex-1 flex flex-col items-center gap-0.5 rounded-xl border border-gray-200 py-2 hover:border-amber-300 hover:bg-amber-50 transition-colors">
              <UserCheck size={16} className="text-gray-500" />
              <span className="text-[10px] text-gray-500">เซลล์/Agency</span>
              <span className="text-[9px] font-medium flex items-center gap-1">
                {salesCount === 0 && agencyCount === 0 ? (
                  <span className="text-gray-400">—</span>
                ) : (
                  <>
                    {salesCount > 0 && <span className="text-blue-600">{salesCount} เซลล์</span>}
                    {salesCount > 0 && agencyCount > 0 && <span className="text-gray-300">·</span>}
                    {agencyCount > 0 && <span className="text-orange-500">{agencyCount} agency</span>}
                  </>
                )}
              </span>
            </button>
            <button onClick={() => setShowConsultModal(true)} className="flex-1 flex flex-col items-center gap-0.5 rounded-xl border border-gray-200 py-2 hover:border-purple-300 hover:bg-purple-50 transition-colors">
              <Stethoscope size={16} className="text-gray-500" />
              <span className="text-[10px] text-gray-500">Consult</span>
              <span className="text-[9px] text-purple-600 font-medium">{consultEntries.length > 0 ? `${consultEntries.length} หมอ` : '—'}</span>
            </button>
          </div>

          {/* Cart items */}
          <div className="flex-1 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-300 gap-3"><ShoppingCart size={40} strokeWidth={1.5} /><p className="text-sm">เพิ่มบริการจากด้านซ้าย</p></div>
            ) : (
              <div className="divide-y divide-gray-100">
                {cart.map(item => (
                  <div key={item.lineId} className="px-4 py-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-mono text-indigo-500">{item.sku.service_id}</p>
                        <p className="text-sm font-medium text-gray-900 leading-snug line-clamp-2">{item.sku.name}</p>
                      </div>
                      <button onClick={() => removeFromCart(item.lineId)} className="text-red-400 hover:text-red-600 flex-shrink-0 transition-colors mt-0.5"><X size={14} /></button>
                    </div>
                    {item.sku.price_type === 'open' && (
                      <button onClick={() => openEditModal(item)} className="flex items-center gap-1 text-[10px] font-medium text-amber-600 hover:text-amber-700">
                        <span>Open Price · ฿{fmt(item.unitPrice)}/หน่วย</span>
                        <Pencil size={10} />
                      </button>
                    )}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <button onMouseDown={e => { e.preventDefault(); startHold(() => setCart(prev => { const it = prev.find(i => i.lineId === item.lineId); if (!it) return prev; if (it.qty <= 1) return prev.filter(i => i.lineId !== item.lineId); return prev.map(i => i.lineId === item.lineId ? { ...i, qty: i.qty - 1 } : i) })) }} onMouseUp={stopHold} onMouseLeave={stopHold} onTouchStart={e => { e.preventDefault(); startHold(() => setCart(prev => { const it = prev.find(i => i.lineId === item.lineId); if (!it) return prev; if (it.qty <= 1) return prev.filter(i => i.lineId !== item.lineId); return prev.map(i => i.lineId === item.lineId ? { ...i, qty: i.qty - 1 } : i) })) }} onTouchEnd={stopHold} className="w-6 h-6 flex items-center justify-center rounded border border-gray-300 hover:bg-gray-100 text-gray-600"><Minus size={11} /></button>
                        <button onClick={() => openEditModal(item)} title="แก้ไขจำนวน" className="w-14 text-center text-sm font-semibold text-gray-900 border border-gray-200 rounded py-0.5 hover:bg-gray-50 hover:border-indigo-300 transition-colors">{item.qty}</button>
                        <button onMouseDown={e => { e.preventDefault(); startHold(() => setCart(prev => prev.map(i => i.lineId === item.lineId ? { ...i, qty: i.qty + 1 } : i))) }} onMouseUp={stopHold} onMouseLeave={stopHold} onTouchStart={e => { e.preventDefault(); startHold(() => setCart(prev => prev.map(i => i.lineId === item.lineId ? { ...i, qty: i.qty + 1 } : i))) }} onTouchEnd={stopHold} className="w-6 h-6 flex items-center justify-center rounded border border-gray-300 hover:bg-gray-100 text-gray-600"><Plus size={11} /></button>
                      </div>
                      <p className="text-sm font-bold text-gray-900">฿{fmt(item.unitPrice * item.qty)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Summary */}
          <div className="border-t p-4 space-y-3 flex-shrink-0">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-500"><span>ยอดรวม</span><span>฿{fmt(subtotal)}</span></div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500 flex-shrink-0">ส่วนลด</span>
                <div className="flex items-center gap-1.5 flex-1 justify-end">
                  <div className="flex items-center rounded-lg border border-gray-300 overflow-hidden" title="ลดได้ทั้งบาท / เปอร์เซ็นต์">
                    <button onClick={() => { if (discountMode === 'pct') toggleDiscountMode() }} className={`w-7 py-1 text-xs font-bold transition-colors ${discountMode === 'amount' ? 'bg-indigo-600 text-white' : 'bg-white text-gray-400 hover:bg-gray-50'}`}>฿</button>
                    <button onClick={() => { if (discountMode === 'amount') toggleDiscountMode() }} className={`w-7 py-1 text-xs font-bold transition-colors border-l border-gray-300 ${discountMode === 'pct' ? 'bg-indigo-600 text-white' : 'bg-white text-gray-400 hover:bg-gray-50'}`}>%</button>
                  </div>
                  <div className="relative w-24">
                    <input type="number" min={0} value={discountInput} onChange={e => handleDiscountInput(e.target.value)} placeholder="0" className={`w-full rounded border border-gray-300 pl-2 pr-2 py-1 text-sm text-right focus:outline-none focus:ring-1 focus:ring-indigo-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield] ${inputCls}`} />
                  </div>
                </div>
              </div>
              {discount > 0 && <p className="text-[11px] text-right font-semibold text-red-600">ส่วนลด −฿{fmt(discount)} ({discountPct.toFixed(1)}%)</p>}
              {/* Payment bar — placed after discount so flow is: ลด → เลือกช่องทาง (Wave 16 Task 3) */}
              <button onClick={() => setShowPayModal(true)} className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${paymentLines.length > 0 ? 'border-emerald-300 bg-emerald-50' : 'border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'}`}>
                <span className="flex items-center gap-2">
                  <CreditCard size={16} className={paymentLines.length > 0 ? 'text-emerald-600' : 'text-gray-500'} />
                  <span className={`text-sm font-semibold ${paymentLines.length > 0 ? 'text-emerald-700' : 'text-gray-600'}`}>ช่องทางชำระ</span>
                </span>
                <span className={`text-sm font-bold ${paymentLines.length > 0 ? 'text-emerald-600' : 'text-gray-400'}`}>{paymentLines.length > 0 ? `฿${fmt(paid)}` : 'ยังไม่ได้เลือก'}</span>
              </button>
              <div className="flex justify-between font-bold text-gray-900 text-base pt-1.5 border-t border-gray-200">
                <span>ยอดสุทธิ</span>
                <span className="text-lg text-indigo-700">฿{fmt(total)}</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">หมายเหตุ</p>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="บันทึกเพิ่มเติม..." className={`w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 ${inputCls}`} />
            </div>
            {error && <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-2">{error}</p>}
            <button onClick={() => handleConfirm()} disabled={saving || cart.length === 0} className="w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
              {saving ? 'กำลังบันทึก...' : `ส่งคำขาย · ฿${fmt(total)}`}
            </button>
          </div>
        </div>
      </div>

      {bundleDetailSku && (
        <BundleDetailModal
          sku={bundleDetailSku}
          onClose={() => setBundleDetailSku(null)}
          onAdd={(sku, qty, price) => { addToCart(sku, qty, price); setBundleDetailSku(null) }}
        />
      )}
    </>
  )
}

// ── Bundle Detail Modal ───────────────────────────────────────────────────────
type BundleItem = { id: string; qty: number; face_value: number; skus: { name: string; service_id: string; price: number } | null }

function BundleDetailModal({ sku, onClose, onAdd }: { sku: SkuRow; onClose: () => void; onAdd: (sku: SkuRow, qty: number, price: number) => void }) {
  const [items, setItems] = useState<BundleItem[]>([])
  const [loading, setLoading] = useState(true)
  const [qty, setQty] = useState('1')
  const [price, setPrice] = useState(String(sku.price))
  const [err, setErr] = useState('')
  const bdlHoldRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const bdlStartHold = (fn: () => void) => { fn(); bdlHoldRef.current = setInterval(fn, 120) }
  const bdlStopHold = () => { if (bdlHoldRef.current) { clearInterval(bdlHoldRef.current); bdlHoldRef.current = null } }
  const isOpen = sku.price_type === 'open'

  // For open bundles: default price = Σ(skus.price × qty) — real unit value
  const bundleSum = items.reduce((s, bi) => s + (bi.skus?.price ?? 0) * bi.qty, 0)

  // Set default price to bundleSum once items load (open bundles only)
  useEffect(() => {
    if (isOpen && bundleSum > 0) setPrice(String(bundleSum))
  }, [items]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = () => {
    const q = Math.max(1, parseInt(qty) || 1)
    let p = sku.price
    if (isOpen) {
      p = parseFloat(price) || 0
      if (p <= 0) { setErr('กรุณากรอกราคา'); return }
      const min = (sku as unknown as { price_min: number | null }).price_min
      if (min != null && p < min) { setErr(`ราคาต้องไม่ต่ำกว่า ฿${min.toLocaleString()}`); return }
      const max = sku.price_max
      if (max && max > 0 && p > max) { setErr(`ราคาต้องไม่เกิน ฿${max.toLocaleString('th-TH')}`); return }
    }
    onAdd(sku, q, p)
  }

  useEffect(() => {
    const load = async () => {
      const sb = createClient()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any)
        .from('bundle_items')
        .select('id, qty, face_value, skus(name, service_id, price)')
        .eq('bundle_id', sku.id)
        .order('id')
      setItems(data ?? [])
      setLoading(false)
    }
    load()
  }, [sku.id])

  const fmtPrice = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const parsedPrice = parseFloat(price) || 0
  const getDisplayPrice = (item: BundleItem) => {
    if (!isOpen) return item.face_value
    if (bundleSum <= 0 || parsedPrice <= 0) return item.skus?.price ?? 0
    return (item.skus?.price ?? 0) * parsedPrice / bundleSum
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <PackageOpen size={18} className="text-indigo-500" />
            <div>
              <p className="font-semibold text-gray-900 text-sm">{sku.name}</p>
              <p className="text-xs text-gray-400 font-mono mt-0.5">{sku.service_id} · {isOpen ? (bundleSum > 0 ? `ยอดรวม ฿${fmtPrice(bundleSum)}` : 'Open Price') : `฿${fmtPrice(sku.price)}`}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-gray-400">กำลังโหลด...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">Bundle นี้ยังไม่มี SKU — กรุณา configure ก่อน</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">รหัส</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">ชื่อบริการ</th>
                  <th className="px-4 py-2.5 text-center text-xs font-semibold text-gray-500 uppercase">qty</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">ราคา/หน่วย</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{item.skus?.service_id ?? '—'}</td>
                    <td className="px-4 py-2.5 text-gray-900">{item.skus?.name ?? '—'}</td>
                    <td className="px-4 py-2.5 text-center text-gray-700">{item.qty}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700 tabular-nums">฿{fmtPrice(getDisplayPrice(item))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t border-gray-100 px-5 py-4 space-y-3">
          {isOpen && (
            <p className="text-xs text-amber-600">Open Price · ยอดรวม ฿{fmtPrice(bundleSum)}{sku.price_max && sku.price_max > 0 ? ` (max ฿${fmtPrice(sku.price_max)})` : ''}</p>
          )}
          <div className="flex items-end gap-3">
            {isOpen && (
              <div className="flex-1">
                <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">ราคา/หน่วย</label>
                <div className="relative mt-1"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">฿</span>
                  <input type="number" min={sku.price} max={sku.price_max ?? undefined} value={price} onChange={e => { setErr(''); setPrice(e.target.value) }} className="w-full rounded-lg border border-gray-300 pl-7 pr-2 py-2 text-sm text-right text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]" />
                </div>
              </div>
            )}
            <div>
              <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">จำนวน</label>
              <div className="mt-1 flex items-center gap-1.5">
                <button onMouseDown={e => { e.preventDefault(); bdlStartHold(() => setQty(q => String(Math.max(1, (parseInt(q) || 1) - 1)))) }} onMouseUp={bdlStopHold} onMouseLeave={bdlStopHold} onTouchStart={e => { e.preventDefault(); bdlStartHold(() => setQty(q => String(Math.max(1, (parseInt(q) || 1) - 1)))) }} onTouchEnd={bdlStopHold} className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100"><Minus size={14} /></button>
                <input type="number" min={1} value={qty} onChange={e => setQty(e.target.value)} onFocus={e => e.currentTarget.select()} className="w-14 rounded-lg border border-gray-300 px-2 py-2 text-sm text-center font-semibold text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]" />
                <button onMouseDown={e => { e.preventDefault(); bdlStartHold(() => setQty(q => String((parseInt(q) || 1) + 1))) }} onMouseUp={bdlStopHold} onMouseLeave={bdlStopHold} onTouchStart={e => { e.preventDefault(); bdlStartHold(() => setQty(q => String((parseInt(q) || 1) + 1))) }} onTouchEnd={bdlStopHold} className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100"><Plus size={14} /></button>
              </div>
            </div>
          </div>
          {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">ยกเลิก</button>
            <button onClick={handleAdd} disabled={items.length === 0}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
              เพิ่มในตะกร้า
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
