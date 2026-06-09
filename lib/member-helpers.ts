import type { SupabaseClient } from '@supabase/supabase-js'

export function buildDatePrefix(branchCode: string): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `CU${branchCode}${yy}${mm}${dd}`
}

export async function generateMemberCode(
  supabase: SupabaseClient,
  branchCode: string,
): Promise<string> {
  const prefix = buildDatePrefix(branchCode)
  const { data, error } = await supabase.rpc('next_doc_no', {
    p_key: prefix, p_table: 'members', p_col: 'member_code',
  })
  if (error) throw error
  return `${prefix}${String(data).padStart(5, '0')}`
}
