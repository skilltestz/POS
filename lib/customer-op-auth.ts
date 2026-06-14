import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'
import type { AnyFeature } from '@/lib/permissions'

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

export interface CustomerOpAuth {
  user: { id: string }
  username: string
  defaultBranchId: string | null
  isSuperAdmin: boolean
}

/**
 * Gate for customer-management mutations (void / convert).
 * Zero permission rows → super admin (all features granted), mirroring loadUserPermissions().
 * Returns null when unauthenticated or the feature is not granted.
 */
export async function requireCustomerOp(feature: AnyFeature): Promise<CustomerOpAuth | null> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const [{ data: permRows }, { data: userRow }] = await Promise.all([
    supabase.from('user_permissions').select('feature, granted').eq('user_id', user.id),
    supabase.from('users').select('username, default_branch_id').eq('id', user.id).single(),
  ])

  const rows = permRows ?? []
  const username = userRow?.username ?? ''
  const defaultBranchId = userRow?.default_branch_id ?? null

  if (rows.length === 0) {
    return { user, username, defaultBranchId, isSuperAdmin: true }
  }

  const granted = rows.some(r => r.feature === feature && r.granted === true)
  if (!granted) return null
  return { user, username, defaultBranchId, isSuperAdmin: false }
}
