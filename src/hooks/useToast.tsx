import React, { createContext, useContext, useState, useCallback } from 'react';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { clsx } from 'clsx';

type ToastType = 'success' | 'error' | 'info';

const TOAST_TONE = {
    success: { icon: CheckCircle, className: 'text-emerald-700' },
    error: { icon: AlertCircle, className: 'text-red-600' },
    info: { icon: Info, className: 'text-primary-600' },
} as const;

interface Toast {
    id: string;
    message: string;
    type: ToastType;
}

interface ToastContextType {
    toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const toast = useCallback((message: string, type: ToastType = 'info') => {
        const id = Math.random().toString(36).substring(2, 9);
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, type === 'error' ? 6000 : 3500);
    }, []);

    const removeToast = (id: string) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    };

    return (
        <ToastContext.Provider value={{ toast }}>
            {children}
            <div
                role="status"
                aria-live="polite"
                className="pointer-events-none fixed right-4 top-14 z-[70] flex w-[min(92vw,360px)] flex-col gap-2"
            >
                {toasts.map(t => {
                    const { icon: Icon, className } = TOAST_TONE[t.type];
                    return (
                        <div
                            key={t.id}
                            className="pointer-events-auto flex animate-toast-in items-start gap-2.5 rounded border border-slate-200 bg-white px-3 py-2.5 shadow-lg"
                        >
                            <Icon size={16} className={clsx("mt-0.5 shrink-0", className)} />
                            <p className="min-w-0 flex-1 text-[13px] leading-5 text-slate-800 [overflow-wrap:anywhere]">{t.message}</p>
                            <button
                                type="button"
                                onClick={() => removeToast(t.id)}
                                aria-label="Cerrar aviso"
                                className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
};
