import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'

const AUTH_DOMAIN = process.env.NEXT_PUBLIC_AUTH_DOMAIN ?? 'longme.local'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function requireSalesAdmin() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase
    .from('user_permissions')
    .select('feature, granted')
    .eq('user_id', user.id)
  const rows = data ?? []
  if (rows.length === 0) return user // super admin (zero rows)
  const ok = rows.some(r => r.feature === 'backend_sales_staff' && r.granted === true)
  return ok ? user : null
}

// GET — list users with profile
export async function GET() {
  const caller = await requireSalesAdmin()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  const [{ data: authData, error: authError }, { data: profiles }] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    supabase.from('users').select('id, full_name, username, email, staff_no, is_active, default_branch_id, created_at, last_login_at'),
  ])

  if (authError) return NextResponse.json({ error: authError.message }, { status: 500 })

  const profileMap = new Map((profiles ?? []).map(p => [p.id, p]))

  const users = (authData?.users ?? [])
    .filter(u => profileMap.has(u.id))
    .map(u => {
      const p = profileMap.get(u.id)!
      return {
        id: u.id,
        email: p.email ?? '',
        full_name: p.full_name,
        username: p.username,
        staff_no: p.staff_no,
        is_active: p.is_active ?? true,
        default_branch_id: p.default_branch_id ?? null,
        created_at: p.created_at,
        last_login_at: p.last_login_at ?? null,
      }
    })
    .sort((a, b) => (a.staff_no ?? 0) - (b.staff_no ?? 0))

  return NextResponse.json({ users })
}

// POST — create user
// Auth email = username@AUTH_DOMAIN (for login via login page)
// Contact email stored in users.email separately
export async function POST(request: NextRequest) {
  const caller = await requireSalesAdmin()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { email, password, full_name, username, default_branch_id, is_active } = body

  if (!password || !full_name || !username || !default_branch_id) {
    return NextResponse.json({ error: 'full_name, username, password, default_branch_id required' }, { status: 400 })
  }
  if (username.trim().length < 5) {
    return NextResponse.json({ error: 'Username ต้องมีอย่างน้อย 5 ตัวอักษร' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json({ error: 'Password ต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 })
  }

  const admin = createAdminClient()
  const supabase = await createServerClient()

  // Auth email uses username@domain pattern to match login page logic
  const authEmail = `${username.trim().toLowerCase()}@${AUTH_DOMAIN}`

  const { data: authUser, error: authError } = await admin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
  })

  if (authError) {
    const msg = authError.message.toLowerCase()
    const isEmailConflict = msg.includes('already registered') || msg.includes('already been registered') || msg.includes('already exists') || msg.includes('email')
    return NextResponse.json({
      error: isEmailConflict ? `Username "${username}" ถูกใช้งานแล้ว` : authError.message,
    }, { status: 400 })
  }

  const userId = authUser.user.id

  const { error: profileError } = await admin.from('users').insert({
    id: userId,
    full_name,
    username: username.trim().toLowerCase(),
    email: email || null,
    default_branch_id,
    is_active: is_active ?? true,
  })

  if (profileError) {
    await admin.auth.admin.deleteUser(userId)
    return NextResponse.json({ error: profileError.message }, { status: 500 })
  }

  // Block new user from super-admin bypass: insert one denied row so rows.length > 0.
  // Use the admin (service-role) client so it bypasses the user_permissions RLS
  // write policy (backend_users) — a sales-staff admin may not hold backend_users.
  await admin.from('user_permissions').insert({
    user_id: userId,
    feature: 'frontend_pos',
    granted: false,
  })

  return NextResponse.json({ id: userId })
}

// PATCH — update profile or reset password
export async function PATCH(request: NextRequest) {
  const caller = await requireSalesAdmin()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { id, action, full_name, email, username, default_branch_id, is_active, new_password } = body

  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const admin = createAdminClient()
  const supabase = await createServerClient()

  if (action === 'reset_password') {
    if (!new_password) return NextResponse.json({ error: 'new_password required' }, { status: 400 })
    const { error } = await admin.auth.admin.updateUserById(id, { password: new_password })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true })
  }

  // Fetch current values for change log
  const { data: current } = await supabase
    .from('users')
    .select('full_name, username, email, default_branch_id, is_active')
    .eq('id', id)
    .single()

  const profileUpdates: Record<string, unknown> = {}
  const logEntries: { field_name: string; old_value: string | null; new_value: string | null }[] = []

  if (full_name !== undefined && full_name !== current?.full_name) {
    profileUpdates.full_name = full_name
    logEntries.push({ field_name: 'full_name', old_value: current?.full_name ?? null, new_value: full_name })
  }
  if (username !== undefined && username !== current?.username) {
    const newUsername = username.trim().toLowerCase()
    profileUpdates.username = newUsername
    logEntries.push({ field_name: 'username', old_value: current?.username ?? null, new_value: newUsername })
    // Update auth email to match new username
    await admin.auth.admin.updateUserById(id, { email: `${newUsername}@${AUTH_DOMAIN}` })
  }
  if (email !== undefined && email !== current?.email) {
    profileUpdates.email = email || null
    logEntries.push({ field_name: 'email', old_value: current?.email ?? null, new_value: email || null })
  }
  if (default_branch_id !== undefined && default_branch_id !== current?.default_branch_id) {
    profileUpdates.default_branch_id = default_branch_id || null
    logEntries.push({ field_name: 'default_branch_id', old_value: current?.default_branch_id ?? null, new_value: default_branch_id || null })
  }
  if (is_active !== undefined && is_active !== current?.is_active) {
    profileUpdates.is_active = is_active
    logEntries.push({ field_name: 'is_active', old_value: String(current?.is_active), new_value: String(is_active) })
  }

  const tasks: PromiseLike<unknown>[] = []

  if (Object.keys(profileUpdates).length > 0) {
    tasks.push(admin.from('users').update(profileUpdates).eq('id', id))
  }

  if (logEntries.length > 0) {
    tasks.push(
      admin.from('user_change_logs').insert(
        logEntries.map(e => ({ ...e, user_id: id, changed_by: caller.id }))
      )
    )
  }

  await Promise.all(tasks)

  return NextResponse.json({ success: true })
}

// DELETE — soft-delete: deactivate account only, preserve all historical data
export async function DELETE(request: NextRequest) {
  const caller = await requireSalesAdmin()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await request.json()
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const admin = createAdminClient()

  // Mark as inactive — do NOT delete any rows to preserve historical records
  const { error: profileError } = await admin
    .from('users')
    .update({ is_active: false })
    .eq('id', id)

  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 })

  // Revoke all active sessions so they cannot login immediately
  await admin.auth.admin.signOut(id, 'global')

  return NextResponse.json({ success: true })
}
