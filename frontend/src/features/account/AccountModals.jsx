import React, { useEffect, useState } from 'react';
import { Camera, Clock, Star, X } from 'lucide-react';
import { formatStatusLabel } from '../../utils/orderUtils';
import { getDisputeDeadline } from './invoicePdf';
import { useToast } from '../../context/toastStore';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

const DISPUTE_REASONS = [
    'ITEM_NOT_DELIVERED',
    'WRONG_ITEM',
    'DAMAGED',
    'QUALITY_ISSUE',
    'OTHER',
];

const formatCountdown = (ms) => {
    if (ms <= 0) return null;
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
};

export const DisputeCountdown = ({ order }) => {
    const deadline = getDisputeDeadline(order);
    const deadlineMs = deadline ? deadline.getTime() : null;
    const [remaining, setRemaining] = useState(() => (deadlineMs ? deadlineMs - Date.now() : -1));

    useEffect(() => {
        if (!deadlineMs) return undefined;
        const update = () => setRemaining(deadlineMs - Date.now());
        const id = setInterval(update, 30_000);
        return () => clearInterval(id);
    }, [deadlineMs]);

    if (!deadlineMs || remaining <= 0) return null;
    const label = formatCountdown(remaining);
    if (!label) return null;

    return (
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <Clock className="h-3 w-3" />
            {label} left to dispute
        </span>
    );
};

export const ReviewModal = ({ order, onClose, onSubmit, submitting }) => {
    const [rating, setRating] = useState(0);
    const [hovered, setHovered] = useState(0);
    const [comment, setComment] = useState('');

    useModalAccessibility(Boolean(order), onClose);

    if (!order) return null;

    const shopId = (order.items?.[0]?.shopId) || null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
        >
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h3 id="review-modal-title" className="text-xl font-bold text-slate-900">Leave a Review</h3>
                        <p className="mt-1 text-sm text-slate-500">Order #{order.id}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close review modal"
                        className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="mb-5 flex justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                        <button
                            key={star}
                            type="button"
                            aria-label={`Rate ${star} out of 5 stars`}
                            onMouseEnter={() => setHovered(star)}
                            onMouseLeave={() => setHovered(0)}
                            onClick={() => setRating(star)}
                            className="transition-transform hover:scale-110"
                        >
                            <Star
                                className={`h-9 w-9 ${
                                    star <= (hovered || rating)
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-300'
                                }`}
                            />
                        </button>
                    ))}
                </div>
                {rating > 0 && (
                    <p className="mb-4 text-center text-sm font-medium text-slate-600">
                        {['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent!'][rating]}
                    </p>
                )}

                <textarea
                    rows={3}
                    maxLength={300}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your experience (optional)"
                    className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                />

                <div className="mt-5 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={rating === 0 || submitting}
                        onClick={() => onSubmit({ orderId: order.id, shopId, rating, comment })}
                        className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
                    >
                        {submitting ? 'Submitting...' : 'Submit Review'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const DisputeModal = ({ order, onClose, onSubmit, submitting }) => {
    const toast = useToast();
    const [form, setForm] = useState({
        shopId: '',
        reason: DISPUTE_REASONS[0],
        description: '',
    });
    const [evidenceImages, setEvidenceImages] = useState([]);

    useModalAccessibility(Boolean(order), onClose);

    const handleImageUpload = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        if (evidenceImages.length + files.length > 3) {
            toast.warning('You can only upload up to 3 images.');
            return;
        }

        files.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                setEvidenceImages((prev) => [...prev, event.target.result]);
            };
            reader.readAsDataURL(file);
        });
        e.target.value = null;
    };

    const removeImage = (index) => {
        setEvidenceImages((prev) => prev.filter((_, i) => i !== index));
    };

    if (!order) {
        return null;
    }

    const shopIds = [...new Set((order.items || []).map((item) => item.shopId).filter(Boolean))];
    const effectiveShopId = form.shopId || (shopIds.length === 1 ? String(shopIds[0]) : '');

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispute-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm"
        >
            <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h3 id="dispute-modal-title" className="text-xl font-bold text-slate-900">Raise a Dispute</h3>
                        <p className="mt-1 text-sm text-slate-500">Order #{order.id}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close dispute modal"
                        className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        onSubmit({
                            orderId: order.id,
                            shopId: effectiveShopId ? Number(effectiveShopId) : null,
                            reason: form.reason,
                            description: form.description,
                            evidenceImageUrls: evidenceImages,
                        });
                    }}
                    className="space-y-4"
                >
                    {shopIds.length > 1 && (
                        <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-900">Shop</label>
                            <select
                                value={form.shopId}
                                onChange={(event) => setForm((prev) => ({ ...prev, shopId: event.target.value }))}
                                required
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                            >
                                <option value="">Select shop</option>
                                {shopIds.map((shopId) => (
                                    <option key={shopId} value={shopId}>
                                        Shop #{shopId}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-900">Reason</label>
                        <select
                            value={form.reason}
                            onChange={(event) => setForm((prev) => ({ ...prev, reason: event.target.value }))}
                            className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                        >
                            {DISPUTE_REASONS.map((reason) => (
                                <option key={reason} value={reason}>
                                    {formatStatusLabel(reason)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-900">Description</label>
                        <textarea
                            rows={4}
                            maxLength={500}
                            value={form.description}
                            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                            className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                            placeholder="Tell us what went wrong."
                        />
                    </div>

                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-900">Evidence (Optional)</label>
                        <div className="flex flex-wrap gap-4">
                            {evidenceImages.map((src, index) => (
                                <div key={index} className="relative h-20 w-20 shrink-0 rounded-xl border border-slate-200">
                                    <img src={src} alt="Evidence" className="h-full w-full rounded-xl object-cover" />
                                    <button
                                        type="button"
                                        onClick={() => removeImage(index)}
                                        aria-label={`Remove evidence image ${index + 1}`}
                                        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm hover:bg-slate-700"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                            {evidenceImages.length < 3 && (
                                <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-500 transition-colors hover:border-primary hover:text-primary">
                                    <Camera className="h-6 w-6" />
                                    <span className="text-[10px] font-semibold uppercase tracking-wider">Upload</span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={handleImageUpload}
                                    />
                                </label>
                            )}
                        </div>
                        <p className="mt-2 text-xs text-slate-500">Attach up to 3 photos (e.g., damaged item, wrong product).</p>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
                        >
                            {submitting ? 'Submitting...' : 'Submit Dispute'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
