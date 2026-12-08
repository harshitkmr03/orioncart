import React, { useEffect, useState } from 'react';
import { Bell, Heart, Minus, Plus, Star } from 'lucide-react';
import { productAPI } from '../services/api';
import { getDiscountPercent } from '../utils/orderUtils';
import { useToast } from '../context/toastStore';
import { handleProductImageError, resolveProductImage } from '../utils/productImages';

const readCartQtyForProduct = (productId) => {
    try {
        const cart = JSON.parse(localStorage.getItem('cart') || '[]');
        const found = Array.isArray(cart) ? cart.find((item) => item.id === productId) : null;
        return found?.quantity || 0;
    } catch {
        return 0;
    }
};

const ProductCard = ({
    product,
    onAddToCart,
    onUpdateQuantity = null,
    cartQuantity: controlledCartQty = undefined,
    isWishlisted = false,
    onToggleWishlist = null,
    onQuickView = null,
}) => {
    const [notified, setNotified] = useState(false);
    const [notifying, setNotifying] = useState(false);
    const [localQty, setLocalQty] = useState(() => readCartQtyForProduct(product.id));
    const toast = useToast();

    useEffect(() => {
        if (controlledCartQty !== undefined) return undefined;
        setLocalQty(readCartQtyForProduct(product.id));
        const syncCart = (event) => {
            const list = event?.detail?.cart;
            if (Array.isArray(list)) {
                const match = list.find((item) => item.id === product.id);
                setLocalQty(match?.quantity || 0);
            } else {
                setLocalQty(readCartQtyForProduct(product.id));
            }
        };
        window.addEventListener('cartUpdated', syncCart);
        return () => window.removeEventListener('cartUpdated', syncCart);
    }, [product.id, controlledCartQty]);

    const cartQty = controlledCartQty !== undefined ? controlledCartQty : localQty;
    const rating = product.rating || 4.5;
    const reviewCount = product.reviewCount || 0;
    const stock = Number(product.onlineAvailableStock ?? product.stockQuantity ?? product.stock_qty ?? 0);
    const inStock = stock > 0;
    const rawMrp = product.mrp ?? product.originalPrice ?? null;
    const compareMrp = rawMrp != null && Number.isFinite(Number(rawMrp))
        ? Math.round(Number(rawMrp) * 100) / 100
        : null;
    const discountPct = getDiscountPercent(product.price, compareMrp);

    const handleNotifyMe = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!localStorage.getItem('authToken')) {
            window.dispatchEvent(new CustomEvent('openAuthModal'));
            return;
        }
        try {
            setNotifying(true);
            const res = await productAPI.notifyMe(product.id);
            const subscribed = Boolean(res?.subscribed ?? true);
            setNotified(subscribed);
            if (subscribed) {
                toast.success(`We'll notify you when ${product.name} is back in stock.`);
            }
        } catch (err) {
            toast.error(err?.message || 'Failed to subscribe for stock alerts.');
        } finally {
            setNotifying(false);
        }
    };

    const handleOpenQuickView = () => {
        onQuickView?.(product);
    };

    return (
        <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div
                className={`relative h-52 overflow-hidden bg-slate-100 ${onQuickView ? 'cursor-pointer' : ''}`}
                onClick={onQuickView ? handleOpenQuickView : undefined}
            >
                <img
                    src={resolveProductImage(product)}
                    onError={handleProductImageError}
                    alt={product.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {onToggleWishlist && (
                    <button
                        type="button"
                        onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            onToggleWishlist(product);
                        }}
                        className={`absolute left-3 top-3 rounded-full p-2 shadow-sm backdrop-blur-sm transition ${
                            isWishlisted
                                ? 'bg-rose-100 text-rose-600'
                                : 'bg-white/90 text-slate-600 hover:bg-white'
                        }`}
                        aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                    >
                        <Heart size={15} className={isWishlisted ? 'fill-current' : ''} />
                    </button>
                )}

                {discountPct > 0 && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                        {discountPct}% OFF
                    </span>
                )}

                {!inStock && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45">
                        <span className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-white">
                            Out of Stock
                        </span>
                    </div>
                )}

                <div className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 backdrop-blur-sm tabular-nums">
                    {inStock ? `${stock} left` : 'Sold out'}
                </div>
            </div>

            <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                    <h3
                        onClick={onQuickView ? handleOpenQuickView : undefined}
                        className={`mb-1 line-clamp-2 text-base font-bold text-slate-900 ${onQuickView ? 'cursor-pointer hover:text-primary' : ''}`}
                    >
                        {product.name}
                    </h3>
                    {product.unitLabel && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {product.unitLabel}
                        </span>
                    )}
                </div>

                <p className="mb-3 flex-1 text-xs text-slate-500 line-clamp-2">
                    {product.description || 'Freshly stocked quality product'}
                </p>

                {reviewCount > 0 && (
                    <div className="mb-3 flex items-center gap-1">
                        <div className="flex items-center">
                            {[...Array(5)].map((_, i) => (
                                <Star
                                    key={i}
                                    size={13}
                                    className={i < Math.floor(rating) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
                                />
                            ))}
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums">({reviewCount})</span>
                    </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="tabular-nums">
                        <span className="text-lg font-bold text-slate-900">₹{product.price}</span>
                        {compareMrp && Number(compareMrp) > Number(product.price) && (
                            <span className="ml-1.5 text-xs text-slate-400 line-through">₹{compareMrp}</span>
                        )}
                    </div>

                    {inStock ? (
                        cartQty > 0 && onUpdateQuantity ? (
                            <div className="inline-flex items-center rounded-xl border border-primary bg-primary text-white shadow-sm">
                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        onUpdateQuantity(product.id, -1);
                                    }}
                                    aria-label={`Decrease quantity of ${product.name}`}
                                    className="px-2.5 py-1.5 hover:bg-primary/80 rounded-l-xl transition"
                                >
                                    <Minus size={14} />
                                </button>
                                <span className="min-w-[1.5rem] text-center text-xs font-bold tabular-nums">{cartQty}</span>
                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        onUpdateQuantity(product.id, 1);
                                    }}
                                    disabled={cartQty >= stock}
                                    aria-label={`Increase quantity of ${product.name}`}
                                    className="px-2.5 py-1.5 hover:bg-primary/80 rounded-r-xl transition disabled:opacity-40"
                                >
                                    <Plus size={14} />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => onAddToCart(product)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white transition"
                                aria-label={`Add ${product.name} to cart`}
                            >
                                <Plus size={14} />
                                Add
                            </button>
                        )
                    ) : (
                        <div className="flex items-center gap-1.5">
                            {onQuickView && (
                                <button
                                    type="button"
                                    onClick={handleOpenQuickView}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                    Similar
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleNotifyMe}
                                disabled={notifying || notified}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                    notified
                                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                        : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                            >
                                <Bell size={12} />
                                {notified ? 'Alert On' : notifying ? '...' : 'Notify'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ProductCard;
