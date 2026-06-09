import type { Tables } from '@/types/database'

export type Member = Tables<'members'>
export type Cat = Tables<'sku_categories'>
export type Grp = Tables<'sku_groups'>
export type Typ = Tables<'sku_types'>

export type SkuRow = Tables<'skus'> & {
  sku_categories: Pick<Cat, 'name' | 'unique_code'>
  sku_groups: Pick<Grp, 'name' | 'unique_code'>
  sku_types: Pick<Typ, 'name' | 'unique_code'>
}

// Bundles live in a separate `bundles` table with a different shape.
// Adapt one into the SkuRow shape so the POS browser/cart can treat it uniformly.
export interface BundleRaw {
  id: string
  code: string
  name: string
  price: number
  price_type: 'fix' | 'open'
  price_min: number | null
  price_max: number | null
  category_id: string | null
  group_id: string | null
  type_id: string | null
}

export function bundleToSkuRow(b: BundleRaw): SkuRow {
  return {
    id: b.id,
    service_id: b.code,
    name: b.name,
    display_name: b.name,
    price: b.price,
    price_type: b.price_type === 'fix' ? 'fixed' : 'open',
    price_min: b.price_min,
    price_max: b.price_max,
    sku_kind: 'bundle',
    unit: 'ชุด',
    is_active: true,
    is_visible: true,
    category_id: b.category_id,
    group_id: b.group_id,
    type_id: b.type_id,
    sku_categories: { name: 'Bundle', unique_code: '' },
    sku_groups: { name: '', unique_code: '' },
    sku_types: { name: '', unique_code: '' },
  } as unknown as SkuRow
}

export type MemberSnap = Pick<
  Member,
  'id' | 'member_code' | 'first_name' | 'last_name' | 'nickname' | 'phone' | 'gender'
>

export interface ClinicStaff {
  id: string
  name: string
  code: string | null
  role: 'staff' | 'agency' | 'doctor'
  doctorGroupId?: string | null
}

// Per-item consult calculation input (one entry per cart/bundle-sub item)
export interface ConsultItem {
  categoryId: string | null
  netAmount: number
}

// doctor_group_category_rates row (pre-fetched, passed to ConsultModal)
export interface DoctorGroupRate {
  doctor_group_id: string
  category_id: string
  consult_value: number
  consult_unit: string  // 'percent' | 'baht'
}

// doctor_groups fallback rates (pre-fetched, passed to ConsultModal)
export interface DoctorGroupDefault {
  id: string
  consult_pct: number
  consult_unit: string  // 'percent' | 'baht'
}

export interface BranchSnap {
  id: string
  name: string
  code: string
}

export interface PaymentChannelSubType {
  id: string
  name: string
}

export interface PaymentChannel {
  id: string
  name: string
  type: 'cash' | 'credit' | 'transfer' | 'wallet'
  sub_type: string | null
  sub_types: PaymentChannelSubType[]
}

export interface ComplimentaryType {
  id: string
  name: string
}

// UI unit toggle for allocation modals.
export type AllocationUnit = 'pct' | 'thb'

// Per-item staff assignment (in-memory before save)
export interface ItemStaffEntry {
  staffId: string | null  // null for user-based salesperson or agency-only entries
  staffName: string
  role: 'staff' | 'agency' | 'doctor' | 'sales'
  sharePct: number
  amount: number          // allocated THB (4 decimals); auto-derived from total when sharePct edited
  agencyId?: string | null  // for role='agency' entries from agencies table
}

export interface Agency {
  id: string
  agency_code: string
  first_name: string
  last_name: string
  tax_id: string
  address: string
  is_active: boolean
}

export interface UserSnap {
  id: string
  username: string
  full_name: string | null
}

// Cart item (includes staff assignments)
export interface CartItem {
  lineId: string   // unique per cart line — open-price items with different prices get separate lineIds
  sku: SkuRow
  qty: number
  unitPrice: number
  staff: ItemStaffEntry[]
}

// Branch revenue split (per transaction)
export interface BranchSplit {
  branchId: string
  branchName: string
  branchCode: string
  sharePct: number
  amount: number  // allocated THB (4 decimals)
}

// Doctor consult referral (per transaction)
export interface ConsultEntry {
  staffId: string
  staffName: string
  sharePct: number
  amount: number  // allocated THB = pool × sharePct/100  (snapshot at TX time)
  pool: number    // doctor's group consult pool for this transaction (snapshot)
}

// Payment line (multi-payment)
export interface PaymentLine {
  tempId: string
  channelId: string
  channelName: string
  channelType: 'cash' | 'credit' | 'transfer' | 'wallet' | 'complimentary'
  subType: string | null
  amount: number
  isComplimentary: boolean
  complimentaryTypeId: string | null
  complimentaryTypeName: string | null
}
