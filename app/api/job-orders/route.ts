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

  const itemList = items as { service_balance_id: string; qty: number }[]

  // Generate job_order_no via atomic, self-seeding DB sequence (no read-then-+1 race)
  const { data: branch } = await supabase.from('branches').select('code').eq('id', branch_id).single()
  const branchCode = branch?.code ?? 'XX'
  const now = new Date()
  const yyyy = now.getFullYear().toString()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const key = `JO${branchCode}${yyyy}${mm}`
  const { data: seq, error: seqErr } = await supabase.rpc('next_doc_no', {
    p_key: key,
    p_table: 'job_orders',
    p_col: 'job_order_no',
  })
  if (seqErr) return NextResponse.json({ error: seqErr.message }, { status: 500 })
  const jobOrderNo = `${key}${String(seq).padStart(5, '0')}`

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

  // Batch-fetch SKU snapshot data for all items in one query (avoids N×4 JOINs per item).
  // Nested selects follow the FK chain: service_balance → skus → categories/groups/types.
  const sbIds = itemList.map(i => i.service_balance_id)
  const { data: sbRows } = await supabase
    .from('service_balance')
    .select(`
      id, sku_id, bundle_id, unit_value,
      skus(
        name, service_id,
        sku_categories(name),
        sku_groups(name),
        sku_types(name)
      )
    `)
    .in('id', sbIds)

  // Collect unique bundle_ids so we can snapshot bundle_code (= bundle SKU's service_id)
  const bundleIds = [...new Set(
    (sbRows ?? []).map(r => r.bundle_id).filter((id): id is string => !!id)
  )]
  const { data: bundleSkus } = bundleIds.length > 0
    ? await supabase.from('skus').select('id, service_id').in('id', bundleIds)
    : { data: [] as { id: string; service_id: string }[] }
  const bundleCodeMap = new Map((bundleSkus ?? []).map(b => [b.id, b.service_id]))

  // Build lookup map: service_balance_id → snapshot fields
  type SkuSnap = {
    sku_id: string | null
    sku_name: string | null
    service_id: string | null
    category_name: string | null
    group_name: string | null
    type_name: string | null
    bundle_id: string | null
    bundle_code: string | null
    unit_value: number | null
  }
  const sbSnapMap = new Map<string, SkuSnap>()
  for (const sb of sbRows ?? []) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sku = sb.skus as any
    sbSnapMap.set(sb.id, {
      sku_id:        sb.sku_id ?? null,
      sku_name:      sku?.name ?? null,
      service_id:    sku?.service_id ?? null,
      category_name: sku?.sku_categories?.name ?? null,
      group_name:    sku?.sku_groups?.name ?? null,
      type_name:     sku?.sku_types?.name ?? null,
      bundle_id:     sb.bundle_id ?? null,
      bundle_code:   sb.bundle_id ? (bundleCodeMap.get(sb.bundle_id) ?? null) : null,
      unit_value:    sb.unit_value != null ? Number(sb.unit_value) : null,
    })
  }

  // Atomic check-and-lock per item via RPC. Each call does a single
  // UPDATE ... WHERE available >= qty under a row lock, so two concurrent
  // job orders can never over-lock past real quota (closes the TOCTOU gap).
  // On any insufficient item we roll back: release prior locks + delete the JO.
  const lockedItems: { service_balance_id: string; qty: number }[] = []
  for (const item of itemList) {
    const { data: ok, error: lockErr } = await supabase.rpc('rpc_service_balance_lock', {
      p_service_balance_id: item.service_balance_id,
      p_qty: item.qty,
    })
    if (lockErr || ok !== true) {
      for (const done of lockedItems) {
        await supabase.rpc('rpc_service_balance_qty_update', {
          p_service_balance_id: done.service_balance_id,
          p_qty_used_delta: 0,
          p_qty_locked_delta: -done.qty,
        })
      }
      await supabase.from('job_orders').delete().eq('id', joId)
      return NextResponse.json({ error: 'จำนวนบริการไม่เพียงพอ' }, { status: 409 })
    }
    lockedItems.push(item)
    const snap = sbSnapMap.get(item.service_balance_id)
    await supabase.from('job_order_items').insert({
      job_order_id:      joId,
      service_balance_id: item.service_balance_id,
      qty_used:          item.qty,
      sku_id:            snap?.sku_id        ?? null,
      sku_name:          snap?.sku_name      ?? null,
      service_id:        snap?.service_id    ?? null,
      category_name:     snap?.category_name ?? null,
      group_name:        snap?.group_name    ?? null,
      type_name:         snap?.type_name     ?? null,
      bundle_id:         snap?.bundle_id     ?? null,
      bundle_code:       snap?.bundle_code   ?? null,
      unit_value:        snap?.unit_value    ?? null,
    })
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
