import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { requireCustomerOp, createAdminClient } from '@/lib/customer-op-auth'
import { BACKEND_FEATURES } from '@/lib/permissions'

function mapConvertError(message: string): { status: number; error: string } {
  if (message.includes('CONVERT_NOT_FOUND')) return { status: 404, error: 'ไม่พบรายการ' }
  if (message.includes('CONVERT_NOT_CONFIRMED')) return { status: 409, error: 'รายการนี้ไม่อยู่ในสถานะที่ Convert ได้ (ถูกดำเนินการไปแล้ว)' }
  if (message.includes('CONVERT_NO_MEMBER')) return { status: 400, error: 'รายการนี้ไม่มีสมาชิก — Convert ไม่ได้' }
  if (message.includes('CONVERT_NO_BALANCE')) return { status: 400, error: 'ไม่มีมูลค่าบริการคงเหลือให้ Convert (ใช้หมด/ถูกจอง/แปลงไปแล้ว)' }
  return { status: 500, error: `Convert ไม่สำเร็จ: ${message}` }
}

export async function POST(request: NextRequest) {
  const auth = await requireCustomerOp(BACKEND_FEATURES.CUSTOMER_CONVERT)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id, remark } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })
  if (!remark || !String(remark).trim()) return NextResponse.json({ error: 'กรุณาระบุเหตุผลการ Convert' }, { status: 400 })

  const supabase = await createServerClient()
  const { data: tx, error: txErr } = await supabase
    .from('transactions')
    .select('id, status, branch_id')
    .eq('id', transaction_id)
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'ไม่พบรายการ' }, { status: 404 })

  // Convert is cross-branch by design: remaining course value belongs to the member,
  // not a branch, so any authorized user may convert it regardless of branch.

  const admin = createAdminClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin as any).rpc('rpc_convert_transaction', {
    p_transaction_id: transaction_id,
    p_converted_by: auth.user.id,
    p_converted_by_username: auth.username,
    p_remark: String(remark).trim(),
  })

  if (error) {
    const mapped = mapConvertError(error.message ?? '')
    console.error(`[customer/convert] tx=${transaction_id}:`, error.message)
    return NextResponse.json({ error: mapped.error }, { status: mapped.status })
  }

  return NextResponse.json({ success: true, ...data })
}
