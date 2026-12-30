import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { ToastContext } from './toast-context'

const VARIANT_STYLES = {
  success: {
    container: 'border-emerald-500/30 bg-slate-900 text-emerald-100',
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
  },
  error: {
    container: 'border-rose-500/30 bg-slate-900 text-rose-100',
    icon: <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />,
  },
  info: {
    container: 'border-indigo-500/30 bg-slate-900 text-indigo-100',
    icon: <Info className="h-4 w-4 shrink-0 text-indigo-400" />,
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback(
    (message, variant = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, message, variant }])
      setTimeout(() => dismiss(id), 4000)
    },
    [dismiss],
  )

  const toast = {
    success: (msg) => show(msg, 'success'),
    error: (msg) => show(msg, 'error'),
    info: (msg) => show(msg, 'info'),
  }

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant] || VARIANT_STYLES.info
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${style.container}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {style.icon}
                <span className="truncate">{item.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
