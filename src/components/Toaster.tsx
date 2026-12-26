import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  push: (toast: Omit<ToastItem, 'id'>) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss]
  );

  const success = useCallback(
    (title: string, message?: string) => push({ title, message, tone: 'success' }),
    [push]
  );
  const error = useCallback(
    (title: string, message?: string) => push({ title, message, tone: 'error' }),
    [push]
  );
  const info = useCallback(
    (title: string, message?: string) => push({ title, message, tone: 'info' }),
    [push]
  );

  return (
    <ToastContext.Provider value={{ push, success, error, info }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-4 right-4 z-[90] flex flex-col gap-2.5 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
      >
        {items.map((item) => {
          const Icon =
            item.tone === 'success'
              ? CheckCircle2
              : item.tone === 'error'
              ? AlertCircle
              : Info;
          const toneStyle =
            item.tone === 'success'
              ? 'bg-permukaan border-sukses/30 text-tinta'
              : item.tone === 'error'
              ? 'bg-permukaan border-bahaya/30 text-tinta'
              : 'bg-permukaan border-laut/25 text-tinta';
          const iconColor =
            item.tone === 'success'
              ? 'text-sukses'
              : item.tone === 'error'
              ? 'text-bahaya'
              : 'text-laut';

          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-[12px] border shadow-[var(--shadow-popover)] animate-surface-in ${toneStyle}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold leading-snug">{item.title}</p>
                {item.message && (
                  <p className="text-[13px] text-tinta-lembut mt-0.5 leading-snug">
                    {item.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Tutup notifikasi"
                className="p-1 rounded-md text-tinta-lembut hover:text-tinta hover:bg-kanvas transition-colors min-h-[28px] min-w-[28px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus digunakan di dalam ToastProvider.');
  return ctx;
}
