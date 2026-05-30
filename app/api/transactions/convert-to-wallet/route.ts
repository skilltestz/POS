import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function requireApprover() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id)
  const rows = data ?? []
  if (rows.length === 0) return user
  const ok = rows.some(r =>
    (r.feature === 'backend_approvals_cc' || r.feature === 'backend_approvals_cp') && r.granted === true
  )
  return ok ? user : null
}

export async function POST(request: NextRequest) {
  const caller = await requireApprover()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id, service_balance_ids, convert_reason } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })
  if (!Array.isArray(service_balance_ids) || service_balance_ids.length === 0)
    return NextResponse.json({ error: 'service_balance_ids required' }, { status: 400 })
  if (!convert_reason?.trim()) return NextResponse.json({ error: 'convert_reason required' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: tx } = await (supabase as any)
    .from('transactions')
    .select('id, member_id, status, receipt_no')
    .eq('id', transaction_id)
    .eq('status', 'confirmed')
    .single()

  if (!tx) return NextResponse.json({ error: 'Transaction not found or not confirmed' }, { status: 404 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: sbRows } = await (admin as any)
    .from('service_balance')
    .select('id, face_value, qty_total, qty_used, qty_locked, converted_to_wallet, is_voided')
    .eq('transaction_id', transaction_id)
    .in('id', service_balance_ids)

  type SbRow = {
    id: string; face_value: number; qty_total: number
    qty_used: number; qty_locked: number
    converted_to_wallet: boolean; is_voided: boolean
  }
  const rows: SbRow[] = sbRows ?? []

  if (rows.length !== service_balance_ids.length)
    return NextResponse.json({ error: 'บางรายการไม่ถูกต้องหรือไม่พบ' }, { status: 400 })

  const blocked = rows.filter(r => r.qty_used > 0 || r.qty_locked > 0 || r.converted_to_wallet || r.is_voided)
  if (blocked.length > 0)
    return NextResponse.json({
      error: `${blocked.length} รายการไม่สามารถ Convert ได้ (มีการใช้งาน, ล็อค, หรือ Convert/Void แล้ว)`,
    }, { status: 400 })

  const total = rows.reduce((s, r) => s + r.face_value * (r.qty_total - r.qty_used), 0)
  const totalRounded = Math.round(total * 100) / 100
  if (totalRounded <= 0) return NextResponse.json({ error: 'ยอดรวมเป็น 0 ไม่สามารถ Convert ได้' }, { status: 400 })

  // Credit deposit_wallets
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: wallet } = await (admin as any)
    .from('deposit_wallets')
    .select('id, balance')
    .eq('member_id', tx.member_id)
    .single()

  const now = new Date().toISOString()

  if (wallet) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as any)
      .from('deposit_wallets')
      .update({ balance: (wallet.balance ?? 0) + totalRounded, updated_at: now })
      .eq('id', wallet.id)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as any).from('deposit_transactions').insert({
      wallet_id: wallet.id,
      member_id: tx.member_id,
      transaction_id,
      type: 'topup',
      amount: totalRounded,
      remaining_amount: totalRounded,
    })
  } else {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: newWallet } = await (admin as any)
      .from('deposit_wallets')
      .insert({ member_id: tx.member_id, balance: totalRounded })
      .select('id')
      .single()
    if (newWallet) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (admin as any).from('deposit_transactions').insert({
        wallet_id: newWallet.id,
        member_id: tx.member_id,
        transaction_id,
        type: 'topup',
        amount: totalRounded,
        remaining_amount: totalRounded,
      })
    }
  }

  // Mark service_balance as converted
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('service_balance')
    .update({ converted_to_wallet: true, converted_at: now, convert_reason: convert_reason.trim() })
    .in('id', service_balance_ids)

  return NextResponse.json({ success: true, amount_credited: totalRounded, receipt_no: tx.receipt_no })
}
