import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Minus, Plus, ShieldCheck, Sparkles, Star, X } from 'lucide-react';
import { holdsAPI, productAPI } from '../services/api';
import { getDiscountPercent } from '../utils/orderUtils';
import { handleProductImageError, resolveProductImage } from '../utils/productImages';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { useToast } from '../context/toastStore';

const ProductQuickViewModal = ({ product, onClose, onAddToCart, onUpdateQuantity, cartItems = [] }) => {
    const toast = useToast();
    const [alternatives, setAlternatives] = useState([]);
    const [loadingAlts, setLoadingAlts] = useState(false);
    const [notified, setNotified] = useState(false);
    const [holdRequested, setHoldRequested] = useState(false);
    const [requestingHold, setRequestingHold] = useState(false);

    useModalAccessibility(Boolean(product), onClose);

    const stock = product ? Number(product.onlineAvailableStock ?? product.stockQuantity ?? product.stock_qty ?? 0) : 0;
    const isOutOfStock = Boolean(product && stock <= 0);

    useEffect(() => {
        if (!product || !isOutOfStock) {
            return undefined;
        }
        let cancelled = false;
        Promise.resolve()
            .then(() => {
                if (!cancelled) setLoadingAlts(true);
                return productAPI.getAlternatives(product.id, 4);
            })
            .then((data) => {
                if (!cancelled) setAlternatives(Array.isArray(data) ? data : []);
            })
            .catch(() => {
                if (!cancelled) setAlternatives([]);
            })
            .finally(() => {
                if (!cancelled) setLoadingAlts(false);
            });
        return () => { cancelled = true; };
    }, [product, isOutOfStock]);

    if (!product) return null;

    const currentItem = (cartItems || []).find((item) => item.id === product.id);
    const qtyInCart = currentItem?.quantity || 0;
    const rawMrp = product.mrp ?? product.originalPrice ?? null;
    const compareMrp = rawMrp != null && Number.isFinite(Number(rawMrp))
        ? Math.round(Number(rawMrp) * 100) / 100
        : null;
    const discountPct = getDiscountPercent(product.price, compareMrp);
    const freshnessLabel = product.lastStockUpdateAt
        ? `Verified ${new Date(product.lastStockUpdateAt).toLocaleDateString()}`
        : 'Live store inventory';

    const handleRequestHold = async () => {
        if (!localStorage.getItem('authToken')) {
            window.dispatchEvent(new CustomEvent('openAuthModal'));
            return;
        }
        try {
            setRequestingHold(true);
            await holdsAPI.requestHold(product.id, 1, 'Check shelf availability before pickup visit');
            setHoldRequested(true);
            toast.success(`Requested a 15-min shelf check from ${product.shopName || 'the store'}. Check My Account for confirmation before traveling.`);
        } catch (err) {
            toast.error(err?.message || 'Unable to send shelf hold request.');
        } finally {
            setRequestingHold(false);
        }
    };

    const handleNotify = async () => {
        if (!localStorage.getItem('authToken')) {
            window.dispatchEvent(new CustomEvent('openAuthModal'));
            return;
        }
        try {
            const res = await productAPI.notifyMe(product.id);
            setNotified(Boolean(res?.subscribed ?? true));
            toast.success(`Subscribed for ${product.name} restock alerts.`);
        } catch (err) {
            toast.error(err?.message || 'Unable to set alert.');
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-quickview-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
            <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close product preview"
                    className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-slate-600 shadow hover:bg-slate-100"
                >
                    <X className="h-5 w-5" />
                </button>

                <div className="grid gap-6 p-6 md:grid-cols-2">
                    <div className="relative overflow-hidden rounded-2xl bg-slate-100">
                        <img
                            src={resolveProductImage(product)}
                            onError={handleProductImageError}
                            alt={product.name}
                            className="h-64 w-full object-cover md:h-full"
                        />
                        {discountPct > 0 && (
                            <span className="absolute left-3 top-3 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow">
                                {discountPct}% OFF
                            </span>
                        )}
                    </div>

                    <div className="flex flex-col justify-between space-y-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                {product.category && (
                                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                                        {product.category}
                                    </span>
                                )}
                                {product.unitLabel && (
                                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                                        {product.unitLabel}
                                    </span>
                                )}
                            </div>

                            <h2 id="product-quickview-title" className="mt-3 text-2xl font-bold text-slate-900">
                                {product.name}
                            </h2>

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                    {Number(product.rating || 4.5).toFixed(1)}
                                </span>
                                <span>{stock > 0 ? `${stock} available online` : 'Currently sold out online'}</span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                    <Clock className="h-3 w-3" />
                                    {freshnessLabel}
                                </span>
                            </div>

                            <p className="mt-4 text-sm leading-relaxed text-slate-600">
                                {product.description || 'Freshly stocked quality product from your local OrionCart partner shop.'}
                            </p>
                        </div>

                        <div className="space-y-4 border-t border-slate-100 pt-4">
                            <div className="flex items-baseline gap-2.5">
                                <span className="text-2xl font-bold text-slate-900 tabular-nums">₹{product.price}</span>
                                {compareMrp && Number(compareMrp) > Number(product.price) && (
                                    <span className="text-sm text-slate-400 line-through tabular-nums">₹{compareMrp}</span>
                                )}
                            </div>

                            {stock > 0 ? (
                                qtyInCart > 0 && onUpdateQuantity ? (
                                    <div className="flex items-center justify-between rounded-xl border border-primary bg-primary/5 px-3 py-2">
                                        <button
                                            type="button"
                                            onClick={() => onUpdateQuantity(product.id, -1)}
                                            aria-label={`Decrease quantity of ${product.name}`}
                                            className="rounded-lg bg-white p-2 text-primary shadow-sm hover:bg-slate-50"
                                        >
                                            <Minus className="h-4 w-4" />
                                        </button>
                                        <span className="text-sm font-bold text-primary tabular-nums">{qtyInCart} in cart</span>
                                        <button
                                            type="button"
                                            onClick={() => onUpdateQuantity(product.id, 1)}
                                            disabled={qtyInCart >= stock}
                                            aria-label={`Increase quantity of ${product.name}`}
                                            className="rounded-lg bg-white p-2 text-primary shadow-sm hover:bg-slate-50 disabled:opacity-40"
                                        >
                                            <Plus className="h-4 w-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => onAddToCart?.(product)}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Add to Cart
                                    </button>
                                )
                            ) : (
                                <div className="space-y-2.5">
                                    <button
                                        type="button"
                                        onClick={handleRequestHold}
                                        disabled={holdRequested || requestingHold}
                                        className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                                            holdRequested
                                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                                : 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                                        }`}
                                    >
                                        <ShieldCheck className="h-4 w-4" />
                                        {holdRequested ? 'Shelf Check Sent (Wait Before Traveling)' : requestingHold ? 'Requesting Store Check...' : 'Ask Shop to Confirm & Hold (15 min)'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleNotify}
                                        disabled={notified}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-5 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                                    >
                                        {notified ? <CheckCircle2 className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                                        {notified ? 'Restock Alert Active' : 'Notify Me When Back'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {isOutOfStock && (
                    <div className="border-t border-slate-100 bg-slate-50 p-6">
                        <div className="mb-3 flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-primary" />
                            <h3 className="text-sm font-bold text-slate-900">Similar In-Stock Alternatives</h3>
                        </div>
                        {loadingAlts ? (
                            <p className="text-xs text-slate-500">Finding in-stock substitutes...</p>
                        ) : alternatives.length === 0 ? (
                            <p className="text-xs text-slate-500">No close substitutes currently available.</p>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {alternatives.map((alt) => (
                                    <div key={alt.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <img
                                                src={resolveProductImage(alt)}
                                                onError={handleProductImageError}
                                                alt={alt.name}
                                                className="h-12 w-12 shrink-0 rounded-lg object-cover bg-slate-100"
                                            />
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900">{alt.name}</p>
                                                <p className="text-xs font-bold text-primary tabular-nums">₹{alt.price}</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onAddToCart?.(alt)}
                                            className="shrink-0 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white transition"
                                        >
                                            Add
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductQuickViewModal;
