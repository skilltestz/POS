import type { SupabaseClient } from '@supabase/supabase-js'

export const BACKEND_FEATURES = {
  SUPER_ADMIN: 'backend_super_admin',
  REPORTS: 'backend_reports',
  REPORT_GENERAL: 'backend_report_general',
  REPORT_GENERAL_BRANCH_SALE: 'backend_report_general_branch_sale',
  REPORT_GENERAL_COUNSELOR: 'backend_report_general_counselor',
  REPORT_GENERAL_DAILY: 'backend_report_general_daily',
  REPORT_BACKOFFICE: 'backend_report_backoffice',
  REPORT_BACKOFFICE_BRANCH_SALE: 'backend_report_backoffice_branch_sale',
  REPORT_BACKOFFICE_COUNSELOR: 'backend_report_backoffice_counselor',
  REPORT_BACKOFFICE_AGENT: 'backend_report_backoffice_agent',
  REPORT_BACKOFFICE_CONSULT: 'backend_report_backoffice_consult',
  REPORT_BACKOFFICE_DF: 'backend_report_backoffice_df',
  REPORT_BACKOFFICE_THERAPIST: 'backend_report_backoffice_therapist',
  REPORT_BACKOFFICE_DAILY: 'backend_report_backoffice_daily',
  REPORT_CUSTOMIZE: 'backend_report_customize',
  REPORT_SPECIAL: 'backend_report_special',
  REPORT_SPECIAL_CUSTOMERS: 'backend_report_special_customers',
  BRANCHES: 'backend_branches',
  APPROVALS: 'backend_approvals',
  APPROVALS_CC: 'backend_approvals_cc',
  APPROVALS_CP: 'backend_approvals_cp',
  APPROVALS_EDIT_DATE: 'backend_approvals_edit_date',
  APPROVALS_PRINT_RECEIPT: 'backend_approvals_print_receipt',
  SKU_SERVICE: 'backend_sku_service',
  SKU_PRODUCT: 'backend_sku_product',
  SKU_AMOUNT: 'backend_sku_amount',
  BUNDLE: 'backend_bundle',
  POS_SETTINGS: 'backend_pos_settings',
  USERS: 'backend_users',
  SALES_STAFF: 'backend_sales_staff',
  CUSTOMER_MANAGEMENT: 'backend_customer_management',
  CUSTOMER_VOID: 'backend_customer_void',
  CUSTOMER_CONVERT: 'backend_customer_convert',
  DASHBOARD: 'backend_dashboard',
  DASHBOARD_HN: 'backend_dashboard_hn',
  DASHBOARD_OPD: 'backend_dashboard_opd',
  DASHBOARD_REVENUE_BRANCH: 'backend_dashboard_revenue_branch',
  DASHBOARD_REVENUE_SELLER: 'backend_dashboard_revenue_seller',
  IMPORT: 'backend_import',
  IMPORT_HN: 'backend_import_hn',
  IMPORT_SERVICE: 'backend_import_service',
  IMPORT_PRODUCT: 'backend_import_product',
  IMPORT_AMOUNT: 'backend_import_amount',
} as const

export const FRONTEND_FEATURES = {
  CREATE_MEMBER: 'frontend_create_member',
  CUSTOMERS: 'frontend_customers',
  CUSTOMERS_EDIT: 'frontend_customers_edit',
  CUSTOMERS_STORAGE: 'frontend_customers_storage',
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
  backend_super_admin: 'Super Admin',
  backend_reports: 'รายงาน',
  backend_report_general: 'General Report',
  backend_report_general_branch_sale: 'ยอดขายสาขา',
  backend_report_general_counselor: 'ผลงานพนักงานขาย',
  backend_report_general_daily: 'รับชำระเงินรายวัน',
  backend_report_backoffice: 'Backoffice Report',
  backend_report_backoffice_branch_sale: 'ยอดขายแยกตามสาขา',
  backend_report_backoffice_counselor: 'ผลงานพนักงานขาย',
  backend_report_backoffice_agent: 'ผลงาน Agent',
  backend_report_backoffice_consult: 'ค่ามือแพทย์ (Consult)',
  backend_report_backoffice_df: 'ค่ามือแพทย์ (DF)',
  backend_report_backoffice_therapist: 'ค่ามือผู้ช่วยแพทย์ (Therapist)',
  backend_report_backoffice_daily: 'รับชำระเงินรายวัน',
  backend_report_customize: 'Report Builder',
  backend_report_special: 'Special Report',
  backend_report_special_customers: 'ข้อมูลลูกค้า',
  backend_branches: 'จัดการสาขา',
  backend_approvals: 'รออนุมัติรายการขาย',
  backend_approvals_cc: 'เห็น Contract CC',
  backend_approvals_cp: 'เห็น Contract CP',
  backend_approvals_edit_date: 'แก้ไขวันทำรายการ',
  backend_approvals_print_receipt: 'พิมพ์ใบเสร็จรับเงิน',
  backend_sku_service: 'SKU — Service Type',
  backend_sku_product: 'SKU — Product Type',
  backend_sku_amount: 'SKU — Amount Type',
  backend_bundle: 'Bundle',
  backend_pos_settings: 'ตั้งค่า POS',
  backend_users: 'จัดการ Users & สิทธิ์',
  backend_sales_staff: 'จัดการข้อมูล Sales',
  backend_customer_management: 'Customer Management',
  backend_customer_void: 'Void รายการ',
  backend_customer_convert: 'Convert รายการ',
  backend_import: 'Import',
  backend_import_hn: 'Import HN',
  backend_import_service: 'Import Service Type',
  backend_import_product: 'Import Product Type',
  backend_import_amount: 'Import Amount Type',
  backend_dashboard: 'Dashboard',
  backend_dashboard_hn: 'Dashboard — จำนวน HN ในระบบ',
  backend_dashboard_opd: 'Dashboard — จำนวน OPD',
  backend_dashboard_revenue_branch: 'Dashboard — รายได้ตามสาขา',
  backend_dashboard_revenue_seller: 'Dashboard — รายได้ตามเซลล์',
  frontend_create_member: 'สร้างสมาชิก',
  frontend_customers: 'ลูกค้าทั้งหมด',
  frontend_customers_edit: 'แก้ไขข้อมูลลูกค้า',
  frontend_customers_storage: 'Storage Data (ภาพลูกค้า)',
  frontend_pos: 'ระบบ POS',
  frontend_job_order: 'การ Job Order',
  frontend_opd: 'OPD',
}

// sub-features rendered indented under their parent (supports 3 levels deep)
export const FEATURE_CHILDREN: Partial<Record<AnyFeature, AnyFeature[]>> = {
  backend_approvals: ['backend_approvals_cc', 'backend_approvals_cp', 'backend_approvals_edit_date', 'backend_approvals_print_receipt'],
  backend_dashboard: [],
  backend_reports: ['backend_report_general', 'backend_report_backoffice', 'backend_report_customize', 'backend_report_special'],
  backend_report_general: [
    'backend_report_general_branch_sale',
    'backend_report_general_counselor',
    'backend_report_general_daily',
  ],
  backend_report_backoffice: [
    'backend_report_backoffice_branch_sale',
    'backend_report_backoffice_counselor',
    'backend_report_backoffice_agent',
    'backend_report_backoffice_consult',
    'backend_report_backoffice_df',
    'backend_report_backoffice_therapist',
    'backend_report_backoffice_daily',
  ],
  backend_report_special: ['backend_report_special_customers'],
  backend_import: ['backend_import_hn', 'backend_import_service', 'backend_import_product', 'backend_import_amount'],
  backend_customer_management: ['backend_customer_void', 'backend_customer_convert'],
  frontend_customers: ['frontend_customers_edit', 'frontend_customers_storage'],
  frontend_opd: [],
}

// reverse map: child → parent (for cascade UP when checking a child)
export const FEATURE_PARENT: Partial<Record<AnyFeature, AnyFeature>> = {
  backend_approvals_cc: 'backend_approvals',
  backend_approvals_cp: 'backend_approvals',
  backend_approvals_edit_date: 'backend_approvals',
  backend_approvals_print_receipt: 'backend_approvals',
  backend_report_general: 'backend_reports',
  backend_report_general_branch_sale: 'backend_report_general',
  backend_report_general_counselor: 'backend_report_general',
  backend_report_general_daily: 'backend_report_general',
  backend_report_backoffice: 'backend_reports',
  backend_report_backoffice_branch_sale: 'backend_report_backoffice',
  backend_report_backoffice_counselor: 'backend_report_backoffice',
  backend_report_backoffice_agent: 'backend_report_backoffice',
  backend_report_backoffice_consult: 'backend_report_backoffice',
  backend_report_backoffice_df: 'backend_report_backoffice',
  backend_report_backoffice_therapist: 'backend_report_backoffice',
  backend_report_backoffice_daily: 'backend_report_backoffice',
  backend_report_customize: 'backend_reports',
  backend_report_special: 'backend_reports',
  backend_report_special_customers: 'backend_report_special',
  frontend_customers_edit: 'frontend_customers',
  frontend_customers_storage: 'frontend_customers',
  backend_import_hn: 'backend_import',
  backend_import_service: 'backend_import',
  backend_import_product: 'backend_import',
  backend_import_amount: 'backend_import',
  backend_customer_void: 'backend_customer_management',
  backend_customer_convert: 'backend_customer_management',
}

export const FEATURE_GROUPS: {
  label: string
  features: AnyFeature[]
  section: 'backend' | 'frontend'
}[] = [
  {
    label: 'Super Admin',
    features: ['backend_super_admin'],
    section: 'backend',
  },
  {
    label: 'เมนู Backend',
    // top-level only — children rendered recursively via FEATURE_CHILDREN
    features: ['backend_reports', 'backend_branches', 'backend_approvals', 'backend_customer_management', 'backend_users', 'backend_sales_staff'],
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
    label: 'Import',
    features: ['backend_import'],
    section: 'backend',
  },
  {
    label: 'Frontend',
    features: ['frontend_create_member', 'frontend_customers', 'frontend_pos', 'frontend_job_order', 'frontend_opd'],
    section: 'frontend',
  },
]

export async function loadUserPermissions(
  supabase: SupabaseClient,
  userId: string,
): Promise<Set<AnyFeature>> {
  const { data } = await supabase
    .from('user_permissions')
    .select('feature, granted')
    .eq('user_id', userId)

  const rows = data ?? []
  const granted = new Set<AnyFeature>()
  for (const row of rows) {
    if (row.granted === true) granted.add(row.feature as AnyFeature)
  }

  if (granted.has('backend_super_admin')) {
    return new Set<AnyFeature>(ALL_FEATURES)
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
