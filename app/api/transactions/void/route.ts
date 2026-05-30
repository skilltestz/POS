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

  const { transaction_id, void_reason } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })
  if (!void_reason?.trim()) return NextResponse.json({ error: 'void_reason required' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: tx, error: txErr } = await (supabase as any)
    .from('transactions')
    .select('id, member_id, status, approved_at, receipt_no, transaction_items(sku_kind)')
    .eq('id', transaction_id)
    .eq('status', 'confirmed')
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'Transaction not found or not confirmed' }, { status: 404 })

  // Guard: 24-hour window from approved_at
  const hoursSince = (Date.now() - new Date(tx.approved_at).getTime()) / (1000 * 60 * 60)
  if (hoursSince > 24) {
    return NextResponse.json({
      error: `เกิน 24 ชั่วโมงจากวันที่อนุมัติ (${Math.floor(hoursSince)} ชม.) ไม่สามารถ Void ได้`,
    }, { status: 400 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: balanceRows } = await (admin as any)
    .from('service_balance')
    .select('id, qty_used, qty_locked, converted_to_wallet')
    .eq('transaction_id', transaction_id)

  type BalRow = { id: string; qty_used: number; qty_locked: number; converted_to_wallet: boolean }
  const rows: BalRow[] = balanceRows ?? []

  const usedRows = rows.filter(r => r.qty_used > 0)
  if (usedRows.length > 0) {
    return NextResponse.json({
      error: `มีการใช้บริการไปแล้ว ${usedRows.length} รายการ กรุณาใช้ Convert to Wallet แทน`,
    }, { status: 400 })
  }

  const convertedRows = rows.filter(r => r.converted_to_wallet)
  if (convertedRows.length > 0) {
    return NextResponse.json({
      error: `มีรายการถูก Convert to Wallet ไปแล้ว ${convertedRows.length} รายการ ไม่สามารถ Void ได้`,
    }, { status: 400 })
  }

  // A: Mark service_balance as voided (not deleted — history preserved)
  if (rows.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as any)
      .from('service_balance')
      .update({ is_voided: true, voided_at: new Date().toISOString() })
      .in('id', rows.map(r => r.id))
  }

  // B: Refund wallet payment
  const { data: payments } = await supabase
    .from('transaction_payments')
    .select('channel_type, amount')
    .eq('transaction_id', transaction_id)

  const totalWalletPay = (payments ?? [])
    .filter(p => p.channel_type === 'wallet')
    .reduce((s, p) => s + (p.amount ?? 0), 0)

  if (totalWalletPay > 0 && tx.member_id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: wallet } = await (admin as any)
      .from('deposit_wallets')
      .select('id, balance')
      .eq('member_id', tx.member_id)
      .single()
    if (wallet) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (admin as any)
        .from('deposit_wallets')
        .update({ balance: (wallet.balance ?? 0) + totalWalletPay, updated_at: new Date().toISOString() })
        .eq('id', wallet.id)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (admin as any).from('deposit_transactions').insert({
        wallet_id: wallet.id,
        member_id: tx.member_id,
        transaction_id,
        type: 'refund',
        amount: totalWalletPay,
        remaining_amount: totalWalletPay,
      })
    }
  }

  // C: Reverse deposit top-up if tx had deposit SKU
  type TxItem = { sku_kind: string }
  const hasDeposit = (tx.transaction_items as TxItem[]).some((i: TxItem) => i.sku_kind === 'deposit')
  if (hasDeposit && tx.member_id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: topupRows } = await (admin as any)
      .from('deposit_transactions')
      .select('id, wallet_id, amount')
      .eq('transaction_id', transaction_id)
      .eq('type', 'topup')

    if (topupRows && topupRows.length > 0) {
      const totalTopup = topupRows.reduce((s: number, r: { amount: number }) => s + r.amount, 0)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: wallet } = await (admin as any)
        .from('deposit_wallets')
        .select('id, balance')
        .eq('member_id', tx.member_id)
        .single()
      if (wallet) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (admin as any)
          .from('deposit_wallets')
          .update({ balance: Math.max(0, (wallet.balance ?? 0) - totalTopup), updated_at: new Date().toISOString() })
          .eq('id', wallet.id)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (admin as any).from('deposit_transactions').insert({
          wallet_id: wallet.id,
          member_id: tx.member_id,
          transaction_id,
          type: 'reversal',
          amount: totalTopup,
          remaining_amount: null,
        })
      }
    }
  }

  // D: Mark transaction as voided
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateErr } = await (supabase as any)
    .from('transactions')
    .update({
      status: 'voided',
      voided_by: caller.id,
      voided_at: new Date().toISOString(),
      void_reason: void_reason.trim(),
    })
    .eq('id', transaction_id)

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 })

  return NextResponse.json({ success: true, receipt_no: tx.receipt_no })
}
