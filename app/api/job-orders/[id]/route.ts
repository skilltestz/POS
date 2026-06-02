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

type CommissionEntry = {
  item_id: string
  staff_id: string
  staff_role: 'doctor' | 'therapist'
  task_id: string | null
  task_amount: number
  task_unit: string
  commission_mode: 'equal' | 'per_person' | null
  position?: number
}

type DoctorGroup = {
  id: string
  mode: string
  df_pct: number
  df_unit: string
  consult_pct: number
  consult_unit: string
}

type CategoryRate = {
  category_id: string
  df_value: number
  df_unit: string
}

// PATCH — confirm or cancel a job order
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const caller = await requireFrontend()
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await request.json()
  const { action, commissions } = body

  if (!action || !['confirm', 'cancel'].includes(action)) {
    return NextResponse.json({ error: 'action must be confirm or cancel' }, { status: 400 })
  }

  const supabase = await createServerClient()

  // Fetch JO with items (including SKU category for auto-DF), therapists, and doctors
  const { data: jo, error: joErr } = await supabase
    .from('job_orders')
    .select(`
      id, status, doctor_id, member_id,
      job_order_items(
        id, service_balance_id, qty_used,
        service_balance(unit_value, sku_id, skus(category_id))
      ),
      job_order_therapists(therapist_id),
      job_order_doctors(staff_id)
    `)
    .eq('id', id)
    .single()

  if (joErr || !jo) return NextResponse.json({ error: 'Job order not found' }, { status: 404 })

  type JOItem = {
    id: string
    service_balance_id: string
    qty_used: number
    service_balance: {
      unit_value: number
      sku_id: string
      skus: { category_id: string | null } | null
    } | null
  }

  type JOData = {
    id: string; status: string; doctor_id: string | null; member_id: string
    job_order_items: JOItem[]
    job_order_therapists: { therapist_id: string }[]
    job_order_doctors: { staff_id: string }[]
  }
  const joData = jo as unknown as JOData

  if (joData.status !== 'pending') {
    return NextResponse.json({ error: 'Job order is not pending' }, { status: 400 })
  }

  if (action === 'cancel') {
    // Atomic claim: WHERE status='pending' prevents double-cancel race
    const { data: cancelClaimed } = await supabase
      .from('job_orders')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id')

    if (!cancelClaimed || cancelClaimed.length === 0) {
      return NextResponse.json({ error: 'Job order already processed' }, { status: 409 })
    }

    for (const item of joData.job_order_items) {
      await supabase.rpc('rpc_service_balance_qty_update', {
        p_service_balance_id: item.service_balance_id,
        p_qty_used_delta: 0,
        p_qty_locked_delta: -item.qty_used,
      })
    }
    return NextResponse.json({ success: true })
  }

  // action === 'confirm'

  // Build doctor auto-DF entries (snapshot rates at confirm time, multi-doctor)
  const doctorEntries: CommissionEntry[] = []
  // Prefer job_order_doctors junction; fall back to legacy doctor_id for old JOs
  const doctorStaffIds = joData.job_order_doctors?.length > 0
    ? joData.job_order_doctors.map(d => d.staff_id)
    : joData.doctor_id ? [joData.doctor_id] : []

  for (const [doctorPosition, doctorStaffId] of doctorStaffIds.entries()) {
    const { data: doctorRaw } = await supabase
      .from('clinic_staff')
      .select('doctor_group_id, doctor_groups(id, mode, df_pct, df_unit, consult_pct, consult_unit)')
      .eq('id', doctorStaffId)
      .single()

    const group = doctorRaw
      ? (doctorRaw.doctor_groups as unknown as DoctorGroup | null)
      : null

    const catRateMap = new Map<string, CategoryRate>()
    if (group?.mode === 'by_category') {
      const { data: catRates } = await supabase
        .from('doctor_group_category_rates')
        .select('category_id, df_value, df_unit')
        .eq('doctor_group_id', group.id)
      for (const r of catRates ?? []) {
        catRateMap.set(r.category_id, r as CategoryRate)
      }
    }

    for (const item of joData.job_order_items) {
      const categoryId = item.service_balance?.skus?.category_id ?? null
      let dfAmount = 0
      let dfUnit = 'baht'
      if (group) {
        if (group.mode === 'by_category' && categoryId) {
          const rate = catRateMap.get(categoryId)
          dfAmount = rate?.df_value ?? group.df_pct
          dfUnit   = rate?.df_unit  ?? group.df_unit
        } else {
          dfAmount = group.df_pct
          dfUnit   = group.df_unit
        }
      }
      // Normalize unit: doctor_groups uses 'pct'/'baht'; constraint allows 'percent'/'baht'
      const normalizedUnit = dfUnit === 'pct' ? 'percent' : dfUnit
      doctorEntries.push({
        item_id: item.id,
        staff_id: doctorStaffId,
        staff_role: 'doctor',
        task_id: null,
        task_amount: dfAmount,
        task_unit: normalizedUnit,
        commission_mode: null,
        position: doctorPosition + 1,
      })
    }
  }

  // Therapist entries come from user selection (CommissionModal)
  const therapistEntries = (commissions as CommissionEntry[] ?? []).filter(c => c.staff_id)

  const allEntries = [...doctorEntries, ...therapistEntries]

  const commissionRows = allEntries.map(c => ({
    job_order_id: id,
    job_order_item_id: c.item_id,
    staff_id: c.staff_id,
    staff_role: c.staff_role,
    task_id: c.task_id ?? null,
    task_amount: c.task_amount ?? 0,
    task_unit: c.task_unit ?? 'baht',
    commission_mode: c.commission_mode ?? null,
    position: c.position ?? null,
  }))

  // Atomic claim: WHERE status='pending' prevents double-confirm race.
  // Status is committed first so only one request proceeds to side effects.
  const { data: confirmClaimed } = await supabase
    .from('job_orders')
    .update({ status: 'finish', confirmed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')

  if (!confirmClaimed || confirmClaimed.length === 0) {
    return NextResponse.json({ error: 'Job order already processed' }, { status: 409 })
  }

  // Atomic qty update via RPC: GREATEST(0, qty+delta) — avoids read-modify-write race
  for (const item of joData.job_order_items) {
    await supabase.rpc('rpc_service_balance_qty_update', {
      p_service_balance_id: item.service_balance_id,
      p_qty_used_delta: item.qty_used,
      p_qty_locked_delta: -item.qty_used,
    })
  }

  if (commissionRows.length > 0) {
    const { error: taskErr } = await supabase.from('job_order_item_tasks').insert(commissionRows)
    if (taskErr) return NextResponse.json({ error: 'Task insert failed: ' + taskErr.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
