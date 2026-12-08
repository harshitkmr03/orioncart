import { generateIdempotencyKey } from '../utils/validators.js';
import '../types/api.js';

const API_BASE_URL = '/api';

const safeGetStorage = (key) => {
    try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
        return null;
    }
};

export const clearExpiredSession = () => {
    try {
        if (typeof localStorage === 'undefined') return;
        const hadToken = Boolean(localStorage.getItem('authToken'));
        if (!hadToken) return;
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
            window.dispatchEvent(new CustomEvent('authChanged', { detail: { user: null, token: null } }));
        }
    } catch { /* ignore */ }
};

export const buildAuthHeaders = (includeJson = false, extraHeaders = {}) => {
    const token = safeGetStorage('authToken');
    const headers = { ...extraHeaders };
    if (includeJson) {
        headers['Content-Type'] = 'application/json';
    }
    if (token) {
        headers['X-Auth-Token'] = token;
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
};

export const extractErrorMessage = async (response, fallbackMessage) => {
    if (response.status === 401) {
        clearExpiredSession();
    }
    const rawText = await response.text().catch(() => '');
    let parsed = rawText;
    try { parsed = JSON.parse(rawText); } catch { /* keep string */ }
    if (parsed && typeof parsed === 'object') {
        if (parsed.detail) return `${parsed.message}: ${parsed.detail}`;
        if (parsed.message) return parsed.message;
    }
    if (typeof parsed === 'string' && parsed.trim()) return parsed;
    return fallbackMessage;
};

export const parsePaginationMeta = (headers, fallbackCount = 0) => {
    const getHeader = (name) => {
        if (!headers || typeof headers.get !== 'function') return null;
        return headers.get(name);
    };
    const rawTotal = getHeader('X-Total-Count');
    const rawPages = getHeader('X-Total-Pages');
    const parsedTotal = rawTotal !== null ? Number(rawTotal) : NaN;
    const parsedPages = rawPages !== null ? Number(rawPages) : NaN;
    const totalCount = Number.isFinite(parsedTotal) ? parsedTotal : fallbackCount;
    const totalPages = Number.isFinite(parsedPages) && parsedPages > 0 ? parsedPages : 1;
    return { totalCount, totalPages };
};

/**
 * Shared fetch wrapper used by all OrionCart API clients.
 * Handles auth tokens, JSON serialization, 401 session cleanup, pagination headers, and error parsing.
 */
export const httpRequest = async (
    path,
    {
        method = 'GET',
        body,
        headers = {},
        auth = false,
        includeJson = undefined,
        fallbackError = 'Request failed',
        networkErrorMessage = null,
        includeMeta = false,
        rawResponse = false,
        responseType = 'json',
    } = {}
) => {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const shouldIncludeJson = includeJson !== undefined
        ? includeJson
        : (body !== undefined && body !== null && !isFormData);

    const finalHeaders = auth
        ? buildAuthHeaders(shouldIncludeJson, headers)
        : {
            ...(shouldIncludeJson ? { 'Content-Type': 'application/json' } : {}),
            ...headers,
        };

    const requestInit = { method, headers: finalHeaders };
    if (body !== undefined && body !== null) {
        requestInit.body = isFormData || typeof body === 'string' ? body : JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, requestInit);
    } catch (err) {
        if (networkErrorMessage) {
            throw new Error(networkErrorMessage);
        }
        throw err;
    }

    if (rawResponse) {
        return response;
    }

    if (!response.ok) {
        throw new Error(await extractErrorMessage(response, fallbackError));
    }

    if (responseType === 'blob') {
        return response.blob();
    }

    if (response.status === 204) {
        return null;
    }

    const data = await response.json();
    if (includeMeta) {
        const items = Array.isArray(data) ? data : [];
        const meta = parsePaginationMeta(response.headers, items.length);
        return { items, ...meta };
    }
    return data;
};

const toNumber = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
};

const toProductPayload = (productData = {}, includeShop = false) => {
    const payload = {
        name: productData.name ?? '',
        description: productData.description ?? productData.category ?? '',
        category: productData.category ?? '',
        sku: productData.sku ?? '',
        price: toNumber(productData.price, 0),
        mrp: productData.mrp !== undefined && productData.mrp !== '' && productData.mrp !== null
            ? toNumber(productData.mrp, null)
            : null,
        unitLabel: productData.unitLabel ?? '',
        stockQuantity: toNumber(productData.stockQuantity ?? productData.stock ?? 0, 0),
        lowStockThreshold: toNumber(productData.lowStockThreshold, 5),
        imageUrl: productData.imageUrl ?? productData.image ?? '',
    };

    if (includeShop) {
        const shopId = toNumber(productData.shopId ?? productData.shop?.id, NaN);
        if (Number.isFinite(shopId)) {
            payload.shop = { id: shopId };
        }
    }

    return payload;
};

export const shopAPI = {
    getAllShops: () => httpRequest('/shops', { fallbackError: 'Failed to fetch shops' }),

    getShopById: (id) => httpRequest(`/shops/${id}`, { fallbackError: 'Failed to fetch shop' }),

    getShopsByCategory: (category) =>
        httpRequest(`/shops/category/${encodeURIComponent(category)}`, { fallbackError: 'Failed to fetch shops by category' }),

    searchShops: (query) =>
        httpRequest(`/shops/search?q=${encodeURIComponent(query)}`, { fallbackError: 'Failed to search shops' }),

    createShop: (shopData) =>
        httpRequest('/shops', { method: 'POST', auth: true, body: shopData, fallbackError: 'Failed to create shop' }),

    /** Fetch ALL shops owned by this user — returns [] when none. */
    getShopByOwner: (userId) =>
        httpRequest(`/shops/owner/${userId}`, { fallbackError: 'Failed to fetch owner shops' }),

    /** Alias for clarity — same as getShopByOwner but named for multi-shop semantics. */
    getShopsByOwner: (userId) =>
        httpRequest(`/shops/owner/${userId}`, { fallbackError: 'Failed to fetch owner shops' }),

    getAvailableSlots: (shopId, date) => {
        const params = new URLSearchParams();
        if (date) params.set('date', date);
        return httpRequest(`/shops/${shopId}/available-slots?${params.toString()}`, {
            fallbackError: 'Failed to fetch pickup slots',
        });
    },

    getAnalyticsOverview: (shopId, date) => {
        const params = new URLSearchParams();
        if (date) params.set('date', date);
        return httpRequest(`/shops/${shopId}/analytics/overview?${params.toString()}`, {
            auth: true,
            fallbackError: 'Failed to fetch shop analytics',
        });
    },

    getReviews: (shopId) =>
        httpRequest(`/shops/${shopId}/reviews`, { fallbackError: 'Failed to fetch shop reviews' }),

    /** Create a shop linked to the given user. */
    createShopForOwner: (userId, shopData) =>
        httpRequest(`/shops/owner/${userId}`, {
            method: 'POST',
            auth: true,
            body: shopData,
            fallbackError: 'Failed to create shop',
            networkErrorMessage: 'Cannot reach the server. Please check that the backend is running on port 7070.',
        }),

    updateShop: (shopId, updateData) =>
        httpRequest(`/shops/${shopId}`, { method: 'PUT', auth: true, body: updateData, fallbackError: 'Failed to update shop' }),

    deleteShop: async (shopId) => {
        await httpRequest(`/shops/${shopId}`, { method: 'DELETE', auth: true, fallbackError: 'Failed to delete shop' });
        return true;
    },

    getAnalyticsTrends: (shopId, days = 7) =>
        httpRequest(`/shops/${shopId}/analytics/trends?days=${days}`, {
            auth: true,
            fallbackError: 'Failed to fetch analytics trends',
        }),

    getRestockSuggestions: (shopId) =>
        httpRequest(`/shops/${shopId}/analytics/restock-suggestions`, {
            auth: true,
            fallbackError: 'Failed to fetch restock suggestions',
        }),
};

export const productAPI = {
    getProductsByShop: (shopId) =>
        httpRequest(`/products/shop/${shopId}`, { fallbackError: 'Failed to fetch products' }),

    getAll: () => httpRequest('/products', { fallbackError: 'Failed to fetch products' }),

    /**
     * Fetch paginated catalog with server-side filters using backend X-Total-Count / X-Total-Pages headers.
     * @returns {Promise<import('../types/api').PaginatedResult<import('../types/api').ProductDto>>}
     */
    getPage: async ({
        page = 0,
        size = 12,
        q = '',
        category = '',
        minPrice = null,
        maxPrice = null,
        inStock = false,
        onSale = false,
        sortBy = 'popular',
    } = {}) => {
        const params = new URLSearchParams({ page: String(page), size: String(size) });
        if (q && q.trim()) params.set('q', q.trim());
        if (category && category !== 'all') params.set('category', category);
        if (minPrice != null && Number(minPrice) > 0) params.set('minPrice', String(minPrice));
        if (maxPrice != null && Number(maxPrice) < 10000) params.set('maxPrice', String(maxPrice));
        if (inStock) params.set('inStock', 'true');
        if (onSale) params.set('onSale', 'true');
        if (sortBy && sortBy !== 'popular') params.set('sortBy', sortBy);

        const metaResult = await httpRequest(`/products?${params.toString()}`, {
            includeMeta: true,
            fallbackError: 'Failed to fetch products',
        });
        return { ...metaResult, page, size };
    },

    getCategories: () =>
        httpRequest('/products/categories', { fallbackError: 'Failed to load product categories' }),

    getAlternatives: async (productId, limit = 4) => {
        try {
            return await httpRequest(`/products/${productId}/alternatives?limit=${limit}`);
        } catch {
            return [];
        }
    },

    searchLibraryProducts: async (query) => {
        if (!query || query.length < 2) return [];
        const norm = (v) => (v || '').toString().toLowerCase();
        const q = norm(query.trim());
        const results = [];
        const uniqueByName = new Map();

        try {
            const products = await productAPI.getAll();
            for (const p of products || []) {
                const name = (p?.name || '').trim();
                if (!name) continue;
                const key = norm(name);
                if (!uniqueByName.has(key) && key.includes(q)) {
                    uniqueByName.set(key, {
                        name,
                        category: p?.category || p?.description || '',
                        price: Number(p?.price || 0),
                        imageUrl: p?.imageUrl || '',
                    });
                }
            }
        } catch { /* ignore */ }

        results.push(...Array.from(uniqueByName.values()).slice(0, 4));

        try {
            const offRes = await fetch(
                `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=3`
            );
            const offData = await offRes.json();
            if (offData.products && offData.products.length > 0) {
                for (const p of offData.products) {
                    const name = p.product_name || p.generic_name;
                    if (!name) continue;
                    const key = norm(name);
                    if (!uniqueByName.has(key)) {
                        uniqueByName.set(key, true);
                        results.push({
                            name,
                            category: p.categories?.split(',')[0]?.trim() || 'Grocery',
                            price: 0,
                            imageUrl: p.image_front_url || p.image_url || '',
                        });
                    }
                }
            }
        } catch { /* ignore external lookup failure */ }

        return results.slice(0, 8);
    },

    searchNearby: ({ query, lat, lon, radiusKm = 5, categories = [] }) => {
        const params = new URLSearchParams({
            q: query,
            lat: String(lat),
            lon: String(lon),
            radiusKm: String(radiusKm),
        });
        if (categories.length > 0) params.set('categories', categories.join(','));
        return httpRequest(`/products/search?${params.toString()}`, { fallbackError: 'Failed to search nearby products' });
    },

    addProduct: (productData) =>
        httpRequest('/products', {
            method: 'POST',
            auth: true,
            body: toProductPayload(productData, true),
            fallbackError: 'Failed to add product',
        }),

    updateProduct: (id, productData) =>
        httpRequest(`/products/${id}`, {
            method: 'PUT',
            auth: true,
            body: toProductPayload(productData, false),
            fallbackError: 'Failed to update product',
        }),

    deleteProduct: (id) =>
        httpRequest(`/products/${id}`, { method: 'DELETE', auth: true, fallbackError: 'Failed to delete product' }),

    updateStock: (id, quantity) =>
        httpRequest(`/products/${id}/stock?quantity=${quantity}`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to update stock',
        }),

    quickStockUpdate: (id, quantity) =>
        httpRequest(`/products/${id}/quick-stock-update`, {
            method: 'PUT',
            auth: true,
            body: { quantity },
            fallbackError: 'Failed to update stock',
        }),

    walkInSale: (id, { delta = -1, eventId = generateIdempotencyKey('pos'), reason = 'WALK_IN_SALE' } = {}) =>
        httpRequest(`/products/${id}/walk-in-sale`, {
            method: 'POST',
            auth: true,
            body: { delta, eventId, reason },
            fallbackError: 'Failed to sync walk-in sale',
        }),

    updateReserve: (id, offlineReserve) =>
        httpRequest(`/products/${id}/reserve`, {
            method: 'PUT',
            auth: true,
            body: { offlineReserve },
            fallbackError: 'Failed to update offline reserve',
        }),

    bulkUpload: (shopId, file) => {
        const formData = new FormData();
        formData.append('shopId', String(shopId));
        formData.append('file', file);
        return httpRequest('/products/bulk-upload', {
            method: 'POST',
            auth: true,
            body: formData,
            fallbackError: 'Bulk upload failed',
        });
    },

    downloadCsvTemplate: () =>
        httpRequest('/products/csv-template', { responseType: 'blob', fallbackError: 'Failed to download CSV template' }),

    notifyMe: (productId) =>
        httpRequest(`/products/${productId}/notify-me`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to subscribe for stock alerts',
        }),

    getNotifyStatus: async (productId) => {
        try {
            return await httpRequest(`/products/${productId}/notify-me`, { auth: true });
        } catch {
            return { subscribed: false };
        }
    },

    getRecommendations: async (productId, limit = 4) => {
        try {
            return await httpRequest(`/products/${productId}/recommendations?limit=${limit}`);
        } catch {
            return [];
        }
    },
};

export const authAPI = {
    register: (userData) =>
        httpRequest('/auth/register', { method: 'POST', body: userData, fallbackError: 'Failed to register' }),

    login: (credentials) =>
        httpRequest('/auth/login', { method: 'POST', body: credentials, fallbackError: 'Invalid credentials' }),

    demoLogin: (role) =>
        httpRequest('/auth/demo-login', { method: 'POST', body: { role }, fallbackError: 'Demo sign in failed' }),

    googleLogin: (credential) =>
        httpRequest('/auth/google', { method: 'POST', body: { credential }, fallbackError: 'Google sign in failed' }),

    forgotPassword: (email) =>
        httpRequest('/auth/forgot-password', { method: 'POST', body: { email }, fallbackError: 'Failed to send reset code' }),

    verifyOtp: (email, otp) =>
        httpRequest('/auth/verify-otp', { method: 'POST', body: { email, otp }, fallbackError: 'Invalid verification code' }),

    resetPassword: (email, otp, newPassword) =>
        httpRequest('/auth/reset-password', {
            method: 'POST',
            body: { email, otp, newPassword },
            fallbackError: 'Failed to reset password',
        }),
};

export const orderAPI = {
    createOrder: (orderData) =>
        httpRequest('/orders', { method: 'POST', auth: true, body: orderData, fallbackError: 'Failed to create order' }),

    getOrdersByUser: (userId) =>
        httpRequest(`/orders/buyer/${userId}`, { auth: true, fallbackError: 'Failed to fetch orders' }),

    getOrdersBySeller: (sellerId) =>
        httpRequest(`/orders/shop/${sellerId}`, { auth: true, fallbackError: 'Failed to fetch seller orders' }),

    updateStatus: (orderId, status) =>
        httpRequest(`/orders/${orderId}/status?status=${encodeURIComponent(status)}`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to update order status',
        }),

    getOrderSlip: (orderId) =>
        httpRequest(`/orders/${orderId}/slip`, { auth: true, fallbackError: 'Failed to fetch order slip' }),

    cancelOrder: (orderId) =>
        httpRequest(`/orders/${orderId}/cancel`, { method: 'POST', auth: true, fallbackError: 'Failed to cancel order' }),

    dispatchOrder: (orderId, dispatchData = {}) =>
        httpRequest(`/orders/${orderId}/dispatch`, {
            method: 'POST',
            auth: true,
            body: dispatchData,
            fallbackError: 'Failed to dispatch order',
        }),

    markUnavailableOffline: (orderId, productId = null) =>
        httpRequest(`/orders/${orderId}/unavailable-offline`, {
            method: 'POST',
            auth: true,
            body: productId != null ? { productId } : {},
            fallbackError: 'Failed to mark order unavailable offline',
        }),
};

export const holdsAPI = {
    requestHold: (productId, quantity = 1, note = '') =>
        httpRequest('/holds', {
            method: 'POST',
            auth: true,
            body: { productId, quantity, note },
            fallbackError: 'Failed to request store shelf check',
        }),

    getMyHolds: () =>
        httpRequest('/holds/my', { auth: true, fallbackError: 'Failed to load store holds' }),

    getShopHolds: (shopId) =>
        httpRequest(`/holds/shop/${shopId}`, { auth: true, fallbackError: 'Failed to load customer shelf requests' }),

    confirmHold: (holdId) =>
        httpRequest(`/holds/${holdId}/confirm`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to confirm shelf hold',
        }),

    rejectHold: (holdId) =>
        httpRequest(`/holds/${holdId}/reject`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to reject shelf hold',
        }),
};

export const paymentAPI = {
    charge: (paymentPayload, idempotencyKey = generateIdempotencyKey('card')) =>
        httpRequest('/payments/charge', {
            method: 'POST',
            auth: true,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: paymentPayload,
            fallbackError: 'Card payment failed',
        }),

    chargeUpi: (upiPayload, idempotencyKey = generateIdempotencyKey('upi')) =>
        httpRequest('/payments/upi', {
            method: 'POST',
            auth: true,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: upiPayload,
            fallbackError: 'UPI payment failed',
        }),

    codOrder: (codPayload, idempotencyKey = generateIdempotencyKey('cod')) =>
        httpRequest('/payments/cod', {
            method: 'POST',
            auth: true,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: codPayload,
            fallbackError: 'COD order failed',
        }),

    splitCheckout: (payload, idempotencyKey = generateIdempotencyKey('split')) =>
        httpRequest('/payments/split-checkout', {
            method: 'POST',
            auth: true,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: payload,
            fallbackError: 'Split checkout failed',
        }),

    createRazorpayOrder: (order) =>
        httpRequest('/payments/razorpay/create-order', {
            method: 'POST',
            auth: true,
            body: { order },
            fallbackError: 'Failed to initialize Razorpay order',
        }),

    authorizeSandboxRazorpay: (razorpayOrderId) =>
        httpRequest('/payments/razorpay/sandbox-authorize', {
            method: 'POST',
            auth: true,
            body: { razorpayOrderId },
            fallbackError: 'Sandbox authorization failed',
        }),

    verifyRazorpay: (payload, idempotencyKey = generateIdempotencyKey('rzp')) =>
        httpRequest('/payments/razorpay/verify', {
            method: 'POST',
            auth: true,
            headers: { 'Idempotency-Key': idempotencyKey },
            body: payload,
            fallbackError: 'Razorpay signature verification failed',
        }),
};

export const discoveryAPI = {
    getNearby: ({ lat, lon, radiusKm = 5, categories = [], query = '', sortBy = 'distance', minRating = null }) => {
        const params = new URLSearchParams({
            lat: String(lat),
            lon: String(lon),
            radiusKm: String(radiusKm),
            sortBy,
        });
        if (categories.length > 0) params.set('categories', categories.join(','));
        if (query.trim()) params.set('q', query.trim());
        if (minRating !== null && minRating !== undefined && minRating !== '') {
            params.set('minRating', String(minRating));
        }
        return httpRequest(`/discovery?${params.toString()}`, { fallbackError: 'Failed to fetch nearby shops' });
    },

    getAll: ({ lat, lon, categories = [], query = '', sortBy = 'newest', minRating = null } = {}) => {
        const params = new URLSearchParams({ sortBy });
        if (lat != null) params.set('lat', String(lat));
        if (lon != null) params.set('lon', String(lon));
        if (categories.length > 0) params.set('categories', categories.join(','));
        if (query.trim()) params.set('q', query.trim());
        if (minRating !== null && minRating !== undefined && minRating !== '') {
            params.set('minRating', String(minRating));
        }
        return httpRequest(`/discovery/all?${params.toString()}`, { fallbackError: 'Failed to fetch all shops' });
    },
};

export const reviewAPI = {
    createReview: (payload) =>
        httpRequest('/reviews', { method: 'POST', auth: true, body: payload, fallbackError: 'Failed to submit review' }),
};

export const couponAPI = {
    validate: ({ code, subtotal, shopIds = [] }) => {
        const params = new URLSearchParams({ code, subtotal: String(subtotal) });
        if (shopIds.length > 0) params.set('shopIds', shopIds.join(','));
        return httpRequest(`/coupons/validate?${params.toString()}`, { fallbackError: 'Coupon validation failed' });
    },

    getShopCoupons: (shopId) =>
        httpRequest(`/coupons/shop/${shopId}`, { auth: true, fallbackError: 'Failed to fetch shop coupons' }),

    createShopCoupon: (shopId, coupon) =>
        httpRequest(`/coupons/shop/${shopId}`, {
            method: 'POST',
            auth: true,
            body: coupon,
            fallbackError: 'Failed to create coupon',
        }),

    toggleCoupon: (couponId) =>
        httpRequest(`/coupons/${couponId}/toggle`, { method: 'PUT', auth: true, fallbackError: 'Failed to toggle coupon' }),
};

export const wishlistAPI = {
    getMine: () => httpRequest('/wishlist', { auth: true, fallbackError: 'Failed to fetch wishlist' }),

    add: (productId) =>
        httpRequest(`/wishlist/${productId}`, { method: 'POST', auth: true, fallbackError: 'Failed to add to wishlist' }),

    remove: (productId) =>
        httpRequest(`/wishlist/${productId}`, { method: 'DELETE', auth: true, fallbackError: 'Failed to remove from wishlist' }),
};

export const loyaltyAPI = {
    getBalance: () => httpRequest('/loyalty/balance', { auth: true, fallbackError: 'Failed to fetch loyalty balance' }),

    previewRedemption: (payload) =>
        httpRequest('/loyalty/preview-redemption', {
            method: 'POST',
            auth: true,
            body: payload,
            fallbackError: 'Failed to preview loyalty redemption',
        }),

    getTransactions: () =>
        httpRequest('/loyalty/transactions', { auth: true, fallbackError: 'Failed to fetch loyalty transactions' }),

    getReferralCode: () =>
        httpRequest('/referrals/my-code', { auth: true, fallbackError: 'Failed to fetch referral code' }),

    getReferralHistory: () =>
        httpRequest('/referrals/history', { auth: true, fallbackError: 'Failed to fetch referral history' }),
};

export const disputeAPI = {
    create: (payload) =>
        httpRequest('/disputes', { method: 'POST', auth: true, body: payload, fallbackError: 'Failed to raise dispute' }),

    getMine: (orderId) => {
        const params = new URLSearchParams();
        if (orderId) params.set('orderId', String(orderId));
        const suffix = params.toString() ? `?${params.toString()}` : '';
        return httpRequest(`/disputes${suffix}`, { auth: true, fallbackError: 'Failed to fetch disputes' });
    },

    getShopDisputes: (shopId) =>
        httpRequest(`/disputes/shop/${shopId}`, { auth: true, fallbackError: 'Failed to fetch shop disputes' }),

    respond: (disputeId, { response: replyText, resolve = false, issueRefund = false }) =>
        httpRequest(`/disputes/${disputeId}/respond`, {
            method: 'PUT',
            auth: true,
            body: { response: replyText, resolve, issueRefund },
            fallbackError: 'Failed to respond to dispute',
        }),
};

export const notificationAPI = {
    getMine: () => httpRequest('/notifications', { auth: true, fallbackError: 'Failed to fetch notifications' }),

    markAsRead: (notificationId) =>
        httpRequest(`/notifications/${notificationId}/read`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to mark notification as read',
        }),

    markAllAsRead: () =>
        httpRequest('/notifications/read-all', {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to mark all notifications as read',
        }),
};

export const deliveryAPI = {
    getScheduledSlots: ({ lat, lon, date }) => {
        const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
        if (date) params.set('date', date);
        return httpRequest(`/delivery/slots?${params.toString()}`, {
            fallbackError: 'Failed to fetch scheduled delivery slots',
        });
    },

    getServiceability: ({ lat, lon }) => {
        const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
        return httpRequest(`/delivery/serviceability?${params.toString()}`, {
            fallbackError: 'Failed to check express delivery availability',
        });
    },
};

export const cartAPI = {
    /**
     * Fetch the current user's server-side cart.
     * @returns {Promise<import('../types/api').CartResponse>}
     */
    getCart: () => httpRequest('/cart', { auth: true, fallbackError: 'Failed to fetch cart' }),

    addItem: (item) =>
        httpRequest('/cart/items', { method: 'POST', auth: true, body: item, fallbackError: 'Failed to add item to cart' }),

    updateQuantity: (productId, qty) =>
        httpRequest(`/cart/items/${productId}?qty=${qty}`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to update cart item quantity',
        }),

    removeItem: (productId) =>
        httpRequest(`/cart/items/${productId}`, {
            method: 'DELETE',
            auth: true,
            fallbackError: 'Failed to remove cart item',
        }),

    clearCart: () => httpRequest('/cart', { method: 'DELETE', auth: true, fallbackError: 'Failed to clear cart' }),

    mergeGuestCart: (guestItems) => {
        if (!guestItems || guestItems.length === 0) return cartAPI.getCart();
        return httpRequest('/cart/merge', {
            method: 'POST',
            auth: true,
            body: guestItems,
            fallbackError: 'Failed to merge guest cart',
        });
    },
};

export const addressAPI = {
    list: () => httpRequest('/addresses', { auth: true, fallbackError: 'Failed to load addresses' }),

    create: (address) =>
        httpRequest('/addresses', { method: 'POST', auth: true, body: address, fallbackError: 'Failed to save address' }),

    update: (id, address) =>
        httpRequest(`/addresses/${id}`, { method: 'PUT', auth: true, body: address, fallbackError: 'Failed to update address' }),

    setDefault: (id) =>
        httpRequest(`/addresses/${id}/default`, { method: 'PUT', auth: true, fallbackError: 'Failed to set default address' }),

    remove: async (id) => {
        await httpRequest(`/addresses/${id}`, { method: 'DELETE', auth: true, fallbackError: 'Failed to delete address' });
        return true;
    },
};

export const adminAPI = {
    getOverview: () => httpRequest('/admin/overview', { auth: true, fallbackError: 'Failed to load admin overview' }),

    getShops: () => httpRequest('/admin/shops', { auth: true, fallbackError: 'Failed to load shops' }),

    setShopVerified: (shopId, verified) =>
        httpRequest(`/admin/shops/${shopId}/verify?verified=${verified}`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to update verification',
        }),

    getDisputes: () => httpRequest('/admin/disputes', { auth: true, fallbackError: 'Failed to load disputes' }),

    resolveDispute: (disputeId, payload) =>
        httpRequest(`/admin/disputes/${disputeId}/resolve`, {
            method: 'PUT',
            auth: true,
            body: payload,
            fallbackError: 'Failed to resolve dispute',
        }),

    getCoupons: () => httpRequest('/admin/coupons', { auth: true, fallbackError: 'Failed to load coupons' }),

    createCoupon: (coupon) =>
        httpRequest('/admin/coupons', { method: 'POST', auth: true, body: coupon, fallbackError: 'Failed to create coupon' }),

    toggleCoupon: (couponId) =>
        httpRequest(`/admin/coupons/${couponId}/toggle`, {
            method: 'PUT',
            auth: true,
            fallbackError: 'Failed to toggle coupon',
        }),

    getOutbox: () =>
        httpRequest('/admin/outbox', { auth: true, fallbackError: 'Failed to load outbox events' }),

    retryOutbox: (outboxId) =>
        httpRequest(`/admin/outbox/${outboxId}/retry`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to retry outbox event',
        }),
};

export const driverAPI = {
    getOrders: () => httpRequest('/driver/orders', { auth: true, fallbackError: 'Failed to fetch driver queue' }),

    claimOrder: (orderId) =>
        httpRequest(`/driver/orders/${orderId}/claim`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to claim order',
        }),

    updateLocation: (orderId, payload) =>
        httpRequest(`/driver/orders/${orderId}/location`, {
            method: 'PUT',
            auth: true,
            body: payload,
            fallbackError: 'Failed to update driver location',
        }),

    markDelivered: (orderId) =>
        httpRequest(`/driver/orders/${orderId}/deliver`, {
            method: 'POST',
            auth: true,
            fallbackError: 'Failed to mark delivered',
        }),
};

export const recommendationAPI = {
    getGeneral: async (limit = 6) => {
        try {
            return await httpRequest(`/discovery/recommendations?limit=${limit}`, { auth: true });
        } catch {
            return [];
        }
    },
};

export const realtimeAPI = {
    subscribe: (onEvent) => {
        const token = safeGetStorage('authToken');
        if (!token || typeof EventSource === 'undefined') {
            return () => {};
        }

        let disposed = false;
        let source = null;
        let handlers = [];
        let retryTimer = null;
        let retryDelayMs = 2000;
        const eventTypes = ['notification', 'order_status', 'order_dispatched', 'driver_location'];

        const cleanupSource = () => {
            if (source) {
                handlers.forEach(([type, handler]) => source.removeEventListener(type, handler));
                source.close();
                source = null;
                handlers = [];
            }
        };

        const connect = async () => {
            if (disposed || !safeGetStorage('authToken')) return;
            try {
                const { ticket } = await httpRequest('/realtime/ticket', {
                    method: 'POST',
                    auth: true,
                    fallbackError: 'SSE ticket request failed',
                });
                if (disposed || !ticket) return;

                source = new EventSource(`${API_BASE_URL}/realtime/stream?ticket=${encodeURIComponent(ticket)}`);
                retryDelayMs = 2000;

                handlers = eventTypes.map((type) => {
                    const handler = (evt) => {
                        try {
                            const data = evt.data ? JSON.parse(evt.data) : {};
                            onEvent?.(type, data);
                        } catch {
                            onEvent?.(type, {});
                        }
                    };
                    source.addEventListener(type, handler);
                    return [type, handler];
                });

                source.onerror = () => {
                    cleanupSource();
                    if (!disposed && safeGetStorage('authToken')) {
                        retryTimer = window.setTimeout(connect, retryDelayMs);
                        retryDelayMs = Math.min(30000, retryDelayMs * 2);
                    }
                };
            } catch {
                if (!disposed && safeGetStorage('authToken')) {
                    retryTimer = window.setTimeout(connect, retryDelayMs);
                    retryDelayMs = Math.min(30000, retryDelayMs * 2);
                }
            }
        };

        connect();

        return () => {
            disposed = true;
            if (retryTimer) window.clearTimeout(retryTimer);
            cleanupSource();
        };
    },
};
