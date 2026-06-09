import * as XLSX from 'xlsx'

export function downloadTemplate(filename: string, headers: string[], sample?: string[][]): void {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...(sample ?? [])])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Template')
  XLSX.writeFile(wb, filename)
}

export async function parseXlsx(file: File): Promise<Record<string, string>[]> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: '' })
}

export function isValidDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > new Date().getFullYear()) return false
  if (m < 1 || m > 12) return false
  if (d < 1 || d > 31) return false
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

export function parseThaiOrISODate(s: string): { y: number; m: number; d: number } | null {
  if (!s?.trim()) return null
  const iso = s.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) {
    const y = parseInt(iso[1]), m = parseInt(iso[2]), d = parseInt(iso[3])
    return isValidDate(y, m, d) ? { y, m, d } : null
  }
  return null
}
