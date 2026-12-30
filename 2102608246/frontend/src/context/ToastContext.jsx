import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, message, title = null, duration = 4200) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      if (duration > 0) {
        setTimeout(() => remove(id), duration);
      }
    },
    [remove]
  );

  const toast = {
    success: (message, title) => push('success', message, title),
    error: (message, title) => push('error', message, title, 5600),
    info: (message, title) => push('info', message, title),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
        {toasts.map((item) => {
          const styles = {
            success:
              'border-emerald-200 bg-white text-slate-900 dark:border-emerald-800/60 dark:bg-navy-900 dark:text-slate-100',
            error:
              'border-rose-200 bg-white text-slate-900 dark:border-rose-800/60 dark:bg-navy-900 dark:text-slate-100',
            info:
              'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-100',
          }[item.type];
          const Icon = item.type === 'success' ? CheckCircle2 : item.type === 'error' ? AlertCircle : Info;
          const iconColor =
            item.type === 'success'
              ? 'text-emerald-600 dark:text-emerald-400'
              : item.type === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-sky-600 dark:text-sky-400';

          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-elevated transition-all ${styles}`}
              role="status"
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
              <div className="min-w-0 flex-1">
                {item.title && <p className="text-sm font-semibold">{item.title}</p>}
                <p className="text-sm text-slate-600 dark:text-slate-300">{item.message}</p>
              </div>
              <button
                onClick={() => remove(item.id)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-navy-800"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
