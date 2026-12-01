export const DISPUTE_ELIGIBLE_STATUSES = ['DELIVERED', 'COLLECTED', 'COMPLETED'];
export const CANCELLABLE_STATUSES = ['PENDING', 'CONFIRMED'];

const STATUS_RANK = {
    PENDING: 0,
    CONFIRMED: 1,
    PACKED: 2,
    READY: 2,
    OUT_FOR_DELIVERY: 2,
    SHIPPED: 2,
    DELIVERED: 3,
    COLLECTED: 3,
    COMPLETED: 3,
};

export const formatStatusLabel = (value) => (value || 'UNKNOWN')
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

/**
 * Returns the authoritative backend status of an order without optimistic time-based overrides.
 */
export const getRealOrderStatus = (order) => ((order?.status || 'PENDING').toString().trim().toUpperCase() || 'PENDING');

export const isOrderCancellable = (order) => CANCELLABLE_STATUSES.includes(getRealOrderStatus(order));

export const isOrderDisputeEligible = (order) => DISPUTE_ELIGIBLE_STATUSES.includes(getRealOrderStatus(order));

export const isOrderActiveForPolling = (order) => {
    const status = getRealOrderStatus(order);
    return !DISPUTE_ELIGIBLE_STATUSES.includes(status) && status !== 'CANCELLED';
};

export const getOrderStepDescriptors = (order) => {
    const isPickup =
        (order?.fulfillmentType || '').toUpperCase() === 'PICKUP' ||
        (order?.deliveryPartner || '').toLowerCase().includes('pickup');

    const status = getRealOrderStatus(order);
    if (status === 'CANCELLED') {
        return [
            { label: 'Order Placed', iconKey: 'bag', done: true },
            { label: 'Cancelled', iconKey: 'cancelled', done: true, cancelled: true },
        ];
    }

    const rank = STATUS_RANK[status] ?? 0;

    if (isPickup) {
        return [
            { label: 'Order Placed', iconKey: 'bag', done: rank >= 0 },
            { label: 'Confirmed', iconKey: 'check', done: rank >= 1 },
            { label: 'Ready for Pickup', iconKey: 'package', done: rank >= 2 },
            { label: 'Collected', iconKey: 'check', done: rank >= 3 },
        ];
    }

    return [
        { label: 'Order Placed', iconKey: 'bag', done: rank >= 0 },
        { label: 'Confirmed', iconKey: 'check', done: rank >= 1 },
        { label: 'Out for Delivery', iconKey: 'truck', done: rank >= 2 },
        { label: 'Delivered', iconKey: 'check', done: rank >= 3 },
    ];
};

export const statusBadgeClass = (status) => {
    const s = (status || '').toUpperCase();
    if (DISPUTE_ELIGIBLE_STATUSES.includes(s)) return 'bg-emerald-100 text-emerald-800';
    if (s === 'CANCELLED') return 'bg-red-100 text-red-800';
    if (s === 'PENDING') return 'bg-amber-100 text-amber-800';
    if (s === 'CONFIRMED') return 'bg-blue-100 text-blue-800';
    if (['READY', 'PACKED', 'OUT_FOR_DELIVERY', 'SHIPPED'].includes(s)) {
        return 'bg-indigo-100 text-indigo-800';
    }
    return 'bg-slate-100 text-slate-800';
};

export const validateCardLuhn = (cardNumber) => {
    const digits = (cardNumber || '').replace(/\s+/g, '');
    if (!/^\d{13,19}$/.test(digits)) return false;

    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        let digit = Number(digits[i]);
        if (shouldDouble) {
            digit *= 2;
            if (digit > 9) digit -= 9;
        }
        sum += digit;
        shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
};

export const validateUpiId = (upiId) => {
    const trimmed = (upiId || '').trim();
    return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(trimmed);
};

export const getDiscountPercent = (price, mrp) => {
    const p = Number(price);
    const m = Number(mrp);
    if (!Number.isFinite(p) || !Number.isFinite(m) || m <= 0 || m <= p) return 0;
    return Math.round(((m - p) / m) * 100);
};

export const groupItemsByShop = (items = []) => {
    const groups = new Map();
    for (const item of items) {
        if (!item) continue;
        const shopId = item.shopId ?? item.shop?.id ?? 'unknown';
        const shopName = item.shopName || item.shop?.name || `Shop #${shopId}`;
        if (!groups.has(shopId)) {
            groups.set(shopId, { shopId, shopName, items: [], subtotal: 0 });
        }
        const entry = groups.get(shopId);
        const qty = Math.max(1, Number(item.quantity || 1));
        const price = Number(item.price || 0);
        entry.items.push(item);
        entry.subtotal += price * qty;
    }
    return Array.from(groups.values());
};

export const buildReorderCartItems = (order) => {
    const rawItems = Array.isArray(order?.items) ? order.items : [];
    return rawItems
        .filter((item) => item && (item.productId || item.id))
        .map((item) => ({
            id: item.productId || item.id,
            productId: item.productId || item.id,
            name: item.productName || item.name || 'Product',
            price: Number(item.priceAtPurchase ?? item.price ?? 0),
            imageUrl: item.imageUrl || item.image || '',
            shopId: order?.shopId ?? order?.shop?.id ?? item.shopId ?? null,
            shopName: order?.shopName || order?.shop?.name || item.shopName || 'Local Store',
            quantity: Math.max(1, Number(item.quantity || 1)),
        }));
};
