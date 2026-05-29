# Session Brief — Clinic CRM
> อ่านไฟล์นี้ก่อนทำงานทุกครั้ง เพื่อ orient โดยไม่ต้องอ่าน source ซ้ำ

---

## หน้าที่ทำแล้ว + Flow ของแต่ละหน้า

---

### 1. POS (หน้าขาย)
**Path:** `/frontend/pos`

#### กดปุ่มไหน → ทำอะไร
| ปุ่ม | ทำอะไร | ดึงข้อมูลจาก |
|------|--------|-------------|
| เลือก Member | popup ค้นหา member | members (ชื่อ, รหัส, เบอร์) |
| เลือก Branch | popup เลือกสาขา | branches (ชื่อสาขา, รหัส) |
| เลือก Sale/Agency | popup บันทึกผู้ขาย/ตัวแทน | users + permission + agencies |
| เลือก Doctor Consult | popup บันทึก consult | clinic_staff |
| Payment | popup เลือกวิธีชำระ | payment_channels + complimentary_types |
| ยืนยันการขาย | บันทึกทุกอย่าง รออนุมัติ | เขียนลง DB 5 ชุด |

#### ข้อมูลที่บันทึกเมื่อกด "ยืนยัน"
[1] transactions         — ชื่อลูกค้า, สาขา, ยอดเงิน, contract_no, สถานะ=รออนุมัติ
[2] transaction_items    — รายการสินค้า/บริการแต่ละตัว
[3] transaction_payments — วิธีชำระเงิน (cash/credit/transfer/wallet/complimentary)
[4] transaction_item_staff — เซลล์/agency ที่ผูกกับรายการ
[5] transaction_consult  — doctor/staff ที่ consult

#### Logic prefix ของเลขที่
| สถานการณ์ | Contract No | Receipt No (หลังอนุมัติ) |
|-----------|------------|------------------------|
| จ่าย Cash/Credit/Transfer | CC | RE |
| จ่าย Wallet | CC | PI |
| ฟรี Complimentary | CP | PI |

---

### 2. Approvals (อนุมัติรายการขาย)
**Path:** `/backend/approvals`

#### กดปุ่มไหน → ทำอะไร
| ปุ่ม | ทำอะไร |
|------|--------|
| อนุมัติ | สร้าง invoice_no + receipt_no เปลี่ยนสถานะเป็น confirmed |
| ปฏิเสธ | เปลี่ยนสถานะเป็น cancelled |
| กด expand | ดูรายละเอียดสินค้า + การชำระเงิน |

Tabs: รออนุมัติ / อนุมัติแล้ว / ปฏิเสธ

---

### 3. Customers (ข้อมูลลูกค้า)
**Path:** `/frontend/customers`

- ดูรายชื่อ member ทั้งหมด
- แก้ไขข้อมูล → บันทึก log ว่าใครแก้ไขวันไหน
- ค้นหา / filter ได้

---

### 4. Users (จัดการ user backend)
**Path:** `/backend/users`

- ดูรายชื่อ user ทั้งหมด
- กำหนด permission ต่อ feature ให้แต่ละ user
- Permission "frontend_pos" = user คนนั้นจะขึ้นในรายชื่อเซลล์ใน POS

---

## ข้อมูลที่มีใน DB พร้อมทำ Report

| ข้อมูล | เก็บอยู่ที่ |
|--------|-----------|
| วันที่ขาย | transactions |
| เลขที่สัญญา (contract_no) | transactions |
| เลขที่ invoice | transactions |
| เลขที่ receipt | transactions |
| ชื่อลูกค้า | transactions + members |
| สาขา | transactions + branches |
| ยอดก่อนลด / ส่วนลด / ยอดสุทธิ | transactions |
| วิธีชำระเงิน + ยอดแต่ละวิธี | transaction_payments |
| รายการสินค้า/บริการ | transaction_items |
| จำนวน / ราคา / ยอดต่อรายการ | transaction_items |
| เซลล์ที่ขาย / agency + % ส่วนแบ่ง | transaction_item_staff |
| Doctor consult | transaction_consult |
| คีย์โดย / อนุมัติโดย | transactions |
| สถานะ | transactions |

---

## Report ที่ควรทำ (หน้า /backend/reports ยังว่างเปล่า)

### Report A: ยอดขายรายวัน/เดือน
| Column | ข้อมูลจาก |
|--------|---------|
| วันที่ | transactions |
| Contract No | transactions |
| Invoice No | transactions |
| ชื่อลูกค้า | members |
| สาขา | branches |
| ยอดก่อนลด | transactions |
| ส่วนลด | transactions |
| ยอดสุทธิ | transactions |
| วิธีชำระ | transaction_payments |
| คีย์โดย | transactions |
| อนุมัติโดย | transactions |

### Report B: รายการสินค้า/บริการที่ขาย
| Column | ข้อมูลจาก |
|--------|---------|
| วันที่ | transactions |
| Invoice No | transactions |
| ชื่อสินค้า/บริการ | transaction_items |
| ประเภท (product/service) | transaction_items |
| จำนวน | transaction_items |
| ราคา/หน่วย | transaction_items |
| ยอด | transaction_items |

### Report C: ยอดขายแยกเซลล์
| Column | ข้อมูลจาก |
|--------|---------|
| วันที่ | transactions |
| Invoice No | transactions |
| ชื่อเซลล์/agency | transaction_item_staff |
| Role | transaction_item_staff |
| สินค้าที่ขาย | transaction_items |
| ยอด item | transaction_items |
| % ส่วนแบ่ง | transaction_item_staff |

---

## Bug ที่ Fix แล้ว (session ล่าสุด)

1. channel_id แก้เป็น payment_channel_id (column ชื่อผิดใน DB)
2. Receipt Complimentary: CP แก้เป็น PI
3. Contract Complimentary: CC แก้เป็น CP
4. Credit payment: button แก้เป็น dropdown
5. Payment insert: เพิ่ม channel_name, channel_type, sub_type, complimentary_type_name

---

## งานที่ยังค้าง

| หน้า | สถานะ |
|------|-------|
| /backend/reports | ยังไม่มีอะไรเลย ต้องสร้างใหม่ทั้งหมด |
| /frontend/appointments | ไม่ทราบสถานะ |
| /frontend/job-orders | ไม่ทราบสถานะ |
| /frontend/members | ไม่ทราบสถานะ |
| /frontend/patients | ไม่ทราบสถานะ |
| /frontend/records | ไม่ทราบสถานะ |
