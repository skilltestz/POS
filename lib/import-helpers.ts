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
  if (y < 1900 || y > 2100) return false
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

// Parses DD/MM/YYYY or DD/MM/YYYY HH:mm (Thai import format)
// No time → 00:01:00; invalid time → 00:01:00; invalid date → null
export function parseDateTimeImport(input: string): Date | null {
  if (!input?.trim()) return null
  const s = input.trim()
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (!m) return null
  const d = parseInt(m[1]), mo = parseInt(m[2]), y = parseInt(m[3])
  if (!isValidDate(y, mo, d)) return null
  if (m[4] !== undefined) {
    const h = parseInt(m[4]), min = parseInt(m[5])
    if (h < 0 || h > 23 || min < 0 || min > 59) return new Date(y, mo - 1, d, 0, 1, 0)
    return new Date(y, mo - 1, d, h, min, 0)
  }
  return new Date(y, mo - 1, d, 0, 1, 0)
}
