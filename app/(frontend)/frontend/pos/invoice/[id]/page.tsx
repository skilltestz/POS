'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import { ReceiptDocument, loadReceiptData, type ReceiptData } from '@/components/receipt/ReceiptDocument'

export default function PrintInvoicePage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<ReceiptData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    loadReceiptData(createClient(), id, true).then(res => {
      if (res.error) setError(res.error)
      else setData(res.data)
    })
  }, [id])

  if (error) return <div className="p-10 text-center text-sm text-red-600">{error}</div>
  if (!data) return <div className="p-10 text-center text-sm text-gray-400">กำลังโหลด...</div>
  return <ReceiptDocument data={data} isInvoice />
}
