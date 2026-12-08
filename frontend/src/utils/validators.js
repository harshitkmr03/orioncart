/**
 * Runtime schema validators and normalizers for OrionCart frontend payloads.
 */

export const isValidEmail = (email) =>
    typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const parseSafeJson = (raw, fallback = null) => {
    if (!raw || typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
};

export const normalizeProductInput = (input = {}, shopId = null) => {
    const price = Number(input.price ?? 0);
    const rawMrp = input.mrp !== undefined && input.mrp !== null && String(input.mrp).trim() !== ''
        ? Number(input.mrp)
        : null;
    const stockQuantity = Number(input.stockQuantity ?? input.stock ?? 0);
    const lowStockThreshold = Number(input.lowStockThreshold ?? 5);

    return {
        name: String(input.name ?? '').trim(),
        sku: String(input.sku ?? '').trim(),
        category: String(input.category ?? '').trim(),
        description: String(input.description ?? input.category ?? '').trim(),
        price: Number.isFinite(price) ? price : 0,
        mrp: rawMrp !== null && Number.isFinite(rawMrp) ? rawMrp : null,
        unitLabel: String(input.unitLabel ?? '').trim(),
        stockQuantity: Number.isFinite(stockQuantity) ? stockQuantity : 0,
        lowStockThreshold: Number.isFinite(lowStockThreshold) ? lowStockThreshold : 5,
        imageUrl: String(input.imageUrl ?? input.image ?? '').trim(),
        ...(shopId != null ? { shopId: Number(shopId) } : {}),
    };
};

export const validateProductInput = (payload) => {
    if (!payload?.name) return 'Product name is required';
    if (!Number.isFinite(payload.price) || payload.price <= 0) return 'Price must be greater than zero';
    if (payload.mrp != null && payload.mrp < payload.price) return 'MRP must be greater than or equal to selling price';
    if (!Number.isFinite(payload.stockQuantity) || payload.stockQuantity < 0) return 'Stock cannot be negative';
    return null;
};

export const generateIdempotencyKey = (prefix = 'chk') => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};
