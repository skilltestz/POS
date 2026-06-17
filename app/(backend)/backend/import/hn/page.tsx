'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import { BACKEND_FEATURES } from '@/lib/permissions'
import { downloadTemplate, parseXlsx, parseThaiOrISODate } from '@/lib/import-helpers'
import { buildPhone } from '@/lib/member-form-shared'
import { buildDatePrefix, generateMemberCode } from '@/lib/member-helpers'
import { Upload, Download, AlertCircle, CheckCircle2 } from 'lucide-react'

const HEADERS = [
  'HN', 'Branch', 'ประเภท', 'ชื่อ', 'ชื่อกลาง', 'นามสกุล', 'ชื่อเล่น', 'เพศ', 'สัญชาติ', 'วันเกิด',
  'เลขบัตร/พาสปอร์ต', 'เบอร์หลัก', 'เบอร์สำรอง', 'Email', 'LineID', 'Facebook',
  'บ้านเลขที่', 'ซอย', 'หมู่', 'ถนน', 'ตำบล', 'อำเภอ', 'จังหวัด', 'รหัสไปรษณีย์',
  'โรคประจำตัว', 'แพ้ยา/อาหาร',
]

const SAMPLE_ROWS = [
  ['', 'BKK', 'thai', 'สมศรี', '', 'ใจดี', 'น้อย', 'female', 'Thai', '1990-05-15',
    '', '0812345678', '', '', '', '', '', '', '', '', '', '', 'กรุงเทพมหานคร', '10110', 'ไม่มี', 'ปฏิเสธการแพ้'],
  ['HN-99999', 'BKK', 'foreign', 'John', 'A', 'Doe', 'J', 'male', 'American', '1985-12-01',
    'AB123456', '+66812345679', '', 'john@example.com', '', '', '', '', '', '', '', '', '', '', 'ไม่มี', 'แพ้เพนิซิลิน'],
]

interface Branch {
  id: string
  code: string
  name: string
}

function parseTags(raw: string): string[] {
  return raw.split(',').map(s => s.trim()).filter(Boolean)
}

export default function ImportHnPage() {
  const supabase = createClient()
  const { showError } = useAlert()

  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setAllowed(false); return }

      const { data: perms } = await supabase
        .from('user_permissions')
        .select('feature, granted')
        .eq('user_id', user.id)
        .in('feature', [BACKEND_FEATURES.IMPORT, BACKEND_FEATURES.IMPORT_HN])

      const granted = perms?.some(p => p.feature === BACKEND_FEATURES.IMPORT_HN && p.granted)
      setAllowed(granted ?? false)

      const { data: branchData } = await supabase
        .from('branches')
        .select('id, code, name')
        .order('name')
      setBranches(branchData ?? [])
    }
    init()
  }, [])

  const resolveBranch = useCallback((value: string): Branch | null => {
    const v = value.trim().toLowerCase()
    return branches.find(b =>
      b.code.toLowerCase() === v || b.name.toLowerCase() === v
    ) ?? null
  }, [branches])

  const validateRows = useCallback((data: Record<string, string>[]): string[] => {
    const errs: string[] = []
    const seenIds = new Set<string>()

    for (let i = 0; i < data.length; i++) {
      const row = data[i]
      const n = i + 2

      if (!row['ชื่อ']?.trim()) errs.push(`แถว ${n}: ชื่อว่าง`)
      if (!row['นามสกุล']?.trim()) errs.push(`แถว ${n}: นามสกุลว่าง`)

      const typeVal = row['ประเภท']?.trim().toLowerCase()
      if (!typeVal || !['thai', 'foreign'].includes(typeVal))
        errs.push(`แถว ${n}: ประเภท '${row['ประเภท']}' ต้องเป็น thai หรือ foreign`)

      const branchVal = row['Branch']?.trim()
      if (!branchVal) {
        errs.push(`แถว ${n}: Branch ว่าง`)
      } else if (!resolveBranch(branchVal)) {
        errs.push(`แถว ${n}: สาขา '${branchVal}' ไม่ตรงระบบ`)
      }

      const dob = row['วันเกิด']?.trim()
      if (dob) {
        if (!parseThaiOrISODate(dob))
          errs.push(`แถว ${n}: วันเกิด '${dob}' ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)`)
      }

      const idNum = row['เลขบัตร/พาสปอร์ต']?.trim()
      if (idNum) {
        if (seenIds.has(idNum)) {
          errs.push(`แถว ${n}: เลขบัตร '${idNum}' ซ้ำในไฟล์`)
        } else {
          seenIds.add(idNum)
        }
      }
    }
    return errs
  }, [resolveBranch])

  const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setDone(false)
    setProgress(0)
    setErrors([])
    setRows([])

    try {
      const data = await parseXlsx(file)
      if (data.length === 0) { setErrors(['ไฟล์ว่าง']); return }
      const errs = validateRows(data)
      setRows(data)
      setErrors(errs)
    } catch {
      showError('อ่านไฟล์ไม่ได้ — ตรวจสอบว่าเป็น .xlsx ที่ถูกต้อง')
    }
    e.target.value = ''
  }, [validateRows, showError])

  const doImport = useCallback(async () => {
    if (errors.length > 0 || rows.length === 0) return
    setImporting(true)
    setProgress(0)
    setDone(false)

    const allIds = rows.map(r => r['เลขบัตร/พาสปอร์ต']?.trim()).filter(Boolean)
    if (allIds.length > 0) {
      const { data: existing } = await supabase
        .from('members')
        .select('id_number')
        .in('id_number', allIds)
      if (existing && existing.length > 0) {
        const dupes = existing.map(e => e.id_number).join(', ')
        setErrors([`เลขบัตรซ้ำในระบบ: ${dupes}`])
        setImporting(false)
        return
      }
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const branch = resolveBranch(row['Branch'])!
      const hnRaw = row['HN']?.trim()
      const memberCode = hnRaw
        ? hnRaw
        : await generateMemberCode(supabase, branch.code)

      const dobParsed = parseThaiOrISODate(row['วันเกิด']?.trim() ?? '')
      const dob = dobParsed
        ? `${dobParsed.y}-${String(dobParsed.m).padStart(2, '0')}-${String(dobParsed.d).padStart(2, '0')}`
        : null

      const phoneMainRaw = row['เบอร์หลัก']?.trim() ?? ''
      const phoneAltRaw = row['เบอร์สำรอง']?.trim() ?? ''

      const phoneMainNum = phoneMainRaw.startsWith('+')
        ? phoneMainRaw
        : phoneMainRaw.replace(/^0/, '')
      const phoneAltNum = phoneAltRaw.startsWith('+')
        ? phoneAltRaw
        : phoneAltRaw.replace(/^0/, '')

      const phone_main = buildPhone({
        countryCode: phoneMainRaw.startsWith('+') ? '' : '+66',
        number: phoneMainNum,
      })
      const phone_alt = buildPhone({
        countryCode: phoneAltRaw.startsWith('+') ? '' : '+66',
        number: phoneAltNum,
      })

      const emailRaw = row['Email']?.trim() ?? ''
      const email = emailRaw.includes('@') ? emailRaw : null

      const { error } = await (supabase as any).from('members').insert({
        member_code: memberCode,
        branch_id: branch.id,
        nationality_type: row['ประเภท']?.trim().toLowerCase() as 'thai' | 'foreign',
        first_name: row['ชื่อ']?.trim() ?? '',
        middle_name: row['ชื่อกลาง']?.trim() || null,
        last_name: row['นามสกุล']?.trim() ?? '',
        nickname: row['ชื่อเล่น']?.trim() || null,
        gender: row['เพศ']?.trim() || null,
        nationality: row['สัญชาติ']?.trim() || null,
        date_of_birth: dob,
        id_number: row['เลขบัตร/พาสปอร์ต']?.trim() || null,
        phone_main,
        phone_alt,
        email,
        line_id: row['LineID']?.trim() || null,
        facebook: row['Facebook']?.trim() || null,
        address_no: row['บ้านเลขที่']?.trim() || null,
        address_lane: row['ซอย']?.trim() || null,
        address_moo: row['หมู่']?.trim() || null,
        address_road: row['ถนน']?.trim() || null,
        address_tambon: row['ตำบล']?.trim() || null,
        address_amphoe: row['อำเภอ']?.trim() || null,
        address_province: row['จังหวัด']?.trim() || null,
        address_zip: row['รหัสไปรษณีย์']?.trim() || null,
        medical_conditions: parseTags(row['โรคประจำตัว'] ?? '').join(', ') || null,
        allergies: parseTags(row['แพ้ยา/อาหาร'] ?? '').join(', ') || null,
      })

      if (error) {
        showError(`แถว ${i + 2}: ${error.message}`)
        setImporting(false)
        return
      }
      setProgress(i + 1)
    }

    setDone(true)
    setImporting(false)
  }, [rows, errors, resolveBranch, supabase, showError])

  if (allowed === null) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
        กำลังโหลด…
      </div>
    )
  }

  if (allowed === false) {
    return (
      <div className="flex items-center justify-center h-64 text-red-500 text-sm">
        ไม่มีสิทธิ์เข้าถึงหน้านี้
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <header className="border-b border-gray-200 pb-4">
        <h1 className="text-xl font-semibold text-gray-900">นำเข้า HN (Import Members)</h1>
        <p className="text-sm text-gray-500 mt-1">นำเข้าข้อมูลสมาชิกจากไฟล์ Excel (.xlsx)</p>
      </header>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => downloadTemplate('hn_template.xlsx', HEADERS, SAMPLE_ROWS)}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <Download className="h-4 w-4" />
          Download Template
        </button>

        <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 focus-within:ring-2 focus-within:ring-indigo-500">
          <Upload className="h-4 w-4" />
          เลือกไฟล์ .xlsx
          <input
            type="file"
            accept=".xlsx"
            className="sr-only"
            onChange={handleFile}
            disabled={importing}
          />
        </label>
      </div>

      {errors.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-1">
          <div className="flex items-center gap-2 text-red-700 font-medium text-sm mb-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            พบข้อผิดพลาด {errors.length} รายการ — แก้ไขแล้วอัปโหลดใหม่
          </div>
          <ul className="space-y-0.5 max-h-48 overflow-y-auto">
            {errors.map((e, i) => (
              <li key={i} className="text-xs text-red-600">• {e}</li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && errors.length === 0 && (
        <div className="space-y-4">
          <div className="rounded-lg border border-gray-200 overflow-hidden">
            <div className="bg-gray-50 px-4 py-2 text-xs font-medium text-gray-600 border-b border-gray-200">
              Preview (5 แถวแรก จากทั้งหมด {rows.length} แถว)
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="bg-gray-50">
                    {HEADERS.slice(0, 10).map(h => (
                      <th key={h} className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap border-r border-gray-100 last:border-0">
                        {h}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-left font-medium text-gray-400">…</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.slice(0, 5).map((row, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      {HEADERS.slice(0, 10).map(h => (
                        <td key={h} className="px-3 py-2 text-gray-900 whitespace-nowrap border-r border-gray-100 last:border-0 max-w-[120px] truncate">
                          {row[h] ?? ''}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-gray-400">…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <button
            type="button"
            onClick={doImport}
            disabled={importing}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {importing ? 'กำลังนำเข้า…' : `นำเข้า ${rows.length} รายการ`}
          </button>
        </div>
      )}

      {importing && progress > 0 && (
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-gray-600">
            <span>กำลังนำเข้า…</span>
            <span>{progress} / {rows.length}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
            <div
              className="h-full bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${Math.round((progress / rows.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {done && (
        <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
          นำเข้าสำเร็จ {rows.length} รายการ
        </div>
      )}
    </div>
  )
}
