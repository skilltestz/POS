'use client'

import { useMemo, useState } from 'react'
import { Wrench, Check, Copy, Database, Lightbulb } from 'lucide-react'
import { SOURCE_PAGES, type SourcePage, type FieldDef } from './_config'
import { V2Builder } from './_v2_builder'
import { V3Live } from './_v3_live'

type Scope = 'General' | 'Backoffice'
type Granularity = 'tx' | 'item'
type Mode = 'v1' | 'v2' | 'v3'

function slugify(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '-').replace(/^-+|-+$/g, '') || 'report'
}

function buildPrompt(opts: {
  source: SourcePage
  reportName: string
  scope: Scope
  granularity: Granularity
  statuses: string[]
  cashOnly: boolean
  exportXlsx: boolean
  fields: FieldDef[]
}): string {
  const { source, reportName, scope, granularity, statuses, cashOnly, exportXlsx, fields } = opts
  const cat = scope.toLowerCase()
  const slug = slugify(reportName)
  const scopeRule = scope === 'General'
    ? 'General → เห็นเฉพาะตัวเอง: filter created_by = currentUser.id (POS: created_by ; OPD/JO/Members: created_by). Seller match: staff_name = users.username ของ user ปัจจุบัน'
    : 'Backoffice → เห็นทุกคน/ทุกสาขา: ไม่กรอง creator; group/แตกตาม seller/branch ตามต้องการ'
  const fieldLines = fields.map(f => `  - ${f.label} [${f.source}]${f.granularity === 'item' ? ' (item-level)' : ''}${f.cross ? ' (cross-source join)' : ''}${f.future ? ' (ยังไม่มี data)' : ''}`).join('\n')
  const statusLine = source.statuses.length === 0
    ? '  - (source นี้ไม่มี status)'
    : statuses.length > 0
      ? `  - status IN (${statuses.map(s => `'${s}'`).join(', ')})`
      : '  - ทุก status'

  return `สร้าง report ใหม่ใน Clinic-CRM (Next.js App Router + Supabase).

Path: app/(backend)/backend/reports/${cat}/${slug}/page.tsx
ชื่อ Report: ${reportName}
Source page: ${source.label}
Tables: ${source.tables.join(', ')}

Scope: ${scopeRule}

Filters:
${statusLine}
${cashOnly ? '  - payment เฉพาะ cash/credit/transfer (ตัด wallet + complimentary) ด้วย cashRatio' : '  - รวมทุก payment'}

Granularity: ${granularity === 'item' ? 'row ละ item (1 row = 1 transaction_item / job_order_item ; field ระดับ TX ซ้ำได้ตาม row)' : 'row ละ transaction (field ระดับ item ให้ aggregate: join ด้วย comma หรือ sum)'}

Columns ที่ต้องการ:
${fieldLines}

กฎคำนวณ (ถ้ามี seller/มูลค่า):
  - ใช้ helper computeSellerValues(tx) จาก app/(backend)/backend/reports/_components/report-utils.ts
  - สูตร: billRatio = total/subtotal ; cashRatio = cash_paid/allPaid ; itemCash = item.subtotal × billRatio × cashRatio ; value = Σ itemCash × share_pct/100
  - seller match ด้วย staff_name (transaction_item_staff.staff_id เป็น NULL)
  - ทศนิยม 4 หลัก, แสดง 2 หลัก

UI: ใช้ ReportShell + Th/Td จาก app/(backend)/backend/reports/_components/ReportShell ; date range + ปุ่ม Search ; helper fmt/fmtDate/toISO/currentMonthRange จาก report-utils
Export XLSX: ${exportXlsx ? 'ต้องการ (ใช้ xlsx เหมือน report เดิม)' : 'ไม่ต้องการ'}
ลงทะเบียน nav: เพิ่มใน app/(backend)/layout.tsx ใต้ group "${scope} Report"

Void/Convert: status='voided' → filter confirmed ตัดออกเอง ; wallet convert → cashRatio ตัดออกเอง (ไม่ต้อง logic พิเศษ)`
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
        active ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-500 hover:border-indigo-400'
      }`}>
      {children}
    </button>
  )
}

export default function ReportBuilderPage() {
  const [mode, setMode] = useState<Mode>('v1')
  const [sourceId, setSourceId] = useState(SOURCE_PAGES[0].id)
  const source = useMemo(() => SOURCE_PAGES.find(s => s.id === sourceId)!, [sourceId])

  const [reportName, setReportName] = useState('')
  const [scope, setScope] = useState<Scope>('General')
  const [granularity, setGranularity] = useState<Granularity>('item')
  const [statuses, setStatuses] = useState<Set<string>>(new Set(SOURCE_PAGES[0].statuses.slice(0, 1)))
  const [cashOnly, setCashOnly] = useState(true)
  const [exportXlsx, setExportXlsx] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [copied, setCopied] = useState(false)

  const toggleField = (key: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })
  }

  const toggleStatus = (s: string) => {
    setStatuses(prev => {
      const next = new Set(prev)
      if (next.has(s)) next.delete(s); else next.add(s)
      return next
    })
  }

  const onPickSource = (id: string) => {
    setSourceId(id)
    setSelected(new Set())
    const next = SOURCE_PAGES.find(s => s.id === id)!
    setStatuses(new Set(next.statuses.slice(0, 1)))
  }

  const chosenFields = source.fields.filter(f => selected.has(f.key))
  const prompt = useMemo(() => buildPrompt({
    source, reportName: reportName || '(ตั้งชื่อ report)', scope, granularity,
    statuses: [...statuses], cashOnly, exportXlsx, fields: chosenFields,
  }), [source, reportName, scope, granularity, statuses, cashOnly, exportXlsx, chosenFields])

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(prompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">

      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-indigo-100 rounded-2xl">
          <Wrench size={22} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-gray-900">Report Builder</h1>
          <p className="text-sm text-gray-400">เลือก source + field → gen prompt สำหรับสั่งสร้าง report (ใช้ได้แม้ /clear)</p>
        </div>
      </div>

      {/* Mode toggle */}
      <div className="flex border border-gray-200 rounded-2xl p-1 bg-gray-50 self-start">
        <button onClick={() => setMode('v1')}
          className={`rounded-xl px-4 py-1.5 text-xs font-bold transition-colors ${
            mode === 'v1' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
          }`}>
          V1 · Quick Build
        </button>
        <button onClick={() => setMode('v2')}
          className={`rounded-xl px-4 py-1.5 text-xs font-bold transition-colors ${
            mode === 'v2' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'
          }`}>
          V2 · Tool Builder
        </button>
        <button onClick={() => setMode('v3')}
          className={`rounded-xl px-4 py-1.5 text-xs font-bold transition-colors ${
            mode === 'v3' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'
          }`}>
          V3 · Live
        </button>
      </div>

      {mode !== 'v3' && (
      <>
      {/* STEP 1 — Source */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">1 · เลือกหน้า Source</p>
        <div className="flex flex-wrap gap-2">
          {SOURCE_PAGES.map(s => (
            <Chip key={s.id} active={s.id === sourceId} onClick={() => onPickSource(s.id)}>{s.label}</Chip>
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500">{source.desc}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {source.tables.map(t => (
            <span key={t} className="inline-flex items-center gap-1 text-[10px] font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
              <Database size={9} />{t}
            </span>
          ))}
        </div>
      </section>

      {/* Report ideas */}
      <section className="bg-amber-50 rounded-2xl border border-amber-100 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb size={15} className="text-amber-500" />
          <p className="text-xs font-bold text-amber-700 uppercase tracking-wide">Report ที่ทำได้จาก source นี้</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {source.reports.map(r => (
            <button key={r.name} onClick={() => { setReportName(r.name); setScope(r.category) }}
              className="text-left rounded-xl bg-white border border-amber-100 px-3 py-2 hover:border-amber-300 transition-colors">
              <div className="flex items-center gap-2">
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${r.category === 'General' ? 'bg-indigo-100 text-indigo-600' : 'bg-emerald-100 text-emerald-600'}`}>{r.category}</span>
                <span className="text-xs font-semibold text-gray-800">{r.name}</span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">{r.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* STEP 2 — Options */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">2 · ตั้งค่า Report</p>

        <div>
          <label className="text-xs font-semibold text-gray-500 block mb-1">ชื่อ Report</label>
          <input value={reportName} onChange={e => setReportName(e.target.value)}
            placeholder="เช่น รายการขายของฉัน"
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>

        <div className="flex flex-wrap gap-6">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Scope</p>
            <div className="flex gap-2">
              <Chip active={scope === 'General'} onClick={() => setScope('General')}>General (ตัวเอง)</Chip>
              <Chip active={scope === 'Backoffice'} onClick={() => setScope('Backoffice')}>Backoffice (ทุกคน)</Chip>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Granularity</p>
            <div className="flex gap-2">
              <Chip active={granularity === 'item'} onClick={() => setGranularity('item')}>row ละ item</Chip>
              <Chip active={granularity === 'tx'} onClick={() => setGranularity('tx')}>row ละ TX</Chip>
            </div>
          </div>
        </div>

        {source.statuses.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Status (เลือกได้หลายตัว)</p>
            <div className="flex flex-wrap gap-2">
              {source.statuses.map(s => (
                <Chip key={s} active={statuses.has(s)} onClick={() => toggleStatus(s)}>{s}</Chip>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer">
            <input type="checkbox" checked={cashOnly} onChange={e => setCashOnly(e.target.checked)} className="accent-indigo-600" />
            ตัด Wallet/Comp (cashRatio)
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer">
            <input type="checkbox" checked={exportXlsx} onChange={e => setExportXlsx(e.target.checked)} className="accent-indigo-600" />
            Export XLSX
          </label>
        </div>
      </section>
      </>
      )}

      {/* V1: Steps 3 & 4 */}
      {mode === 'v1' && (
        <>
          <section className="bg-white rounded-2xl border border-gray-200 p-5">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">3 · เลือก Columns ({chosenFields.length})</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {source.fields.map(f => {
                const on = selected.has(f.key)
                return (
                  <button key={f.key} onClick={() => toggleField(f.key)}
                    className={`text-left rounded-xl border px-3 py-2 transition-colors ${on ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <div className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded flex items-center justify-center ${on ? 'bg-indigo-600' : 'border border-gray-300'}`}>
                        {on && <Check size={11} className="text-white" />}
                      </span>
                      <span className="text-xs font-semibold text-gray-800">{f.label}</span>
                      {f.granularity === 'item' && <span className="text-[9px] font-bold text-purple-500 bg-purple-50 px-1 rounded">item</span>}
                      {f.cross && <span className="text-[9px] font-bold text-blue-500 bg-blue-50 px-1 rounded">cross</span>}
                      {f.future && <span className="text-[9px] font-bold text-gray-400 bg-gray-100 px-1 rounded">future</span>}
                    </div>
                    <p className="text-[10px] text-gray-400 font-mono mt-0.5 ml-6 truncate">{f.source}</p>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-gray-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">4 · Prompt (copy ไปสั่งสร้าง report)</p>
              <button onClick={copyPrompt}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors">
                {copied ? <><Check size={13} /> คัดลอกแล้ว</> : <><Copy size={13} /> Copy</>}
              </button>
            </div>
            <pre className="bg-gray-900 rounded-xl p-4 text-[11px] font-mono text-gray-300 leading-relaxed overflow-x-auto whitespace-pre-wrap">{prompt}</pre>
          </section>
        </>
      )}

      {/* V2: Tool Builder */}
      {mode === 'v2' && (
        <V2Builder
          source={source}
          reportName={reportName}
          scope={scope}
          granularity={granularity}
          statuses={statuses}
          cashOnly={cashOnly}
          exportXlsx={exportXlsx}
        />
      )}

      {/* V3: Live */}
      {mode === 'v3' && <V3Live />}

    </div>
  )
}
