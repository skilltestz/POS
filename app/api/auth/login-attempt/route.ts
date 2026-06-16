import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const AUTH_DOMAIN = process.env.NEXT_PUBLIC_AUTH_DOMAIN ?? 'longme.local'
const MAX_FAILED = 5
const WINDOW_MINUTES = 15

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

function getIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? request.headers.get('x-real-ip')
    ?? 'unknown'
}

// Brute-force guard. Called by the login form:
//   action 'check'  → 429 if this IP or account has too many recent failures
//   action 'record' → log a failed attempt (success=false) after a bad password
export async function POST(request: NextRequest) {
  const { username, action, success } = await request.json()
  if (!username || typeof username !== 'string') {
    return NextResponse.json({ error: 'username required' }, { status: 400 })
  }

  const admin = createAdminClient()
  const email = `${username.trim().toLowerCase()}@${AUTH_DOMAIN}`
  const ip = getIp(request)
  const sinceIso = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString()

  if (action === 'record') {
    if (success === false) {
      await admin.from('user_login_logs').insert({
        user_id: null,
        email,
        ip_address: ip,
        user_agent: request.headers.get('user-agent') ?? 'unknown',
        success: false,
      })
    }
    return NextResponse.json({ ok: true })
  }

  // action 'check' (default): block if recent failures from this account OR IP exceed the limit.
  // Use two separate .eq() queries instead of .or() string concat to prevent filter injection
  // via crafted username/IP containing PostgREST filter metacharacters (`,` `)` `*`).
  const [{ count: emailCount, error: e1 }, { count: ipCount, error: e2 }] = await Promise.all([
    admin.from('user_login_logs')
      .select('id', { count: 'exact', head: true })
      .eq('success', false)
      .gte('created_at', sinceIso)
      .eq('email', email),
    admin.from('user_login_logs')
      .select('id', { count: 'exact', head: true })
      .eq('success', false)
      .gte('created_at', sinceIso)
      .eq('ip_address', ip),
  ])

  if (e1 || e2) {
    // Fail open on counting errors — never lock out the whole login on an infra hiccup
    return NextResponse.json({ ok: true })
  }

  if ((emailCount ?? 0) >= MAX_FAILED || (ipCount ?? 0) >= MAX_FAILED) {
    return NextResponse.json(
      { error: `พยายามเข้าสู่ระบบผิดเกินกำหนด กรุณารอ ${WINDOW_MINUTES} นาทีแล้วลองใหม่` },
      { status: 429 },
    )
  }

  return NextResponse.json({ ok: true })
}
