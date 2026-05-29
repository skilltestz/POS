import { FileBarChart } from 'lucide-react'

export default function ReportsIndexPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-24 gap-3">
      <div className="p-3 bg-indigo-50 rounded-2xl">
        <FileBarChart size={32} className="text-indigo-300" />
      </div>
      <p className="text-sm font-medium text-gray-500">เลือกรายงานจากเมนูด้านซ้าย</p>
      <p className="text-xs text-gray-400">General / Backoffice / Accounting / Special</p>
    </div>
  )
}
