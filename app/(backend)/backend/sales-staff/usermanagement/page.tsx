'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { loadUserPermissions, can, BACKEND_FEATURES } from '@/lib/permissions'
import { Users, Plus, Pencil, Trash2, KeyRound, X, ChevronUp, ChevronDown, ChevronsUpDown, LayoutGrid } from 'lucide-react'
import DashboardCanvasConfigurator from '@/components/DashboardCanvasConfigurator'
import { useAlert } from '@/lib/alert-context'

type SortKey = 'staff_no' | 'full_name' | 'username' | 'email' | 'branch' | 'is_active' | 'created_at'
type SortDir = 'asc' | 'desc'

interface Branch { id: string; name: string; code: string }

interface StaffUser {
  id: string
  email: string
  full_name: string
  username: string
  staff_no: number
  is_active: boolean
  default_branch_id: string | null
  created_at: string | null
  last_login_at: string | null
}

const EMPTY_FORM = {
  email: '',
  password: '',
  full_name: '',
  username: '',
  default_branch_id: '',
  is_active: true,
}

export default function SalesStaffPage() {
  const router = useRouter()
  const [users, setUsers] = useState<StaffUser[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<StaffUser | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StaffUser | null>(null)
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null)
  const [dashboardTarget, setDashboardTarget] = useState<StaffUser | null>(null)
  const { handleDbError } = useAlert()

  const [form, setForm] = useState(EMPTY_FORM)
  const [touched, setTouched] = useState(false)
  const [editForm, setEditForm] = useState({
    full_name: '', username: '', email: '', default_branch_id: '', is_active: true,
  })
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('staff_no')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  useEffect(() => {
    const init = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const perms = await loadUserPermissions(supabase, user.id)
      if (!can(perms, BACKEND_FEATURES.SALES_STAFF)) {
        router.replace('/backend')
        return
      }

      const [usersRes, branchesRes] = await Promise.all([
        fetch('/api/admin/users'),
        supabase.from('branches').select('id, name, code').eq('is_active', true).order('name'),
      ])

      const usersData = await usersRes.json()
      if (usersData.error) { handleDbError(usersData.error, 'โหลด Users'); setError(usersData.error); setLoading(false); return }
      if (handleDbError(branchesRes.error, 'โหลด Branches')) { setLoading(false); return }

      setUsers(usersData.users ?? [])
      setBranches(branchesRes.data ?? [])
      setLoading(false)
    }
    init()
  }, [router, handleDbError])

  async function fetchUsers() {
    const res = await fetch('/api/admin/users')
    const data = await res.json()
    if (data.error) { handleDbError(data.error, 'โหลด Users'); return }
    setUsers(data.users ?? [])
  }

  async function handleCreate() {
    if (!createValid) {
      setTouched(true)
      setError('กรอกข้อมูลไม่ครบ — ตรวจสอบช่องที่มีกรอบสีแดง')
      return
    }
    setSaving(true)
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.email || null,
        password: form.password,
        full_name: form.full_name,
        username: form.username,
        default_branch_id: form.default_branch_id,
        is_active: form.is_active,
      }),
    })
    const data = await res.json()
    setSaving(false)
    if (data.error) { handleDbError(data.error, 'จัดการ User'); setError(data.error); return }
    setCreateOpen(false)
    setForm(EMPTY_FORM)
    fetchUsers()
  }

  async function handleEdit() {
    if (!editTarget) return
    setSaving(true)
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editTarget.id,
        full_name: editForm.full_name,
        username: editForm.username,
        email: editForm.email || null,
        default_branch_id: editForm.default_branch_id || null,
        is_active: editForm.is_active,
      }),
    })
    const data = await res.json()
    setSaving(false)
    if (data.error) { handleDbError(data.error, 'จัดการ User'); setError(data.error); return }
    setEditTarget(null)
    fetchUsers()
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    const res = await fetch('/api/admin/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: deleteTarget.id }),
    })
    const data = await res.json()
    setSaving(false)
    if (data.error) { handleDbError(data.error, 'จัดการ User'); setError(data.error); return }
    setDeleteTarget(null)
    fetchUsers()
  }

  async function handleResetPassword() {
    if (!resetTarget || !newPassword) return
    setSaving(true)
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: resetTarget.id, action: 'reset_password', new_password: newPassword }),
    })
    const data = await res.json()
    setSaving(false)
    if (data.error) { handleDbError(data.error, 'จัดการ User'); setError(data.error); return }
    setResetTarget(null)
    setNewPassword('')
  }

  const branchName = (id: string | null) =>
    id ? (branches.find(b => b.id === id)?.name ?? id) : '—'

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const sortedUsers = [...users].sort((a, b) => {
    let av: string | number = 0
    let bv: string | number = 0
    switch (sortKey) {
      case 'staff_no': av = a.staff_no; bv = b.staff_no; break
      case 'full_name': av = a.full_name.toLowerCase(); bv = b.full_name.toLowerCase(); break
      case 'username': av = a.username.toLowerCase(); bv = b.username.toLowerCase(); break
      case 'email': av = (a.email ?? '').toLowerCase(); bv = (b.email ?? '').toLowerCase(); break
      case 'branch': av = branchName(a.default_branch_id).toLowerCase(); bv = branchName(b.default_branch_id).toLowerCase(); break
      case 'is_active': av = a.is_active ? 0 : 1; bv = b.is_active ? 0 : 1; break
      case 'created_at': av = a.created_at ?? ''; bv = b.created_at ?? ''; break
    }
    if (av < bv) return sortDir === 'asc' ? -1 : 1
    if (av > bv) return sortDir === 'asc' ? 1 : -1
    return 0
  })

  const createValid = !!(form.full_name && form.username.length >= 5 && form.password.length >= 6 && form.default_branch_id)
  const editValid = editForm.full_name && editForm.username && editForm.default_branch_id

  if (loading) return <div className="p-8 text-sm text-gray-500">กำลังโหลด...</div>

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-indigo-100 rounded-lg">
            <Users size={16} className="text-indigo-600" />
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900">จัดการข้อมูล Sales</h1>
            <p className="text-xs text-gray-400">บัญชีผู้ใช้งาน — User ใหม่ต้องถูก assign สิทธิ์ก่อนใช้งาน</p>
          </div>
        </div>
        <button
          onClick={() => { setForm(EMPTY_FORM); setTouched(false); setCreateOpen(true) }}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
        >
          <Plus size={14} />
          เพิ่ม User
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center justify-between">
          {error}
          <button onClick={() => setError(null)}><X size={14} /></button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <SortTh label="No." col="staff_no" current={sortKey} dir={sortDir} onSort={toggleSort} className="w-16" />
              <SortTh label="ชื่อ-นามสกุล" col="full_name" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortTh label="Username" col="username" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortTh label="Email" col="email" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortTh label="สาขาที่สังกัด" col="branch" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortTh label="สถานะ" col="is_active" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <SortTh label="วันที่สร้าง" col="created_at" current={sortKey} dir={sortDir} onSort={toggleSort} />
              <th className="px-4 py-3 w-24" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sortedUsers.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-gray-400">ยังไม่มีข้อมูล</td>
              </tr>
            )}
            {sortedUsers.map(u => (
              <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-xs text-gray-400 font-mono">
                  {String(u.staff_no).padStart(4, '0')}
                </td>
                <td className="px-4 py-3 font-medium text-gray-900">{u.full_name || '—'}</td>
                <td className="px-4 py-3 text-gray-700 font-mono text-xs">{u.username || '—'}</td>
                <td className="px-4 py-3 text-gray-600 text-xs">{u.email || '—'}</td>
                <td className="px-4 py-3 text-gray-600">{branchName(u.default_branch_id)}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                    u.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {u.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {u.created_at ? new Date(u.created_at).toLocaleDateString('th-TH') : '—'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 justify-end">
                    <button
                      onClick={() => {
                        setEditTarget(u)
                        setEditForm({
                          full_name: u.full_name,
                          username: u.username,
                          email: u.email ?? '',
                          default_branch_id: u.default_branch_id ?? '',
                          is_active: u.is_active,
                        })
                      }}
                      className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                      title="แก้ไข"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => { setResetTarget(u); setNewPassword('') }}
                      className="rounded p-1.5 text-gray-400 hover:bg-amber-50 hover:text-amber-600 transition-colors"
                      title="Reset รหัสผ่าน"
                    >
                      <KeyRound size={13} />
                    </button>
                    <button
                      onClick={() => setDashboardTarget(u)}
                      className="rounded p-1.5 text-gray-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                      title="ตั้งค่า Dashboard"
                    >
                      <LayoutGrid size={13} />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(u)}
                      className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="ลบ"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Modal */}
      {createOpen && (
        <Modal title="เพิ่ม Sales User" onClose={() => setCreateOpen(false)}>
          <div className="space-y-3">
            <Field label="ชื่อ-นามสกุล *">
              <input className={inpCls(touched && !form.full_name)} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} placeholder="ชื่อเต็ม" />
            </Field>
            <Field label="Username * (อย่างน้อย 5 ตัวอักษร)">
              <input className={inpCls(touched && form.username.length < 5)} value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="ตัวพิมพ์เล็ก ไม่มีช่องว่าง" minLength={5} />
            </Field>
            <Field label="Password * (อย่างน้อย 6 ตัวอักษร)">
              <input className={inpCls(touched && form.password.length < 6)} type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="••••••••" minLength={6} />
            </Field>
            <Field label="สาขาที่สังกัด *">
              <select className={inpCls(touched && !form.default_branch_id)} value={form.default_branch_id} onChange={e => setForm(f => ({ ...f, default_branch_id: e.target.value }))}>
                <option value="">— เลือกสาขา —</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </Field>
            <Field label="Email (ติดต่อ)">
              <input className={inp} type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="อีเมลติดต่อ (ไม่บังคับ)" />
            </Field>
            <Field label="สถานะ">
              <label className="flex items-center gap-2 cursor-pointer mt-1">
                <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="rounded" />
                <span className="text-sm text-gray-700">ใช้งาน</span>
              </label>
            </Field>
          </div>
          <p className="text-xs text-amber-600 mt-3">⚠ User ใหม่จะยังไม่มีสิทธิ์ — ต้องให้ Admin กำหนดสิทธิ์ก่อนใช้งาน</p>
          <div className="flex justify-end gap-2 mt-4">
            <Btn onClick={() => setCreateOpen(false)}>ยกเลิก</Btn>
            <BtnPrimary onClick={handleCreate} disabled={saving}>
              {saving ? 'กำลังสร้าง...' : 'สร้าง User'}
            </BtnPrimary>
          </div>
        </Modal>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <Modal title={`แก้ไข — STAFF-${String(editTarget.staff_no).padStart(4, '0')}`} onClose={() => setEditTarget(null)}>
          <div className="space-y-3">
            <Field label="ชื่อ-นามสกุล *">
              <input className={inp} value={editForm.full_name} onChange={e => setEditForm(f => ({ ...f, full_name: e.target.value }))} />
            </Field>
            <Field label="Username *">
              <input className={inp} value={editForm.username} onChange={e => setEditForm(f => ({ ...f, username: e.target.value }))} />
            </Field>
            <Field label="Email (ติดต่อ)">
              <input className={inp} type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
            </Field>
            <Field label="สาขาที่สังกัด *">
              <select className={inp} value={editForm.default_branch_id} onChange={e => setEditForm(f => ({ ...f, default_branch_id: e.target.value }))}>
                <option value="">— เลือกสาขา —</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </Field>
            <Field label="สถานะ">
              <label className="flex items-center gap-2 cursor-pointer mt-1">
                <input type="checkbox" checked={editForm.is_active} onChange={e => setEditForm(f => ({ ...f, is_active: e.target.checked }))} className="rounded" />
                <span className="text-sm text-gray-700">ใช้งาน</span>
              </label>
            </Field>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <Btn onClick={() => setEditTarget(null)}>ยกเลิก</Btn>
            <BtnPrimary onClick={handleEdit} disabled={saving || !editValid}>
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </BtnPrimary>
          </div>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <Modal title={`Reset รหัสผ่าน — ${resetTarget.username}`} onClose={() => setResetTarget(null)}>
          <p className="text-sm text-gray-600 mb-4">รหัสเดิมจะถูกแทนที่ทันที</p>
          <Field label="รหัสผ่านใหม่">
            <input className={inp} type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="อย่างน้อย 6 ตัวอักษร" minLength={6} />
          </Field>
          <div className="flex justify-end gap-2 mt-4">
            <Btn onClick={() => setResetTarget(null)}>ยกเลิก</Btn>
            <button onClick={handleResetPassword} disabled={saving || !newPassword} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50 transition-colors">
              {saving ? 'กำลัง Reset...' : 'ยืนยัน Reset'}
            </button>
          </div>
        </Modal>
      )}

      {/* Deactivate Modal */}
      {deleteTarget && (
        <Modal title="ปิดใช้งาน User" onClose={() => setDeleteTarget(null)}>
          <p className="text-sm text-gray-700">
            ปิดใช้งาน <strong className="text-gray-900">{deleteTarget.username}</strong> ({deleteTarget.full_name})?
          </p>
          <p className="text-xs text-gray-500 mt-2">User จะ login ไม่ได้ทันที แต่ประวัติการทำงานทั้งหมดยังคงอยู่ครบถ้วน</p>
          <div className="flex justify-end gap-2 mt-4">
            <Btn onClick={() => setDeleteTarget(null)}>ยกเลิก</Btn>
            <button onClick={handleDelete} disabled={saving} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors">
              {saving ? 'กำลังปิดใช้งาน...' : 'ปิดใช้งาน'}
            </button>
          </div>
        </Modal>
      )}

      {/* Dashboard Canvas Configurator */}
      {dashboardTarget && (
        <DashboardCanvasConfigurator
          userId={dashboardTarget.id}
          username={dashboardTarget.username}
          onClose={() => setDashboardTarget(null)}
        />
      )}
    </div>
  )
}

const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none'

function inpCls(invalid: boolean) {
  return invalid
    ? 'w-full rounded-lg border-2 border-red-500 bg-red-50 px-3 py-2 text-sm text-gray-900 focus:border-red-500 focus:outline-none'
    : inp
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  )
}

function Btn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
      {children}
    </button>
  )
}

function BtnPrimary({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
      {children}
    </button>
  )
}

function SortTh({
  label, col, current, dir, onSort, className = '',
}: {
  label: string
  col: SortKey
  current: SortKey
  dir: SortDir
  onSort: (k: SortKey) => void
  className?: string
}) {
  const active = current === col
  return (
    <th
      className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide cursor-pointer select-none transition-colors ${active ? 'text-indigo-600' : 'text-gray-500 hover:text-gray-800'} ${className}`}
      onClick={() => onSort(col)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {active
          ? dir === 'asc' ? <ChevronUp size={11} /> : <ChevronDown size={11} />
          : <ChevronsUpDown size={11} className="opacity-40" />}
      </span>
    </th>
  )
}
