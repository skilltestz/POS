import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase-server'
import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY not configured')
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function requireSalesStaffAdmin(): Promise<boolean> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data: permRows } = await supabase
    .from('user_permissions')
    .select('feature, granted')
    .eq('user_id', user.id)

  const rows = permRows ?? []
  if (rows.length === 0) return true // super admin
  return rows.some(r => r.feature === 'backend_sales_staff' && r.granted === true)
}

export async function POST(request: NextRequest) {
  if (!(await requireSalesStaffAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { userId, roleId, allowedDashboardIds, canvas } = await request.json()
  if (!userId) return NextResponse.json({ error: 'userId required' }, { status: 400 })
  if (!Array.isArray(allowedDashboardIds) || !Array.isArray(canvas)) {
    return NextResponse.json({ error: 'allowedDashboardIds and canvas must be arrays' }, { status: 400 })
  }

  const admin = createAdminClient()

  const { error: roleErr } = await admin
    .from('users').update({ role_id: roleId || null }).eq('id', userId)
  if (roleErr) return NextResponse.json({ error: `บันทึก Role ไม่สำเร็จ: ${roleErr.message}` }, { status: 500 })

  const { error: ovDelErr } = await admin
    .from('user_dashboard_overrides').delete().eq('user_id', userId)
  if (ovDelErr) return NextResponse.json({ error: `ลบ Override เดิมไม่สำเร็จ: ${ovDelErr.message}` }, { status: 500 })

  if (allowedDashboardIds.length > 0) {
    const rows = allowedDashboardIds.map((did: string) => ({ user_id: userId, dashboard_id: did }))
    const { error: ovInsErr } = await admin.from('user_dashboard_overrides').insert(rows)
    if (ovInsErr) return NextResponse.json({ error: `บันทึก Override ไม่สำเร็จ: ${ovInsErr.message}` }, { status: 500 })
  }

  const { error: layoutDelErr } = await admin
    .from('user_dashboard_layouts').delete().eq('user_id', userId)
  if (layoutDelErr) return NextResponse.json({ error: `ลบ Layout เดิมไม่สำเร็จ: ${layoutDelErr.message}` }, { status: 500 })

  if (canvas.length > 0) {
    const rows = canvas.map((c: { dashboardId: string; sortOrder: number }) => ({
      user_id: userId, dashboard_id: c.dashboardId, sort_order: c.sortOrder,
    }))
    const { error: layoutInsErr } = await admin.from('user_dashboard_layouts').insert(rows)
    if (layoutInsErr) return NextResponse.json({ error: `บันทึก Canvas Layout ไม่สำเร็จ: ${layoutInsErr.message}` }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
