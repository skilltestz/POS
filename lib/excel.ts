'use client'

import ExcelJS from 'exceljs'

function triggerDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function downloadExcel(
  filename: string,
  sheetName: string,
  rows: unknown[][],
): Promise<void> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(sheetName)
  ws.addRows(rows)
  const buffer = await wb.xlsx.writeBuffer()
  triggerDownload(buffer, filename)
}

export async function downloadExcelMultiSheet(
  filename: string,
  sheets: { name: string; rows: unknown[][] }[],
): Promise<void> {
  const wb = new ExcelJS.Workbook()
  for (const { name, rows } of sheets) {
    wb.addWorksheet(name).addRows(rows)
  }
  const buffer = await wb.xlsx.writeBuffer()
  triggerDownload(buffer, filename)
}

export async function parseExcel(file: File): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets[0]
  if (!ws) return []

  const headerRow = ws.getRow(1).values as (string | undefined)[]
  const headers = (Array.isArray(headerRow) ? headerRow.slice(1) : []).map(h => String(h ?? ''))

  const result: Record<string, string>[] = []
  ws.eachRow((row, idx) => {
    if (idx === 1) return
    const values = row.values as unknown[]
    const obj: Record<string, string> = {}
    headers.forEach((h, i) => { obj[h] = String(values[i + 1] ?? '') })
    result.push(obj)
  })
  return result
}

export async function parseExcelRaw(file: File): Promise<string[][]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets[0]
  if (!ws) return []

  const rows: string[][] = []
  ws.eachRow(row => {
    const values = row.values as unknown[]
    rows.push((Array.isArray(values) ? values.slice(1) : []).map(v => String(v ?? '')))
  })
  return rows
}
