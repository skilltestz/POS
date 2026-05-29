'use client'

import { createContext, useContext, useState, ReactNode, useCallback } from 'react'
import { AlertTriangle, X } from 'lucide-react'

interface AlertState {
  title: string
  message: string
  variant: 'error' | 'warning' | 'info'
}

interface AlertContextValue {
  showError: (message: string, title?: string) => void
  showWarning: (message: string, title?: string) => void
  showInfo: (message: string, title?: string) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handleDbError: (error: any, context?: string) => boolean
}

const AlertContext = createContext<AlertContextValue | null>(null)

export function useAlert(): AlertContextValue {
  const ctx = useContext(AlertContext)
  if (!ctx) throw new Error('useAlert must be used inside <AlertProvider>')
  return ctx
}

export function AlertProvider({ children }: { children: ReactNode }) {
  const [alert, setAlert] = useState<AlertState | null>(null)

  const showError = useCallback((message: string, title = 'เกิดข้อผิดพลาด') => {
    setAlert({ title, message, variant: 'error' })
  }, [])
  const showWarning = useCallback((message: string, title = 'คำเตือน') => {
    setAlert({ title, message, variant: 'warning' })
  }, [])
  const showInfo = useCallback((message: string, title = 'แจ้งเตือน') => {
    setAlert({ title, message, variant: 'info' })
  }, [])

  // Returns true if there was an error (caller should abort)
  const handleDbError = useCallback((
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    error: any,
    context = 'การทำงาน'
  ): boolean => {
    if (!error) return false
    const msg = typeof error === 'string'
      ? error
      : (error?.message || error?.error_description || error?.error || JSON.stringify(error))
    setAlert({
      title: `${context}ไม่สำเร็จ`,
      message: `${msg}\n\nกรุณาลองใหม่อีกครั้ง`,
      variant: 'error',
    })
    return true
  }, [])

  const close = () => setAlert(null)

  const colorMap = {
    error: { ring: 'ring-red-200', bg: 'bg-red-50', icon: 'text-red-600', btn: 'bg-red-600 hover:bg-red-700' },
    warning: { ring: 'ring-amber-200', bg: 'bg-amber-50', icon: 'text-amber-600', btn: 'bg-amber-600 hover:bg-amber-700' },
    info: { ring: 'ring-indigo-200', bg: 'bg-indigo-50', icon: 'text-indigo-600', btn: 'bg-indigo-600 hover:bg-indigo-700' },
  }
  const c = alert ? colorMap[alert.variant] : colorMap.error

  return (
    <AlertContext.Provider value={{ showError, showWarning, showInfo, handleDbError }}>
      {children}
      {alert && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" onClick={close}>
          <div className={`bg-white rounded-xl shadow-2xl w-full max-w-md ring-2 ${c.ring}`} onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full ${c.bg} flex items-center justify-center`}>
                  <AlertTriangle size={16} className={c.icon} />
                </div>
                <h3 className="text-base font-bold text-gray-900">{alert.title}</h3>
              </div>
              <button onClick={close} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="px-5 py-5">
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{alert.message}</p>
            </div>
            <div className="px-5 py-3 border-t flex justify-end">
              <button onClick={close} className={`px-6 py-2 rounded-md text-sm font-medium text-white ${c.btn}`}>
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </AlertContext.Provider>
  )
}
