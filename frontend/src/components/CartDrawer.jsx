import React, { useEffect } from 'react';
import { X, Minus, Plus, ShoppingBag, Store, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/toastStore';
import { groupItemsByShop } from '../utils/orderUtils';
import { handleProductImageError, resolveProductImage } from '../utils/productImages';

const CartDrawer = ({ isOpen, onClose, items = [], onUpdateQuantity, onClear }) => {
    const navigate = useNavigate();
    const toast = useToast();
    const totalAmount = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const shopGroups = groupItemsByShop(items);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose?.();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    const handleProceedToCheckout = () => {
        if (items.length === 0) return;
        try {
            navigate('/checkout');
            onClose();
        } catch (err) {
            console.error('Could not navigate to checkout', err);
            toast.error('Unable to open checkout. Please try again.');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

            <div className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-xl">
                <div className="flex items-center justify-between border-b p-4">
                    <h2 id="cart-drawer-title" className="flex items-center text-lg font-bold">
                        <ShoppingBag className="mr-2 h-5 w-5" />
                        Your Cart ({items.length})
                    </h2>
                    <div className="flex items-center gap-1">
                        {items.length > 0 && (
                            <button
                                type="button"
                                onClick={onClear}
                                aria-label="Clear cart"
                                className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-rose-600"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close cart drawer"
                            className="rounded-full p-2 hover:bg-gray-100"
                        >
                            <X className="h-6 w-6 text-gray-500" />
                        </button>
                    </div>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                    {items.length === 0 ? (
                        <div className="mt-10 text-center text-slate-500">Your cart is empty</div>
                    ) : (
                        shopGroups.map((group) => (
                            <div key={group.shopId || group.shopName} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                                        <Store className="h-3.5 w-3.5 text-primary" />
                                        {group.shopName || 'Local Store'}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                                        ₹{Number(group.subtotal || 0).toFixed(2)}
                                    </span>
                                </div>
                                {group.items.map((item) => (
                                    <div key={item.id} className="flex gap-3 rounded-xl bg-white p-2.5 shadow-sm">
                                        <img
                                            src={resolveProductImage(item)}
                                            onError={handleProductImageError}
                                            alt={item.name}
                                            className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 object-cover"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                                            <p className="text-sm font-bold text-primary tabular-nums">₹{item.price}</p>

                                            <div className="mt-1.5 flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdateQuantity(item.id, -1)}
                                                    aria-label={`Decrease quantity of ${item.name}`}
                                                    className="rounded-md bg-slate-100 p-1 hover:bg-slate-200"
                                                >
                                                    <Minus className="h-3.5 w-3.5" />
                                                </button>
                                                <span className="w-6 text-center text-xs font-bold tabular-nums">{item.quantity}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => onUpdateQuantity(item.id, 1)}
                                                    aria-label={`Increase quantity of ${item.name}`}
                                                    className="rounded-md bg-slate-100 p-1 hover:bg-slate-200"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ))
                    )}
                </div>

                <div className="space-y-3 border-t bg-white p-4">
                    {shopGroups.length > 1 && (
                        <p className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
                            Split automatically across {shopGroups.length} local stores at checkout.
                        </p>
                    )}
                    <div className="flex justify-between text-lg font-bold tabular-nums">
                        <span>Total</span>
                        <span>₹{totalAmount.toFixed(2)}</span>
                    </div>

                    <button
                        type="button"
                        onClick={handleProceedToCheckout}
                        disabled={items.length === 0}
                        className="btn-primary w-full py-3 text-lg shadow-lg shadow-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Proceed to Checkout
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CartDrawer;
