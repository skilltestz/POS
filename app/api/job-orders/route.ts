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

// GET — list job orders
export async function GET(request: NextRequest) {
  const caller = await requireFrontend()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = await createServerClient()
  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') ?? 'pending'
  const memberId = searchParams.get('member_id')

  let query = supabase
    .from('job_orders')
    .select(`
      id, job_order_no, status, notes, created_at, confirmed_at, doctor_id,
      member_id,
      members(first_name, last_name, nickname, member_code, phone),
      branches(name, code),
      job_order_items(
        id, qty_used,
        service_balance(sku_id, unit_value, bundle_id,
          skus(name, display_name, unit)
        )
      ),
      job_order_therapists(
        therapist_id
      ),
      job_order_doctors(
        staff_id
      )
    `)
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(200)

  if (memberId) query = query.eq('member_id', memberId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ orders: data ?? [] })
}

// POST — create new job order
export async function POST(request: NextRequest) {
  const caller = await requireFrontend()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { member_id, branch_id, doctor_ids, therapist_ids, items, notes } = body
  // items: Array<{ service_balance_id: string, qty: number }>
  // doctor_ids: string[] (multi-doctor)

  if (!member_id || !branch_id || !items || items.length === 0) {
    return NextResponse.json({ error: 'member_id, branch_id, items required' }, { status: 400 })
  }

  const supabase = await createServerClient()

  // Validate available qty per item
  for (const item of items as { service_balance_id: string; qty: number }[]) {
    const { data: sb } = await supabase
      .from('service_balance')
      .select('qty_total, qty_used, qty_locked')
      .eq('id', item.service_balance_id)
      .single()

    if (!sb) return NextResponse.json({ error: 'Service balance not found' }, { status: 400 })
    const available = sb.qty_total - sb.qty_used - sb.qty_locked
    if (available < item.qty) {
      return NextResponse.json({ error: `จำนวนบริการไม่เพียงพอ (คงเหลือ ${available})` }, { status: 400 })
    }
  }

  // Generate job_order_no
  const { data: branch } = await supabase.from('branches').select('code').eq('id', branch_id).single()
  const branchCode = branch?.code ?? 'XX'
  const now = new Date()
  const yyyy = now.getFullYear().toString()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const key = `JO${branchCode}${yyyy}${mm}`
  const { data: last } = await supabase
    .from('job_orders')
    .select('job_order_no')
    .like('job_order_no', `${key}%`)
    .order('job_order_no', { ascending: false })
    .limit(1)
  const lastNum = last && last.length > 0 ? parseInt(last[0].job_order_no.replace(key, '')) || 0 : 0
  const jobOrderNo = `${key}${String(lastNum + 1).padStart(5, '0')}`

  const doctorIdsList = (doctor_ids as string[] | undefined) ?? []
  const primaryDoctorId = doctorIdsList[0] ?? null

  // Create job order
  const { data: jo, error: joErr } = await supabase
    .from('job_orders')
    .insert({
      job_order_no: jobOrderNo,
      member_id,
      branch_id,
      doctor_id: primaryDoctorId,
      notes: notes ?? null,
      status: 'pending',
    })
    .select('id')
    .single()

  if (joErr || !jo) return NextResponse.json({ error: joErr?.message ?? 'Create failed' }, { status: 500 })

  const joId = jo.id

  // Insert items + lock service_balance
  for (const item of items as { service_balance_id: string; qty: number }[]) {
    await supabase.from('job_order_items').insert({
      job_order_id: joId,
      service_balance_id: item.service_balance_id,
      qty_used: item.qty,
    })
    const { data: sb } = await supabase.from('service_balance').select('qty_locked').eq('id', item.service_balance_id).single()
    if (sb) {
      await supabase.from('service_balance')
        .update({ qty_locked: sb.qty_locked + item.qty })
        .eq('id', item.service_balance_id)
    }
  }

  // Insert doctors (multi-doctor junction)
  if (doctorIdsList.length > 0) {
    await supabase.from('job_order_doctors').insert(
      doctorIdsList.map(sid => ({ job_order_id: joId, staff_id: sid }))
    )
  }

  // Insert therapists
  if (therapist_ids && (therapist_ids as string[]).length > 0) {
    await supabase.from('job_order_therapists').insert(
      (therapist_ids as string[]).map(tid => ({ job_order_id: joId, therapist_id: tid }))
    )
  }

  return NextResponse.json({ id: joId, job_order_no: jobOrderNo })
}
