import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { requireCustomerOp, createAdminClient } from '@/lib/customer-op-auth'
import { BACKEND_FEATURES } from '@/lib/permissions'

function mapVoidError(message: string): { status: number; error: string } {
  if (message.includes('VOID_NOT_FOUND')) return { status: 404, error: 'ไม่พบรายการ' }
  if (message.includes('VOID_NOT_CONFIRMED')) return { status: 409, error: 'รายการนี้ไม่อยู่ในสถานะที่ Void ได้ (ถูกดำเนินการไปแล้ว)' }
  if (message.includes('VOID_SERVICE_USED')) return { status: 400, error: 'มีบริการที่ถูกใช้แล้วหรือกำลังถูกจอง (JO) — Void ทั้งรายการไม่ได้' }
  if (message.includes('VOID_DEPOSIT_CONSUMED')) return { status: 400, error: 'เงินมัดจำที่รายการนี้เติมเข้า Wallet ถูกใช้ไปบางส่วนแล้ว — Void ไม่ได้' }
  return { status: 500, error: `Void ไม่สำเร็จ: ${message}` }
}

export async function POST(request: NextRequest) {
  const auth = await requireCustomerOp(BACKEND_FEATURES.CUSTOMER_VOID)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id, reason } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })
  if (!reason || !String(reason).trim()) return NextResponse.json({ error: 'กรุณาระบุเหตุผลการ Void' }, { status: 400 })

  const supabase = await createServerClient()
  const { data: tx, error: txErr } = await supabase
    .from('transactions')
    .select('id, status, branch_id')
    .eq('id', transaction_id)
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'ไม่พบรายการ' }, { status: 404 })

  // Branch isolation: non-super-admin can only void transactions from their own branch
  if (!auth.isSuperAdmin) {
    if (!auth.defaultBranchId) return NextResponse.json({ error: 'ผู้ใช้ไม่ได้กำหนดสาขา' }, { status: 403 })
    if (tx.branch_id !== auth.defaultBranchId) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ Void รายการของสาขานี้' }, { status: 403 })
    }
  }

  const admin = createAdminClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin as any).rpc('rpc_void_transaction', {
    p_transaction_id: transaction_id,
    p_voided_by: auth.user.id,
    p_voided_by_username: auth.username,
    p_reason: String(reason).trim(),
  })

  if (error) {
    const mapped = mapVoidError(error.message ?? '')
    console.error(`[customer/void] tx=${transaction_id}:`, error.message)
    return NextResponse.json({ error: mapped.error }, { status: mapped.status })
  }

  return NextResponse.json({ success: true, ...data })
}
