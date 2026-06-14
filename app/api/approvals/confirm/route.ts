import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

interface ApproverInfo {
  user: { id: string }
  defaultBranchId: string | null
  isSuperAdmin: boolean
  hasCC: boolean
  hasCP: boolean
}

async function requireApprover(): Promise<ApproverInfo | null> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const [{ data: permRows }, { data: userRow }] = await Promise.all([
    supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id),
    supabase.from('users').select('default_branch_id').eq('id', user.id).single(),
  ])

  const rows = permRows ?? []
  const defaultBranchId = userRow?.default_branch_id ?? null

  if (rows.length === 0) {
    return { user, defaultBranchId, isSuperAdmin: true, hasCC: true, hasCP: true }
  }

  const hasCC = rows.some(r => r.feature === 'backend_approvals_cc' && r.granted === true)
  const hasCP = rows.some(r => r.feature === 'backend_approvals_cp' && r.granted === true)
  if (!hasCC && !hasCP) return null
  return { user, defaultBranchId, isSuperAdmin: false, hasCC, hasCP }
}

async function generateNo(
  admin: ReturnType<typeof createAdminClient>,
  col: string,
  prefix: string,
  branchCode: string,
): Promise<string> {
  const now = new Date()
  const yyyy = now.getFullYear().toString()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const key = `${prefix}${branchCode}${yyyy}${mm}`
  // Atomic, self-seeding sequence at the DB layer — guarantees no duplicate numbers
  // even when multiple approvals are confirmed in the same instant.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin as any).rpc('next_doc_no', {
    p_key: key,
    p_table: 'transactions',
    p_col: col,
  })
  if (error) throw new Error(`next_doc_no(${col}) failed: ${error.message}`)
  return `${key}${String(data).padStart(5, '0')}`
}

export async function POST(request: NextRequest) {
  const approver = await requireApprover()
  if (!approver) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const caller = approver.user

  const { transaction_id } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // Fetch full transaction + items
  const { data: tx, error: txErr } = await supabase
    .from('transactions')
    .select(`
      id, member_id, status, discount, total, branch_id, contract_no,
      branches(code),
      transaction_items(id, sku_id, sku_kind, qty, unit_price, item_discount, net_amount, subtotal, bundle_id)
    `)
    .eq('id', transaction_id)
    .eq('status', 'pending_approval')
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'Transaction not found or not pending' }, { status: 404 })

  type TxItem = { id: string; sku_id: string; sku_kind: string; qty: number; unit_price: number; item_discount: number; net_amount: number; subtotal: number; bundle_id: string | null }
  type TxData = {
    id: string; member_id: string; status: string; discount: number; total: number; branch_id: string;
    contract_no: string | null;
    branches: { code: string } | null;
    transaction_items: TxItem[];
  }
  const txData = tx as unknown as TxData
  const branchCode = txData.branches?.code ?? 'XX'

  // Branch isolation: non-super-admin can only approve transactions from their own branch
  if (!approver.isSuperAdmin) {
    if (!approver.defaultBranchId) {
      return NextResponse.json({ error: 'ผู้ใช้ไม่ได้กำหนดสาขา' }, { status: 403 })
    }
    if (txData.branch_id !== approver.defaultBranchId) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์อนุมัติรายการของสาขานี้' }, { status: 403 })
    }
    // CC/CP scope: contract prefix must match the approver's granted scope
    const contractNo = txData.contract_no ?? ''
    if (contractNo.startsWith('CC') && !approver.hasCC) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์อนุมัติรายการ Contract CC' }, { status: 403 })
    }
    if (contractNo.startsWith('CP') && !approver.hasCP) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์อนุมัติรายการ Contract CP' }, { status: 403 })
    }
  }

  const allItems = txData.transaction_items ?? []
  // unit_value = net_amount / qty — net_amount already reflects discount allocation per item.
  // Determine receipt prefix from payments
  const { data: payments } = await supabase
    .from('transaction_payments')
    .select('is_complimentary, channel_type, sub_type, amount')
    .eq('transaction_id', transaction_id)

  // Receipt prefix: RE when paid with any real money channel (cash/transfer/credit),
  // PI when settled purely by wallet (100% deposit) or complimentary.
  const hasCashLike = (payments ?? []).some(p => !p.is_complimentary && ['cash', 'transfer', 'credit'].includes(p.channel_type))
  const receiptPrefix = hasCashLike ? 'RE' : 'PI'

  // Wave 11: wallet split into deposit / convert pools — deduct each pool separately
  const walletPayByKind = (kind: 'deposit' | 'convert') =>
    (payments ?? [])
      .filter(p => p.channel_type === 'wallet' && (p.sub_type ?? 'deposit') === kind)
      .reduce((s, p) => s + (p.amount ?? 0), 0)
  const depositWalletPay = walletPayByKind('deposit')
  const convertWalletPay = walletPayByKind('convert')
  const totalWalletPay = depositWalletPay + convertWalletPay

  // Guard: re-verify each wallet pool balance before confirming
  if (totalWalletPay > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: wallet } = await (admin as any).from('deposit_wallets').select('balance, convert_balance').eq('member_id', txData.member_id).single()
    const depositBalance: number = wallet?.balance ?? 0
    const convertBalance: number = wallet?.convert_balance ?? 0
    if (depositWalletPay > depositBalance + 0.01) {
      return NextResponse.json({ error: `วงเงินมัดจำ (Deposit) ไม่เพียงพอ (มี ฿${depositBalance} / จ่าย ฿${depositWalletPay})` }, { status: 400 })
    }
    if (convertWalletPay > convertBalance + 0.01) {
      return NextResponse.json({ error: `วงเงิน Convert ไม่เพียงพอ (มี ฿${convertBalance} / จ่าย ฿${convertWalletPay})` }, { status: 400 })
    }
  }

  const { data: approverRow } = await supabase
    .from('users').select('username').eq('id', caller.id).single()
  const approverUsername = approverRow?.username ?? ''

  // Atomic claim FIRST (before generating doc numbers): only the winner proceeds,
  // so the loser never consumes invoice/receipt sequence numbers — no gaps.
  const { data: claimed } = await supabase
    .from('transactions')
    .update({
      status: 'confirmed',
      approved_by: caller.id,
      approved_at: new Date().toISOString(),
      approved_by_username: approverUsername,
    })
    .eq('id', transaction_id)
    .eq('status', 'pending_approval')
    .select('id')

  if (!claimed || claimed.length === 0) {
    return NextResponse.json({ error: 'Transaction already confirmed' }, { status: 409 })
  }

  // Winner generates numbers and stamps them on the claimed row
  const [invoiceNo, receiptNo] = await Promise.all([
    generateNo(admin, 'invoice_no', 'IV', branchCode),
    generateNo(admin, 'receipt_no', receiptPrefix, branchCode),
  ])

  const { error: stampErr } = await supabase
    .from('transactions')
    .update({ invoice_no: invoiceNo, receipt_no: receiptNo })
    .eq('id', transaction_id)

  if (stampErr) {
    console.error(`[approvals/confirm] stamping doc numbers failed tx=${transaction_id}:`, stampErr.message)
    return NextResponse.json({
      error: `รายการถูกอนุมัติแล้ว แต่บันทึกเลขเอกสารไม่สำเร็จ: ${stampErr.message} — แจ้งผู้ดูแลระบบ`,
      partial: true,
    }, { status: 500 })
  }

  // Populate service_balance atomically via RPC (ON CONFLICT DO NOTHING = idempotent)
  const items = txData.transaction_items ?? []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: sbErr } = await (admin as any).rpc('rpc_populate_service_balance', {
    p_transaction_id: transaction_id,
    p_member_id: txData.member_id,
  })
  if (sbErr) {
    console.error(`[approvals/confirm] rpc_populate_service_balance failed tx=${transaction_id}:`, sbErr.message)
    return NextResponse.json({
      error: `รายการถูกอนุมัติแล้ว แต่บันทึก service balance ไม่สำเร็จ: ${sbErr.message} — แจ้งผู้ดูแลระบบ`,
      partial: true, invoice_no: invoiceNo, receipt_no: receiptNo,
    }, { status: 500 })
  }

  // Wallet top-up for deposit items only
  for (const item of items) {
    if (item.sku_kind === 'deposit') {
      const { data: skuRow } = await supabase
        .from('skus')
        .select('received_value')
        .eq('id', item.sku_id)
        .single()

      const rawNet = item.net_amount > 0 ? item.net_amount : item.subtotal
      const topUpAmount = (skuRow?.received_value != null && skuRow.received_value > 0)
        ? Math.round(skuRow.received_value * item.qty * 100) / 100
        : Math.round(rawNet * 100) / 100

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: topupErr } = await (admin as any).rpc('rpc_wallet_topup', {
        p_member_id: txData.member_id,
        p_transaction_id: transaction_id,
        p_amount: topUpAmount,
        p_kind: 'deposit',
      })
      if (topupErr) {
        console.error(`[approvals/confirm] rpc_wallet_topup failed tx=${transaction_id}:`, topupErr.message)
        return NextResponse.json({
          error: `รายการถูกอนุมัติแล้ว แต่เติมเงินมัดจำไม่สำเร็จ: ${topupErr.message} — แจ้งผู้ดูแลระบบ`,
          partial: true, invoice_no: invoiceNo, receipt_no: receiptNo,
        }, { status: 500 })
      }
    }
  }

  // FIFO wallet deduction via RPC: FOR UPDATE lock + idempotency guard, per pool (Wave 11)
  if (totalWalletPay > 0 && txData.member_id) {
    const deductPools: Array<{ kind: 'deposit' | 'convert'; amount: number; label: string }> = [
      { kind: 'deposit', amount: depositWalletPay, label: 'เงินมัดจำ (Deposit)' },
      { kind: 'convert', amount: convertWalletPay, label: 'วงเงิน Convert' },
    ]
    for (const pool of deductPools) {
      if (pool.amount <= 0) continue
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: deductErr } = await (admin as any).rpc('rpc_wallet_deduct', {
        p_member_id: txData.member_id,
        p_transaction_id: transaction_id,
        p_amount: pool.amount,
        p_kind: pool.kind,
      })
      if (deductErr) {
        console.error(`[approvals/confirm] rpc_wallet_deduct (${pool.kind}) failed tx=${transaction_id}:`, deductErr.message)
        return NextResponse.json({
          error: `รายการถูกอนุมัติแล้ว แต่หัก${pool.label}ไม่สำเร็จ: ${deductErr.message} — แจ้งผู้ดูแลระบบ`,
          partial: true, invoice_no: invoiceNo, receipt_no: receiptNo,
        }, { status: 500 })
      }
    }
  }

  // Compute and store consult fees via doctor groups
  const { data: consultRows } = await supabase
    .from('transaction_consult')
    .select('id, staff_id, share_pct')
    .eq('transaction_id', transaction_id)

  if (consultRows && consultRows.length > 0) {
    const txTotalAmount = txData.total ?? 0

    const staffIds = [...new Set(consultRows.map(r => r.staff_id).filter((id): id is string => !!id))]
    const { data: staffRows } = staffIds.length > 0
      ? await supabase.from('clinic_staff').select('id, doctor_group_id').in('id', staffIds)
      : { data: [] as { id: string; doctor_group_id: string | null }[] }

    const staffGroupMap = new Map((staffRows ?? []).map(s => [s.id, s.doctor_group_id]))
    const groupIds = [...new Set((staffRows ?? []).map(s => s.doctor_group_id).filter((id): id is string => !!id))]

    type GroupRow = { id: string; consult_pct: number; consult_unit: string | null; mode: string | null }
    const { data: groupRows } = groupIds.length > 0
      ? await supabase.from('doctor_groups').select('id, consult_pct, consult_unit, mode').in('id', groupIds)
      : { data: [] as GroupRow[] }
    const groupMap = new Map<string, GroupRow>((groupRows ?? []).map(g => [g.id, g as GroupRow]))

    // For by_category groups: fetch per-category rates and SKU→category mapping
    const byCategGroupIds = (groupRows ?? [])
      .filter((g: GroupRow) => g.mode === 'by_category')
      .map((g: GroupRow) => g.id)
    const catRatesMap = new Map<string, Map<string, { consult_value: number; consult_unit: string }>>()
    const skuCategoryMap = new Map<string, string>()

    if (byCategGroupIds.length > 0) {
      const { data: catRates } = await supabase
        .from('doctor_group_category_rates')
        .select('doctor_group_id, category_id, consult_value, consult_unit')
        .in('doctor_group_id', byCategGroupIds)
      for (const cr of catRates ?? []) {
        if (!catRatesMap.has(cr.doctor_group_id)) catRatesMap.set(cr.doctor_group_id, new Map())
        catRatesMap.get(cr.doctor_group_id)!.set(cr.category_id, { consult_value: cr.consult_value, consult_unit: cr.consult_unit })
      }
      const serviceSkuIds = [...new Set(allItems.filter(i => i.sku_kind === 'service').map(i => i.sku_id).filter(Boolean))]
      if (serviceSkuIds.length > 0) {
        const { data: skuCats } = await supabase.from('skus').select('id, category_id').in('id', serviceSkuIds)
        for (const s of skuCats ?? []) skuCategoryMap.set(s.id, s.category_id)
      }
    }

    // Largest Remainder Method: split txTotal by share_pct
    const floored = consultRows.map(r => Math.floor(txTotalAmount * r.share_pct / 100 * 100) / 100)
    const sumFloored = Math.round(floored.reduce((a, b) => a + b, 0) * 100) / 100
    const remainder = Math.round((txTotalAmount - sumFloored) * 100) / 100
    let maxIdx = 0
    consultRows.forEach((r, i) => { if (r.share_pct > consultRows[maxIdx].share_pct) maxIdx = i })
    floored[maxIdx] = Math.round((floored[maxIdx] + remainder) * 100) / 100

    for (let i = 0; i < consultRows.length; i++) {
      const row = consultRows[i]
      const splitAmount = floored[i]
      const groupId = staffGroupMap.get(row.staff_id ?? '') ?? null
      const group = groupId ? groupMap.get(groupId) : null
      let consultFee: number | null = null

      if (group) {
        if (group.mode === 'by_category') {
          // Per-item consult: use category-specific rate or fallback to group default
          const catRates = catRatesMap.get(groupId!)
          let total = 0
          for (const item of allItems) {
            if (item.sku_kind !== 'service') continue
            const net = item.net_amount > 0 ? item.net_amount : item.subtotal
            const categoryId = skuCategoryMap.get(item.sku_id)
            const rate = categoryId ? catRates?.get(categoryId) : undefined
            if (rate) {
              total += rate.consult_unit === 'baht' ? rate.consult_value : net * rate.consult_value / 100
            } else {
              // fallback: consult_pct/consult_unit on group stores "หมวดอื่นๆ" defaults
              total += group.consult_unit === 'baht' ? group.consult_pct : net * group.consult_pct / 100
            }
          }
          consultFee = Math.round(total * row.share_pct / 100 * 100) / 100
        } else {
          // fix_rate: apply rate to doctor's split of tx total
          consultFee = group.consult_unit === 'baht'
            ? group.consult_pct
            : Math.round(splitAmount * group.consult_pct / 100 * 100) / 100
        }
      }

      await supabase.from('transaction_consult')
        .update({ split_amount: splitAmount, consult_fee: consultFee })
        .eq('id', row.id)
    }
  }

  return NextResponse.json({ success: true, invoice_no: invoiceNo, receipt_no: receiptNo })
}
