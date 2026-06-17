'use client'

import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { createClient } from '@/lib/supabase-browser'
import { useAlert } from '@/lib/alert-context'
import { X, FolderPlus, Upload, Trash2, FileText, ChevronLeft } from 'lucide-react'
import type { Tables } from '@/types/database'

type Member = Tables<'members'>
type Album = Tables<'member_storage_albums'>
type StorageFile = Tables<'member_storage_files'>

const TABS = [
  { key: 'pdpa' as const, label: 'PDPA' },
  { key: 'before_after' as const, label: 'ภาพก่อน-หลัง' },
  { key: 'opd' as const, label: 'ประวัติ OPD' },
]

const ALLOWED_EXTS = ['pdf', 'png', 'jpg', 'jpeg']
const MAX_BYTES = 1 * 1024 * 1024

export function StorageDataModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const supabase = createClient()
  const { handleDbError } = useAlert()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<'pdpa' | 'before_after' | 'opd'>('pdpa')
  const [albums, setAlbums] = useState<Album[]>([])
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null)
  const [files, setFiles] = useState<StorageFile[]>([])
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [username, setUsername] = useState('')
  const [userId, setUserId] = useState('')
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setUserId(data.user.id)
      const { data: u } = await supabase.from('users').select('username').eq('id', data.user.id).single()
      setUsername(u?.username ?? '')
    })
  }, [])

  useEffect(() => {
    loadAlbums()
    setSelectedAlbum(null)
    setFiles([])
    setSignedUrls({})
  }, [tab])

  async function loadAlbums() {
    const { data, error } = await supabase
      .from('member_storage_albums')
      .select('*')
      .eq('member_id', member.id)
      .eq('category', tab)
      .order('created_at', { ascending: false })
    if (error) { handleDbError(error, 'โหลดอัลบั้ม'); return }
    setAlbums(data ?? [])
  }

  async function loadFiles(album: Album) {
    const { data, error } = await supabase
      .from('member_storage_files')
      .select('*')
      .eq('album_id', album.id)
      .eq('member_id', member.id)
      .order('created_at', { ascending: false })
    if (error) { handleDbError(error, 'โหลดไฟล์'); return }
    const rows = data ?? []
    setFiles(rows)
    const urls: Record<string, string> = {}
    await Promise.all(rows.map(async f => {
      const { data: sd } = await supabase.storage.from('member-storage').createSignedUrl(f.file_path, 3600)
      if (sd?.signedUrl) urls[f.id] = sd.signedUrl
    }))
    setSignedUrls(urls)
  }

  async function createAlbum() {
    const name = window.prompt('ชื่ออัลบั้ม:')
    if (!name?.trim()) return
    const { error } = await supabase.from('member_storage_albums').insert({
      member_id: member.id,
      category: tab,
      name: name.trim(),
      created_by_username: username,
    })
    if (error) { handleDbError(error, 'สร้างอัลบั้ม'); return }
    loadAlbums()
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!selectedAlbum) return
    const picked = Array.from(e.target.files ?? [])
    if (picked.length === 0) return
    e.target.value = ''

    const rejected: string[] = []
    const valid: File[] = []
    for (const f of picked) {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
      if (!ALLOWED_EXTS.includes(ext)) { rejected.push(`${f.name} (ไม่รองรับนามสกุล)`); continue }
      if (f.size > MAX_BYTES) { rejected.push(`${f.name} (ขนาดเกิน 1 MB)`); continue }
      valid.push(f)
    }
    if (rejected.length > 0) alert('ไม่ได้อัปโหลด:\n' + rejected.join('\n'))
    if (valid.length === 0) return

    setUploading(true)
    await Promise.all(valid.map(async f => {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
      const path = `${member.id}/${selectedAlbum.id}/${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage.from('member-storage').upload(path, f)
      if (upErr) { handleDbError(upErr, `อัปโหลด ${f.name}`); return }
      const { error: dbErr } = await supabase.from('member_storage_files').insert({
        album_id: selectedAlbum.id,
        member_id: member.id,
        file_name: f.name,
        file_path: path,
        mime_type: f.type,
        size_bytes: f.size,
        uploaded_by_username: username,
      })
      if (dbErr) {
        await supabase.storage.from('member-storage').remove([path]) // rollback orphan
        handleDbError(dbErr, `บันทึก ${f.name}`)
        return
      }
      await (supabase as any).from('member_storage_audit_logs').insert({
        member_id: member.id,
        member_code: member.member_code,
        action: 'upload',
        file_name: f.name,
        file_path: path,
        mime_type: f.type,
        size_bytes: f.size,
        album_id: selectedAlbum.id,
        performed_by_user_id: userId,
        performed_by_username: username,
      })
    }))
    setUploading(false)
    loadFiles(selectedAlbum)
  }

  async function deleteFile(file: StorageFile) {
    if (!confirm(`ลบ "${file.file_name}"?`)) return
    const { error: storErr } = await supabase.storage.from('member-storage').remove([file.file_path])
    if (storErr) { handleDbError(storErr, 'ลบไฟล์จาก storage'); return }
    const { error } = await supabase.from('member_storage_files').delete().eq('id', file.id)
    if (error) { handleDbError(error, 'ลบไฟล์'); return }
    await (supabase as any).from('member_storage_audit_logs').insert({
      member_id: member.id,
      member_code: member.member_code,
      action: 'delete',
      file_name: file.file_name,
      file_path: file.file_path,
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      album_id: file.album_id,
      performed_by_user_id: userId,
      performed_by_username: username,
    })
    setFiles(prev => prev.filter(f => f.id !== file.id))
    setSignedUrls(prev => { const n = { ...prev }; delete n[file.id]; return n })
  }

  async function deleteAlbum(album: Album) {
    if (!confirm(`ลบอัลบั้ม "${album.name}" และไฟล์ทั้งหมด?`)) return
    const { data: rows } = await supabase.from('member_storage_files').select('*').eq('album_id', album.id)
    const fileRows = rows ?? []
    const paths = fileRows.map(r => r.file_path)
    if (paths.length > 0) {
      const { error: storErr } = await supabase.storage.from('member-storage').remove(paths)
      if (storErr) { handleDbError(storErr, 'ลบไฟล์จาก storage'); return }
      await Promise.all(fileRows.map(f => (supabase as any).from('member_storage_audit_logs').insert({
        member_id: member.id,
        member_code: member.member_code,
        action: 'delete',
        file_name: f.file_name,
        file_path: f.file_path,
        mime_type: f.mime_type,
        size_bytes: f.size_bytes,
        album_id: f.album_id,
        performed_by_user_id: userId,
        performed_by_username: username,
      })))
    }
    const { error } = await supabase.from('member_storage_albums').delete().eq('id', album.id)
    if (error) { handleDbError(error, 'ลบอัลบั้ม'); return }
    if (selectedAlbum?.id === album.id) { setSelectedAlbum(null); setFiles([]); setSignedUrls({}) }
    loadAlbums()
  }

  async function selectAlbum(album: Album) {
    setSelectedAlbum(album)
    await loadFiles(album)
  }

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            {selectedAlbum && (
              <button onClick={() => { setSelectedAlbum(null); setFiles([]); setSignedUrls({}) }}
                className="p-1 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
                <ChevronLeft size={18} />
              </button>
            )}
            <h2 className="text-base font-bold text-gray-900">
              Storage Data — {member.first_name} {member.last_name}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <div className="w-40 border-r bg-gray-50 p-3 space-y-1 flex-shrink-0">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.key ? 'bg-rose-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {!selectedAlbum ? (
              <div className="space-y-3">
                <button onClick={createAlbum}
                  className="flex items-center gap-2 rounded-lg border border-dashed border-rose-300 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors w-full">
                  <FolderPlus size={16} />
                  สร้างอัลบั้ม
                </button>
                {albums.length === 0 && (
                  <p className="text-center text-sm text-gray-400 py-8">ยังไม่มีอัลบั้ม</p>
                )}
                {albums.map(a => (
                  <div key={a.id}
                    className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
                    onClick={() => selectAlbum(a)}>
                    <span className="text-sm font-medium text-gray-800">{a.name}</span>
                    <button type="button"
                      onClick={e => { e.stopPropagation(); deleteAlbum(a) }}
                      className="p-1 rounded text-gray-300 hover:text-red-500 transition-colors">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-700">{selectedAlbum.name}</h3>
                  <label className={`flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition-colors ${uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}`}>
                    <Upload size={13} />
                    {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์'}
                    <input ref={fileInputRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={handleUpload} />
                  </label>
                </div>

                {files.length === 0 && !uploading && (
                  <p className="text-center text-sm text-gray-400 py-8">ยังไม่มีไฟล์</p>
                )}

                <div className="grid grid-cols-3 gap-3">
                  {files.map(f => {
                    const ext = f.file_name.split('.').pop()?.toLowerCase() ?? ''
                    const isPdf = ext === 'pdf'
                    const url = signedUrls[f.id]
                    return (
                      <div key={f.id} className="relative group rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
                        {isPdf ? (
                          <a href={url} target="_blank" rel="noopener noreferrer"
                            className="flex flex-col items-center justify-center gap-1 p-4 min-h-[100px] hover:bg-gray-100 transition-colors">
                            <FileText size={28} className="text-gray-400" />
                            <span className="text-[10px] text-gray-500 text-center line-clamp-2">{f.file_name}</span>
                          </a>
                        ) : url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={f.file_name} className="w-full h-24 object-cover" />
                          </a>
                        ) : (
                          <div className="w-full h-24 bg-gray-100 flex items-center justify-center text-xs text-gray-400">โหลด...</div>
                        )}
                        <button
                          onClick={() => deleteFile(f)}
                          className="absolute top-1 right-1 hidden group-hover:flex items-center justify-center w-6 h-6 rounded-full bg-red-500 text-white shadow hover:bg-red-600 transition-colors">
                          <X size={11} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
