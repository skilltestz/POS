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

export type MemberSnap = Pick<
  Member,
  'id' | 'member_code' | 'first_name' | 'last_name' | 'nickname' | 'phone' | 'gender'
>

export interface ClinicStaff {
  id: string
  name: string
  code: string | null
  role: 'staff' | 'agency' | 'doctor'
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
  amount: number  // allocated THB (4 decimals)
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
