import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'

async function requireFrontend() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id)
  const rows = data ?? []
  if (rows.length === 0) return user
  const ok = rows.some(r => r.feature === 'frontend_job_order' && r.granted === true)
  return ok ? user : null
}

// GET — count pending job orders for sidebar badge (no joins, no data payload)
export async function GET(request: NextRequest) {
  const caller = await requireFrontend()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = await createServerClient()
  const { searchParams } = new URL(request.url)
  const branchId = searchParams.get('branch_id')

  // Only count JOs created within the last 24 hours (matches client-side filter)
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('job_orders')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .gte('created_at', cutoff)

  if (branchId) query = query.eq('branch_id', branchId)

  const { count, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ count: count ?? 0 })
}
