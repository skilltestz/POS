'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { Plus, Pencil, X, Check, Search } from 'lucide-react'
import type { Tables } from '@/types/database'

type Agency = Tables<'agencies'>

const EMPTY_FORM = {
  name: '',
  name_en: '',
  agency_code: '',
  citizen_id: '',
  phone: '',
  email: '',
  line_id: '',
  contract_start: '',
  contract_end: '',
  bank_name: '',
  account_code: '',
  account_holder: '',
  wht: '',
  road: '',
  sub_district: '',
  district: '',
  province: '',
  postal_code: '',
}

type FormState = typeof EMPTY_FORM

export default function AgencyPage() {
  const [agencies, setAgencies] = useState<Agency[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Agency | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data } = await supabase
      .from('agencies')
      .select('*')
      .order('first_name')
    setAgencies(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const openNew = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setError('')
    setShowModal(true)
  }

  const openEdit = (a: Agency) => {
    setEditing(a)
    setForm({
      name: a.first_name ?? '',
      name_en: a.name_en ?? '',
      agency_code: a.agency_code ?? '',
      citizen_id: a.citizen_id ?? '',
      phone: a.phone ?? '',
      email: a.email ?? '',
      line_id: a.line_id ?? '',
      contract_start: a.contract_start ?? '',
      contract_end: a.contract_end ?? '',
      bank_name: a.bank_name ?? '',
      account_code: a.account_code ?? '',
      account_holder: a.account_holder ?? '',
      wht: a.wht != null ? String(a.wht) : '',
      road: a.road ?? '',
      sub_district: a.sub_district ?? '',
      district: a.district ?? '',
      province: a.province ?? '',
      postal_code: a.postal_code ?? '',
    })
    setError('')
    setShowModal(true)
  }

  const set = (field: keyof FormState, value: string) =>
    setForm(f => ({ ...f, [field]: value }))

  const save = async () => {
    if (!form.name.trim()) { setError('กรุณากรอกชื่อ Agency'); return }
    setSaving(true)
    setError('')
    const supabase = createClient()

    const basePayload = {
      first_name: form.name.trim(),
      last_name: '',
      tax_id: '',
      name_en: form.name_en.trim() || null,
      citizen_id: form.citizen_id.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      line_id: form.line_id.trim() || null,
      contract_start: form.contract_start || null,
      contract_end: form.contract_end || null,
      bank_name: form.bank_name.trim() || null,
      account_code: form.account_code.trim() || null,
      account_holder: form.account_holder.trim() || null,
      wht: form.wht !== '' ? Number(form.wht) > 0 : null,
      road: form.road.trim() || null,
      sub_district: form.sub_district.trim() || null,
      district: form.district.trim() || null,
      province: form.province.trim() || null,
      postal_code: form.postal_code.trim() || null,
    }

    if (editing) {
      // agency_code is intentionally excluded from update — immutable after creation
      const { error: err } = await supabase.from('agencies').update(basePayload).eq('id', editing.id)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      const { error: err } = await supabase.from('agencies').insert({
        ...basePayload,
        agency_code: form.agency_code.trim(),
        is_active: true,
      })
      if (err) { setError(err.message); setSaving(false); return }
    }

    setSaving(false)
    setShowModal(false)
    await load()
  }

  const toggleActive = async (a: Agency) => {
    const supabase = createClient()
    await supabase.from('agencies').update({ is_active: !a.is_active }).eq('id', a.id)
    setAgencies(prev => prev.map(x => x.id === a.id ? { ...x, is_active: !x.is_active } : x))
  }

  const filtered = agencies.filter(a => {
    const q = search.toLowerCase()
    return !q
      || a.first_name?.toLowerCase().includes(q)
      || (a.agency_code ?? '').toLowerCase().includes(q)
  })

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Agency</h1>
          <p className="text-sm text-gray-500 mt-0.5">จัดการ Agency สำหรับ POS ({agencies.length} รายการ)</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={15} /> เพิ่มใหม่
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="ค้นหาชื่อ / รหัส..."
          className="w-full rounded-xl border border-gray-200 pl-9 pr-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-gray-400">กำลังโหลด...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400">ไม่มีข้อมูล</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-center px-4 py-3 font-semibold text-gray-500 text-xs w-12">No.</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">รหัส</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">ชื่อ</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">เลขบัตรประชาชน</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">เบอร์โทร</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">อีเมล</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">วันเริ่มสัญญา</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">วันสิ้นสุดสัญญา</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">สถานะ</th>
                <th className="px-4 py-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((a, idx) => (
                <tr key={a.id} className={`hover:bg-gray-50 transition-colors ${!a.is_active ? 'opacity-40' : ''}`}>
                  <td className="px-4 py-3 text-center text-gray-400 text-xs font-mono">{idx + 1}</td>
                  <td className="px-4 py-3 text-gray-700 font-mono text-xs">{a.agency_code}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{a.first_name}</td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{a.citizen_id ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{a.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{a.email ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{a.contract_start ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{a.contract_end ?? '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleActive(a)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        a.is_active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      {a.is_active ? <><Check size={10} /> Active</> : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(a)} className="text-gray-400 hover:text-indigo-600 transition-colors">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
              <h3 className="font-bold text-gray-900">{editing ? 'แก้ไข Agency' : 'เพิ่ม Agency ใหม่'}</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5">
              <section>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">ข้อมูลทั่วไป</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">รหัส {!editing && <span className="text-red-500">*</span>}</label>
                    <input
                      value={form.agency_code}
                      onChange={e => set('agency_code', e.target.value)}
                      readOnly={!!editing}
                      className={`w-full rounded-xl border px-3 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                        editing ? 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed' : 'border-gray-300'
                      }`}
                      placeholder="AG001"
                    />
                    {editing && <p className="text-xs text-gray-400 mt-1">รหัสไม่สามารถแก้ไขได้หลังสร้าง</p>}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">เลขบัตรประชาชน</label>
                    <input value={form.citizen_id} onChange={e => set('citizen_id', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="1234567890123" maxLength={13} />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อ Agency (TH) <span className="text-red-500">*</span></label>
                    <input value={form.name} onChange={e => set('name', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="ชื่อภาษาไทย" autoFocus />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อ Agency (EN)</label>
                    <input value={form.name_en} onChange={e => set('name_en', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="English name" />
                  </div>
                </div>
              </section>

              <section>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">ช่องทางติดต่อ</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">เบอร์โทร</label>
                    <input value={form.phone} onChange={e => set('phone', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="08X-XXX-XXXX" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">อีเมล</label>
                    <input value={form.email} onChange={e => set('email', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="email@example.com" type="email" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">Line ID</label>
                    <input value={form.line_id} onChange={e => set('line_id', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="@lineid" />
                  </div>
                </div>
              </section>

              <section>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">สัญญา</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">วันเริ่มสัญญา</label>
                    <input value={form.contract_start} onChange={e => set('contract_start', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      type="date" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">วันสิ้นสุดสัญญา</label>
                    <input value={form.contract_end} onChange={e => set('contract_end', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      type="date" />
                  </div>
                </div>
              </section>

              <section>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">บัญชีธนาคาร</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อธนาคาร</label>
                    <input value={form.bank_name} onChange={e => set('bank_name', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="กสิกรไทย" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">เลขบัญชี</label>
                    <input value={form.account_code} onChange={e => set('account_code', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="xxx-x-xxxxx-x" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">ชื่อบัญชี</label>
                    <input value={form.account_holder} onChange={e => set('account_holder', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="ชื่อเจ้าของบัญชี" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">WHT (%)</label>
                    <input value={form.wht} onChange={e => set('wht', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="3" type="number" min="0" max="100" step="0.01" />
                  </div>
                </div>
              </section>

              <section>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">ที่อยู่</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">ถนน / เลขที่</label>
                    <input value={form.road} onChange={e => set('road', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="เลขที่ / ซอย / ถนน" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">แขวง/ตำบล</label>
                    <input value={form.sub_district} onChange={e => set('sub_district', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">เขต/อำเภอ</label>
                    <input value={form.district} onChange={e => set('district', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">จังหวัด</label>
                    <input value={form.province} onChange={e => set('province', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-700 mb-1 block">รหัสไปรษณีย์</label>
                    <input value={form.postal_code} onChange={e => set('postal_code', e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="10000" maxLength={5} />
                  </div>
                </div>
              </section>

              {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            </div>

            <div className="flex gap-2 px-6 py-4 border-t flex-shrink-0">
              <button onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm text-gray-600 hover:bg-gray-50">ยกเลิก</button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
