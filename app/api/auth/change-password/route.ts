import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const AUTH_DOMAIN = process.env.NEXT_PUBLIC_AUTH_DOMAIN ?? 'longme.local'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

export async function POST(request: NextRequest) {
  const { username, old_password, new_password } = await request.json()

  if (!username || !old_password || !new_password) {
    return NextResponse.json({ error: 'username, old_password, new_password required' }, { status: 400 })
  }

  if (new_password.length < 6) {
    return NextResponse.json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 })
  }

  const authEmail = `${username.trim().toLowerCase()}@${AUTH_DOMAIN}`

  // Verify old password by signing in
  const anonClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data: signInData, error: signInError } = await anonClient.auth.signInWithPassword({
    email: authEmail,
    password: old_password,
  })

  if (signInError || !signInData.user) {
    return NextResponse.json({ error: 'Username หรือรหัสผ่านเดิมไม่ถูกต้อง' }, { status: 401 })
  }

  const admin = createAdminClient()
  const { error: updateError } = await admin.auth.admin.updateUserById(signInData.user.id, {
    password: new_password,
  })

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 })
  }

  return NextResponse.json({ success: true })
}
