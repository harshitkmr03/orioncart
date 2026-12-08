import React from 'react';
import { X } from 'lucide-react';
import { formatCurrency } from './sellerUtils';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

const OrderSlipModal = ({ slip, onClose }) => {
    useModalAccessibility(Boolean(slip), onClose);

    if (!slip) {
        return null;
    }

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-slip-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
        >
            <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h3 id="order-slip-modal-title" className="text-xl font-bold text-gray-900">Order Slip</h3>
                        <p className="mt-1 text-sm text-gray-500">Order #{slip.orderId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                            Print
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close order slip"
                            className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                <div className="grid gap-4 rounded-2xl bg-slate-50 p-4 md:grid-cols-2">
                    <div>
                        <p className="text-xs uppercase tracking-wide text-slate-500">Customer</p>
                        <p className="mt-1 font-semibold text-slate-900">{slip.customerName || 'Customer'}</p>
                        <p className="mt-1 text-sm text-slate-600">{slip.customerPhone || 'No phone provided'}</p>
                    </div>
                    <div>
                        <p className="text-xs uppercase tracking-wide text-slate-500">Fulfillment</p>
                        <p className="mt-1 font-semibold text-slate-900">{slip.fulfillmentType}</p>
                        <p className="mt-1 text-sm text-slate-600">{slip.scheduledSlot || slip.scheduleTime || 'No slot selected'}</p>
                    </div>
                </div>

                <div className="mt-5">
                    <p className="text-xs uppercase tracking-wide text-slate-500">Delivery / Pickup Notes</p>
                    <p className="mt-2 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                        {slip.deliveryAddress || slip.note || 'No address provided'}
                    </p>
                </div>

                <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50">
                            <tr>
                                {['Item', 'Qty', 'Price'].map((heading) => (
                                    <th key={heading} className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">
                                        {heading}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {(slip.items || []).map((item, index) => (
                                <tr key={`${item.productId || index}-${index}`}>
                                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{item.productName}</td>
                                    <td className="px-4 py-3 text-sm text-slate-600">{item.quantity}</td>
                                    <td className="px-4 py-3 text-sm text-slate-600">{formatCurrency(item.price)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">Subtotal</p>
                        <p className="mt-1 font-semibold text-slate-900">{formatCurrency(slip.subtotalAmount)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">Tax</p>
                        <p className="mt-1 font-semibold text-slate-900">{formatCurrency(slip.taxAmount)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">Delivery</p>
                        <p className="mt-1 font-semibold text-slate-900">{formatCurrency(slip.deliveryCharge)}</p>
                    </div>
                    <div className="rounded-xl bg-primary/10 p-3">
                        <p className="text-xs uppercase tracking-wide text-primary">Total</p>
                        <p className="mt-1 font-semibold text-primary">{formatCurrency(slip.totalAmount)}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OrderSlipModal;
