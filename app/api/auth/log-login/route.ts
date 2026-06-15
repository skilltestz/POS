import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/customer-op-auth'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const ip = request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown'
  const userAgent = request.headers.get('user-agent') ?? 'unknown'
  const now = new Date().toISOString()

  const admin = createAdminClient()
  await Promise.all([
    admin.from('user_login_logs').insert({
      user_id: user.id,
      ip_address: ip,
      user_agent: userAgent,
    }),
    admin.from('users').update({ last_login_at: now }).eq('id', user.id),
  ])

  return NextResponse.json({ success: true })
}
