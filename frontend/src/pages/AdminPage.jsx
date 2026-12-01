import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Loader2, Shield, Store, Tag, AlertTriangle, Plus } from 'lucide-react';
import { adminAPI } from '../services/api';

const AdminPage = () => {
    const [tab, setTab] = useState('shops');
    const [overview, setOverview] = useState(null);
    const [shops, setShops] = useState([]);
    const [disputes, setDisputes] = useState([]);
    const [coupons, setCoupons] = useState([]);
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
            const [ov, sh, dp, cp] = await Promise.all([
                adminAPI.getOverview(),
                adminAPI.getShops(),
                adminAPI.getDisputes(),
                adminAPI.getCoupons(),
            ]);
            setOverview(ov);
            setShops(Array.isArray(sh) ? sh : []);
            setDisputes(Array.isArray(dp) ? dp : []);
            setCoupons(Array.isArray(cp) ? cp : []);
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
        const note = window.prompt('Resolution notes:', issueRefund ? 'Approved refund by OrionCart Admin' : 'Reviewed and closed');
        if (note === null) return;
        try {
            const updated = await adminAPI.resolveDispute(disputeId, {
                resolution: note,
                status: 'RESOLVED',
                issueRefund,
            });
            setDisputes((prev) => prev.map((d) => (d.id === disputeId ? updated : d)));
        } catch (err) {
            setError(err.message || 'Failed to resolve dispute');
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

    if (loading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-700">
                        <Shield className="h-6 w-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">OrionCart Admin Governance</h1>
                        <p className="text-sm text-slate-500">Verify stores, adjudicate disputes with refunds, and manage platform promotions.</p>
                    </div>
                </div>

                {overview && (
                    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        {[
                            { label: 'Users', value: overview.totalUsers },
                            { label: 'Shops', value: `${overview.verifiedShops}/${overview.totalShops} verified` },
                            { label: 'Total Orders', value: overview.totalOrders },
                            { label: 'Gross Revenue', value: `₹${Number(overview.grossRevenue || 0).toFixed(2)}` },
                            { label: 'Open Disputes', value: overview.openDisputes },
                        ].map((stat) => (
                            <div key={stat.label} className="rounded-2xl bg-slate-50 p-4">
                                <p className="text-xs uppercase tracking-wide text-slate-500">{stat.label}</p>
                                <p className="mt-1 text-xl font-bold text-slate-900">{stat.value}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            <div className="flex flex-wrap gap-2">
                {[
                    { id: 'shops', label: 'Shops', Icon: Store },
                    { id: 'disputes', label: 'Disputes', Icon: AlertTriangle },
                    { id: 'coupons', label: 'Platform Coupons', Icon: Tag },
                ].map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                            tab === item.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        <item.Icon className="h-4 w-4" />
                        {item.label}
                    </button>
                ))}
            </div>

            {tab === 'shops' && (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {shops.map((shop) => (
                        <div key={shop.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="font-bold text-slate-900">{shop.name}</p>
                                    <p className="text-xs text-slate-500">{shop.category} • {shop.address}</p>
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
                        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">No disputes filed.</div>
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
                                            Resolve & Issue Refund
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

                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
        </div>
    );
};

export default AdminPage;
