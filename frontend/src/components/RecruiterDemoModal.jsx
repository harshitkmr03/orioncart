import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Compass, Layers, ShieldCheck, Sparkles, Truck, Store, User, X } from 'lucide-react';
import { DEMO_ROLES, isDemoModeEnabled, loginWithDemoRole } from '../utils/demoAccounts';
import { useToast } from '../context/toastStore';

const ROLE_ICONS = {
    buyer: User,
    seller: Store,
    driver: Truck,
    admin: ShieldCheck,
};

const readCurrentUser = () => {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        return null;
    }
};

const RecruiterDemoModal = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [isOpen, setIsOpen] = useState(false);
    const [activeLoadingId, setActiveLoadingId] = useState(null);
    const [currentUser, setCurrentUser] = useState(readCurrentUser);

    const demoEnabled = isDemoModeEnabled();

    useEffect(() => {
        const handleOpen = () => {
            setCurrentUser(readCurrentUser());
            setIsOpen(true);
        };
        const syncUser = () => setCurrentUser(readCurrentUser());

        window.addEventListener('openDemoGuide', handleOpen);
        window.addEventListener('authChanged', syncUser);
        window.addEventListener('storage', syncUser);
        return () => {
            window.removeEventListener('openDemoGuide', handleOpen);
            window.removeEventListener('authChanged', syncUser);
            window.removeEventListener('storage', syncUser);
        };
    }, []);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    const handleLaunchStage = useCallback(async (roleConfig) => {
        setActiveLoadingId(roleConfig.id);
        try {
            const alreadyMatched = currentUser?.role === roleConfig.roleBadge
                && Boolean(localStorage.getItem('authToken'));
            if (!alreadyMatched) {
                await loginWithDemoRole(roleConfig);
                toast.success(`Switched to Demo ${roleConfig.label}`);
            }
            setIsOpen(false);
            navigate(roleConfig.route);
        } catch (err) {
            toast.error(err?.message || `Unable to switch to ${roleConfig.label} demo account`);
        } finally {
            setActiveLoadingId(null);
        }
    }, [currentUser, navigate, toast]);

    if (!demoEnabled || !isOpen) {
        return null;
    }

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recruiter-demo-title"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 px-6 py-5 backdrop-blur">
                    <div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                            <Sparkles size={13} />
                            Recruiter Product Walkthrough
                        </div>
                        <h2 id="recruiter-demo-title" className="mt-2 font-display text-2xl font-bold text-slate-900">
                            Explore All 4 Portals in 1 Click
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                            Every demo role uses real JWT authentication against Spring Boot and fires live async events to the Notification microservice.
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="Close recruiter walkthrough"
                        onClick={() => setIsOpen(false)}
                        className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="space-y-5 px-6 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                <Layers size={14} className="text-primary" />
                                Hybrid Stack:
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">React 19 Storefront</span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">Spring Boot 3 + Outbox</span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">Node Notification Service (:7071)</span>
                        </div>
                        <span className="font-semibold text-slate-800">
                            Active:{' '}
                            <span className="text-primary">
                                {currentUser?.role ? `${currentUser.name || currentUser.email} (${currentUser.role})` : 'Guest Visitor'}
                            </span>
                        </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {DEMO_ROLES.map((roleConfig) => {
                            const Icon = ROLE_ICONS[roleConfig.id] || Compass;
                            const isCurrent = currentUser?.role === roleConfig.roleBadge;
                            const isBusy = activeLoadingId === roleConfig.id;
                            return (
                                <div
                                    key={roleConfig.id}
                                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                                        isCurrent
                                            ? 'border-primary bg-indigo-50/40 ring-1 ring-primary/30'
                                            : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${roleConfig.pillClass}`}>
                                                <Icon size={13} />
                                                Step {roleConfig.stepNumber} · {roleConfig.label}
                                            </span>
                                            <span className="font-mono text-[11px] text-slate-400">
                                                {roleConfig.username} / {roleConfig.password}
                                            </span>
                                        </div>
                                        <h3 className="mt-2.5 text-base font-bold text-slate-900">
                                            {roleConfig.personaName}
                                        </h3>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                            {roleConfig.summary}
                                        </p>
                                        <p className="mt-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                                            {roleConfig.technicalHighlight}
                                        </p>
                                    </div>

                                    <div className="mt-4 flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            disabled={Boolean(activeLoadingId)}
                                            onClick={() => handleLaunchStage(roleConfig)}
                                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-primary disabled:opacity-50"
                                        >
                                            {isBusy ? (
                                                'Switching...'
                                            ) : isCurrent ? (
                                                <>
                                                    <CheckCircle2 size={14} className="text-emerald-400" />
                                                    Open {roleConfig.label} Portal
                                                </>
                                            ) : (
                                                <>
                                                    Sign in as {roleConfig.label}
                                                    <ArrowRight size={14} />
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-600">
                            Want to test registering a brand-new user or normal login? Standard <span className="font-semibold text-slate-800">Sign In & Create Account</span> remains 100% live.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(false);
                                window.dispatchEvent(new CustomEvent('openAuthModal'));
                            }}
                            className="shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
                        >
                            Open Standard Sign In
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default RecruiterDemoModal;
