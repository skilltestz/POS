'use client'

import { useRouter } from 'next/navigation'
import { Tag, Layers, LayoutGrid, Package } from 'lucide-react'

export default function BundleHubPage() {
  const router = useRouter()
  const cards = [
    { label: 'Bundle Category', href: '/backend/bundle/categories', icon: Tag, desc: 'หมวดหมู่หลักของ Bundle' },
    { label: 'Bundle Group', href: '/backend/bundle/groups', icon: Layers, desc: 'กลุ่มย่อยของ Bundle Category' },
    { label: 'Bundle Type', href: '/backend/bundle/types', icon: LayoutGrid, desc: 'ประเภทย่อยของ Bundle Group' },
    { label: 'Bundle Management', href: '/backend/bundle/management', icon: Package, desc: 'จัดการ Bundle ทั้งหมด' },
  ]
  return (
    <div className="min-h-full bg-gray-100">
      <div className="border-b bg-white px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">Bundle</h1>
        <p className="text-xs text-gray-400 mt-0.5">จัดการข้อมูล Bundle และหมวดหมู่</p>
      </div>
      <div className="max-w-2xl mx-auto p-6 grid grid-cols-2 gap-4">
        {cards.map(c => (
          <button key={c.href} onClick={() => router.push(c.href)}
            className="bg-white rounded-xl border border-gray-200 p-6 text-left hover:border-indigo-300 hover:shadow-sm transition-all">
            <c.icon size={24} className="text-indigo-500 mb-3" />
            <p className="font-semibold text-gray-900">{c.label}</p>
            <p className="text-xs text-gray-400 mt-1">{c.desc}</p>
          </button>
        ))}
      </div>
    </div>
  )
}
