'use client'

import { useMemo, useState } from 'react'
import {
  DndContext, useDraggable, useDroppable, closestCenter,
  PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, useSortable, verticalListSortingStrategy, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { createClient } from '@/lib/supabase-browser'
import { useBranch } from '@/lib/branch-context'
import { useAlert } from '@/lib/alert-context'
import { fmt, fmtDate, currentMonthRange } from '../_components/report-utils'
import {
  DATASETS, findDataset, type DatasetDef, type DatasetColumn,
  type FlatRow, type Primitive, type Granularity,
} from './_v3_datasets'
import {
  GripVertical, X, Play, Calculator, GitBranch, Code2, Copy, Check, Database, Pencil, Loader2,
} from 'lucide-react'

const SAMPLE_LIMIT = 10

// ─── Canvas column model ──────────────────────────────────────────────────────

type ColRef = { kind: 'col'; key: string } | { kind: 'lit'; value: string }
type MathOp = 'add' | 'sub' | 'mul' | 'div' | 'concat'
type Cmp = 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte'

interface FieldCol { id: string; type: 'field'; key: string; label: string }
interface ComputedCol { id: string; type: 'computed'; label: string; op: MathOp; a: ColRef; b: ColRef; sep: string }
interface CondCol {
  id: string; type: 'conditional'; label: string
  left: ColRef; cmp: Cmp; right: ColRef; thenRef: ColRef; elseRef: ColRef
}
type CanvasCol = FieldCol | ComputedCol | CondCol

const MATH_SYM: Record<MathOp, string> = { add: '+', sub: '−', mul: '×', div: '÷', concat: '＋str' }
const CMP_SYM: Record<Cmp, string> = { eq: '=', ne: '≠', gt: '>', lt: '<', gte: '≥', lte: '≤' }

// ─── Resolver ──────────────────────────────────────────────────────────────────

function refValue(ref: ColRef, row: FlatRow, resolved: Record<string, Primitive>): Primitive {
  if (ref.kind === 'lit') {
    const n = Number(ref.value)
    return ref.value !== '' && !isNaN(n) ? n : ref.value
  }
  if (ref.key in resolved) return resolved[ref.key]
  return row[ref.key] ?? null
}

function asNum(v: Primitive): number {
  return typeof v === 'number' ? v : Number(v ?? 0) || 0
}

function compare(l: Primitive, cmp: Cmp, r: Primitive): boolean {
  if (cmp === 'eq') return String(l) === String(r) || asNum(l) === asNum(r)
  if (cmp === 'ne') return !(String(l) === String(r) || asNum(l) === asNum(r))
  const a = asNum(l), b = asNum(r)
  if (cmp === 'gt') return a > b
  if (cmp === 'lt') return a < b
  if (cmp === 'gte') return a >= b
  return a <= b
}

function resolveCol(col: CanvasCol, row: FlatRow, resolved: Record<string, Primitive>): Primitive {
  if (col.type === 'field') return row[col.key] ?? null
  if (col.type === 'computed') {
    const a = refValue(col.a, row, resolved)
    const b = refValue(col.b, row, resolved)
    if (col.op === 'concat') return `${a ?? ''}${col.sep}${b ?? ''}`
    const na = asNum(a), nb = asNum(b)
    if (col.op === 'add') return Math.round((na + nb) * 10000) / 10000
    if (col.op === 'sub') return Math.round((na - nb) * 10000) / 10000
    if (col.op === 'mul') return Math.round((na * nb) * 10000) / 10000
    return nb === 0 ? null : Math.round((na / nb) * 10000) / 10000
  }
  // conditional
  const hit = compare(refValue(col.left, row, resolved), col.cmp, refValue(col.right, row, resolved))
  return refValue(hit ? col.thenRef : col.elseRef, row, resolved)
}

function resolveRows(cols: CanvasCol[], rows: FlatRow[]): Record<string, Primitive>[] {
  return rows.map(row => {
    const resolved: Record<string, Primitive> = {}
    for (const c of cols) resolved[c.id] = resolveCol(c, row, resolved)
    return resolved
  })
}

// ─── DnD pieces ──────────────────────────────────────────────────────────────

function PaletteField({ col, disabled, onAdd }: { col: DatasetColumn; disabled: boolean; onAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `palette:${col.key}`, disabled })
  return (
    <div ref={setNodeRef} {...attributes} {...listeners}
      onClick={() => { if (!disabled) onAdd() }}
      title="คลิกเพื่อเพิ่ม หรือ ลากไปวาง"
      className={`rounded-lg border px-3 py-2 text-xs select-none ${
        disabled ? 'border-gray-100 bg-gray-50 text-gray-300 cursor-default'
          : `border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 cursor-grab ${isDragging ? 'opacity-40' : ''}`
      }`}>
      <div className="flex items-center gap-1.5">
        <GripVertical size={11} className={disabled ? 'text-gray-200' : 'text-gray-300'} />
        <span className={`font-semibold ${disabled ? 'text-gray-300' : 'text-gray-800'}`}>{col.label}</span>
        {col.granularity === 'item' && <span className="text-[8px] bg-purple-100 text-purple-600 px-1 rounded font-bold">item</span>}
        {disabled && <span className="ml-auto text-[8px] text-indigo-400">✓</span>}
      </div>
      <p className="text-[10px] text-gray-400 font-mono mt-0.5 ml-4 truncate">{col.table}.{col.key}</p>
    </div>
  )
}

function CanvasCard({ col, idx, subtitle, badge, onEdit, onRemove }: {
  col: CanvasCol; idx: number; subtitle: string; badge: string
  onEdit?: () => void; onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }
  const tone = col.type === 'computed' ? 'violet' : col.type === 'conditional' ? 'amber' : 'gray'
  return (
    <div ref={setNodeRef} style={style}
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs bg-white ${
        tone === 'violet' ? 'border-violet-200' : tone === 'amber' ? 'border-amber-200' : 'border-gray-200'
      }`}>
      <button {...attributes} {...listeners} className="cursor-grab text-gray-300 hover:text-gray-500 shrink-0">
        <GripVertical size={13} />
      </button>
      <span className={`shrink-0 w-7 text-center text-[8px] font-bold px-1 py-0.5 rounded ${
        tone === 'violet' ? 'bg-violet-100 text-violet-700' : tone === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'
      }`}>{badge}</span>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-gray-800 truncate">{idx + 1}. {col.label}</div>
        <div className="text-[10px] text-gray-400 font-mono truncate">{subtitle}</div>
      </div>
      {onEdit && (
        <button onClick={onEdit} className="p-0.5 text-gray-300 hover:text-violet-600 shrink-0"><Pencil size={11} /></button>
      )}
      <button onClick={onRemove} className="p-0.5 text-gray-300 hover:text-red-500 shrink-0"><X size={12} /></button>
    </div>
  )
}

function DropZone({ children, empty }: { children: React.ReactNode; empty: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas-drop' })
  return (
    <div ref={setNodeRef}
      className={`rounded-xl border-2 border-dashed p-2 min-h-[8rem] transition-colors ${
        isOver ? 'border-indigo-400 bg-indigo-50/50' : 'border-gray-200'
      }`}>
      {empty
        ? <div className="h-28 flex items-center justify-center text-xs text-gray-400">ลาก field มาวาง หรือ + Computed / Conditional</div>
        : <div className="space-y-1.5">{children}</div>}
    </div>
  )
}

// ─── Main ──────────────────────────────────────────────────────────────────────

type FormulaForm = {
  edit: string | null; kind: 'computed' | 'conditional'; label: string
  op: MathOp; aRef: ColRef; bRef: ColRef; sep: string
  left: ColRef; cmp: Cmp; right: ColRef; thenRef: ColRef; elseRef: ColRef
}

const blankForm = (kind: 'computed' | 'conditional', firstKey: string): FormulaForm => ({
  edit: null, kind, label: '',
  op: 'mul', aRef: { kind: 'col', key: firstKey }, bRef: { kind: 'lit', value: '' }, sep: ' ',
  left: { kind: 'col', key: firstKey }, cmp: 'eq', right: { kind: 'lit', value: '' },
  thenRef: { kind: 'col', key: firstKey }, elseRef: { kind: 'lit', value: '0' },
})

export function V3Live() {
  const { selectedBranchId } = useBranch()
  const { handleDbError } = useAlert()

  const [datasetId, setDatasetId] = useState(DATASETS[0].id)
  const dataset = useMemo<DatasetDef>(() => findDataset(datasetId)!, [datasetId])
  const [granularity, setGranularity] = useState<Granularity>('item')

  const range = currentMonthRange()
  const [from, setFrom] = useState(range.from)
  const [to, setTo] = useState(range.to)
  const [statuses, setStatuses] = useState<Set<string>>(new Set(dataset.statuses.slice(0, 1)))
  const [branchOnly, setBranchOnly] = useState(false)

  const [canvas, setCanvas] = useState<CanvasCol[]>([])
  const [rawRows, setRawRows] = useState<FlatRow[]>([])
  const [running, setRunning] = useState(false)
  const [ranOnce, setRanOnce] = useState(false)
  const [form, setForm] = useState<FormulaForm | null>(null)
  const [copied, setCopied] = useState(false)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  // columns available for the current granularity (item granularity also shows tx-level)
  const availCols = useMemo(
    () => dataset.columns.filter(c => granularity === 'item' || c.granularity === 'tx'),
    [dataset, granularity],
  )
  const colMeta = useMemo(() => Object.fromEntries(dataset.columns.map(c => [c.key, c])), [dataset])
  const onCanvasFieldKeys = useMemo(() => {
    const s = new Set<string>()
    for (const c of canvas) if (c.type === 'field') s.add(c.key)
    return s
  }, [canvas])

  // ref options for formula dropdowns: dataset columns + earlier canvas columns
  const refOptions = (beforeId: string | null) => {
    const opts: { key: string; label: string }[] = availCols.map(c => ({ key: c.key, label: c.label }))
    for (const c of canvas) {
      if (c.id === beforeId) break
      opts.push({ key: c.id, label: `▸ ${c.label}` })
    }
    return opts
  }

  const onPickDataset = (id: string) => {
    setDatasetId(id)
    setCanvas([]); setRawRows([]); setRanOnce(false)
    const ds = findDataset(id)!
    setStatuses(new Set(ds.statuses.slice(0, 1)))
  }

  const toggleStatus = (s: string) =>
    setStatuses(prev => {
      const n = new Set(prev)
      if (n.has(s)) n.delete(s); else n.add(s)
      return n
    })

  const addField = (key: string, atIdx?: number) => {
    if (onCanvasFieldKeys.has(key)) return
    const meta = colMeta[key]
    const col: FieldCol = { id: `f_${key}_${Date.now()}`, type: 'field', key, label: meta?.label ?? key }
    setCanvas(prev => {
      if (atIdx == null || atIdx >= prev.length) return [...prev, col]
      const arr = [...prev]; arr.splice(atIdx, 0, col); return arr
    })
  }

  const removeCol = (id: string) => setCanvas(prev => prev.filter(c => c.id !== id))

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over) return
    const activeId = String(active.id)
    if (activeId.startsWith('palette:')) {
      const key = activeId.slice('palette:'.length)
      const overId = String(over.id)
      const idx = overId === 'canvas-drop' ? canvas.length : canvas.findIndex(c => c.id === overId)
      addField(key, idx === -1 ? canvas.length : idx)
      return
    }
    if (active.id !== over.id) {
      setCanvas(prev => {
        const oldI = prev.findIndex(c => c.id === active.id)
        const newI = prev.findIndex(c => c.id === over.id)
        if (oldI === -1 || newI === -1) return prev
        return arrayMove(prev, oldI, newI)
      })
    }
  }

  const openFormula = (kind: 'computed' | 'conditional', editId?: string) => {
    const firstKey = availCols[0]?.key ?? ''
    if (editId) {
      const c = canvas.find(x => x.id === editId)
      if (!c || c.type === 'field') return
      if (c.type === 'computed') {
        setForm({ ...blankForm('computed', firstKey), edit: c.id, label: c.label, op: c.op, aRef: c.a, bRef: c.b, sep: c.sep })
      } else {
        setForm({ ...blankForm('conditional', firstKey), edit: c.id, kind: 'conditional', label: c.label,
          left: c.left, cmp: c.cmp, right: c.right, thenRef: c.thenRef, elseRef: c.elseRef })
      }
    } else {
      setForm(blankForm(kind, firstKey))
    }
  }

  const saveFormula = () => {
    if (!form || !form.label.trim()) return
    const id = form.edit ?? `${form.kind}_${Date.now()}`
    const col: CanvasCol = form.kind === 'computed'
      ? { id, type: 'computed', label: form.label, op: form.op, a: form.aRef, b: form.bRef, sep: form.sep }
      : { id, type: 'conditional', label: form.label, left: form.left, cmp: form.cmp, right: form.right, thenRef: form.thenRef, elseRef: form.elseRef }
    setCanvas(prev => form.edit ? prev.map(c => c.id === id ? col : c) : [...prev, col])
    setForm(null)
  }

  const run = async () => {
    if (canvas.length === 0) return
    setRunning(true)
    try {
      const sb = createClient()
      const rows = await dataset.fetch(sb, {
        from, to,
        statuses: [...statuses],
        branchId: branchOnly ? selectedBranchId : null,
        limit: SAMPLE_LIMIT,
      }, granularity)
      setRawRows(rows)
      setRanOnce(true)
    } catch (e) {
      handleDbError(e, `V3 Live — ${dataset.label}`)
    } finally {
      setRunning(false)
    }
  }

  const resolvedRows = useMemo(() => resolveRows(canvas, rawRows), [canvas, rawRows])

  const subtitleOf = (c: CanvasCol): string => {
    const lbl = (r: ColRef) => r.kind === 'lit' ? `"${r.value}"` : (colMeta[r.key]?.label ?? canvas.find(x => x.id === r.key)?.label ?? r.key)
    if (c.type === 'field') return `${colMeta[c.key]?.table ?? ''}.${c.key}`
    if (c.type === 'computed') return c.op === 'concat' ? `concat(${lbl(c.a)}, ${lbl(c.b)})` : `${lbl(c.a)} ${MATH_SYM[c.op]} ${lbl(c.b)}`
    return `IF ${lbl(c.left)} ${CMP_SYM[c.cmp]} ${lbl(c.right)} → ${lbl(c.thenRef)} : ${lbl(c.elseRef)}`
  }

  const exportJson = useMemo(() => JSON.stringify({
    reportName: '(V3 live)',
    dataset: { id: dataset.id, label: dataset.label, tables: dataset.tables },
    config: { granularity, from, to, statuses: [...statuses], branchOnly },
    columns: canvas.map((c, i) => ({ order: i + 1, ...c })),
    note: 'compose ผ่าน V3 Live — Field/Computed/Conditional, lookup ทำใน dataset fetch',
  }, null, 2), [dataset, canvas, granularity, from, to, statuses, branchOnly])

  const copyJson = async () => {
    await navigator.clipboard.writeText(exportJson)
    setCopied(true); setTimeout(() => setCopied(false), 1500)
  }

  const fmtCell = (v: Primitive): string => {
    if (v == null) return '—'
    if (typeof v === 'boolean') return v ? '✓' : '✗'
    if (typeof v === 'number') return fmt(v)
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDate(v)
    return v
  }

  return (
    <div className="space-y-4">
      {/* dataset + granularity */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">1 · Dataset</p>
        <div className="flex flex-wrap gap-2">
          {DATASETS.map(d => (
            <button key={d.id} onClick={() => onPickDataset(d.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                d.id === datasetId ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-500 hover:border-indigo-400'
              }`}>{d.label}</button>
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500">{dataset.desc}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {dataset.tables.map(t => (
            <span key={t} className="inline-flex items-center gap-1 text-[10px] font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
              <Database size={9} />{t}
            </span>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Granularity</p>
            <div className="flex gap-2">
              {(['item', 'tx'] as Granularity[]).map(g => (
                <button key={g} onClick={() => { setGranularity(g); setCanvas([]) }}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold border ${
                    granularity === g ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-500'
                  }`}>{g === 'item' ? 'ราย Item' : 'ราย Transaction'}</button>
              ))}
            </div>
          </div>
          <label className="text-xs text-gray-600">
            <span className="block font-semibold text-gray-500 mb-1.5">จากวันที่</span>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm text-gray-900" />
          </label>
          <label className="text-xs text-gray-600">
            <span className="block font-semibold text-gray-500 mb-1.5">ถึงวันที่</span>
            <input type="date" value={to} onChange={e => setTo(e.target.value)}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm text-gray-900" />
          </label>
          {selectedBranchId && (
            <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer pb-2">
              <input type="checkbox" checked={branchOnly} onChange={e => setBranchOnly(e.target.checked)} className="accent-indigo-600" />
              เฉพาะสาขาปัจจุบัน
            </label>
          )}
        </div>

        {dataset.statuses.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Status</p>
            <div className="flex flex-wrap gap-2">
              {dataset.statuses.map(s => (
                <button key={s} onClick={() => toggleStatus(s)}
                  className={`rounded-full px-3 py-1 text-xs font-bold border ${
                    statuses.has(s) ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-500'
                  }`}>{s}</button>
              ))}
            </div>
          </div>
        )}
      </section>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <section className="bg-white rounded-2xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">2 · Column Builder ({canvas.length})</p>
            <div className="flex gap-2">
              <button onClick={() => openFormula('computed')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700">
                <Calculator size={13} /> Computed
              </button>
              <button onClick={() => openFormula('conditional')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600">
                <GitBranch size={13} /> Conditional
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">Columns — {dataset.label}</p>
              <div className="space-y-1 max-h-96 overflow-y-auto pr-1">
                {availCols.map(c => (
                  <PaletteField key={c.key} col={c} disabled={onCanvasFieldKeys.has(c.key)} onAdd={() => addField(c.key)} />
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">ลำดับ Column (ลากเรียงได้)</p>
              <SortableContext items={canvas.map(c => c.id)} strategy={verticalListSortingStrategy}>
                <DropZone empty={canvas.length === 0}>
                  {canvas.map((c, i) => (
                    <CanvasCard key={c.id} col={c} idx={i} subtitle={subtitleOf(c)}
                      badge={c.type === 'field' ? `${i + 1}` : c.type === 'computed' ? 'fx' : 'if'}
                      onEdit={c.type !== 'field' ? () => openFormula(c.type as 'computed' | 'conditional', c.id) : undefined}
                      onRemove={() => removeCol(c.id)} />
                  ))}
                </DropZone>
              </SortableContext>
            </div>
          </div>
        </section>
      </DndContext>

      {/* formula modal */}
      {form && (
        <FormulaModal
          form={form} setForm={setForm} onSave={saveFormula} onCancel={() => setForm(null)}
          refOptions={refOptions(form.edit)} />
      )}

      {/* run */}
      <div className="flex items-center gap-3">
        <button onClick={run} disabled={canvas.length === 0 || running}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40">
          {running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
          {running ? 'กำลังดึง...' : `Run (ตัวอย่าง ${SAMPLE_LIMIT} แถว)`}
        </button>
        {ranOnce && <span className="text-xs text-gray-400">ได้ {rawRows.length} แถว</span>}
      </div>

      {/* result */}
      {ranOnce && (
        <section className="bg-white rounded-2xl border border-gray-200 p-5 overflow-x-auto">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">3 · ผลลัพธ์ (live)</p>
          {rawRows.length === 0 ? (
            <p className="text-sm text-gray-400">ไม่พบข้อมูลในช่วงที่เลือก</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  {canvas.map(c => (
                    <th key={c.id} className="text-left font-bold text-gray-600 px-3 py-2 whitespace-nowrap">{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resolvedRows.map((r, i) => (
                  <tr key={i} className="border-b border-gray-100 hover:bg-gray-50">
                    {canvas.map(c => (
                      <td key={c.id} className="px-3 py-2 text-gray-800 whitespace-nowrap">{fmtCell(r[c.id])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* json export */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Code2 size={14} className="text-gray-400" />
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">JSON (เก็บไว้ materialize หน้าถาวร)</p>
          </div>
          <button onClick={copyJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
            {copied ? <><Check size={13} /> คัดลอกแล้ว</> : <><Copy size={13} /> Copy JSON</>}
          </button>
        </div>
        <pre className="bg-gray-900 rounded-xl p-4 text-[11px] font-mono text-gray-300 overflow-x-auto whitespace-pre-wrap max-h-72 overflow-y-auto">{exportJson}</pre>
      </section>
    </div>
  )
}

// ─── Formula modal ──────────────────────────────────────────────────────────────

function RefPicker({ label, value, onChange, options }: {
  label: string; value: ColRef; onChange: (r: ColRef) => void; options: { key: string; label: string }[]
}) {
  return (
    <div>
      <label className="text-xs font-semibold text-gray-600 block mb-1">{label}</label>
      <div className="flex gap-1.5">
        <select value={value.kind} onChange={e => onChange(e.target.value === 'lit' ? { kind: 'lit', value: '' } : { kind: 'col', key: options[0]?.key ?? '' })}
          className="rounded-lg border border-gray-300 px-2 py-2 text-xs text-gray-900 w-20">
          <option value="col">Field</option>
          <option value="lit">ค่าคงที่</option>
        </select>
        {value.kind === 'col' ? (
          <select value={value.key} onChange={e => onChange({ kind: 'col', key: e.target.value })}
            className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-xs text-gray-900">
            {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        ) : (
          <input value={value.value} onChange={e => onChange({ kind: 'lit', value: e.target.value })}
            placeholder="เช่น 100 หรือ true"
            className="flex-1 rounded-lg border border-gray-300 px-2.5 py-2 text-xs text-gray-900" />
        )}
      </div>
    </div>
  )
}

function FormulaModal({ form, setForm, onSave, onCancel, refOptions }: {
  form: FormulaForm; setForm: (f: FormulaForm) => void
  onSave: () => void; onCancel: () => void; refOptions: { key: string; label: string }[]
}) {
  const upd = (patch: Partial<FormulaForm>) => setForm({ ...form, ...patch })
  const isComp = form.kind === 'computed'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={e => { if (e.target === e.currentTarget) onCancel() }}>
      <div className={`bg-white rounded-2xl shadow-2xl w-full max-w-lg p-5 ${isComp ? 'border-t-4 border-violet-500' : 'border-t-4 border-amber-500'}`}>
        <p className={`text-xs font-bold uppercase tracking-wide mb-4 ${isComp ? 'text-violet-600' : 'text-amber-600'}`}>
          {form.edit ? 'แก้ไข' : 'เพิ่ม'} {isComp ? 'Computed Column' : 'Conditional Column'}
        </p>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-600 block mb-1">ชื่อ Column</label>
            <input value={form.label} onChange={e => upd({ label: e.target.value })} placeholder="เช่น เรทที่ใช้จริง, ค่ามือสุทธิ"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
          </div>

          {isComp ? (
            <>
              <div>
                <label className="text-xs font-semibold text-gray-600 block mb-1">Operation</label>
                <select value={form.op} onChange={e => upd({ op: e.target.value as MathOp })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900">
                  <option value="add">บวก (+)</option>
                  <option value="sub">ลบ (−)</option>
                  <option value="mul">คูณ (×)</option>
                  <option value="div">หาร (÷)</option>
                  <option value="concat">ต่อ string</option>
                </select>
              </div>
              <RefPicker label="A" value={form.aRef} onChange={r => upd({ aRef: r })} options={refOptions} />
              <RefPicker label="B" value={form.bRef} onChange={r => upd({ bRef: r })} options={refOptions} />
              {form.op === 'concat' && (
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">ตัวคั่น</label>
                  <input value={form.sep} onChange={e => upd({ sep: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="rounded-lg bg-amber-50 border border-amber-100 p-3 space-y-3">
                <p className="text-[11px] font-bold text-amber-700">เงื่อนไข IF</p>
                <RefPicker label="ซ้าย" value={form.left} onChange={r => upd({ left: r })} options={refOptions} />
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">เทียบ</label>
                  <select value={form.cmp} onChange={e => upd({ cmp: e.target.value as Cmp })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900">
                    <option value="eq">เท่ากับ (=)</option>
                    <option value="ne">ไม่เท่า (≠)</option>
                    <option value="gt">มากกว่า (&gt;)</option>
                    <option value="lt">น้อยกว่า (&lt;)</option>
                    <option value="gte">≥</option>
                    <option value="lte">≤</option>
                  </select>
                </div>
                <RefPicker label="ขวา" value={form.right} onChange={r => upd({ right: r })} options={refOptions} />
              </div>
              <RefPicker label="ถ้าจริง → ใช้" value={form.thenRef} onChange={r => upd({ thenRef: r })} options={refOptions} />
              <RefPicker label="ถ้าเท็จ → ใช้" value={form.elseRef} onChange={r => upd({ elseRef: r })} options={refOptions} />
            </>
          )}
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onSave} disabled={!form.label.trim()}
            className={`rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-40 ${isComp ? 'bg-violet-600 hover:bg-violet-700' : 'bg-amber-500 hover:bg-amber-600'}`}>
            {form.edit ? 'Update' : 'เพิ่ม Column'}
          </button>
          <button onClick={onCancel} className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50">ยกเลิก</button>
        </div>
      </div>
    </div>
  )
}
