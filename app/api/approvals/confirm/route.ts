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
  if (rows.length === 0) return user // super admin
  const ok = rows.some(r =>
    (r.feature === 'backend_approvals_cc' || r.feature === 'backend_approvals_cp') && r.granted === true
  )
  return ok ? user : null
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any).from('transactions').select(col).like(col, `${key}%`).order(col, { ascending: false }).limit(1)
  const lastNum = data && data.length > 0 ? parseInt((data[0][col] as string).replace(key, '')) || 0 : 0
  return `${key}${String(lastNum + 1).padStart(5, '0')}`
}

export async function POST(request: NextRequest) {
  const caller = await requireApprover()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // Fetch full transaction + items
  const { data: tx, error: txErr } = await supabase
    .from('transactions')
    .select(`
      id, member_id, status, discount, total,
      branches(code),
      transaction_items(id, sku_id, sku_kind, qty, unit_price, item_discount, net_amount, subtotal)
    `)
    .eq('id', transaction_id)
    .eq('status', 'pending_approval')
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'Transaction not found or not pending' }, { status: 404 })

  type TxItem = { id: string; sku_id: string; sku_kind: string; qty: number; unit_price: number; item_discount: number; net_amount: number; subtotal: number }
  type TxData = {
    id: string; member_id: string; status: string; discount: number; total: number;
    branches: { code: string } | null;
    transaction_items: TxItem[];
  }
  const txData = tx as unknown as TxData
  const branchCode = txData.branches?.code ?? 'XX'

  // Build weighted discount share map (pro-rate tx.discount by item net)
  const txDiscount = txData.discount ?? 0
  const allItems = txData.transaction_items ?? []
  const shareMap = new Map<string, number>()
  if (txDiscount > 0 && allItems.length > 0) {
    const totalNet = allItems.reduce((s, i) => s + (i.net_amount > 0 ? i.net_amount : i.subtotal), 0)
    if (totalNet > 0) {
      let allocated = 0
      let maxNet = -1; let maxId = ''
      for (const i of allItems) {
        const net = i.net_amount > 0 ? i.net_amount : i.subtotal
        const share = Math.round(txDiscount * (net / totalNet) * 100) / 100
        shareMap.set(i.id, share)
        allocated += share
        if (net > maxNet) { maxNet = net; maxId = i.id }
      }
      const remainder = Math.round((txDiscount - allocated) * 100) / 100
      if (remainder !== 0 && maxId) shareMap.set(maxId, (shareMap.get(maxId) ?? 0) + remainder)
    }
  }
  const getUnitValue = (item: TxItem): number => {
    const net = item.net_amount > 0 ? item.net_amount : item.subtotal
    const adjusted = net - (shareMap.get(item.id) ?? 0)
    const qty = item.qty > 0 ? item.qty : 1
    return adjusted > 0 ? adjusted / qty : item.unit_price
  }

  // Determine receipt prefix from payments
  const { data: payments } = await supabase
    .from('transaction_payments')
    .select('is_complimentary, channel_type, amount')
    .eq('transaction_id', transaction_id)

  const allComp = (payments ?? []).every(p => p.is_complimentary)
  const hasWallet = (payments ?? []).some(p => p.channel_type === 'wallet')
  const receiptPrefix = allComp || hasWallet ? 'PI' : 'RE'

  // Guard: re-verify wallet balance before confirming
  const totalWalletPay = (payments ?? []).filter(p => p.channel_type === 'wallet').reduce((s, p) => s + (p.amount ?? 0), 0)
  if (totalWalletPay > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: wallet } = await (admin as any).from('deposit_wallets').select('balance').eq('member_id', txData.member_id).single()
    const balance: number = wallet?.balance ?? 0
    if (totalWalletPay > balance + 0.01) {
      return NextResponse.json({ error: `ยอดเงินมัดจำไม่เพียงพอ (มี ฿${balance} / จ่าย ฿${totalWalletPay})` }, { status: 400 })
    }
  }

  const [invoiceNo, receiptNo] = await Promise.all([
    generateNo(admin, 'invoice_no', 'IV', branchCode),
    generateNo(admin, 'receipt_no', receiptPrefix, branchCode),
  ])

  const { data: approverUser } = await supabase
    .from('users')
    .select('username')
    .eq('id', caller.id)
    .single()

  // Confirm transaction
  const { error: updateErr } = await supabase
    .from('transactions')
    .update({
      status: 'confirmed',
      invoice_no: invoiceNo,
      receipt_no: receiptNo,
      approved_by: caller.id,
      approved_at: new Date().toISOString(),
      approved_by_username: approverUser?.username ?? '',
    })
    .eq('id', transaction_id)

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 })

  // Populate service_balance and deposit_wallets per item
  const items = txData.transaction_items ?? []

  for (const item of items) {
    if (item.sku_kind === 'service') {
      const unitValue = getUnitValue(item)
      await supabase.from('service_balance').insert({
        member_id: txData.member_id,
        transaction_id,
        sku_id: item.sku_id,
        bundle_id: null,
        qty_total: item.qty,
        qty_used: 0,
        qty_locked: 0,
        unit_value: unitValue,
      })

    } else if (item.sku_kind === 'bundle') {
      // Expand bundle into individual child service rows
      const { data: bundleItems } = await supabase
        .from('bundle_items')
        .select('sku_id, qty, face_value, bundle_id')
        .eq('bundle_id', item.sku_id)

      if (bundleItems && bundleItems.length > 0) {
        const rows = bundleItems.map(bi => ({
          member_id: txData.member_id,
          transaction_id,
          sku_id: bi.sku_id,
          bundle_id: bi.bundle_id,
          qty_total: bi.qty * item.qty,
          qty_used: 0,
          qty_locked: 0,
          unit_value: bi.face_value ?? 0,
        }))
        await supabase.from('service_balance').insert(rows)
      }

    } else if (item.sku_kind === 'deposit') {
      // Top-up: use SKU received_value if set, else fall back to discount-adjusted net
      const { data: skuRow } = await supabase
        .from('skus')
        .select('received_value')
        .eq('id', item.sku_id)
        .single()

      const rawNet = item.net_amount > 0 ? item.net_amount : item.subtotal
      const discountedNet = Math.max(0, rawNet - (shareMap.get(item.id) ?? 0))
      const topUpAmount = (skuRow?.received_value != null && skuRow.received_value > 0)
        ? skuRow.received_value * item.qty
        : discountedNet

      const { data: wallet } = await (admin as any)
        .from('deposit_wallets')
        .select('id, balance')
        .eq('member_id', txData.member_id)
        .single()

      if (wallet) {
        await (admin as any)
          .from('deposit_wallets')
          .update({ balance: (wallet.balance ?? 0) + topUpAmount, updated_at: new Date().toISOString() })
          .eq('id', wallet.id)
        await (admin as any).from('deposit_transactions').insert({
          wallet_id: wallet.id,
          member_id: txData.member_id,
          transaction_id,
          type: 'topup',
          amount: topUpAmount,
          remaining_amount: topUpAmount,
        })
      } else {
        const { data: newWallet } = await (admin as any)
          .from('deposit_wallets')
          .insert({ member_id: txData.member_id, balance: topUpAmount })
          .select('id')
          .single()
        if (newWallet) {
          await (admin as any).from('deposit_transactions').insert({
            wallet_id: newWallet.id,
            member_id: txData.member_id,
            transaction_id,
            type: 'topup',
            amount: topUpAmount,
            remaining_amount: topUpAmount,
          })
        }
      }
      // sku_kind='product' → skip
    }
  }

  // FIFO wallet deduction — runs after all item processing
  const walletPayments = (payments ?? []).filter(p => p.channel_type === 'wallet')
  if (walletPayments.length > 0 && txData.member_id) {
    const totalDebit = walletPayments.reduce((s, p) => s + (p.amount ?? 0), 0)

    if (totalDebit > 0) {
      // Fetch all active credit rows for this member, oldest first (FIFO)
      const { data: creditRows } = await (admin as any)
        .from('deposit_transactions')
        .select('id, wallet_id, remaining_amount')
        .eq('member_id', txData.member_id)
        .eq('type', 'topup')
        .gt('remaining_amount', 0)
        .order('created_at', { ascending: true })

      const { data: wallet } = await (admin as any)
        .from('deposit_wallets')
        .select('id, balance')
        .eq('member_id', txData.member_id)
        .single()

      if (wallet) {
        await (admin as any)
          .from('deposit_wallets')
          .update({ balance: Math.max(0, (wallet.balance ?? 0) - totalDebit), updated_at: new Date().toISOString() })
          .eq('id', wallet.id)
      }

      // Record debit log linked to this transaction
      const walletId = wallet?.id ?? (creditRows?.[0]?.wallet_id ?? '')
      if (walletId) {
        await (admin as any).from('deposit_transactions').insert({
          wallet_id: walletId,
          member_id: txData.member_id,
          transaction_id,
          type: 'usage',
          amount: totalDebit,
          remaining_amount: null,
        })
      }

      // FIFO: reduce remaining_amount on credit rows, oldest first
      let left = totalDebit
      for (const row of (creditRows ?? [])) {
        if (left <= 0) break
        const avail = row.remaining_amount ?? 0
        const deduct = Math.min(avail, left)
        await (admin as any)
          .from('deposit_transactions')
          .update({ remaining_amount: avail - deduct })
          .eq('id', row.id)
        left -= deduct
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
    const sumFloored = floored.reduce((a, b) => a + b, 0)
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
