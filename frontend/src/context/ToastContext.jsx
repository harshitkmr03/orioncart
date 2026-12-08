import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { ToastContext } from './toastStore';

const TONE_STYLES = {
    success: {
        box: 'border-emerald-200 bg-emerald-50 text-emerald-900',
        Icon: CheckCircle2,
        iconClass: 'text-emerald-600',
    },
    error: {
        box: 'border-rose-200 bg-rose-50 text-rose-900',
        Icon: AlertCircle,
        iconClass: 'text-rose-600',
    },
    warning: {
        box: 'border-amber-200 bg-amber-50 text-amber-900',
        Icon: AlertTriangle,
        iconClass: 'text-amber-600',
    },
    info: {
        box: 'border-indigo-200 bg-indigo-50 text-indigo-900',
        Icon: Info,
        iconClass: 'text-indigo-600',
    },
};

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);
    const [dialog, setDialog] = useState(null);
    const [promptValue, setPromptValue] = useState('');
    const resolverRef = useRef(null);

    const dismissToast = useCallback((id) => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const showToast = useCallback((message, type = 'info', durationMs = 4000) => {
        if (!message) return;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setToasts((prev) => [...prev.slice(-4), { id, message: String(message), type }]);
        if (durationMs > 0) {
            window.setTimeout(() => {
                setToasts((prev) => prev.filter((item) => item.id !== id));
            }, durationMs);
        }
    }, []);

    const confirm = useCallback(({
        title = 'Confirm action',
        message = 'Are you sure you want to continue?',
        confirmLabel = 'Confirm',
        cancelLabel = 'Cancel',
        tone = 'primary',
    } = {}) => new Promise((resolve) => {
        resolverRef.current = resolve;
        setDialog({ mode: 'confirm', title, message, confirmLabel, cancelLabel, tone });
    }), []);

    const prompt = useCallback(({
        title = 'Enter details',
        message = '',
        defaultValue = '',
        placeholder = '',
        confirmLabel = 'Submit',
        cancelLabel = 'Cancel',
    } = {}) => new Promise((resolve) => {
        resolverRef.current = resolve;
        setPromptValue(defaultValue);
        setDialog({ mode: 'prompt', title, message, placeholder, confirmLabel, cancelLabel });
    }), []);

    const closeDialog = useCallback((result) => {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setDialog(null);
        resolve?.(result);
    }, []);

    useEffect(() => {
        if (!dialog) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                closeDialog(dialog.mode === 'prompt' ? null : false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [dialog, closeDialog]);

    const toastApi = React.useMemo(() => ({
        show: showToast,
        success: (msg, ms) => showToast(msg, 'success', ms),
        error: (msg, ms) => showToast(msg, 'error', ms),
        warning: (msg, ms) => showToast(msg, 'warning', ms),
        info: (msg, ms) => showToast(msg, 'info', ms),
        confirm,
        prompt,
    }), [showToast, confirm, prompt]);

    return (
        <ToastContext.Provider value={toastApi}>
            {children}

            {/* Live Toast Stack */}
            <div
                aria-live="polite"
                aria-atomic="false"
                className="pointer-events-none fixed bottom-4 right-4 z-[9998] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
            >
                {toasts.map((item) => {
                    const cfg = TONE_STYLES[item.type] || TONE_STYLES.info;
                    const Icon = cfg.Icon;
                    return (
                        <div
                            key={item.id}
                            role="status"
                            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lg backdrop-blur-sm ${cfg.box}`}
                        >
                            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconClass}`} />
                            <p className="flex-1 font-medium leading-snug">{item.message}</p>
                            <button
                                type="button"
                                onClick={() => dismissToast(item.id)}
                                aria-label="Dismiss notification"
                                className="rounded-full p-0.5 opacity-70 hover:opacity-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    );
                })}
            </div>

            {/* Accessible Confirm / Prompt Modal */}
            {dialog && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="orion-dialog-title"
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
                >
                    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
                        <h2 id="orion-dialog-title" className="text-lg font-bold text-slate-900">
                            {dialog.title}
                        </h2>
                        {dialog.message && (
                            <p className="mt-2 text-sm text-slate-600">{dialog.message}</p>
                        )}
                        {dialog.mode === 'prompt' && (
                            <textarea
                                rows={3}
                                autoFocus
                                value={promptValue}
                                placeholder={dialog.placeholder}
                                onChange={(e) => setPromptValue(e.target.value)}
                                className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                        )}
                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => closeDialog(dialog.mode === 'prompt' ? null : false)}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                {dialog.cancelLabel}
                            </button>
                            <button
                                type="button"
                                onClick={() => closeDialog(dialog.mode === 'prompt' ? promptValue : true)}
                                className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                                    dialog.tone === 'danger'
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : 'bg-primary hover:bg-primary/90'
                                }`}
                            >
                                {dialog.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ToastContext.Provider>
    );
};

