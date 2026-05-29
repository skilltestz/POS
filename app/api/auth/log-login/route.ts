import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const ip = request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown'
  const userAgent = request.headers.get('user-agent') ?? 'unknown'
  const now = new Date().toISOString()

  await Promise.all([
    supabase.from('user_login_logs').insert({
      user_id: user.id,
      ip_address: ip,
      user_agent: userAgent,
    }),
    supabase.from('users').update({ last_login_at: now }).eq('id', user.id),
  ])

  return NextResponse.json({ success: true })
}
