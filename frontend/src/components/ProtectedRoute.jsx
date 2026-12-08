import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { getDemoRoleByExpectedRoles, isDemoModeEnabled, loginWithDemoRole } from '../utils/demoAccounts';
import { useToast } from '../context/toastStore';

const readAuthSnapshot = () => {
    const token = localStorage.getItem('authToken');
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        user = null;
    }
    return { token, user };
};

const ProtectedRoute = ({ allowedRoles = [], title = 'Sign in required', children }) => {
    const [auth, setAuth] = useState(readAuthSnapshot);
    const [demoBusy, setDemoBusy] = useState(false);
    const toast = useToast();
    const demoEnabled = isDemoModeEnabled();
    const suggestedDemo = getDemoRoleByExpectedRoles(allowedRoles);

    useEffect(() => {
        const sync = () => setAuth(readAuthSnapshot());
        window.addEventListener('authChanged', sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener('authChanged', sync);
            window.removeEventListener('storage', sync);
        };
    }, []);

    if (!auth.token || !auth.user?.id) {
        return (
            <div className="mx-auto mt-16 max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <Lock className="mx-auto h-10 w-10 text-primary" />
                <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
                <p className="mt-2 text-sm text-slate-600">
                    Please sign in to continue to this workspace.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('openAuthModal'))}
                        className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"
                    >
                        Sign In
                    </button>
                    {demoEnabled && (
                        <button
                            type="button"
                            disabled={demoBusy}
                            onClick={async () => {
                                setDemoBusy(true);
                                try {
                                    await loginWithDemoRole(suggestedDemo);
                                    toast.success(`Signed in as Demo ${suggestedDemo.label}`);
                                } catch (err) {
                                    toast.error(err?.message || 'Unable to launch demo session');
                                } finally {
                                    setDemoBusy(false);
                                }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                        >
                            <Sparkles size={15} />
                            {demoBusy ? 'Signing in...' : `1-Click Demo (${suggestedDemo.label})`}
                        </button>
                    )}
                </div>
            </div>
        );
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(auth.user.role)) {
        return (
            <div className="mx-auto mt-16 max-w-xl rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
                <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
                <h1 className="mt-4 text-2xl font-bold text-slate-900">Access Restricted</h1>
                <p className="mt-2 text-sm text-slate-600">
                    This area requires {allowedRoles.join(' or ')} permissions. Your account role is{' '}
                    <span className="font-semibold text-slate-800">{auth.user.role || 'CUSTOMER'}</span>.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <Link
                        to="/"
                        className="inline-block rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                    >
                        Back to Marketplace
                    </Link>
                    {demoEnabled && (
                        <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('openDemoGuide'))}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                            <Sparkles size={15} />
                            Switch Demo Role
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return children;
};

export default ProtectedRoute;
