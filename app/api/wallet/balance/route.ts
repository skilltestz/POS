import { NextRequest, NextResponse } from 'next/server'
import { requireCustomerOp, createAdminClient } from '@/lib/customer-op-auth'
import { FRONTEND_FEATURES } from '@/lib/permissions'

export async function GET(request: NextRequest) {
  // Require frontend_pos — prevents IDOR where any authenticated user could read
  // any member's wallet balance by passing an arbitrary member_id.
  const auth = await requireCustomerOp(FRONTEND_FEATURES.POS)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const memberId = request.nextUrl.searchParams.get('member_id')
  if (!memberId) return NextResponse.json({ error: 'member_id required' }, { status: 400 })

  const admin = createAdminClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any)
    .from('deposit_wallets')
    .select('balance, convert_balance')
    .eq('member_id', memberId)
    .single()

  const deposit = data?.balance ?? 0
  const convert = data?.convert_balance ?? 0
  // `balance` kept for backward compatibility (= deposit pool)
  return NextResponse.json({ balance: deposit, deposit, convert, total: deposit + convert })
}
