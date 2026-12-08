import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, BadgeCheck, Loader2, Plus, RefreshCw, Shield, Store, Tag } from 'lucide-react';
import { adminAPI } from '../services/api';
import { useToast } from '../context/toastStore';
import PortalShell from '../components/ui/PortalShell';

const AdminPage = () => {
    const toast = useToast();
    const [tab, setTab] = useState('shops');
    const [overview, setOverview] = useState(null);
    const [shops, setShops] = useState([]);
    const [disputes, setDisputes] = useState([]);
    const [coupons, setCoupons] = useState([]);
    const [outbox, setOutbox] = useState({ pendingCount: 0, publishedCount: 0, deadLetterCount: 0, events: [] });
    const [retryingEventId, setRetryingEventId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [couponForm, setCouponForm] = useState({
        code: '',
        discountType: 'PERCENTAGE',
        discountValue: '10',
        minOrderValue: '100',
        maxUses: '100',
    });

    const loadAdminData = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const [ov, sh, dp, cp, ob] = await Promise.all([
                adminAPI.getOverview(),
                adminAPI.getShops(),
                adminAPI.getDisputes(),
                adminAPI.getCoupons(),
                adminAPI.getOutbox().catch(() => ({ pendingCount: 0, publishedCount: 0, deadLetterCount: 0, events: [] })),
            ]);
            setOverview(ov);
            setShops(Array.isArray(sh) ? sh : []);
            setDisputes(Array.isArray(dp) ? dp : []);
            setCoupons(Array.isArray(cp) ? cp : []);
            setOutbox(ob || { pendingCount: 0, publishedCount: 0, deadLetterCount: 0, events: [] });
        } catch (err) {
            setError(err.message || 'Admin privileges required to view platform governance');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAdminData();
    }, [loadAdminData]);

    const handleToggleVerify = async (shop) => {
        try {
            const updated = await adminAPI.setShopVerified(shop.id, shop.verified === false);
            setShops((prev) => prev.map((s) => (s.id === shop.id ? updated : s)));
        } catch (err) {
            setError(err.message || 'Failed to toggle verification');
        }
    };

    const handleResolveDispute = async (disputeId, issueRefund) => {
        const note = await toast.prompt({
            title: issueRefund ? 'Approve Refund & Resolve Dispute' : 'Resolve Dispute',
            message: 'Enter resolution notes for the customer and seller.',
            defaultValue: issueRefund ? 'Approved refund by OrionCart Admin' : 'Reviewed and closed',
            confirmLabel: 'Resolve Dispute',
        });
        if (note === null) return;
        try {
            const updated = await adminAPI.resolveDispute(disputeId, {
                resolution: note,
                status: 'RESOLVED',
                issueRefund,
            });
            setDisputes((prev) => prev.map((d) => (d.id === disputeId ? updated : d)));
            toast.success('Dispute resolved.');
        } catch (err) {
            setError(err.message || 'Failed to resolve dispute');
            toast.error(err.message || 'Failed to resolve dispute');
        }
    };

    const handleCreateCoupon = async (event) => {
        event.preventDefault();
        try {
            const created = await adminAPI.createCoupon({
                code: couponForm.code.trim().toUpperCase(),
                discountType: couponForm.discountType,
                discountValue: Number(couponForm.discountValue),
                minOrderValue: Number(couponForm.minOrderValue || 0),
                maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : null,
            });
            setCoupons((prev) => [created, ...prev]);
            setCouponForm({ code: '', discountType: 'PERCENTAGE', discountValue: '10', minOrderValue: '100', maxUses: '100' });
            toast.success(`Coupon ${created.code} created.`);
        } catch (err) {
            setError(err.message || 'Failed to create coupon');
        }
    };

    const handleToggleCoupon = async (id) => {
        try {
            const updated = await adminAPI.toggleCoupon(id);
            setCoupons((prev) => prev.map((c) => (c.id === id ? updated : c)));
        } catch (err) {
            setError(err.message || 'Failed to toggle coupon');
        }
    };

    const handleRetryOutbox = async (id) => {
        try {
            setRetryingEventId(id);
            const updated = await adminAPI.retryOutbox(id);
            setOutbox((prev) => ({
                ...prev,
                events: (prev.events || []).map((ev) => (ev.id === id ? updated : ev)),
            }));
            toast.success(`Outbox event #${id}: ${updated.status}`);
        } catch (err) {
            toast.error(err.message || 'Failed to dispatch outbox event');
        } finally {
            setRetryingEventId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    const portalTabs = [
        { id: 'shops', label: 'Shops', icon: Store, badge: shops.length },
        { id: 'disputes', label: 'Disputes', icon: AlertTriangle, badge: overview?.openDisputes ?? disputes.length },
        { id: 'coupons', label: 'Platform Coupons', icon: Tag, badge: coupons.length },
        {
            id: 'outbox',
            label: 'Event Outbox',
            icon: Activity,
            badge: (outbox.pendingCount || 0) + (outbox.deadLetterCount || 0) || outbox.publishedCount || 0,
        },
    ];

    return (
        <PortalShell
            badge="Platform Governance"
            title="OrionCart Admin Portal"
            subtitle="Verify stores, adjudicate disputes with refunds, manage coupons, and inspect async microservice delivery."
            tabs={portalTabs}
            activeTab={tab}
            onTabChange={setTab}
            headerActions={
                <button
                    type="button"
                    onClick={loadAdminData}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <RefreshCw className="h-4 w-4" />
                    Refresh
                </button>
            }
        >
            {overview && (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {[
                        { label: 'Users', value: overview.totalUsers },
                        { label: 'Verified Shops', value: `${overview.verifiedShops}/${overview.totalShops}` },
                        { label: 'Total Orders', value: overview.totalOrders },
                        { label: 'Gross Revenue', value: `₹${Number(overview.grossRevenue || 0).toFixed(2)}` },
                        { label: 'Open Disputes', value: overview.openDisputes },
                    ].map((stat) => (
                        <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stat.label}</p>
                            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{stat.value}</p>
                        </div>
                    ))}
                </div>
            )}

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {tab === 'shops' && (
                <div className="grid gap-4 md:grid-cols-2">
                    {shops.map((shop) => (
                        <div key={shop.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="font-bold text-slate-900">{shop.name}</p>
                                    <p className="text-xs text-slate-500">{shop.category} • {shop.address || 'Local Store'}</p>
                                </div>
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${shop.verified === false ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                                    {shop.verified === false ? 'Unverified' : 'Verified'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleToggleVerify(shop)}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <BadgeCheck className="h-4 w-4 text-primary" />
                                {shop.verified === false ? 'Approve Verification' : 'Revoke Verification'}
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {tab === 'disputes' && (
                <div className="space-y-4">
                    {disputes.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                            No disputes filed.
                        </div>
                    ) : (
                        disputes.map((d) => (
                            <div key={d.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-bold text-slate-900">
                                        Dispute #{d.id} • Order #{d.orderId} ({d.shopName})
                                    </p>
                                    <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-800">
                                        {d.status}{d.refundIssued ? ' • Refunded' : ''}
                                    </span>
                                </div>
                                <p className="mt-1 text-sm text-slate-600">{d.reason}: {d.description}</p>
                                {d.shopkeeperResponse && (
                                    <p className="mt-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                                        Seller note: {d.shopkeeperResponse}
                                    </p>
                                )}
                                {d.status !== 'RESOLVED' && d.status !== 'REJECTED' && (
                                    <div className="mt-3 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleResolveDispute(d.id, true)}
                                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                        >
                                            Resolve &amp; Issue Refund
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleResolveDispute(d.id, false)}
                                            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            Close Without Refund
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}

            {tab === 'coupons' && (
                <div className="space-y-6">
                    <form onSubmit={handleCreateCoupon} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-5">
                        <input
                            type="text"
                            placeholder="CODE (e.g. ORION20)"
                            value={couponForm.code}
                            onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value }))}
                            required
                            className="rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
                        />
                        <select
                            value={couponForm.discountType}
                            onChange={(e) => setCouponForm((p) => ({ ...p, discountType: e.target.value }))}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        >
                            <option value="PERCENTAGE">Percentage (%)</option>
                            <option value="FLAT">Flat (₹)</option>
                        </select>
                        <input
                            type="number"
                            placeholder="Discount Value"
                            value={couponForm.discountValue}
                            onChange={(e) => setCouponForm((p) => ({ ...p, discountValue: e.target.value }))}
                            required
                            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                        <input
                            type="number"
                            placeholder="Min Order ₹"
                            value={couponForm.minOrderValue}
                            onChange={(e) => setCouponForm((p) => ({ ...p, minOrderValue: e.target.value }))}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                        <button
                            type="submit"
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
                        >
                            <Plus className="h-4 w-4" />
                            Create Coupon
                        </button>
                    </form>

                    <div className="grid gap-4 md:grid-cols-2">
                        {coupons.map((c) => (
                            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-base font-bold text-slate-900">{c.code}</span>
                                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                                        {c.active ? 'Active' : 'Paused'}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-slate-600">
                                    {c.discountType === 'PERCENTAGE' ? `${c.discountValue}% off` : `₹${c.discountValue} off`} • Min ₹{c.minOrderValue} • {c.scope || 'PLATFORM'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => handleToggleCoupon(c.id)}
                                    className="mt-3 rounded-xl border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    {c.active ? 'Disable' : 'Enable'}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'outbox' && (
                <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Pending Relay</p>
                            <p className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">{outbox.pendingCount ?? 0}</p>
                        </div>
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Published to Service</p>
                            <p className="mt-1 text-2xl font-bold text-emerald-900 tabular-nums">{outbox.publishedCount ?? 0}</p>
                        </div>
                        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-rose-800">Dead Letter (DLQ)</p>
                            <p className="mt-1 text-2xl font-bold text-rose-900 tabular-nums">{outbox.deadLetterCount ?? 0}</p>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div>
                                <h2 className="text-base font-bold text-slate-900">Transactional Outbox Events</h2>
                                <p className="text-xs text-slate-500">HMAC-SHA256 signed events relayed asynchronously to notification-service (:7071)</p>
                            </div>
                            <Shield className="h-5 w-5 text-primary" />
                        </div>
                        {(outbox.events || []).length === 0 ? (
                            <div className="p-8 text-center text-sm text-slate-500">No outbox events recorded yet. Place or dispatch an order to publish events.</div>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {(outbox.events || []).map((ev) => (
                                    <div key={ev.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-bold text-slate-900">{ev.eventType}</span>
                                                <span className="text-xs text-slate-500">
                                                    {ev.aggregateType} #{ev.aggregateId}
                                                </span>
                                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                                    ev.status === 'PUBLISHED'
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : ev.status === 'DEAD_LETTER'
                                                            ? 'bg-rose-100 text-rose-700'
                                                            : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {ev.status}
                                                </span>
                                            </div>
                                            {ev.lastError && (
                                                <p className="mt-1 truncate text-xs text-rose-600">{ev.lastError}</p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs text-slate-500 tabular-nums">Retries: {ev.retryCount}</span>
                                            {ev.status !== 'PUBLISHED' && (
                                                <button
                                                    type="button"
                                                    disabled={retryingEventId === ev.id}
                                                    onClick={() => handleRetryOutbox(ev.id)}
                                                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                                >
                                                    {retryingEventId === ev.id ? 'Sending...' : 'Retry'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </PortalShell>
    );
};

export default AdminPage;
