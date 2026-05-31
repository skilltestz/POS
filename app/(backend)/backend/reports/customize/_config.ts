// Static data dictionary for the Report Builder.
// Maps each frontend source page to the data it stores, the fields available
// for a report, and report ideas per category. Used by customize/page.tsx to
// render the picker and generate a self-contained build prompt.

export type Granularity = 'tx' | 'item'

export interface FieldDef {
  key: string
  label: string
  source: string
  granularity: Granularity
  note?: string
  future?: boolean
  cross?: boolean // field ที่ join ข้าม source (ระบุ join path ใน source/note)
}

export interface ReportIdea {
  name: string
  category: 'General' | 'Backoffice'
  desc: string
}

export interface SourcePage {
  id: string
  label: string
  desc: string
  tables: string[]
  statuses: string[] // ค่า status ที่เลือก filter ได้ (ว่าง = ไม่มี status)
  fields: FieldDef[]
  reports: ReportIdea[]
}

export const SOURCE_PAGES: SourcePage[] = [
  {
    id: 'pos',
    label: 'POS — ขายสินค้า/บริการ',
    desc: 'หน้าคีย์บิลขาย: SKU, ชำระเงิน, เซลล์/agency/doctor split',
    tables: [
      'transactions', 'transaction_items', 'transaction_item_staff',
      'transaction_consult', 'transaction_branches', 'transaction_payments',
    ],
    statuses: ['confirmed', 'pending_approval', 'cancelled', 'voided'],
    fields: [
      { key: 'created_at', label: 'วัน/เวลาคีย์', source: 'transactions.created_at', granularity: 'tx', note: 'แปลง Asia/Bangkok' },
      { key: 'branch', label: 'สาขาคีย์', source: 'transactions.branch_id → branches.name/code', granularity: 'tx' },
      { key: 'transaction_no', label: 'Transaction ID', source: 'transactions.transaction_no / contract_no', granularity: 'tx' },
      { key: 'receipt_no', label: 'Receipt No', source: 'transactions.receipt_no', granularity: 'tx', note: 'ออกหลัง confirmed' },
      { key: 'tx_total', label: 'ยอด TX (หลังหักส่วนลด)', source: 'transactions.total', granularity: 'tx', note: '= subtotal − discount' },
      { key: 'tx_subtotal', label: 'ยอดก่อนหักส่วนลด', source: 'transactions.subtotal', granularity: 'tx' },
      { key: 'tx_discount', label: 'ส่วนลดบิล', source: 'transactions.discount', granularity: 'tx' },
      { key: 'sku', label: 'SKU ใน Receipt', source: 'transaction_items.sku_name, qty, subtotal', granularity: 'item', note: 'ซอย row ละ item ได้' },
      { key: 'bundle_code', label: 'Bundle Code', source: 'transactions.contract_no → contracts → contract_items.bundle_id → bundles.code/name', granularity: 'item', note: 'transaction_items แบนราบ — bundle อยู่ที่ contract; ถ้าขายเป็น bundle หลาย SKU จะอยู่ใต้ bundle_id เดียวกัน' },
      { key: 'payment', label: 'ช่องทางชำระ', source: 'transaction_payments.channel_type, amount', granularity: 'tx', note: 'cash/credit/transfer/wallet + is_complimentary' },
      { key: 'seller', label: 'เซลล์ + สัดส่วน %', source: 'transaction_item_staff (role=sales) staff_name, share_pct', granularity: 'item', note: 'staff_id เป็น NULL → match ด้วย staff_name (username)' },
      { key: 'agency', label: 'Agency + สัดส่วน %', source: 'transaction_item_staff.agency_id, share_pct', granularity: 'item', future: true, note: 'ยังไม่มี data' },
      { key: 'consult', label: 'Doctor Consult + สัดส่วน %', source: 'transaction_consult.staff_name, share_pct, consult_fee', granularity: 'tx', future: true, note: 'per-transaction; ยังไม่มี data' },
      { key: 'branch_split', label: 'Branch split + %', source: 'transaction_branches.branch_name, share_pct', granularity: 'tx' },
      { key: 'created_by', label: 'ผู้คีย์', source: 'transactions.created_by_username', granularity: 'tx' },
      { key: 'status', label: 'Status', source: 'transactions.status', granularity: 'tx', note: 'filter confirmed' },
    ],
    reports: [
      { name: 'รายการขาย (ของฉัน)', category: 'General', desc: 'บิลที่ตัวเองเป็นเซลล์ + มูลค่า cash-weighted' },
      { name: 'ยอดขายรายวัน (สาขาฉัน)', category: 'General', desc: 'สรุปยอด cash รายวัน เฉพาะสาขาตัวเอง' },
      { name: 'ยอดขายรายเซลล์', category: 'Backoffice', desc: 'มูลค่า cash แยกทุก seller' },
      { name: 'ยอดขายรายสาขา', category: 'Backoffice', desc: 'รวมทุกสาขา group by branch' },
      { name: 'ยอดขายราย SKU', category: 'Backoffice', desc: 'group by sku_name, qty + มูลค่า' },
    ],
  },
  {
    id: 'opd',
    label: 'OPD — บันทึกการมา visit',
    desc: 'หน้า OPD: เปิด/ปิด visit, ผูก transaction',
    tables: ['opd_visits', 'opd_visit_transactions'],
    statuses: ['open', 'completed', 'cancelled'],
    fields: [
      { key: 'opd_id', label: 'OPD ID', source: 'opd_visits.opd_id', granularity: 'tx' },
      { key: 'created_at', label: 'วันที่ visit', source: 'opd_visits.created_at', granularity: 'tx' },
      { key: 'member', label: 'สมาชิก', source: 'opd_visits.member_id → members, member_code', granularity: 'tx' },
      { key: 'branch', label: 'สาขา', source: 'opd_visits.branch_id → branches', granularity: 'tx' },
      { key: 'purpose', label: 'วัตถุประสงค์', source: 'opd_visits.visit_purpose', granularity: 'tx' },
      { key: 'complaint', label: 'อาการ (chief complaint)', source: 'opd_visits.chief_complaint', granularity: 'tx' },
      { key: 'status', label: 'Status', source: 'opd_visits.status', granularity: 'tx', note: 'open/completed/cancelled' },
      { key: 'created_by', label: 'ผู้เปิด visit', source: 'opd_visits.created_by_username', granularity: 'tx' },
      { key: 'completed_by', label: 'ผู้ปิด visit', source: 'opd_visits.completed_by_username', granularity: 'tx' },
      { key: 'linked_tx', label: 'Transaction ที่ผูก', source: 'opd_visit_transactions.transaction_id', granularity: 'item', note: '1 visit ผูกได้หลาย tx' },
    ],
    reports: [
      { name: 'OPD visit ของฉัน', category: 'General', desc: 'visit ที่ตัวเองเปิด' },
      { name: 'OPD visit รายวัน (สาขาฉัน)', category: 'General', desc: 'นับ visit แยกวัน เฉพาะสาขาตัวเอง' },
      { name: 'OPD visit ทุกสาขา', category: 'Backoffice', desc: 'นับ visit group by branch/status' },
      { name: 'OPD → ยอดขายที่เกิด', category: 'Backoffice', desc: 'join opd_visit_transactions → ยอดขายต่อ visit' },
    ],
  },
  {
    id: 'job-orders',
    label: 'Job Orders — ตัดบริการ/ค่ามือ',
    desc: 'หน้า JO: ตัด service balance, assign therapist/doctor, ค่ามือ',
    tables: ['job_orders', 'job_order_items', 'job_order_item_tasks'],
    statuses: ['confirmed', 'draft', 'cancelled'],
    fields: [
      { key: 'job_order_no', label: 'Job Order No', source: 'job_orders.job_order_no', granularity: 'tx' },
      { key: 'created_at', label: 'วันที่สร้าง', source: 'job_orders.created_at', granularity: 'tx' },
      { key: 'confirmed_at', label: 'วันที่ confirm', source: 'job_orders.confirmed_at', granularity: 'tx' },
      { key: 'receipt_id', label: 'Receipt ID (จากการขาย)', source: 'job_orders.transaction_id → transactions.receipt_no / contract_no', granularity: 'tx', cross: true, note: 'อ้างบิลขายต้นทางของ service ที่ถูกตัด' },
      { key: 'member', label: 'สมาชิก', source: 'job_orders.member_id → members', granularity: 'tx' },
      { key: 'branch', label: 'สาขา', source: 'job_orders.branch_id → branches', granularity: 'tx' },
      { key: 'doctor', label: 'แพทย์', source: 'job_orders.doctor_id → clinic_staff', granularity: 'tx' },
      { key: 'status', label: 'Status', source: 'job_orders.status', granularity: 'tx', note: 'filter confirmed' },
      { key: 'item', label: 'รายการบริการที่ตัด', source: 'job_order_items.service_balance_id, qty_used', granularity: 'item' },
      { key: 'task_staff', label: 'ผู้ทำ task (therapist/doctor)', source: 'job_order_item_tasks.staff_id, staff_role', granularity: 'item', note: 'role: therapist / doctor' },
      { key: 'task_amount', label: 'ค่ามือ/DF', source: 'job_order_item_tasks.task_amount, task_unit, commission_mode', granularity: 'item' },
    ],
    reports: [
      { name: 'ค่ามือของฉัน (therapist)', category: 'General', desc: 'task ที่ตัวเองทำ + ค่ามือรวม' },
      { name: 'ค่ามือ Staff ทุกคน', category: 'Backoffice', desc: 'group by staff, sum task_amount' },
      { name: 'DF แพทย์', category: 'Backoffice', desc: 'group by doctor, sum DF' },
      { name: 'Job Order รายวัน', category: 'Backoffice', desc: 'นับ JO confirmed แยกวัน/สาขา' },
    ],
  },
  {
    id: 'members',
    label: 'Members — ข้อมูลสมาชิก',
    desc: 'หน้าสร้าง/แก้สมาชิก + wallet',
    tables: ['members', 'deposit_wallets'],
    statuses: [],
    fields: [
      { key: 'member_code', label: 'รหัสสมาชิก', source: 'members.member_code', granularity: 'tx' },
      { key: 'name', label: 'ชื่อ-นามสกุล', source: 'members.first_name, last_name, nickname', granularity: 'tx' },
      { key: 'created_at', label: 'วันที่สมัคร', source: 'members.created_at', granularity: 'tx' },
      { key: 'branch', label: 'สาขาที่สมัคร', source: 'members.branch_id → branches', granularity: 'tx' },
      { key: 'created_by', label: 'ผู้สร้าง', source: 'members.created_by_username', granularity: 'tx' },
      { key: 'source_channel', label: 'ช่องทางที่รู้จัก', source: 'members.source_channel', granularity: 'tx' },
      { key: 'contact', label: 'ติดต่อ', source: 'members.phone, email, line_id', granularity: 'tx' },
      { key: 'wallet', label: 'ยอด Wallet', source: 'deposit_wallets.balance', granularity: 'tx', note: 'join member_id' },
    ],
    reports: [
      { name: 'สมาชิกที่ฉันสมัคร', category: 'General', desc: 'member ที่ตัวเองเป็นผู้สร้าง' },
      { name: 'สมาชิกใหม่รายวัน (สาขาฉัน)', category: 'General', desc: 'นับสมาชิกใหม่แยกวัน' },
      { name: 'สมาชิกใหม่ทุกสาขา', category: 'Backoffice', desc: 'group by branch/source_channel' },
      { name: 'ยอด Wallet คงเหลือ', category: 'Backoffice', desc: 'รวม balance ทุก member' },
    ],
  },
]
