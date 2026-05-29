import type { SupabaseClient } from '@supabase/supabase-js'

export const BACKEND_FEATURES = {
  REPORTS: 'backend_reports',
  REPORT_GENERAL: 'backend_report_general',
  REPORT_GENERAL_SALES: 'backend_report_general_sales',
  REPORT_GENERAL_DAILY: 'backend_report_general_daily',
  REPORT_BACKOFFICE: 'backend_report_backoffice',
  REPORT_BACKOFFICE_SUMMARY: 'backend_report_backoffice_summary',
  REPORT_BACKOFFICE_SERVICES: 'backend_report_backoffice_services',
  REPORT_BACKOFFICE_STAFFCOMMISSION: 'backend_report_backoffice_staffcommission',
  REPORT_BACKOFFICE_DOCTORDF: 'backend_report_backoffice_doctordf',
  REPORT_BACKOFFICE_DAILYPAYMENT: 'backend_report_backoffice_dailypayment',
  REPORT_ACCOUNTING: 'backend_report_accounting',
  REPORT_ACCOUNTING_PAYMENTS: 'backend_report_accounting_payments',
  REPORT_ACCOUNTING_DEPOSIT_LINEAGE: 'backend_report_accounting_deposit_lineage',
  REPORT_SPECIAL: 'backend_report_special',
  REPORT_SPECIAL_CUSTOMERS: 'backend_report_special_customers',
  BRANCHES: 'backend_branches',
  APPROVALS: 'backend_approvals',
  APPROVALS_CC: 'backend_approvals_cc',
  APPROVALS_CP: 'backend_approvals_cp',
  SKU_SERVICE: 'backend_sku_service',
  SKU_PRODUCT: 'backend_sku_product',
  SKU_AMOUNT: 'backend_sku_amount',
  BUNDLE: 'backend_bundle',
  POS_SETTINGS: 'backend_pos_settings',
  USERS: 'backend_users',
  SALES_STAFF: 'backend_sales_staff',
  DASHBOARD: 'backend_dashboard',
  DASHBOARD_HN: 'backend_dashboard_hn',
  DASHBOARD_OPD: 'backend_dashboard_opd',
  DASHBOARD_REVENUE_BRANCH: 'backend_dashboard_revenue_branch',
  DASHBOARD_REVENUE_SELLER: 'backend_dashboard_revenue_seller',
} as const

export const FRONTEND_FEATURES = {
  CREATE_MEMBER: 'frontend_create_member',
  CUSTOMERS: 'frontend_customers',
  CUSTOMERS_EDIT: 'frontend_customers_edit',
  POS: 'frontend_pos',
  JOB_ORDER: 'frontend_job_order',
  OPD: 'frontend_opd',
} as const

export type BackendFeature = typeof BACKEND_FEATURES[keyof typeof BACKEND_FEATURES]
export type FrontendFeature = typeof FRONTEND_FEATURES[keyof typeof FRONTEND_FEATURES]
export type AnyFeature = BackendFeature | FrontendFeature

export const ALL_FEATURES: AnyFeature[] = [
  ...Object.values(BACKEND_FEATURES),
  ...Object.values(FRONTEND_FEATURES),
]

export const FEATURE_LABELS: Record<AnyFeature, string> = {
  backend_reports: 'รายงาน',
  backend_report_general: 'General Report',
  backend_report_general_sales: 'รายการขาย (ของฉัน)',
  backend_report_general_daily: 'สรุปยอดขายรายวัน (สาขาฉัน)',
  backend_report_backoffice: 'Backoffice Report',
  backend_report_backoffice_summary: 'สรุปรายสาขา',
  backend_report_backoffice_services: 'ยอดขายรายบริการ',
  backend_report_backoffice_staffcommission: 'ค่ามือ Staff',
  backend_report_backoffice_doctordf: 'DF แพทย์',
  backend_report_backoffice_dailypayment: 'รายงานชำระรายวัน',
  backend_report_accounting: 'Accounting Report',
  backend_report_accounting_payments: 'สรุปยอดชำระ',
  backend_report_accounting_deposit_lineage: 'รายงานสืบหาที่มาเงินมัดจำ',
  backend_report_special: 'Special Report',
  backend_report_special_customers: 'ข้อมูลลูกค้า',
  backend_branches: 'จัดการสาขา',
  backend_approvals: 'รออนุมัติรายการขาย',
  backend_approvals_cc: 'เห็น Contract CC',
  backend_approvals_cp: 'เห็น Contract CP',
  backend_sku_service: 'SKU — Service Type',
  backend_sku_product: 'SKU — Product Type',
  backend_sku_amount: 'SKU — Amount Type',
  backend_bundle: 'Bundle',
  backend_pos_settings: 'ตั้งค่า POS',
  backend_users: 'จัดการ Users & สิทธิ์',
  backend_sales_staff: 'จัดการข้อมูล Sales',
  backend_dashboard: 'Dashboard',
  backend_dashboard_hn: 'Dashboard — จำนวน HN ในระบบ',
  backend_dashboard_opd: 'Dashboard — จำนวน OPD',
  backend_dashboard_revenue_branch: 'Dashboard — รายได้ตามสาขา',
  backend_dashboard_revenue_seller: 'Dashboard — รายได้ตามเซลล์',
  frontend_create_member: 'สร้างสมาชิก',
  frontend_customers: 'ลูกค้าทั้งหมด',
  frontend_customers_edit: 'แก้ไขข้อมูลลูกค้า',
  frontend_pos: 'ระบบ POS',
  frontend_job_order: 'การ Job Order',
  frontend_opd: 'OPD',
}

// sub-features rendered indented under their parent (supports 3 levels deep)
export const FEATURE_CHILDREN: Partial<Record<AnyFeature, AnyFeature[]>> = {
  backend_approvals: ['backend_approvals_cc', 'backend_approvals_cp'],
  backend_dashboard: ['backend_dashboard_hn', 'backend_dashboard_opd', 'backend_dashboard_revenue_branch', 'backend_dashboard_revenue_seller'],
  backend_reports: ['backend_report_general', 'backend_report_backoffice', 'backend_report_accounting', 'backend_report_special'],
  backend_report_general: ['backend_report_general_sales', 'backend_report_general_daily'],
  backend_report_backoffice: ['backend_report_backoffice_summary', 'backend_report_backoffice_services', 'backend_report_backoffice_staffcommission', 'backend_report_backoffice_doctordf', 'backend_report_backoffice_dailypayment'],
  backend_report_accounting: ['backend_report_accounting_payments', 'backend_report_accounting_deposit_lineage'],
  backend_report_special: ['backend_report_special_customers'],
  frontend_customers: ['frontend_customers_edit'],
  frontend_opd: [],
}

// reverse map: child → parent (for cascade UP when checking a child)
export const FEATURE_PARENT: Partial<Record<AnyFeature, AnyFeature>> = {
  backend_dashboard_hn: 'backend_dashboard',
  backend_dashboard_opd: 'backend_dashboard',
  backend_dashboard_revenue_branch: 'backend_dashboard',
  backend_dashboard_revenue_seller: 'backend_dashboard',
  backend_approvals_cc: 'backend_approvals',
  backend_approvals_cp: 'backend_approvals',
  backend_report_general: 'backend_reports',
  backend_report_backoffice: 'backend_reports',
  backend_report_accounting: 'backend_reports',
  backend_report_special: 'backend_reports',
  backend_report_general_sales: 'backend_report_general',
  backend_report_general_daily: 'backend_report_general',
  backend_report_backoffice_summary: 'backend_report_backoffice',
  backend_report_backoffice_services: 'backend_report_backoffice',
  backend_report_backoffice_staffcommission: 'backend_report_backoffice',
  backend_report_backoffice_doctordf: 'backend_report_backoffice',
  backend_report_backoffice_dailypayment: 'backend_report_backoffice',
  backend_report_accounting_payments: 'backend_report_accounting',
  backend_report_accounting_deposit_lineage: 'backend_report_accounting',
  backend_report_special_customers: 'backend_report_special',
  frontend_customers_edit: 'frontend_customers',
}

export const FEATURE_GROUPS: {
  label: string
  features: AnyFeature[]
  section: 'backend' | 'frontend'
}[] = [
  {
    label: 'เมนู Backend',
    // top-level only — children rendered recursively via FEATURE_CHILDREN
    features: ['backend_dashboard', 'backend_reports', 'backend_branches', 'backend_approvals', 'backend_users', 'backend_sales_staff'],
    section: 'backend',
  },
  {
    label: 'SKU',
    features: ['backend_sku_service', 'backend_sku_product', 'backend_sku_amount'],
    section: 'backend',
  },
  {
    label: 'อื่นๆ',
    features: ['backend_bundle', 'backend_pos_settings'],
    section: 'backend',
  },
  {
    label: 'Frontend',
    features: ['frontend_create_member', 'frontend_customers', 'frontend_pos', 'frontend_job_order', 'frontend_opd'],
    section: 'frontend',
  },
]

/**
 * Load user permissions from DB.
 * Zero entries in user_permissions → super admin (all features granted).
 */
export async function loadUserPermissions(
  supabase: SupabaseClient,
  userId: string,
): Promise<Set<AnyFeature>> {
  const { data } = await supabase
    .from('user_permissions')
    .select('feature, granted')
    .eq('user_id', userId)

  const rows = data ?? []
  if (rows.length === 0) return new Set<AnyFeature>(ALL_FEATURES)

  const granted = new Set<AnyFeature>()
  for (const row of rows) {
    if (row.granted === true) granted.add(row.feature as AnyFeature)
  }
  return granted
}

export function can(perms: Set<AnyFeature> | null, feature: AnyFeature): boolean {
  if (!perms) return false
  return perms.has(feature)
}

/** User can access backend if they have at least one backend permission granted. */
export function canAccessBackend(perms: Set<AnyFeature> | null): boolean {
  if (!perms) return false
  return Object.values(BACKEND_FEATURES).some(f => perms.has(f as AnyFeature))
}

/** User can access frontend if they have at least one frontend permission granted. */
export function canAccessFrontend(perms: Set<AnyFeature> | null): boolean {
  if (!perms) return false
  return Object.values(FRONTEND_FEATURES).some(f => perms.has(f as AnyFeature))
}
