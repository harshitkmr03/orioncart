import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Loader2, Plus, RefreshCw, ShieldAlert, Tag, TrendingUp } from 'lucide-react';
import { couponAPI, disputeAPI, productAPI, shopAPI } from '../services/api';
import { useToast } from '../context/toastStore';

const URGENCY_STYLES = {
    CRITICAL: 'bg-red-100 text-red-700',
    HIGH: 'bg-amber-100 text-amber-800',
    MEDIUM: 'bg-blue-100 text-blue-700',
};

const SellerOperationsPanels = ({ shopId, activeTab, onInventoryChanged }) => {
    const toast = useToast();
    const [days, setDays] = useState(7);
    const [trends, setTrends] = useState(null);
    const [restockList, setRestockList] = useState([]);
    const [coupons, setCoupons] = useState([]);
    const [disputes, setDisputes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [couponForm, setCouponForm] = useState({
        code: '',
        discountType: 'PERCENTAGE',
        discountValue: '10',
        minOrderValue: '100',
        maxUses: '50',
    });

    const loadPanelData = useCallback(async () => {
        if (!shopId) return;
        try {
            setLoading(true);
            setError('');
            if (activeTab === 'analytics') {
                const [trendRes, restockRes] = await Promise.all([
                    shopAPI.getAnalyticsTrends(shopId, days),
                    shopAPI.getRestockSuggestions(shopId),
                ]);
                setTrends(trendRes);
                setRestockList(Array.isArray(restockRes) ? restockRes : []);
            } else if (activeTab === 'coupons') {
                const list = await couponAPI.getShopCoupons(shopId);
                setCoupons(Array.isArray(list) ? list : []);
            } else if (activeTab === 'disputes') {
                const list = await disputeAPI.getShopDisputes(shopId);
                setDisputes(Array.isArray(list) ? list : []);
            }
        } catch (err) {
            setError(err.message || 'Unable to load panel data');
        } finally {
            setLoading(false);
        }
    }, [shopId, activeTab, days]);

    useEffect(() => {
        if (activeTab !== 'operations') {
            loadPanelData();
        }
    }, [activeTab, loadPanelData]);

    const handleQuickRestock = async (item) => {
        try {
            const nextQty = Number(item.currentStock || 0) + Number(item.suggestedReorderQty || 10);
            await productAPI.updateStock(item.productId, nextQty);
            await Promise.all([loadPanelData(), onInventoryChanged?.()]);
        } catch (err) {
            setError(err.message || 'Failed to restock product');
        }
    };

    const handleCreateCoupon = async (event) => {
        event.preventDefault();
        try {
            const created = await couponAPI.createShopCoupon(shopId, {
                code: couponForm.code.trim().toUpperCase(),
                discountType: couponForm.discountType,
                discountValue: Number(couponForm.discountValue),
                minOrderValue: Number(couponForm.minOrderValue || 0),
                maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : null,
            });
            setCoupons((prev) => [created, ...prev]);
            setCouponForm({ code: '', discountType: 'PERCENTAGE', discountValue: '10', minOrderValue: '100', maxUses: '50' });
        } catch (err) {
            setError(err.message || 'Failed to create coupon');
        }
    };

    const handleToggleCoupon = async (couponId) => {
        try {
            const updated = await couponAPI.toggleCoupon(couponId);
            setCoupons((prev) => prev.map((c) => (c.id === couponId ? updated : c)));
        } catch (err) {
            setError(err.message || 'Failed to update coupon');
        }
    };

    const handleRespondDispute = async (disputeId, resolve, issueRefund) => {
        const reply = await toast.prompt({
            title: issueRefund ? 'Approve Refund & Close Dispute' : 'Respond to Buyer',
            message: issueRefund ? 'Enter refund confirmation note:' : 'Enter response to buyer:',
            defaultValue: issueRefund ? 'Approved refund from store' : 'Investigated and addressed',
            confirmLabel: 'Send Response',
        });
        if (reply === null) return;
        try {
            const updated = await disputeAPI.respond(disputeId, { response: reply, resolve, issueRefund });
            setDisputes((prev) => prev.map((d) => (d.id === disputeId ? updated : d)));
            toast.success('Dispute response saved.');
        } catch (err) {
            setError(err.message || 'Failed to update dispute');
            toast.error(err.message || 'Failed to update dispute');
        }
    };

    if (activeTab === 'operations') return null;

    const series = Array.isArray(trends?.dailySeries) ? trends.dailySeries : [];
    const maxRev = Math.max(1, ...series.map((d) => Number(d.revenue || 0)));

    return (
        <div className="space-y-6">
            {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="card flex items-center justify-center py-16">
                    <Loader2 className="h-7 w-7 animate-spin text-primary" />
                </div>
            ) : (
                <>
                    {activeTab === 'analytics' && (
                        <div className="space-y-6">
                            <div className="card">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <BarChart3 className="h-5 w-5 text-primary" />
                                        <h2 className="text-xl font-bold text-gray-900">Revenue & Order Trends</h2>
                                    </div>
                                    <div className="flex gap-2">
                                        {[7, 30].map((d) => (
                                            <button
                                                key={d}
                                                type="button"
                                                onClick={() => setDays(d)}
                                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                                    days === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                                                }`}
                                            >
                                                Last {d}d
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {trends && (
                                    <div className="mt-5 grid gap-4 md:grid-cols-3">
                                        <div className="rounded-2xl bg-slate-50 p-4">
                                            <p className="text-xs uppercase text-slate-500">Period Revenue</p>
                                            <p className="mt-1 text-2xl font-bold text-slate-900">
                                                ₹{Number(trends.totalRevenue || 0).toFixed(2)}
                                            </p>
                                        </div>
                                        <div className="rounded-2xl bg-slate-50 p-4">
                                            <p className="text-xs uppercase text-slate-500">Period Orders</p>
                                            <p className="mt-1 text-2xl font-bold text-slate-900">{trends.totalOrders ?? 0}</p>
                                        </div>
                                        <div className="rounded-2xl bg-slate-50 p-4">
                                            <p className="text-xs uppercase text-slate-500">Fulfillment Mix</p>
                                            <p className="mt-1 text-xs font-medium text-slate-700">
                                                {Object.entries(trends.fulfillmentBreakdown || {})
                                                    .map(([k, v]) => `${k}: ${v}`)
                                                    .join(' • ') || 'No orders'}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {series.length > 0 && (
                                    <div className="mt-6 flex h-44 items-end gap-2 overflow-x-auto rounded-2xl bg-slate-50 p-4">
                                        {series.map((point) => {
                                            const heightPct = Math.max(8, Math.round((Number(point.revenue || 0) / maxRev) * 100));
                                            return (
                                                <div key={point.date} className="flex min-w-[28px] flex-1 flex-col items-center gap-1">
                                                    <div
                                                        className="w-full max-w-[32px] rounded-t-lg bg-primary/85 transition-all hover:bg-primary"
                                                        style={{ height: `${heightPct}%` }}
                                                        title={`${point.date}: ₹${Number(point.revenue || 0).toFixed(2)} (${point.orders} orders)`}
                                                    />
                                                    <span className="text-[10px] text-slate-500">{String(point.date).slice(5)}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="card">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <TrendingUp className="h-5 w-5 text-amber-600" />
                                        <h3 className="text-lg font-bold text-gray-900">Velocity Restock Suggestions</h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={loadPanelData}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        Refresh
                                    </button>
                                </div>
                                {restockList.length === 0 ? (
                                    <p className="mt-4 text-sm text-slate-500">Inventory levels look healthy based on 14-day sales velocity.</p>
                                ) : (
                                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                                        {restockList.map((item) => (
                                            <div key={item.productId} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <p className="font-semibold text-slate-900">{item.productName}</p>
                                                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${URGENCY_STYLES[item.urgency] || 'bg-slate-100 text-slate-700'}`}>
                                                            {item.urgency}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        Stock: {item.currentStock} • 14d sold: {item.unitsSoldLast14Days} • Suggested +{item.suggestedReorderQty}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleQuickRestock(item)}
                                                    className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                                                >
                                                    +{item.suggestedReorderQty} Restock
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'coupons' && (
                        <div className="card space-y-5">
                            <div className="flex items-center gap-2">
                                <Tag className="h-5 w-5 text-primary" />
                                <h2 className="text-xl font-bold text-gray-900">Store Promo Coupons</h2>
                            </div>
                            <form onSubmit={handleCreateCoupon} className="grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-5">
                                <input
                                    type="text"
                                    placeholder="CODE (e.g. SAVE15)"
                                    value={couponForm.code}
                                    onChange={(e) => setCouponForm((p) => ({ ...p, code: e.target.value }))}
                                    required
                                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm uppercase"
                                />
                                <select
                                    value={couponForm.discountType}
                                    onChange={(e) => setCouponForm((p) => ({ ...p, discountType: e.target.value }))}
                                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="PERCENTAGE">Percentage (%)</option>
                                    <option value="FLAT">Flat (₹)</option>
                                </select>
                                <input
                                    type="number"
                                    placeholder="Value"
                                    value={couponForm.discountValue}
                                    onChange={(e) => setCouponForm((p) => ({ ...p, discountValue: e.target.value }))}
                                    required
                                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                                />
                                <input
                                    type="number"
                                    placeholder="Min ₹"
                                    value={couponForm.minOrderValue}
                                    onChange={(e) => setCouponForm((p) => ({ ...p, minOrderValue: e.target.value }))}
                                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                                />
                                <button
                                    type="submit"
                                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
                                >
                                    <Plus className="h-4 w-4" />
                                    Add Coupon
                                </button>
                            </form>

                            {coupons.length === 0 ? (
                                <p className="text-sm text-slate-500">No store coupons created yet.</p>
                            ) : (
                                <div className="grid gap-3 md:grid-cols-3">
                                    {coupons.map((c) => (
                                        <div key={c.id} className="rounded-2xl border border-slate-200 p-4">
                                            <div className="flex items-center justify-between">
                                                <span className="font-mono font-bold text-slate-900">{c.code}</span>
                                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                                                    {c.active ? 'Active' : 'Paused'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-slate-600">
                                                {c.discountType === 'PERCENTAGE' ? `${c.discountValue}% off` : `₹${c.discountValue} off`} • Min ₹{c.minOrderValue}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleCoupon(c.id)}
                                                className="mt-3 rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                            >
                                                {c.active ? 'Pause' : 'Activate'}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'disputes' && (
                        <div className="card space-y-4">
                            <div className="flex items-center gap-2">
                                <ShieldAlert className="h-5 w-5 text-rose-600" />
                                <h2 className="text-xl font-bold text-gray-900">Buyer Disputes</h2>
                            </div>
                            {disputes.length === 0 ? (
                                <p className="text-sm text-slate-500">No disputes filed for this store.</p>
                            ) : (
                                <div className="space-y-3">
                                    {disputes.map((d) => (
                                        <div key={d.id} className="rounded-2xl border border-slate-200 p-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <p className="font-bold text-slate-900">
                                                    Dispute #{d.id} • Order #{d.orderId} ({d.customerName})
                                                </p>
                                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                                                    {d.status}{d.refundIssued ? ' • Refunded' : ''}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-sm text-slate-600">{d.reason}: {d.description}</p>
                                            {d.shopkeeperResponse && (
                                                <p className="mt-2 rounded-xl bg-slate-50 p-2 text-xs text-slate-700">
                                                    Your response: {d.shopkeeperResponse}
                                                </p>
                                            )}
                                            {d.status !== 'RESOLVED' && d.status !== 'REJECTED' && (
                                                <div className="mt-3 flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRespondDispute(d.id, false, false)}
                                                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        Post Reply (In Review)
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRespondDispute(d.id, true, true)}
                                                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                                    >
                                                        Resolve & Issue Refund
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default SellerOperationsPanels;
