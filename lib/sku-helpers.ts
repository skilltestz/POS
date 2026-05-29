import { SupabaseClient } from '@supabase/supabase-js'

export type SkuKind = 'service' | 'product' | 'amount'

export const KIND_LABEL: Record<SkuKind, string> = {
  service: 'บริการ',
  product: 'สินค้า',
  amount: 'วงเงิน',
}

export const KIND_DB: Record<SkuKind, string> = {
  service: 'service',
  product: 'product',
  amount: 'deposit',
}

// Prefix mapping for unique_code generation
const CAT_PREFIX: Record<SkuKind, string> = { service: 'CSV', product: 'CPD', amount: 'CAM' }
const GRP_PREFIX: Record<SkuKind, string> = { service: 'GSV', product: 'GPD', amount: 'GAM' }
const TYP_PREFIX: Record<SkuKind, string> = { service: 'TSV', product: 'TPD', amount: 'TAM' }
const SKU_PREFIX: Record<SkuKind, string> = { service: 'SV', product: 'PD', amount: 'AM' }

async function nextCode(
  supabase: SupabaseClient,
  table: 'sku_categories' | 'sku_groups' | 'sku_types' | 'skus',
  prefix: string,
  field: string = 'unique_code'
): Promise<string> {
  const { data } = await supabase
    .from(table)
    .select(field)
    .like(field, `${prefix}%`)
    .order(field, { ascending: false })
    .limit(1)

  if (!data || data.length === 0) return `${prefix}1`
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = data[0] as any
  const lastNum = parseInt((row[field] as string).replace(prefix, '')) || 0
  return `${prefix}${lastNum + 1}`
}

export async function generateCategoryCode(supabase: SupabaseClient, kind: SkuKind) {
  return nextCode(supabase, 'sku_categories', CAT_PREFIX[kind])
}

export async function generateGroupCode(supabase: SupabaseClient, kind: SkuKind) {
  return nextCode(supabase, 'sku_groups', GRP_PREFIX[kind])
}

export async function generateTypeCode(supabase: SupabaseClient, kind: SkuKind) {
  return nextCode(supabase, 'sku_types', TYP_PREFIX[kind])
}

export async function generateSkuInternalId(supabase: SupabaseClient, kind: SkuKind) {
  return nextCode(supabase, 'skus', SKU_PREFIX[kind], 'internal_id')
}

export function isValidKind(kind: string): kind is SkuKind {
  return kind === 'service' || kind === 'product' || kind === 'amount'
}

export const KIND_TITLES = {
  service: {
    management: 'Service Management',
    categories: 'Service Categories',
    groups: 'Service Groups',
    types: 'Service Types',
    units: 'Service Unit',
    new: 'สร้าง Service ใหม่',
    sectionLabel: 'Service Type',
  },
  product: {
    management: 'Product Management',
    categories: 'Product Categories',
    groups: 'Product Groups',
    types: 'Product Types',
    units: 'Product Unit',
    new: 'สร้าง Product ใหม่',
    sectionLabel: 'Product Type',
  },
  amount: {
    management: 'Amount Management',
    categories: 'Amount Categories',
    groups: 'Amount Groups',
    types: 'Amount Types',
    units: '',
    new: 'สร้าง Amount ใหม่',
    sectionLabel: 'Amount Type',
  },
}
