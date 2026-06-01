'use client'

import { useState, useMemo } from 'react'
import { X, ArrowUp, ArrowDown, Copy, Check, Code2, Calculator, Pencil } from 'lucide-react'
import { type SourcePage } from './_config'

type FormulaOp = 'concat' | 'add' | 'subtract' | 'multiply' | 'divide' | 'custom'
type Scope = 'General' | 'Backoffice'
type Granularity = 'tx' | 'item'

interface ComputedCol {
  id: string
  label: string
  op: FormulaOp
  fieldAKey: string
  fieldBKey: string
  separator: string
  customExpr: string
}

type CanvasItem =
  | { kind: 'field'; key: string }
  | { kind: 'computed'; id: string }

export interface V2Props {
  source: SourcePage
  reportName: string
  scope: Scope
  granularity: Granularity
  statuses: Set<string>
  cashOnly: boolean
  exportXlsx: boolean
}

const OP_LABELS: Record<FormulaOp, string> = {
  concat: 'Concat string',
  add: 'บวก (+)',
  subtract: 'ลบ (−)',
  multiply: 'คูณ (×)',
  divide: 'หาร (÷)',
  custom: 'Custom expression',
}

const OP_SYM: Record<FormulaOp, string> = {
  concat: '＋', add: '+', subtract: '−', multiply: '×', divide: '÷', custom: 'fx',
}

function slugify(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '-').replace(/^-+|-+$/g, '') || 'report'
}

function buildJson(opts: V2Props & { canvas: CanvasItem[]; computed: ComputedCol[] }) {
  const { source, reportName, scope, granularity, statuses, cashOnly, exportXlsx, canvas, computed } = opts
  const fMap = Object.fromEntries(source.fields.map(f => [f.key, f]))
  const cMap = Object.fromEntries(computed.map(c => [c.id, c]))

  const columns = canvas.map((item, idx) => {
    if (item.kind === 'field') {
      const f = fMap[item.key]
      if (!f) return null
      return { order: idx + 1, type: 'field', key: f.key, label: f.label, source: f.source, granularity: f.granularity }
    }
    const c = cMap[item.id]
    if (!c) return null
    const fA = fMap[c.fieldAKey]
    const fB = c.fieldBKey ? fMap[c.fieldBKey] : null
    const expr = c.op === 'custom'
      ? c.customExpr || '…'
      : c.op === 'concat'
      ? `${fA?.label ?? c.fieldAKey} + "${c.separator}" + ${(fB?.label ?? c.fieldBKey) || '…'}`
      : `${fA?.label ?? c.fieldAKey} ${OP_SYM[c.op]} ${(fB?.label ?? c.fieldBKey) || '…'}`
    return {
      order: idx + 1, type: 'computed', label: c.label, formula: c.op, expression: expr,
      fieldA: fA ? { key: fA.key, source: fA.source } : c.fieldAKey,
      ...(fB ? { fieldB: { key: fB.key, source: fB.source } } : {}),
      ...(c.op === 'concat' ? { separator: c.separator } : {}),
      ...(c.op === 'custom' ? { customExpr: c.customExpr } : {}),
    }
  }).filter(Boolean)

  return {
    reportName: reportName || '(ยังไม่ตั้งชื่อ)',
    path: `app/(backend)/backend/reports/${scope.toLowerCase()}/${slugify(reportName)}/page.tsx`,
    source: { id: source.id, label: source.label, tables: source.tables },
    config: {
      scope, granularity,
      filters: { statuses: statuses.size > 0 ? [...statuses] : 'all', cashOnly },
      exportXlsx,
    },
    columns,
    implementation: {
      ui: 'ReportShell + Th/Td',
      helpers: 'computeSellerValues / fmt / fmtDate จาก _components/report-utils.ts',
      note: 'computed columns → implement as JS expression ใน render row',
    },
  }
}

export function V2Builder(props: V2Props) {
  const { source } = props

  const [canvas, setCanvas] = useState<CanvasItem[]>([])
  const [computed, setComputed] = useState<ComputedCol[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [fLabel, setFLabel] = useState('')
  const [fOp, setFOp] = useState<FormulaOp>('concat')
  const [fFieldA, setFFieldA] = useState('')
  const [fFieldB, setFFieldB] = useState('')
  const [fSep, setFSep] = useState(' | ')
  const [fCustom, setFCustom] = useState('')
  const [copied, setCopied] = useState(false)

  const fMap = useMemo(() => Object.fromEntries(source.fields.map(f => [f.key, f])), [source])
  const cMap = useMemo(() => Object.fromEntries(computed.map(c => [c.id, c])), [computed])

  const onCanvasKeys = useMemo(() => {
    const s = new Set<string>()
    for (const item of canvas) if (item.kind === 'field') s.add(item.key)
    return s
  }, [canvas])

  const addField = (key: string) => {
    if (onCanvasKeys.has(key)) return
    setCanvas(prev => [...prev, { kind: 'field', key }])
  }

  const removeItem = (idx: number) => {
    const item = canvas[idx]
    if (item.kind === 'computed') setComputed(prev => prev.filter(c => c.id !== item.id))
    setCanvas(prev => prev.filter((_, i) => i !== idx))
  }

  const moveItem = (idx: number, dir: -1 | 1) => {
    const next = idx + dir
    if (next < 0 || next >= canvas.length) return
    setCanvas(prev => {
      const arr = [...prev]
      ;[arr[idx], arr[next]] = [arr[next], arr[idx]]
      return arr
    })
  }

  const openForm = (id?: string) => {
    if (id) {
      const c = cMap[id]
      if (!c) return
      setEditingId(id); setFLabel(c.label); setFOp(c.op)
      setFFieldA(c.fieldAKey); setFFieldB(c.fieldBKey)
      setFSep(c.separator); setFCustom(c.customExpr)
    } else {
      setEditingId(null); setFLabel(''); setFOp('concat')
      setFFieldA(source.fields[0]?.key ?? ''); setFFieldB(source.fields[1]?.key ?? '')
      setFSep(' | '); setFCustom('')
    }
    setShowForm(true)
  }

  const saveFormula = () => {
    if (!fLabel.trim() || !fFieldA) return
    const col: ComputedCol = {
      id: editingId ?? `comp_${Date.now()}`,
      label: fLabel, op: fOp, fieldAKey: fFieldA,
      fieldBKey: fFieldB, separator: fSep, customExpr: fCustom,
    }
    if (editingId) {
      setComputed(prev => prev.map(c => c.id === editingId ? col : c))
    } else {
      setComputed(prev => [...prev, col])
      setCanvas(prev => [...prev, { kind: 'computed', id: col.id }])
    }
    setShowForm(false); setEditingId(null)
  }

  const getLabel = (item: CanvasItem) =>
    item.kind === 'field' ? (fMap[item.key]?.label ?? item.key) : (cMap[item.id]?.label ?? item.id)

  const getSub = (item: CanvasItem): string => {
    if (item.kind === 'field') return fMap[item.key]?.source ?? ''
    const c = cMap[item.id]
    if (!c) return ''
    const a = fMap[c.fieldAKey]?.label ?? c.fieldAKey
    const b = c.fieldBKey ? (fMap[c.fieldBKey]?.label ?? c.fieldBKey) : '…'
    return c.op === 'custom' ? c.customExpr : c.op === 'concat' ? `concat(${a}, ${b})` : `${a} ${OP_SYM[c.op]} ${b}`
  }

  const previewExpr = useMemo(() => {
    if (!fFieldA) return ''
    const a = fMap[fFieldA]?.label ?? fFieldA
    const b = fFieldB ? (fMap[fFieldB]?.label ?? fFieldB) : '…'
    if (fOp === 'custom') return fCustom || '…'
    if (fOp === 'concat') return `concat(${a} + "${fSep}" + ${b})`
    return `${a} ${OP_SYM[fOp]} ${b}`
  }, [fOp, fFieldA, fFieldB, fSep, fCustom, fMap])

  const jsonStr = useMemo(() =>
    JSON.stringify(buildJson({ ...props, canvas, computed }), null, 2),
    [props, canvas, computed]
  )

  const copy = async () => {
    await navigator.clipboard.writeText(jsonStr)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="space-y-4">
      {/* Column Builder */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">
            3 · Column Builder ({canvas.length})
          </p>
          <button onClick={() => openForm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 transition-colors">
            <Calculator size={13} /> + Formula Column
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Available fields */}
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">
              Fields — {source.label}
            </p>
            <div className="space-y-1 max-h-80 overflow-y-auto pr-1">
              {source.fields.map(f => {
                const added = onCanvasKeys.has(f.key)
                return (
                  <button key={f.key} onClick={() => addField(f.key)} disabled={added}
                    className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                      added
                        ? 'border-gray-100 bg-gray-50 text-gray-300 cursor-default'
                        : 'border-gray-200 hover:border-violet-300 hover:bg-violet-50'
                    }`}>
                    <div className="flex items-center gap-1.5">
                      <span className={`font-semibold ${added ? 'text-gray-300' : 'text-gray-800'}`}>{f.label}</span>
                      {f.granularity === 'item' && (
                        <span className="text-[8px] bg-purple-100 text-purple-600 px-1 rounded font-bold">item</span>
                      )}
                      {f.future && (
                        <span className="text-[8px] bg-gray-100 text-gray-400 px-1 rounded">future</span>
                      )}
                      {added && (
                        <span className="ml-auto text-[8px] bg-indigo-100 text-indigo-500 px-1 rounded">✓ added</span>
                      )}
                    </div>
                    <p className="text-[10px] text-gray-400 font-mono mt-0.5 truncate">{f.source}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Canvas */}
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">Column Order</p>
            {canvas.length === 0 ? (
              <div className="border-2 border-dashed border-gray-200 rounded-xl h-32 flex items-center justify-center text-xs text-gray-400">
                คลิก field ทางซ้าย หรือสร้าง Formula Column
              </div>
            ) : (
              <div className="space-y-1 max-h-80 overflow-y-auto pr-1">
                {canvas.map((item, idx) => {
                  const isComp = item.kind === 'computed'
                  return (
                    <div key={isComp ? item.id : item.key}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isComp ? 'border-violet-200 bg-violet-50' : 'border-gray-200 bg-white'
                      }`}>
                      <span className={`shrink-0 w-6 text-center text-[9px] font-bold px-1 py-0.5 rounded ${
                        isComp ? 'bg-violet-200 text-violet-700' : 'bg-gray-100 text-gray-500'
                      }`}>
                        {isComp ? 'fx' : idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-gray-800 truncate">{getLabel(item)}</div>
                        <div className="text-[10px] text-gray-400 font-mono truncate">{getSub(item)}</div>
                      </div>
                      <div className="shrink-0 flex items-center gap-0.5">
                        {isComp && (
                          <button onClick={() => openForm(item.id)}
                            className="p-0.5 text-violet-400 hover:text-violet-700">
                            <Pencil size={11} />
                          </button>
                        )}
                        <button onClick={() => moveItem(idx, -1)} disabled={idx === 0}
                          className="p-0.5 text-gray-300 hover:text-gray-600 disabled:opacity-20">
                          <ArrowUp size={11} />
                        </button>
                        <button onClick={() => moveItem(idx, 1)} disabled={idx === canvas.length - 1}
                          className="p-0.5 text-gray-300 hover:text-gray-600 disabled:opacity-20">
                          <ArrowDown size={11} />
                        </button>
                        <button onClick={() => removeItem(idx)}
                          className="p-0.5 text-gray-300 hover:text-red-500">
                          <X size={11} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Formula Form */}
      {showForm && (
        <section className="bg-violet-50 rounded-2xl border border-violet-200 p-5">
          <p className="text-xs font-bold text-violet-600 uppercase tracking-wide mb-4">
            {editingId ? 'Edit Formula Column' : 'New Formula Column'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">ชื่อ Column</label>
              <input value={fLabel} onChange={e => setFLabel(e.target.value)}
                placeholder="เช่น ยอดสุทธิ, ชื่อเต็ม"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Operation</label>
              <select value={fOp} onChange={e => setFOp(e.target.value as FormulaOp)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500">
                {(Object.entries(OP_LABELS) as [FormulaOp, string][]).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">
                {fOp === 'custom' ? 'Field อ้างอิง (A)' : 'Field A'}
              </label>
              <select value={fFieldA} onChange={e => setFFieldA(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500">
                <option value="">— เลือก field —</option>
                {source.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </div>
            {fOp !== 'custom' && (
              <div>
                <label className="text-xs font-semibold text-gray-600 block mb-1">Field B</label>
                <select value={fFieldB} onChange={e => setFFieldB(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500">
                  <option value="">— เลือก field —</option>
                  {source.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
                </select>
              </div>
            )}
            {fOp === 'concat' && (
              <div>
                <label className="text-xs font-semibold text-gray-600 block mb-1">Separator</label>
                <input value={fSep} onChange={e => setFSep(e.target.value)}
                  placeholder='เช่น " | " หรือ " - "'
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
            )}
            {fOp === 'custom' && (
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-gray-600 block mb-1">Expression</label>
                <input value={fCustom} onChange={e => setFCustom(e.target.value)}
                  placeholder="เช่น (fieldA / fieldB) * 100  หรือ  fieldA > 0 ? fieldA : 0"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
            )}
          </div>

          {fLabel && fFieldA && (
            <div className="mt-3 rounded-lg bg-white border border-violet-200 px-3 py-2 text-xs font-mono text-violet-700">
              <span className="text-violet-400 mr-1">preview:</span>
              {fLabel} = {previewExpr}
            </div>
          )}

          <div className="flex gap-2 mt-4">
            <button onClick={saveFormula} disabled={!fLabel.trim() || !fFieldA}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-40 transition-colors">
              {editingId ? 'Update' : 'Add Column'}
            </button>
            <button onClick={() => { setShowForm(false); setEditingId(null) }}
              className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors">
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* JSON Output */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Code2 size={14} className="text-gray-400" />
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">4 · JSON Prompt</p>
            <span className="text-[10px] text-gray-400">copy ไปสั่งสร้าง report พร้อม computed columns</span>
          </div>
          <button onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors">
            {copied ? <><Check size={13} /> คัดลอกแล้ว</> : <><Copy size={13} /> Copy JSON</>}
          </button>
        </div>
        <pre className="bg-gray-900 rounded-xl p-4 text-[11px] font-mono text-gray-300 leading-relaxed overflow-x-auto whitespace-pre-wrap max-h-[420px] overflow-y-auto">
          {jsonStr}
        </pre>
      </section>
    </div>
  )
}
