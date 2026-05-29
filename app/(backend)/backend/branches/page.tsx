'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { GitBranch, Plus, X, Search, Pencil } from 'lucide-react'

interface Branch {
  id: string
  branch_no: number | null
  code: string
  name: string
  address: string | null
  road: string | null
  sub_district: string | null
  district: string | null
  province: string | null
  postal_code: string | null
  tax_id: string | null
  is_active: boolean | null
  created_at: string | null
  created_by_username: string | null
  updated_by_username: string | null
  updated_at: string | null
}

const emptyCreate = { code: '', name: '', address: '', road: '', sub_district: '', district: '', province: '', postal_code: '', tax_id: '', is_active: true }
type CreateForm = typeof emptyCreate

const toEditForm = (b: Branch) => ({
  name: b.name,
  address: b.address ?? '',
  road: b.road ?? '',
  sub_district: b.sub_district ?? '',
  district: b.district ?? '',
  province: b.province ?? '',
  postal_code: b.postal_code ?? '',
  tax_id: b.tax_id ?? '',
  is_active: b.is_active ?? true,
})
type EditForm = ReturnType<typeof toEditForm>

function fullAddress(b: Branch) {
  return [b.address, b.road, b.sub_district, b.district, b.province, b.postal_code].filter(Boolean).join(' ')
}

function fmtDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  // create modal
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState<CreateForm>(emptyCreate)

  // edit modal
  const [editBranch, setEditBranch] = useState<Branch | null>(null)
  const [editForm, setEditForm] = useState<EditForm | null>(null)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (createClient() as any).from('branches').select('*').order('branch_no', { ascending: true })
    setBranches((data as Branch[]) ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = branches.filter(b => {
    const q = search.toLowerCase()
    if (!q) return true
    return b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q) || String(b.branch_no ?? '').includes(q)
  })

  const getUsername = async () => {
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return ''
    const { data } = await sb.from('users').select('username').eq('id', user.id).single()
    return (data as { username: string } | null)?.username ?? ''
  }

  // ── CREATE ──
  const openCreate = () => { setCreateForm(emptyCreate); setError(''); setShowCreate(true) }
  const closeCreate = () => setShowCreate(false)
  const setC = (k: keyof CreateForm, v: string | boolean) => setCreateForm(p => ({ ...p, [k]: v }))

  const handleCreate = async () => {
    if (!createForm.code.trim() || createForm.code.trim().length !== 3) { setError('ตัวย่อสาขาต้องมี 3 ตัวอักษร'); return }
    if (!createForm.name.trim()) { setError('กรุณากรอกชื่อสาขา'); return }
    setSaving(true); setError('')
    const sb = createClient()
    const username = await getUsername()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: maxRow } = await (sb as any).from('branches').select('branch_no').order('branch_no', { ascending: false }).limit(1).single()
    const nextNo = ((maxRow as Branch | null)?.branch_no ?? 0) + 1
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: err } = await (sb as any).from('branches').insert({
      branch_no: nextNo,
      code: createForm.code.trim().toUpperCase(),
      name: createForm.name.trim(),
      address: createForm.address.trim() || null,
      road: createForm.road.trim() || null,
      sub_district: createForm.sub_district.trim() || null,
      district: createForm.district.trim() || null,
      province: createForm.province.trim() || null,
      postal_code: createForm.postal_code.trim() || null,
      tax_id: createForm.tax_id.trim() || null,
      is_active: createForm.is_active,
      created_by_username: username,
    })
    if (err) { setError(err.message); setSaving(false); return }
    setSaving(false); closeCreate(); load()
  }

  // ── EDIT ──
  const openEdit = (b: Branch) => { setEditBranch(b); setEditForm(toEditForm(b)); setError(''); }
  const closeEdit = () => { setEditBranch(null); setEditForm(null) }
  const setE = (k: keyof EditForm, v: string | boolean) => setEditForm(p => p ? { ...p, [k]: v } : p)

  const handleUpdate = async () => {
    if (!editBranch || !editForm) return
    if (!editForm.name.trim()) { setError('กรุณากรอกชื่อสาขา'); return }
    setSaving(true); setError('')
    const sb = createClient()
    const username = await getUsername()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: err } = await (sb as any).from('branches').update({
      name: editForm.name.trim(),
      address: editForm.address.trim() || null,
      road: editForm.road.trim() || null,
      sub_district: editForm.sub_district.trim() || null,
      district: editForm.district.trim() || null,
      province: editForm.province.trim() || null,
      postal_code: editForm.postal_code.trim() || null,
      tax_id: editForm.tax_id.trim() || null,
      is_active: editForm.is_active,
      updated_by_username: username,
      updated_at: new Date().toISOString(),
    }).eq('id', editBranch.id)
    if (err) { setError(err.message); setSaving(false); return }
    setSaving(false); closeEdit(); load()
  }

  const inputCls = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500'

  const FormFields = ({ vals, setVal }: { vals: EditForm; setVal: (k: keyof EditForm, v: string | boolean) => void }) => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1.5">ชื่อสาขา <span className="text-red-500">*</span></label>
        <input value={vals.name} onChange={e => setVal('name', e.target.value)} className={inputCls} />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1.5">ที่อยู่</label>
        <input value={vals.address} onChange={e => setVal('address', e.target.value)} placeholder="บ้านเลขที่ / อาคาร / ชั้น" className={inputCls} />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1.5">ถนน</label>
        <input value={vals.road} onChange={e => setVal('road', e.target.value)} className={inputCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">ตำบล / แขวง</label>
          <input value={vals.sub_district} onChange={e => setVal('sub_district', e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">อำเภอ / เขต</label>
          <input value={vals.district} onChange={e => setVal('district', e.target.value)} className={inputCls} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">จังหวัด</label>
          <input value={vals.province} onChange={e => setVal('province', e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">รหัสไปรษณีย์</label>
          <input maxLength={5} value={vals.postal_code} onChange={e => setVal('postal_code', e.target.value.replace(/\D/g, ''))} placeholder="10110" className={inputCls} />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Tax ID <span className="text-gray-400 font-normal">(กรณีเจ้าของต่างกัน)</span></label>
        <input value={vals.tax_id} onChange={e => setVal('tax_id', e.target.value)} placeholder="เลขประจำตัวผู้เสียภาษี" className={inputCls} />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-2">สถานะ</label>
        <div className="flex gap-6">
          {([{ value: true, label: 'ใช้งาน' }, { value: false, label: 'ไม่ใช้งาน' }] as const).map(opt => (
            <label key={String(opt.value)} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="is_active_field" checked={vals.is_active === opt.value} onChange={() => setVal('is_active', opt.value)} className="accent-indigo-600" />
              <span className="text-sm text-gray-700">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 rounded-xl"><GitBranch size={20} className="text-indigo-600" /></div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">จัดการสาขา</h1>
            <p className="text-sm text-gray-500 mt-0.5">สาขาทั้งหมด {branches.length} แห่ง</p>
          </div>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 transition-colors">
          <Plus size={16} />สร้างสาขา
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="ค้นหาด้วยลำดับ, ตัวย่อ หรือชื่อสาขา"
          className="w-full rounded-xl border border-gray-200 bg-white pl-9 pr-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <th className="px-4 py-3 text-left w-14">ลำดับ</th>
              <th className="px-4 py-3 text-left w-20">ตัวย่อ</th>
              <th className="px-4 py-3 text-left">ชื่อสาขา</th>
              <th className="px-4 py-3 text-left">ที่อยู่</th>
              <th className="px-4 py-3 text-left w-36">Tax ID</th>
              <th className="px-4 py-3 text-center w-24">สถานะ</th>
              <th className="px-4 py-3 text-left w-40">แก้ไขล่าสุด</th>
              <th className="px-2 py-3 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={8} className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="py-12 text-center text-sm text-gray-400">ไม่พบสาขา</td></tr>
            ) : filtered.map(b => (
              <tr key={b.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-mono text-gray-500">{b.branch_no ?? '—'}</td>
                <td className="px-4 py-3 font-mono font-bold text-indigo-700">{b.code}</td>
                <td className="px-4 py-3 font-medium text-gray-900">{b.name}</td>
                <td className="px-4 py-3 text-gray-500 text-xs max-w-[200px] truncate">{fullAddress(b) || '—'}</td>
                <td className="px-4 py-3 text-gray-500 text-xs font-mono">{b.tax_id || '—'}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${b.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                    {b.is_active ? 'ใช้งาน' : 'ไม่ใช้งาน'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-400">
                  {b.updated_by_username ? (
                    <><span className="text-gray-600 font-medium">{b.updated_by_username}</span><br />{fmtDate(b.updated_at)}</>
                  ) : b.created_by_username ? (
                    <><span className="text-gray-400">สร้างโดย {b.created_by_username}</span><br />{fmtDate(b.created_at)}</>
                  ) : '—'}
                </td>
                <td className="px-2 py-3">
                  <button onClick={() => openEdit(b)} className="rounded-lg p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors">
                    <Pencil size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* CREATE Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
              <h3 className="text-base font-bold text-gray-900">สร้างสาขาใหม่</h3>
              <button onClick={closeCreate} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {error && <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</div>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">ตัวย่อสาขา <span className="text-red-500">*</span> <span className="text-gray-400 font-normal">(3 ตัว)</span></label>
                  <input maxLength={3} value={createForm.code} onChange={e => setC('code', e.target.value.toUpperCase())} placeholder="เช่น BKK" className={inputCls + ' font-mono uppercase tracking-widest'} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">ชื่อสาขา <span className="text-red-500">*</span></label>
                  <input value={createForm.name} onChange={e => setC('name', e.target.value)} placeholder="เช่น สาขาสุขุมวิท" className={inputCls} />
                </div>
              </div>
              <FormFields vals={createForm as unknown as EditForm} setVal={(k, v) => setC(k as keyof CreateForm, v)} />
            </div>
            <div className="border-t px-6 py-4 flex gap-3 flex-shrink-0">
              <button onClick={closeCreate} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handleCreate} disabled={saving} className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40">
                {saving ? 'กำลังบันทึก...' : 'สร้างสาขา'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT Modal */}
      {editBranch && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
              <div>
                <h3 className="text-base font-bold text-gray-900">แก้ไขสาขา</h3>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{editBranch.code}</span>
                  <span className="text-xs text-gray-400">ตัวย่อไม่สามารถแก้ไขได้</span>
                </div>
              </div>
              <button onClick={closeEdit} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {error && <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600 mb-4">{error}</div>}
              <FormFields vals={editForm} setVal={setE} />
            </div>
            <div className="border-t px-6 py-4 flex gap-3 flex-shrink-0">
              <button onClick={closeEdit} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button onClick={handleUpdate} disabled={saving} className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40">
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
