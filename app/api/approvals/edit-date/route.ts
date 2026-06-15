import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

// Caller must be super admin (no permission rows) or hold backend_approvals_edit_date.
async function requireEditDatePerm() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id)
  const rows = data ?? []
  if (rows.length === 0) return user // super admin
  const ok = rows.some(r => r.feature === 'backend_approvals_edit_date' && r.granted === true)
  return ok ? user : null
}

export async function POST(request: NextRequest) {
  const caller = await requireEditDatePerm()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { transaction_id, new_date } = await request.json()
  if (!transaction_id) return NextResponse.json({ error: 'transaction_id required' }, { status: 400 })
  if (!new_date) return NextResponse.json({ error: 'new_date required' }, { status: 400 })

  const newDateMs = Date.parse(new_date)
  if (Number.isNaN(newDateMs)) return NextResponse.json({ error: 'new_date invalid format' }, { status: 400 })
  // Backdate only — cannot set a transaction date in the future.
  if (newDateMs > Date.now()) return NextResponse.json({ error: 'ห้ามเลือกวันในอนาคต' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // Only confirmed transactions can be re-dated. Read via admin so branch-scoped
  // RLS (migration 06) doesn't hide cross-branch transactions from a permitted editor.
  const { data: tx, error: txErr } = await admin
    .from('transactions')
    .select('id, created_at, transaction_no, status')
    .eq('id', transaction_id)
    .single()

  if (txErr || !tx) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })
  if (tx.status !== 'confirmed') return NextResponse.json({ error: 'แก้วันได้เฉพาะรายการที่อนุมัติแล้ว' }, { status: 400 })

  // Next edit round = current max + 1. Round 1 preserves the original key-in date as old_date.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: lastLog } = await (admin as any)
    .from('transaction_date_edit_logs')
    .select('edit_round')
    .eq('transaction_id', transaction_id)
    .order('edit_round', { ascending: false })
    .limit(1)
    .maybeSingle()
  const editRound = (lastLog?.edit_round ?? 0) + 1

  const newIso = new Date(newDateMs).toISOString()

  const { data: editorRow } = await supabase.from('users').select('username').eq('id', caller.id).single()
  const editorUsername = editorRow?.username ?? ''

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: logErr } = await (admin as any).from('transaction_date_edit_logs').insert({
    transaction_id,
    transaction_no: tx.transaction_no,
    old_date: tx.created_at,
    new_date: newIso,
    edit_round: editRound,
    edited_by_user_id: caller.id,
    edited_by_username: editorUsername,
  })
  if (logErr) return NextResponse.json({ error: `บันทึก log ไม่สำเร็จ: ${logErr.message}` }, { status: 500 })

  // Overwrite created_at so all reports (which filter by transactions.created_at) pick up the new period.
  const { error: updErr } = await admin
    .from('transactions')
    .update({ created_at: newIso })
    .eq('id', transaction_id)
  if (updErr) return NextResponse.json({ error: `อัปเดตวันไม่สำเร็จ: ${updErr.message}` }, { status: 500 })

  return NextResponse.json({ success: true, edit_round: editRound, new_date: newIso })
}
