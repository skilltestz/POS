import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'

export async function GET() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [{ data: permRows }, { data: userRow }] = await Promise.all([
    supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id),
    supabase.from('users').select('default_branch_id').eq('id', user.id).single(),
  ])

  const rows = permRows ?? []
  const defaultBranchId = userRow?.default_branch_id ?? null
  const isSuperAdmin = rows.length === 0

  const hasCC = isSuperAdmin || rows.some(r => r.feature === 'backend_approvals_cc' && r.granted)
  const hasCP = isSuperAdmin || rows.some(r => r.feature === 'backend_approvals_cp' && r.granted)

  if (!isSuperAdmin && !hasCC && !hasCP) {
    return NextResponse.json({ count: 0 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending_approval')

  if (!isSuperAdmin && defaultBranchId) {
    query = query.eq('branch_id', defaultBranchId)
  }

  if (!isSuperAdmin) {
    if (hasCC && !hasCP) query = query.like('contract_no', 'CC%')
    else if (hasCP && !hasCC) query = query.like('contract_no', 'CP%')
  }

  const { count } = await query
  return NextResponse.json({ count: count ?? 0 })
}
