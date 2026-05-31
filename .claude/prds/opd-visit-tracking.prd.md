# OPD Visit Tracking & Closure

## Problem
หน้า OPD เปิด visit ได้ แต่ปิด/บันทึกเหตุผลการมาไม่ครบ — ไม่รู้ว่าลูกค้าแต่ละครั้งมาทำอะไร (ซื้อ/ใช้บริการ/ปรึกษา/follow up), ไม่มีช่องจดบันทึก, และไม่มีสถานะ "ปิดงานสำเร็จ" ทำให้ดึง report ว่าวันนั้นเกิดอะไรที่สาขาไม่ได้ visit ค้างสะสมเรื่อยๆ เพราะไม่มีทางปิด

## Evidence
- OPD `chief_complaint`, `completed_at` มีใน DB แต่ไม่มี UI กรอก → ทุก row เป็น null (สังเกตจาก codebase)
- visit_purpose เก็บได้แค่ค่าเดียว (receipt/consult/followup) แต่ลูกค้ามาหลายเหตุผลในครั้งเดียวได้
- ปุ่ม "อ้างอิง Job Order" เป็น Coming Soon — ยังใช้ไม่ได้
- Assumption (เหตุผลทางธุรกิจจาก user) — needs validation via การใช้งานจริงที่สาขา

## Users
- **Primary**: เจ้าหน้าที่หน้าร้าน/พยาบาลที่สาขา — เปิด OPD ตอนลูกค้าเดินเข้า, ปิดหลังลูกค้าออก เพื่อบันทึกว่าเกิดอะไรขึ้น
- **Not for**: การกรอกข้อมูลย้อนหลังเกิน 7 วัน, การลงบันทึกเวชระเบียนเชิงลึก (clinical record)

## Hypothesis
We believe **การให้เลือกเหตุผลการมาแบบหลายอย่าง + ช่อง Note + ปุ่ม Complete/Void** will **ทำให้ทุก OPD visit ถูกปิดพร้อมข้อมูลว่าลูกค้ามาทำอะไร** for **เจ้าหน้าที่สาขา**.
We'll know we're right when **OPD visit ที่ status ค้าง (active) เกิน 1 วันลดลงเหลือใกล้ 0 และทุก completed visit มี ≥1 purpose**.

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Completed visit ที่มี ≥1 purpose | 100% | query opd_visit_purposes |
| Active visit ค้างข้ามวัน | ~0 | count status=active, created_at < today |
| Visit ปิดด้วย Complete หรือ Void | 100% | status != active หลังจบวัน |

## Scope
**MVP** — เปิด OPD → กรอก Note (ไม่บังคับ) → เลือกเหตุผลได้หลายอย่าง (ซื้อ/ทำ/ปรึกษา/Follow up) → Complete (ต้องมี ≥1 เหตุผล) หรือ Void. ซื้อ/ทำ อ้างอิง Receipt/Job Order เฉพาะ 7 วันย้อนหลัง

**Out of scope**
- กรอกย้อนหลังเกิน 7 วัน — กัน backdate ผิดวัน
- แก้ไข visit ที่ Complete แล้ว — read-only หลังปิด
- Clinical/เวชระเบียนเชิงลึก — คนละระบบ
- รายการ "ซื้อ/ทำ" สร้างใหม่ในหน้า OPD — OPD แค่อ้างอิงของที่มีอยู่ (Receipt/Job Order ที่ทำผ่าน POS/Job Order มาแล้ว)

## Delivery Milestones
<!-- Status: pending | in-progress | complete -->

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Note + Complete/Void | เจ้าหน้าที่ปิด OPD ได้ พร้อมจด Note และต้องเลือกเหตุผลก่อน Complete | pending | — |
| 2 | Multi-purpose (เก็บแยก row) | 1 OPD เลือกได้หลายเหตุผล ผูกด้วยเลข OPD เก็บคนละ row | pending | — |
| 3 | อ้างอิง Receipt (7 วัน) | เลือก "ซื้อ" → link receipt ที่เกิดใน 7 วันย้อนหลัง | pending | — |
| 4 | อ้างอิง Job Order (7 วัน) | เลือก "ทำ" → link job order + บริการ + จำนวน ใน 7 วันย้อนหลัง | pending | — |
| 5 | OPD Report | ดึง report วันนั้นๆ ว่าใครมาทำอะไร ซื้อ/ใช้บริการเท่าไร | pending | — |

## Open Questions
- [ ] visit ที่ Void แล้ว นับใน report หรือซ่อน?
- [ ] "ทำ (Job Order)" — แสดง job order ที่ status อะไรบ้าง (confirmed เท่านั้น หรือ in-progress ด้วย)?
- [ ] ถ้าเลือก "ปรึกษา" + "ซื้อ" พร้อมกัน Note ผูกกับ visit (ไม่ใช่ per-purpose) ใช่ไหม?
- [ ] นับ 7 วันจาก created_at ของ Receipt/Job Order เทียบกับวันเปิด OPD ใช่ไหม?

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| visit_purpose เดิม (single) vs purposes ใหม่ (multi) ไม่ sync | Medium | Medium | เขียน visit_purpose = purpose แรก; report อ่านจาก opd_visit_purposes |
| RLS table ใหม่ตั้งผิด | Low | High | mirror opd_visit_transactions_all (ALL/public/true/true) |
| ลูกค้ามาข้ามวัน (delay) แต่ filter 7 วันตัด receipt ที่ยังเกี่ยว | Low | Medium | 7 วัน lookback ครอบคลุม delay ปกติ; ตั้งเป็น constant ปรับได้ |
| job order ของ member เยอะ | Low | Low | filter 7 วัน + status |

---
*Status: DRAFT — requirements only. Implementation planning pending via /plan.*
