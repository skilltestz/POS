export interface AggregatedRow {
  dims: Record<string, string>
  sums: Record<string, number>
  count: number
}

export function compositeKey(dims: Record<string, string>, groupKeys: string[]): string {
  return groupKeys.map(k => dims[k] ?? '').join('|')
}

export function aggregateRows<T extends object>(
  rows: T[],
  groupKeys: string[],
  numericKeys: string[],
  dimValue: (row: T, key: string) => string = (row, key) => String((row as Record<string, unknown>)[key] ?? '—'),
): AggregatedRow[] {
  const map = new Map<string, AggregatedRow>()
  for (const row of rows) {
    const dims: Record<string, string> = {}
    for (const k of groupKeys) dims[k] = dimValue(row, k)
    const key = compositeKey(dims, groupKeys)
    let agg = map.get(key)
    if (!agg) {
      agg = { dims, sums: Object.fromEntries(numericKeys.map(k => [k, 0])), count: 0 }
      map.set(key, agg)
    }
    for (const k of numericKeys) agg.sums[k] += Number((row as Record<string, unknown>)[k]) || 0
    agg.count += 1
  }
  return [...map.values()]
}

export function bkkDateKey(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' })
}
