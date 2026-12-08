export const EMPTY_PRODUCT_FORM = {
    name: '',
    sku: '',
    category: '',
    price: '',
    mrp: '',
    unitLabel: '',
    stock: '',
    lowStockThreshold: '5',
    imageUrl: '',
};

export const normalizeProductRecord = (product = {}) => {
    const stock = Number(product.stockQuantity ?? product.stock ?? 0);
    const lowStockThreshold = Number.isFinite(Number(product.lowStockThreshold))
        ? Number(product.lowStockThreshold)
        : 5;

    return {
        id: product.id,
        name: product.name || '',
        sku: product.sku || '',
        category: product.category || product.description || '',
        price: Number(product.price || 0),
        mrp: product.mrp != null ? String(product.mrp) : '',
        unitLabel: product.unitLabel || '',
        stock,
        offlineReserve: Number(product.offlineReserve || 0),
        onlineAvailableStock: Number(product.onlineAvailableStock ?? stock),
        lowStockThreshold,
        imageUrl: product.imageUrl || '',
        lastStockUpdateAt: product.lastStockUpdateAt || null,
        raw: product,
    };
};

export const getInventoryStatus = (product) => {
    if (product.stock <= 0) {
        return { label: 'Out of Stock', tone: 'bg-red-100 text-red-800' };
    }
    if (product.stock <= product.lowStockThreshold) {
        return { label: 'Low Stock', tone: 'bg-amber-100 text-amber-800' };
    }
    return { label: 'Healthy', tone: 'bg-green-100 text-green-800' };
};

export const formatInventoryTimestamp = (value) => {
    if (!value) return 'Not yet updated';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Recently updated';
    return parsed.toLocaleString();
};

export const formatCurrency = (value) => `₹${Number(value || 0).toFixed(2)}`;

export const formatOrderDate = (value) => {
    if (!value) return 'Just now';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Recently';
    return parsed.toLocaleString();
};

export const ORDER_STATUS_OPTIONS = [
    'PENDING',
    'CONFIRMED',
    'READY',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
];

export const ORDER_STATUS_TONES = {
    PENDING: 'bg-amber-100 text-amber-800',
    CONFIRMED: 'bg-blue-100 text-blue-800',
    READY: 'bg-violet-100 text-violet-800',
    OUT_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800',
    DELIVERED: 'bg-emerald-100 text-emerald-800',
    COMPLETED: 'bg-green-100 text-green-800',
    CANCELLED: 'bg-red-100 text-red-800',
};

export const formatStatusLabel = (value) => {
    if (!value) return 'Unknown';
    return value
        .toLowerCase()
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
};

export const formatFulfillmentLabel = (value) => {
    if (value === 'AGENT') return 'Express Delivery';
    if (value === 'SCHEDULED') return 'Scheduled Delivery';
    if (value === 'PICKUP') return 'Self Collect';
    return formatStatusLabel(value);
};

export const getOrderItemSummary = (order) => {
    const items = order?.items || [];
    if (items.length === 0) return 'No items';
    if (items.length === 1) return `${items[0]?.productName || 'Item'} x${items[0]?.quantity || 1}`;
    return `${items[0]?.productName || 'Item'} +${items.length - 1} more`;
};
