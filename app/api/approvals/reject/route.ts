import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/customer-op-auth'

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

export async function POST(request: NextRequest) {
  const approver = await requireApprover()
  if (!approver) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })

  const supabase = await createServerClient()

  const { data: tx, error: txErr } = await supabase
    .from('transactions')
    .select('id, status, branch_id, contract_no')
    .eq('id', transaction_id)
    .eq('status', 'pending_approval')
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'Transaction not found or not pending' }, { status: 404 })

  if (!approver.isSuperAdmin) {
    if (!approver.defaultBranchId) {
      return NextResponse.json({ error: 'ผู้ใช้ไม่ได้กำหนดสาขา' }, { status: 403 })
    }
    if (tx.branch_id !== approver.defaultBranchId) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ปฏิเสธรายการของสาขานี้' }, { status: 403 })
    }
    const contractNo = tx.contract_no ?? ''
    if (contractNo.startsWith('CC') && !approver.hasCC) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ปฏิเสธรายการ Contract CC' }, { status: 403 })
    }
    if (contractNo.startsWith('CP') && !approver.hasCP) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ปฏิเสธรายการ Contract CP' }, { status: 403 })
    }
  }

  const { data: userRow } = await supabase
    .from('users').select('username').eq('id', approver.user.id).single()

  // Atomic claim: only wins if still pending_approval — loser gets 409
  const admin = createAdminClient()
  const { data: claimed, error: claimErr } = await admin
    .from('transactions')
    .update({
      status: 'cancelled',
      rejected_by: approver.user.id,
      rejected_at: new Date().toISOString(),
      rejected_by_username: userRow?.username ?? '',
    })
    .eq('id', transaction_id)
    .eq('status', 'pending_approval')
    .select('id')

  if (claimErr) return NextResponse.json({ error: claimErr.message }, { status: 500 })
  if (!claimed || claimed.length === 0) {
    return NextResponse.json({ error: 'รายการนี้ถูกดำเนินการไปแล้ว' }, { status: 409 })
  }

  return NextResponse.json({ success: true })
}
