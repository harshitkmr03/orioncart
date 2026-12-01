import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Navigation, Package, RefreshCw, Truck } from 'lucide-react';
import { driverAPI } from '../services/api';
import { formatStatusLabel, statusBadgeClass } from '../utils/orderUtils';

const DriverDashboard = () => {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busyOrderId, setBusyOrderId] = useState(null);
    const [error, setError] = useState('');
    const [currentUser] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('user') || 'null');
        } catch {
            return null;
        }
    });

    const loadQueue = useCallback(async () => {
        if (!localStorage.getItem('authToken')) {
            setLoading(false);
            return;
        }
        try {
            setError('');
            const list = await driverAPI.getOrders();
            setOrders(Array.isArray(list) ? list : []);
        } catch (err) {
            setError(err.message || 'Unable to load driver delivery queue');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadQueue();
        const handler = () => loadQueue();
        window.addEventListener('orderUpdated', handler);
        return () => window.removeEventListener('orderUpdated', handler);
    }, [loadQueue]);

    const handleClaim = async (orderId) => {
        try {
            setBusyOrderId(orderId);
            const updated = await driverAPI.claimOrder(orderId);
            setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        } catch (err) {
            setError(err.message || 'Failed to claim order');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleStepLocation = async (orderId) => {
        try {
            setBusyOrderId(orderId);
            const updated = await driverAPI.updateLocation(orderId, { stepTowardDestination: true });
            setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        } catch (err) {
            setError(err.message || 'Failed to update GPS coordinates');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleMarkDelivered = async (orderId) => {
        try {
            setBusyOrderId(orderId);
            const updated = await driverAPI.markDelivered(orderId);
            setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        } catch (err) {
            setError(err.message || 'Failed to mark order delivered');
        } finally {
            setBusyOrderId(null);
        }
    };

    if (!currentUser || !localStorage.getItem('authToken')) {
        return (
            <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                <Truck className="mx-auto h-10 w-10 text-indigo-600" />
                <h1 className="mt-3 text-2xl font-bold text-slate-900">Driver Fleet Portal</h1>
                <p className="mt-2 text-sm text-slate-600">Sign in with a driver account to claim deliveries and stream live GPS updates.</p>
                <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('openAuthModal'))}
                    className="mt-5 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"
                >
                    Sign In
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">OrionCart Fleet</p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">Driver Delivery Queue</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Signed in as {currentUser.name || currentUser.email} ({currentUser.role})
                    </p>
                </div>
                <button
                    type="button"
                    onClick={loadQueue}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <RefreshCw className="h-4 w-4" />
                    Refresh Queue
                </button>
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-20">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : orders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
                    <Package className="mx-auto mb-3 h-8 w-8 text-slate-400" />
                    No dispatched or active deliveries right now.
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {orders.map((order) => {
                        const isDelivered = (order.status || '').toUpperCase() === 'DELIVERED';
                        const isMine = order.driverId && Number(order.driverId) === Number(currentUser.id);
                        return (
                            <div key={order.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-lg font-bold text-slate-900">
                                            Order #{order.id} {order.awbNumber ? `• ${order.awbNumber}` : ''}
                                        </p>
                                        <p className="text-sm text-slate-500">{order.shopName || 'Local Store'}</p>
                                    </div>
                                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(order.status)}`}>
                                        {formatStatusLabel(order.status)}
                                    </span>
                                </div>

                                <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-3.5 text-sm text-slate-700">
                                    <p className="flex items-start gap-2">
                                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                        <span>{order.deliveryAddress || 'Address on slip'}</span>
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        Customer: {order.contactName || order.customerName} • {order.contactPhone || 'N/A'}
                                    </p>
                                    {order.driverLatitude != null && order.driverLongitude != null && (
                                        <p className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                                            <Navigation className="h-3.5 w-3.5" />
                                            Live GPS: {Number(order.driverLatitude).toFixed(4)}, {Number(order.driverLongitude).toFixed(4)}
                                        </p>
                                    )}
                                </div>

                                {!isDelivered && (
                                    <div className="mt-4 flex flex-wrap gap-2">
                                        {!isMine && (
                                            <button
                                                type="button"
                                                disabled={busyOrderId === order.id}
                                                onClick={() => handleClaim(order.id)}
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                                            >
                                                <Truck className="h-3.5 w-3.5" />
                                                Claim Delivery
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={busyOrderId === order.id}
                                            onClick={() => handleStepLocation(order.id)}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60"
                                        >
                                            <Navigation className="h-3.5 w-3.5" />
                                            Ping Next GPS Step
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyOrderId === order.id}
                                            onClick={() => handleMarkDelivered(order.id)}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Mark Delivered
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default DriverDashboard;
