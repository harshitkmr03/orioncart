import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowLeft, Cloud, Layers } from 'lucide-react';
import { groupItemsByShop } from '../utils/orderUtils';
import { handleProductImageError, resolveProductImage } from '../utils/productImages';

export default function CartPage({ items: controlledItems, onUpdateQuantity, onRemove, onClear, serverSynced, cartReady = true }) {
  const isControlled = Array.isArray(controlledItems);
  const [localItems, setLocalItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cart') || '[]');
    } catch (error) {
      console.warn('[Cart] Unable to read local cart:', error);
      return [];
    }
  });
  const navigate = useNavigate();

  const items = isControlled ? controlledItems : localItems;

  const emitCartUpdated = (nextCart) => {
    try {
      localStorage.setItem('cart', JSON.stringify(nextCart));
      window.dispatchEvent(new CustomEvent('cartUpdated', { detail: { cart: nextCart } }));
    } catch (error) {
      console.warn('[Cart] Unable to update local cart:', error);
    }
  };

  const updateQuantity = (productId, delta) => {
    if (typeof onUpdateQuantity === 'function') {
      onUpdateQuantity(productId, delta);
      return;
    }
    const updated = items.map(item =>
      item.id === productId
        ? { ...item, quantity: Math.max(1, item.quantity + delta) }
        : item
    );
    setLocalItems(updated);
    emitCartUpdated(updated);
  };

  const removeItem = (productId) => {
    if (typeof onRemove === 'function') {
      onRemove(productId);
      return;
    }
    const updated = items.filter(item => item.id !== productId);
    setLocalItems(updated);
    emitCartUpdated(updated);
  };

  const clearCart = () => {
    if (typeof onClear === 'function') {
      onClear();
      return;
    }
    setLocalItems([]);
    emitCartUpdated([]);
  };

  const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const shopGroups = groupItemsByShop(items);
  const hasUnavailableItems = items.some((item) => (
    Number.isFinite(Number(item.availableStock))
      && (Number(item.availableStock) < 1 || item.quantity > Number(item.availableStock))
  ));
  const tax = Math.round(subtotal * 0.05 * 100) / 100; // 5% tax
  const shipping = subtotal > 0 ? 15 : 0; // Matches Scheduled Delivery base rate; Self-Collect is free
  const total = Math.round((subtotal + tax + shipping) * 100) / 100;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft size={20} />
            Continue Shopping
          </button>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-bold text-gray-900">Shopping Cart</h1>
            {serverSynced && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 border border-green-200">
                <Cloud size={13} />
                Synced to your account
              </span>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm p-12 text-center">
            <ShoppingBag size={48} className="mx-auto text-gray-400 mb-4" />
            <h2 className="text-2xl font-semibold text-gray-900 mb-2">Your cart is empty</h2>
            <p className="text-gray-600 mb-6">Add some items to get started!</p>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90"
            >
              Start Shopping
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-2 space-y-4">
              {shopGroups.length > 1 && (
                <div className="flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
                  <Layers size={18} className="mt-0.5 shrink-0 text-indigo-600" />
                  <div>
                    <p className="font-semibold">
                      Multi-Shop Cart: splitting automatically across {shopGroups.length} stores
                    </p>
                    <p className="mt-1 text-indigo-800">
                      {shopGroups.map((group) => `${group.shopName} (${group.items.length} item${group.items.length > 1 ? 's' : ''})`).join(' • ')}
                    </p>
                  </div>
                </div>
              )}
              <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                <div className="p-6 border-b border-gray-200">
                  <h2 className="text-lg font-semibold text-gray-900">
                    {items.length} item{items.length !== 1 ? 's' : ''} in cart
                  </h2>
                </div>

                <div className="divide-y divide-gray-200">
                  {items.map(item => (
                    <div key={item.id} className="p-6 hover:bg-gray-50 transition-colors">
                      <div className="flex gap-4">
                        {/* Product Image */}
                        <div className="flex-shrink-0">
                          <img
                            src={resolveProductImage(item)}
                            onError={handleProductImageError}
                            alt={item.name}
                            className="w-24 h-24 object-cover rounded-lg bg-gray-100"
                          />
                        </div>

                        {/* Product Details */}
                        <div className="flex-1">
                          <h3 className="font-semibold text-gray-900 text-lg mb-1">{item.name}</h3>
                          <p className="text-sm text-gray-600 mb-4 line-clamp-2">{item.description}</p>

                          {/* Quantity Controls */}
                          <div className="flex items-center gap-4">
                            <div className="flex items-center border border-gray-300 rounded-lg">
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.id, -1)}
                                className="p-2 hover:bg-gray-100"
                                aria-label={`Decrease quantity of ${item.name}`}
                              >
                                <Minus size={16} />
                              </button>
                              <span className="px-4 py-2 font-medium text-gray-900">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.id, 1)}
                                disabled={Number.isFinite(Number(item.availableStock)) && item.quantity >= Number(item.availableStock)}
                                className="p-2 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label={`Increase quantity of ${item.name}`}
                              >
                                <Plus size={16} />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 p-2 rounded"
                              aria-label={`Remove ${item.name} from cart`}
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                          {item.priceChanged && (
                            <p className="mt-2 text-sm text-amber-700">The current price has changed to ₹{Number(item.price).toFixed(2)}.</p>
                          )}
                          {Number(item.availableStock) === 0 ? (
                            <p className="mt-2 text-sm text-red-700">This item is currently out of stock.</p>
                          ) : Number.isFinite(Number(item.availableStock)) && item.quantity > Number(item.availableStock) ? (
                            <p className="mt-2 text-sm text-red-700">Only {item.availableStock} available. Reduce the quantity to continue.</p>
                          ) : null}
                        </div>

                        {/* Price */}
                        <div className="text-right flex flex-col justify-center">
                          <p className="text-sm text-gray-600 mb-2">₹{item.price} each</p>
                          <p className="text-lg font-bold text-gray-900">₹{(item.price * item.quantity).toFixed(2)}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Clear Cart Button */}
                <div className="p-6 border-t border-gray-200 flex justify-between">
                  <button
                    onClick={clearCart}
                    className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg border border-red-200"
                  >
                    Clear Cart
                  </button>
                </div>
              </div>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-sm p-6 sticky top-24">
                <h2 className="text-lg font-semibold text-gray-900 mb-6">Order Summary</h2>

                <div className="space-y-4 border-b border-gray-200 pb-4 mb-4">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span>₹{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Tax (5%)</span>
                    <span>₹{tax.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Delivery (from)</span>
                    <span>{shipping === 0 ? 'Free' : `₹${shipping.toFixed(2)}`}</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Free Self-Collect pickup or express dispatch selectable at checkout.
                  </p>
                </div>

                <div className="flex justify-between items-center mb-6">
                  <span className="text-lg font-semibold text-gray-900">Total</span>
                  <span className="text-2xl font-bold text-primary">₹{total.toFixed(2)}</span>
                </div>

                <button
                  onClick={() => navigate('/checkout')}
                  disabled={!cartReady || hasUnavailableItems}
                  className="w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-primary/90 transition-colors mb-3 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {!cartReady ? 'Sync your cart to continue' : hasUnavailableItems ? 'Update unavailable items' : 'Proceed to Checkout'}
                </button>

                <button
                  onClick={() => navigate('/')}
                  className="w-full border border-gray-300 text-gray-900 py-3 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
                >
                  Continue Shopping
                </button>

                {/* Order Info */}
                <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                  <p className="text-sm text-blue-900">
                    ✓ Free returns within 14 days
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
