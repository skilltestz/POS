'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { loadUserPermissions, can, BACKEND_FEATURES } from '@/lib/permissions'
import { useAlert } from '@/lib/alert-context'
import { ReceiptText, Upload, Link2 } from 'lucide-react'

interface ReceiptSettings {
  id?: string
  logo_url: string
  company_name: string
  company_address: string
  phone: string
  tax_id: string
  branch_label: string
}

const EMPTY: ReceiptSettings = {
  logo_url: '', company_name: '', company_address: '', phone: '', tax_id: '', branch_label: 'สำนักงานใหญ่',
}

const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none'

export default function ReceiptSettingsPage() {
  const router = useRouter()
  const { handleDbError, showInfo } = useAlert()
  const [form, setForm] = useState<ReceiptSettings>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [logoMode, setLogoMode] = useState<'upload' | 'url'>('upload')

  useEffect(() => {
    const init = async () => {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) { router.replace('/login'); return }
      const perms = await loadUserPermissions(sb, user.id)
      if (!can(perms, BACKEND_FEATURES.POS_SETTINGS)) { router.replace('/backend'); return }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any).from('receipt_settings').select('*').limit(1).maybeSingle()
      if (data) setForm(data as ReceiptSettings)
      setLoading(false)
    }
    init()
  }, [router])

  // Extract storage object path when the URL belongs to our receipt-assets bucket
  function bucketPathFromUrl(url: string): string | null {
    const marker = '/storage/v1/object/public/receipt-assets/'
    const idx = url.indexOf(marker)
    return idx === -1 ? null : decodeURIComponent(url.slice(idx + marker.length))
  }

  async function removeOldLogo(sb: ReturnType<typeof createClient>, url: string) {
    const oldPath = bucketPathFromUrl(url)
    if (oldPath) await sb.storage.from('receipt-assets').remove([oldPath])
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const sb = createClient()
    const path = `logo-${Date.now()}.${file.name.split('.').pop()}`
    const { error } = await sb.storage.from('receipt-assets').upload(path, file, { upsert: true })
    if (handleDbError(error, 'อัปโหลด Logo')) { setUploading(false); return }
    if (form.logo_url) await removeOldLogo(sb, form.logo_url)
    const { data: { publicUrl } } = sb.storage.from('receipt-assets').getPublicUrl(path)
    setForm(f => ({ ...f, logo_url: publicUrl }))
    setUploading(false)
    e.target.value = ''
  }

  async function handleRemoveLogo() {
    if (form.logo_url) await removeOldLogo(createClient(), form.logo_url)
    setForm(f => ({ ...f, logo_url: '' }))
  }

  async function save() {
    setSaving(true)
    const sb = createClient()
    const payload = {
      logo_url: form.logo_url || null,
      company_name: form.company_name,
      company_address: form.company_address,
      phone: form.phone,
      tax_id: form.tax_id,
      branch_label: form.branch_label,
      updated_at: new Date().toISOString(),
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q = (sb as any).from('receipt_settings')
    const { error } = form.id
      ? await q.update(payload).eq('id', form.id)
      : await q.insert(payload)
    setSaving(false)
    if (handleDbError(error, 'บันทึกตั้งค่าใบเสร็จ')) return
    showInfo('บันทึกตั้งค่าใบเสร็จเรียบร้อย')
    if (!form.id) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (sb as any).from('receipt_settings').select('id').limit(1).maybeSingle()
      if (data) setForm(f => ({ ...f, id: data.id }))
    }
  }

  if (loading) return <div className="p-8 text-sm text-gray-500">กำลังโหลด...</div>

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-100 rounded-xl">
          <ReceiptText size={20} className="text-indigo-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-900">ตั้งค่าใบเสร็จ</h1>
          <p className="text-sm text-gray-500 mt-0.5">Logo และข้อมูลบริษัทที่แสดงบนหัวใบเสร็จรับเงิน</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-5">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-2">Logo บริษัท</label>
          <div className="flex gap-2 mb-3">
            <button onClick={() => setLogoMode('upload')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${logoMode === 'upload' ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
              <Upload size={13} /> Upload ภาพ
            </button>
            <button onClick={() => setLogoMode('url')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${logoMode === 'url' ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
              <Link2 size={13} /> ลิงก์ภายนอก
            </button>
          </div>
          {logoMode === 'upload' ? (
            <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-6 text-sm text-gray-500 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer transition-colors">
              <Upload size={16} />
              {uploading ? 'กำลังอัปโหลด...' : 'เลือกไฟล์ภาพ (PNG / JPG)'}
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
          ) : (
            <input className={inp} placeholder="https://example.com/logo.png"
              value={form.logo_url} onChange={e => setForm(f => ({ ...f, logo_url: e.target.value }))} />
          )}
          {form.logo_url && (
            <div className="mt-3 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.logo_url} alt="logo preview" className="h-16 object-contain rounded border border-gray-100 bg-white px-2" />
              <button onClick={handleRemoveLogo}
                className="text-xs text-red-500 hover:underline">ลบ Logo</button>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">ชื่อบริษัท</label>
          <input className={inp} placeholder="บริษัท ... จำกัด"
            value={form.company_name} onChange={e => setForm(f => ({ ...f, company_name: e.target.value }))} />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">ที่อยู่บริษัท</label>
          <textarea className={`${inp} min-h-[64px]`} placeholder="เลขที่ ... อาคาร ... ถนน ... แขวง ... เขต ... จังหวัด ..."
            value={form.company_address} onChange={e => setForm(f => ({ ...f, company_address: e.target.value }))} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">เบอร์โทร</label>
            <input className={inp} placeholder="02-xxx-xxxx"
              value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">เลขผู้เสียภาษีอากร</label>
            <input className={inp} placeholder="13 หลัก"
              value={form.tax_id} onChange={e => setForm(f => ({ ...f, tax_id: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">สาขา</label>
            <input className={inp} placeholder="สำนักงานใหญ่"
              value={form.branch_label} onChange={e => setForm(f => ({ ...f, branch_label: e.target.value }))} />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button onClick={save} disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors">
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </button>
        </div>
      </div>

      {/* A4 live preview (210:297 real ratio) */}
      <div className="lg:sticky lg:top-6">
        <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Preview — กระดาษ A4</p>
        <div className="bg-white border border-gray-300 shadow-md mx-auto w-full max-w-[420px]" style={{ aspectRatio: '210 / 297' }}>
          <div className="px-[6%] py-[5%] text-center space-y-1">
            {form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logo_url} alt="logo" className="h-12 mx-auto object-contain" />
            ) : (
              <div className="h-12 mx-auto w-24 rounded bg-gray-100 flex items-center justify-center text-[9px] text-gray-400">LOGO</div>
            )}
            <p className="text-[11px] font-bold text-gray-900">{form.company_name || 'ชื่อบริษัท'}</p>
            <p className="text-[8px] text-gray-700 leading-snug">{form.company_address || 'ที่อยู่บริษัท'}</p>
            <p className="text-[8px] text-gray-700">
              โทร : {form.phone || '...........'} เลขประจำตัวผู้เสียภาษี {form.tax_id || '...........'} {form.branch_label}
            </p>
            <p className="text-[10px] font-bold underline underline-offset-2 text-gray-900 pt-2">ใบเสร็จรับเงิน (Receipt)</p>

            {/* mock body */}
            <div className="text-left pt-1 space-y-0.5">
              <div className="h-1.5 bg-gray-100 rounded w-3/4" />
              <div className="h-1.5 bg-gray-100 rounded w-2/3" />
              <div className="h-1.5 bg-gray-100 rounded w-1/2" />
            </div>
            <div className="border border-gray-300 mt-1.5">
              <div className="h-3 bg-gray-100 border-b border-gray-300" />
              {[...Array(5)].map((_, i) => <div key={i} className="h-2.5 border-b border-gray-100" />)}
              <div className="h-8 bg-gray-50" />
            </div>
            <div className="flex justify-between pt-3">
              <div className="space-y-0.5 w-1/3">
                <div className="h-1.5 bg-gray-100 rounded" />
                <div className="h-1.5 bg-gray-100 rounded w-3/4" />
              </div>
              <div className="w-1/4 border-t border-gray-400 mt-2" />
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}
