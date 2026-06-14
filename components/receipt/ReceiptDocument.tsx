'use client'

import { bahtText, bahtTextEN } from '@/lib/baht-text'
import { Printer } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface ReceiptItem {
  code: string
  description: string
  qty: number
  unitPrice: number
  amount: number
}

export interface ReceiptData {
  logoUrl: string
  companyName: string
  companyAddress: string
  companyPhone: string
  companyTaxId: string
  branchLabel: string
  memberCode: string
  memberName: string
  docNo: string
  address: string
  phone: string
  taxId: string
  dateText: string
  items: ReceiptItem[]
  total: number
  discount: number
  deposit: number
  net: number
  receiveChannels: string
  salesperson: string
  cashier: string
}

function fmt(n: number) {
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// DD/MM/YY (พ.ศ.) in Asia/Bangkok
function fmtDateBE(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const parts = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: 'numeric' }).split('/')
  const beYear = (parseInt(parts[2], 10) + 543) % 100
  return `${parts[0]}/${parts[1]}/${String(beYear).padStart(2, '0')}`
}

// Join address parts with single spaces; trim each part first (data may carry stray spaces)
function buildAddress(m: Record<string, string | null>): string {
  const no = (m.address_no ?? '').trim()
  const moo = (m.address_moo ?? '').trim()
  const lane = (m.address_lane ?? '').trim()
  const road = (m.address_road ?? '').trim()
  const tambon = (m.address_tambon ?? '').trim()
  const amphoe = (m.address_amphoe ?? '').trim()
  const province = (m.address_province ?? '').trim()
  const zip = (m.address_zip ?? '').trim()
  return [
    no && `บ้านเลขที่ ${no}`,
    moo && `หมู่ ${moo}`,
    lane && `ซอย ${lane}`,
    road && `ถนน ${road}`,
    tambon && `แขวง/ตำบล ${tambon}`,
    amphoe && `เขต/อำเภอ ${amphoe}`,
    province,
    zip,
  ].filter(Boolean).join(' ')
}

interface LoadResult {
  data: ReceiptData | null
  error: string
}

/**
 * Loads a receipt/invoice document for a transaction.
 * - receipt mode (isInvoice=false): requires status='confirmed', uses receipt_no.
 * - invoice mode (isInvoice=true): allows pending_approval too, uses contract_no.
 */
export async function loadReceiptData(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: SupabaseClient<any>,
  id: string,
  isInvoice: boolean,
): Promise<LoadResult> {
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return { data: null, error: 'กรุณา login' }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: tx, error: txErr } = await (sb as any)
    .from('transactions')
    .select(`
      id, receipt_no, contract_no, created_at, discount, created_by, approved_by, status,
      members(member_code, first_name, last_name, phone, phone_alt, id_number,
        address_no, address_moo, address_lane, address_road, address_tambon, address_amphoe, address_province, address_zip),
      transaction_items(qty, unit_price, subtotal, sku_name, sku_id),
      transaction_payments(amount, channel_type, channel_name, is_complimentary)
    `)
    .eq('id', id)
    .single()

  if (txErr || !tx) return { data: null, error: 'ไม่พบรายการ' }
  // Invoice allows pending_approval; receipt requires confirmed
  if (!isInvoice && tx.status !== 'confirmed') return { data: null, error: 'รายการยังไม่ได้รับการอนุมัติ' }
  if (isInvoice && !['pending_approval', 'confirmed'].includes(tx.status)) return { data: null, error: 'รายการนี้ไม่มีใบแจ้งหนี้' }
  if ((tx.contract_no ?? '').startsWith('CP')) return { data: null, error: isInvoice ? 'รายการ Complimentary ไม่มีใบแจ้งหนี้' : 'รายการ Complimentary ไม่มีใบเสร็จ' }

  const skuIds = [...new Set((tx.transaction_items ?? []).map((i: { sku_id: string | null }) => i.sku_id).filter(Boolean))]
  const userIds = [tx.created_by, tx.approved_by].filter(Boolean)

  const [settingsRes, skusRes, usersRes] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sb as any).from('receipt_settings').select('*').limit(1).maybeSingle(),
    skuIds.length > 0 ? sb.from('skus').select('id, service_id').in('id', skuIds as string[]) : Promise.resolve({ data: [] }),
    userIds.length > 0 ? sb.from('users').select('id, full_name').in('id', userIds as string[]) : Promise.resolve({ data: [] }),
  ])
  const settings = settingsRes.data
  const skuCodeMap = new Map((skusRes.data ?? []).map((s: { id: string; service_id: string | null }) => [s.id, s.service_id ?? '']))
  const userNameMap = new Map((usersRes.data ?? []).map((u: { id: string; full_name: string }) => [u.id, u.full_name]))

  const items: ReceiptItem[] = (tx.transaction_items ?? []).map((i: { qty: number; unit_price: number; subtotal: number; sku_name: string | null; sku_id: string | null }) => ({
    code: (i.sku_id ? skuCodeMap.get(i.sku_id) : '') ?? '',
    description: i.sku_name ?? '',
    qty: i.qty,
    unitPrice: i.unit_price,
    amount: i.subtotal,
  }))

  const total = items.reduce((s, i) => s + i.amount, 0)
  const discount = Math.abs(tx.discount ?? 0)
  const payments = tx.transaction_payments ?? []
  const deposit = payments
    .filter((p: { channel_type: string | null }) => p.channel_type === 'wallet')
    .reduce((s: number, p: { amount: number }) => s + (p.amount ?? 0), 0)
  const net = Math.round((total - discount - deposit) * 100) / 100
  const receiveChannels = [...new Set(
    payments
      .filter((p: { channel_type: string | null; is_complimentary: boolean | null }) => p.channel_type !== 'wallet' && !p.is_complimentary)
      .map((p: { channel_name: string | null }) => p.channel_name)
      .filter(Boolean)
  )].join(', ')

  const m = tx.members ?? {}

  return {
    error: '',
    data: {
      logoUrl: settings?.logo_url ?? '',
      companyName: settings?.company_name ?? '',
      companyAddress: settings?.company_address ?? '',
      companyPhone: settings?.phone ?? '',
      companyTaxId: settings?.tax_id ?? '',
      branchLabel: settings?.branch_label ?? '',
      memberCode: m.member_code ?? '',
      memberName: `${(m.first_name ?? '').trim()} ${(m.last_name ?? '').trim()}`.trim(),
      docNo: isInvoice ? (tx.contract_no ?? '') : (tx.receipt_no ?? ''),
      address: buildAddress(m),
      phone: ((m.phone ?? '').trim() || (m.phone_alt ?? '').trim()) || '',
      taxId: (m.id_number ?? '').trim(),
      dateText: fmtDateBE(tx.created_at),
      items,
      total,
      discount,
      deposit,
      net,
      receiveChannels,
      salesperson: userNameMap.get(tx.created_by) ?? '',
      cashier: userNameMap.get(tx.approved_by) ?? '',
    },
  }
}

interface ReceiptDocumentProps {
  data: ReceiptData
  isInvoice?: boolean
}

export function ReceiptDocument({ data, isInvoice = false }: ReceiptDocumentProps) {
  const d = data
  const title = isInvoice ? 'ใบแจ้งหนี้ (Invoice)' : 'ใบเสร็จรับเงิน (Receipt)'

  return (
    <div className="min-h-screen bg-gray-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto max-w-[210mm] mb-4 flex justify-end print:hidden px-4">
        <button onClick={() => window.print()}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 shadow">
          <Printer size={16} /> พิมพ์
        </button>
      </div>

      <div className="mx-auto bg-white max-w-[210mm] min-h-[280mm] px-12 py-10 shadow print:shadow-none print:px-10 print:py-8 text-gray-900">
        {/* Header */}
        <div className="text-center space-y-1.5">
          {d.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.logoUrl} alt="logo" className="h-20 mx-auto object-contain" />
          )}
          <p className="text-lg font-bold">{d.companyName}</p>
          <p className="text-sm">{d.companyAddress}</p>
          <p className="text-sm">
            โทร : {d.companyPhone} เลขประจำตัวผู้เสียภาษี {d.companyTaxId} {d.branchLabel}
          </p>
        </div>

        <h1 className="text-center text-lg font-bold underline underline-offset-4 mt-6 mb-5">{title}</h1>

        {/* Customer info */}
        <div className="text-[13px] space-y-1.5">
          <div className="flex justify-between">
            <p><span className="font-semibold">รหัส/ID.</span> {d.memberCode} <span className="font-semibold ml-6">ชื่อสกุล/Name.</span> {d.memberName}</p>
            <p><span className="font-semibold">เลขที่/No.</span> <span className="font-mono">{d.docNo}</span></p>
          </div>
          <p><span className="font-semibold">ที่อยู่/Address</span> {d.address}</p>
          <p><span className="font-semibold">เบอร์ติดต่อ/Phone Number</span> {d.phone}</p>
          <div className="flex justify-between">
            <p><span className="font-semibold">เลขประจำตัวผู้เสียภาษี/Tax ID</span> {d.taxId}</p>
            <p><span className="font-semibold">วันที่ (DATE)</span> {d.dateText}</p>
          </div>
        </div>

        {/* Items table */}
        <table className="w-full mt-4 text-xs border-2 border-gray-900 border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-900 px-2 py-1.5 w-28">รหัส<br />Code</th>
              <th className="border border-gray-900 px-2 py-1.5">รายการ<br />Description</th>
              <th className="border border-gray-900 px-2 py-1.5 w-16">จำนวน<br />Unit</th>
              <th className="border border-gray-900 px-2 py-1.5 w-24">หน่วยละ<br />Price</th>
              <th className="border border-gray-900 px-2 py-1.5 w-28">จำนวนเงิน<br />Amount</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((it, i) => (
              <tr key={i}>
                <td className="border-x border-gray-900 px-2 py-1 font-mono text-xs">{it.code}</td>
                <td className="border-x border-gray-900 px-2 py-1">{it.description}</td>
                <td className="border-x border-gray-900 px-2 py-1 text-center">{it.qty}</td>
                <td className="border-x border-gray-900 px-2 py-1 text-right">{fmt(it.unitPrice)}</td>
                <td className="border-x border-gray-900 px-2 py-1 text-right">{fmt(it.amount)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} rowSpan={4} className="border border-gray-900 px-3 py-2 align-top text-xs leading-5">
                หมายเหตุ : รายการที่สั่งซื้อและชำระเงินเรียบร้อยแล้วไม่สามารถยกเลิกหรือเปลี่ยนแปลงได้ทุกกรณี
                ยกเว้นแต่ในกรณีที่ระบุไว้ในนโยบายการคืนเงินและคืนสินค้าของบริษัท<br />
                Service or Product ordered and paid is restricted from any cancellation or change,
                except in case specified in the Refund and Return Policy of the Company
              </td>
              <td className="border border-gray-900 px-2 py-1 text-right font-semibold">รวมเป็นเงิน/Total</td>
              <td className="border border-gray-900 px-2 py-1 text-right">{fmt(d.total)}</td>
            </tr>
            <tr>
              <td className="border border-gray-900 px-2 py-1 text-right font-semibold">ส่วนลด(Discount)</td>
              <td className="border border-gray-900 px-2 py-1 text-right">{fmt(d.discount)}</td>
            </tr>
            <tr>
              <td className="border border-gray-900 px-2 py-1 text-right font-semibold">เงินมัดจำ(Deposit)</td>
              <td className="border border-gray-900 px-2 py-1 text-right">{fmt(d.deposit)}</td>
            </tr>
            <tr>
              <td className="border border-gray-900 px-2 py-1 text-right font-semibold">จำนวนเงินรวมทั้งสิ้น/Net</td>
              <td className="border border-gray-900 px-2 py-1 text-right font-bold">{fmt(d.net)}</td>
            </tr>
            <tr>
              <td colSpan={5} className="border border-gray-900 px-2 py-1">
                <span className="font-semibold">รับชำระเป็น/Receive :</span> {d.receiveChannels}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="border border-gray-900 px-2 py-1 text-left">
                {bahtText(d.net)} / {bahtTextEN(d.net)}
              </td>
              <td className="border border-gray-900 px-2 py-1 text-right font-semibold">รวม/Total</td>
              <td className="border border-gray-900 px-2 py-1 text-right font-bold">{fmt(d.net)}</td>
            </tr>
          </tbody>
        </table>

        {/* Signatures */}
        <div className="flex justify-between items-end mt-16 text-[11px]">
          <div className="space-y-1.5">
            <p>ชื่อพนักงานขาย/Salesperson Name <span className="ml-2">{d.salesperson}</span></p>
            <p>ชื่อพนักงานแคชเชียร์/Cashier Name <span className="ml-2">{d.cashier}</span></p>
          </div>
          <div className="text-center">
            <div className="border-t-2 border-gray-900 w-48 mb-1.5" />
            <p>เจ้าหน้าที่การเงิน/Cashier</p>
          </div>
        </div>
      </div>
    </div>
  )
}
