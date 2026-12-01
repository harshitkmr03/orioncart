const API_BASE_URL = '/api';

const buildAuthHeaders = (includeJson = false) => {
    const token = localStorage.getItem('authToken');
    const headers = {};
    if (includeJson) {
        headers['Content-Type'] = 'application/json';
    }
    if (token) {
        headers['X-Auth-Token'] = token;
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
};

const extractErrorMessage = async (response, fallbackMessage) => {
    let text = await response.text();
    try { text = JSON.parse(text); } catch { /* keep text as string */ }
    if (text && text.detail) return `${text.message}: ${text.detail}`;
    if (text && text.message) return text.message;
    if (typeof text === 'string' && text.trim()) return text;
    return fallbackMessage;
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

// Shop API
export const shopAPI = {
    getAllShops: async () => {
        const response = await fetch(`${API_BASE_URL}/shops`);
        if (!response.ok) throw new Error('Failed to fetch shops');
        return response.json();
    },

    getShopById: async (id) => {
        const response = await fetch(`${API_BASE_URL}/shops/${id}`);
        if (!response.ok) throw new Error('Failed to fetch shop');
        return response.json();
    },

    getShopsByCategory: async (category) => {
        const response = await fetch(`${API_BASE_URL}/shops/category/${category}`);
        if (!response.ok) throw new Error('Failed to fetch shops by category');
        return response.json();
    },

    searchShops: async (query) => {
        const response = await fetch(`${API_BASE_URL}/shops/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) throw new Error('Failed to search shops');
        return response.json();
    },

    createShop: async (shopData) => {
        const response = await fetch(`${API_BASE_URL}/shops`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(shopData),
        });
        if (!response.ok) throw new Error('Failed to create shop');
        return response.json();
    },

    /** Fetch ALL shops owned by this user — returns [] when none. */
    getShopByOwner: async (userId) => {
        const response = await fetch(`${API_BASE_URL}/shops/owner/${userId}`);
        if (!response.ok) throw new Error('Failed to fetch owner shops');
        return response.json(); // always an array now
    },

    /** Alias for clarity — same as getShopByOwner but named for multi-shop semantics. */
    getShopsByOwner: async (userId) => {
        const response = await fetch(`${API_BASE_URL}/shops/owner/${userId}`);
        if (!response.ok) throw new Error('Failed to fetch owner shops');
        return response.json(); // array of Shop objects
    },

    getAvailableSlots: async (shopId, date) => {
        const params = new URLSearchParams();
        if (date) {
            params.set('date', date);
        }

        const response = await fetch(`${API_BASE_URL}/shops/${shopId}/available-slots?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to fetch pickup slots');
        return response.json();
    },

    getAnalyticsOverview: async (shopId, date) => {
        const params = new URLSearchParams();
        if (date) {
            params.set('date', date);
        }
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}/analytics/overview?${params.toString()}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error('Failed to fetch shop analytics');
        return response.json();
    },

    getReviews: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}/reviews`);
        if (!response.ok) throw new Error('Failed to fetch shop reviews');
        return response.json();
    },

    /** Create a shop linked to the given user. */
    createShopForOwner: async (userId, shopData) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        let response;
        try {
            response = await fetch(`${API_BASE_URL}/shops/owner/${userId}`, {
                method: 'POST',
                headers,
                body: JSON.stringify(shopData),
            });
        } catch {
            throw new Error('Cannot reach the server. Please check that the backend is running on port 7070.');
        }
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, `Server error ${response.status}`));
        }
        return response.json();
    },

    /** Update an existing shop's details. */
    updateShop: async (shopId, updateData) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(updateData),
        });
        
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to update shop'));
        }
        return response.json();
    },

    /** Delete a shop. */
    deleteShop: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}`, {
            method: 'DELETE',
            headers: buildAuthHeaders(false),
        });
        
        if (!response.ok) {
            throw new Error('Failed to delete shop');
        }
        return true;
    },

    getAnalyticsTrends: async (shopId, days = 7) => {
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}/analytics/trends?days=${days}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to fetch analytics trends'));
        return response.json();
    },

    getRestockSuggestions: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/shops/${shopId}/analytics/restock-suggestions`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to fetch restock suggestions'));
        return response.json();
    },
};

// Product API
export const productAPI = {
    getProductsByShop: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/products/shop/${shopId}`);
        if (!response.ok) throw new Error('Failed to fetch products');
        return response.json();
    },

    getAll: async () => {
        const response = await fetch(`${API_BASE_URL}/products`);
        if (!response.ok) throw new Error('Failed to fetch products');
        return response.json();
    },

    searchNearby: async ({ query, lat, lon, radiusKm = 5, categories = [] }) => {
        const params = new URLSearchParams({
            q: query,
            lat: String(lat),
            lon: String(lon),
            radiusKm: String(radiusKm),
        });

        if (categories.length > 0) {
            params.set('categories', categories.join(','));
        }

        const response = await fetch(`${API_BASE_URL}/products/search?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to search nearby products');
        return response.json();
    },

    addProduct: async (productData) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        const payload = toProductPayload(productData, true);
        const response = await fetch(`${API_BASE_URL}/products`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error('Failed to add product');
        return response.json();
    },

    updateProduct: async (id, productData) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        const payload = toProductPayload(productData, false);
        const response = await fetch(`${API_BASE_URL}/products/${id}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error('Failed to update product');
        return response.json();
    },

    deleteProduct: async (id) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/products/${id}`, {
            method: 'DELETE',
            headers,
        });
        if (!response.ok) throw new Error('Failed to delete product');
    },

    updateStock: async (id, quantity) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/products/${id}/stock?quantity=${quantity}`, {
            method: 'PUT',
            headers,
        });
        if (!response.ok) throw new Error('Failed to update stock');
        return response.json();
    },

    quickStockUpdate: async (id, quantity) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/products/${id}/quick-stock-update`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ quantity }),
        });
        if (!response.ok) throw new Error('Failed to update stock');
        return response.json();
    },

    bulkUpload: async (shopId, file) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const formData = new FormData();
        formData.append('shopId', String(shopId));
        formData.append('file', file);

        const response = await fetch(`${API_BASE_URL}/products/bulk-upload`, {
            method: 'POST',
            headers,
            body: formData,
        });

        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Bulk upload failed'));
        }

        return response.json();
    },

    downloadCsvTemplate: async () => {
        const response = await fetch(`${API_BASE_URL}/products/csv-template`);
        if (!response.ok) throw new Error('Failed to download CSV template');
        return response.blob();
    },

    notifyMe: async (productId) => {
        const response = await fetch(`${API_BASE_URL}/products/${productId}/notify-me`, {
            method: 'POST',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to subscribe for stock alerts'));
        return response.json();
    },

    getNotifyStatus: async (productId) => {
        const response = await fetch(`${API_BASE_URL}/products/${productId}/notify-me`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) return { subscribed: false };
        return response.json();
    },

    getRecommendations: async (productId, limit = 4) => {
        const response = await fetch(`${API_BASE_URL}/products/${productId}/recommendations?limit=${limit}`);
        if (!response.ok) return [];
        return response.json();
    },
};

// Auth API
export const authAPI = {
    register: async (userData) => {
        const response = await fetch(`${API_BASE_URL}/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(userData),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to register'));
        }
        return response.json();
    },

    login: async (credentials) => {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(credentials),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Invalid credentials'));
        }
        return response.json();
    },

    googleLogin: async (credential) => {
        const response = await fetch(`${API_BASE_URL}/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Google sign in failed'));
        }
        return response.json();
    },

    forgotPassword: async (email) => {
        const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to send reset code'));
        }
        return response.json();
    },

    verifyOtp: async (email, otp) => {
        const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Invalid verification code'));
        }
        return response.json();
    },

    resetPassword: async (email, otp, newPassword) => {
        const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp, newPassword }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to reset password'));
        }
        return response.json();
    },
};

// Order API
export const orderAPI = {
    createOrder: async (orderData) => {
        const response = await fetch(`${API_BASE_URL}/orders`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(orderData),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to create order'));
        }
        return response.json();
    },

    getOrdersByUser: async (userId) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/orders/buyer/${userId}`, { headers });
        if (!response.ok) throw new Error('Failed to fetch orders');
        return response.json();
    },

    getOrdersBySeller: async (sellerId) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/orders/shop/${sellerId}`, { headers });
        if (!response.ok) throw new Error('Failed to fetch seller orders');
        return response.json();
    },

    updateStatus: async (orderId, status) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/orders/${orderId}/status?status=${encodeURIComponent(status)}`, {
            method: 'PUT',
            headers,
        });
        if (!response.ok) throw new Error('Failed to update order status');
        return response.json();
    },

    getOrderSlip: async (orderId) => {
        const response = await fetch(`${API_BASE_URL}/orders/${orderId}/slip`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error('Failed to fetch order slip');
        return response.json();
    },

    cancelOrder: async (orderId) => {
        const response = await fetch(`${API_BASE_URL}/orders/${orderId}/cancel`, {
            method: 'POST',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to cancel order'));
        }
        return response.json();
    },

    dispatchOrder: async (orderId, dispatchData = {}) => {
        const response = await fetch(`${API_BASE_URL}/orders/${orderId}/dispatch`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(dispatchData),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to dispatch order'));
        }
        return response.json();
    },
};

export const paymentAPI = {
    charge: async (paymentPayload) => {
        const response = await fetch(`${API_BASE_URL}/payments/charge`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(paymentPayload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Card payment failed'));
        }
        return response.json();
    },

    chargeUpi: async (upiPayload) => {
        const response = await fetch(`${API_BASE_URL}/payments/upi`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(upiPayload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'UPI payment failed'));
        }
        return response.json();
    },

    codOrder: async (codPayload) => {
        const response = await fetch(`${API_BASE_URL}/payments/cod`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(codPayload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'COD order failed'));
        }
        return response.json();
    },

    splitCheckout: async (payload) => {
        const response = await fetch(`${API_BASE_URL}/payments/split-checkout`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Split checkout failed'));
        }
        return response.json();
    },

    createRazorpayOrder: async (order) => {
        const response = await fetch(`${API_BASE_URL}/payments/razorpay/create-order`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({ order }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to initialize Razorpay order'));
        }
        return response.json();
    },

    authorizeSandboxRazorpay: async (razorpayOrderId) => {
        const response = await fetch(`${API_BASE_URL}/payments/razorpay/sandbox-authorize`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({ razorpayOrderId }),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Sandbox authorization failed'));
        }
        return response.json();
    },

    verifyRazorpay: async (payload) => {
        const response = await fetch(`${API_BASE_URL}/payments/razorpay/verify`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Razorpay signature verification failed'));
        }
        return response.json();
    },
};

// Discovery API
export const discoveryAPI = {
    getNearby: async ({ lat, lon, radiusKm = 5, categories = [], query = '', sortBy = 'distance', minRating = null }) => {
        const params = new URLSearchParams({
            lat: String(lat),
            lon: String(lon),
            radiusKm: String(radiusKm),
            sortBy,
        });

        if (categories.length > 0) {
            params.set('categories', categories.join(','));
        }

        if (query.trim()) {
            params.set('q', query.trim());
        }

        if (minRating !== null && minRating !== undefined && minRating !== '') {
            params.set('minRating', String(minRating));
        }

        const response = await fetch(`${API_BASE_URL}/discovery?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to fetch nearby shops');
        return response.json();
    },

    /** Fallback: returns all shops regardless of location (for newly created shops). */
    getAll: async ({ lat, lon, categories = [], query = '', sortBy = 'newest', minRating = null } = {}) => {
        const params = new URLSearchParams({ sortBy });
        if (lat != null) params.set('lat', String(lat));
        if (lon != null) params.set('lon', String(lon));
        if (categories.length > 0) params.set('categories', categories.join(','));
        if (query.trim()) params.set('q', query.trim());
        if (minRating !== null && minRating !== undefined && minRating !== '') {
            params.set('minRating', String(minRating));
        }
        const response = await fetch(`${API_BASE_URL}/discovery/all?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to fetch all shops');
        return response.json();
    },
};

export const reviewAPI = {
    createReview: async (payload) => {
        const token = localStorage.getItem('authToken');
        const headers = {
            'Content-Type': 'application/json',
        };
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/reviews`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to submit review'));
        }
        return response.json();
    },
};

export const couponAPI = {
    validate: async ({ code, subtotal, shopIds = [] }) => {
        const params = new URLSearchParams({
            code,
            subtotal: String(subtotal),
        });

        if (shopIds.length > 0) {
            params.set('shopIds', shopIds.join(','));
        }

        const response = await fetch(`${API_BASE_URL}/coupons/validate?${params.toString()}`);
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Coupon validation failed'));
        }
        return response.json();
    },

    getShopCoupons: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/coupons/shop/${shopId}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to fetch shop coupons'));
        return response.json();
    },

    createShopCoupon: async (shopId, coupon) => {
        const response = await fetch(`${API_BASE_URL}/coupons/shop/${shopId}`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(coupon),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to create coupon'));
        return response.json();
    },

    toggleCoupon: async (couponId) => {
        const response = await fetch(`${API_BASE_URL}/coupons/${couponId}/toggle`, {
            method: 'PUT',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to toggle coupon'));
        return response.json();
    },
};

export const wishlistAPI = {
    getMine: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/wishlist`, { headers });
        if (!response.ok) throw new Error('Failed to fetch wishlist');
        return response.json();
    },

    add: async (productId) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/wishlist/${productId}`, {
            method: 'POST',
            headers,
        });
        if (!response.ok) throw new Error('Failed to add to wishlist');
        return response.json();
    },

    remove: async (productId) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/wishlist/${productId}`, {
            method: 'DELETE',
            headers,
        });
        if (!response.ok) throw new Error('Failed to remove from wishlist');
        return response.json();
    },
};

export const loyaltyAPI = {
    getBalance: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/loyalty/balance`, { headers });
        if (!response.ok) throw new Error('Failed to fetch loyalty balance');
        return response.json();
    },

    previewRedemption: async (payload) => {
        const token = localStorage.getItem('authToken');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/loyalty/preview-redemption`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            throw new Error(errorBody.message || 'Failed to preview loyalty redemption');
        }
        return response.json();
    },

    getTransactions: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/loyalty/transactions`, { headers });
        if (!response.ok) throw new Error('Failed to fetch loyalty transactions');
        return response.json();
    },

    getReferralCode: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/referrals/my-code`, { headers });
        if (!response.ok) throw new Error('Failed to fetch referral code');
        return response.json();
    },

    getReferralHistory: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/referrals/history`, { headers });
        if (!response.ok) throw new Error('Failed to fetch referral history');
        return response.json();
    },
};

export const disputeAPI = {
    create: async (payload) => {
        const token = localStorage.getItem('authToken');
        const headers = {
            'Content-Type': 'application/json',
        };
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/disputes`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Failed to raise dispute'));
        }
        return response.json();
    },

    getMine: async (orderId) => {
        const params = new URLSearchParams();
        if (orderId) {
            params.set('orderId', String(orderId));
        }
        const suffix = params.toString() ? `?${params.toString()}` : '';
        const response = await fetch(`${API_BASE_URL}/disputes${suffix}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error('Failed to fetch disputes');
        return response.json();
    },

    getShopDisputes: async (shopId) => {
        const response = await fetch(`${API_BASE_URL}/disputes/shop/${shopId}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to fetch shop disputes'));
        return response.json();
    },

    respond: async (disputeId, { response: replyText, resolve = false, issueRefund = false }) => {
        const res = await fetch(`${API_BASE_URL}/disputes/${disputeId}/respond`, {
            method: 'PUT',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({ response: replyText, resolve, issueRefund }),
        });
        if (!res.ok) throw new Error(await extractErrorMessage(res, 'Failed to respond to dispute'));
        return res.json();
    },
};

export const notificationAPI = {
    getMine: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/notifications`, { headers });
        if (!response.ok) throw new Error('Failed to fetch notifications');
        return response.json();
    },

    markAsRead: async (notificationId) => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/notifications/${notificationId}/read`, {
            method: 'PUT',
            headers,
        });
        if (!response.ok) throw new Error('Failed to mark notification as read');
        return response.json();
    },

    markAllAsRead: async () => {
        const token = localStorage.getItem('authToken');
        const headers = {};
        if (token) headers['X-Auth-Token'] = token;
        const response = await fetch(`${API_BASE_URL}/notifications/read-all`, {
            method: 'PUT',
            headers,
        });
        if (!response.ok) throw new Error('Failed to mark all notifications as read');
        return response.json();
    },
};

export const deliveryAPI = {
    getScheduledSlots: async ({ lat, lon, date }) => {
        const params = new URLSearchParams({
            lat: String(lat),
            lon: String(lon),
        });

        if (date) {
            params.set('date', date);
        }

        const response = await fetch(`${API_BASE_URL}/delivery/slots?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to fetch scheduled delivery slots');
        return response.json();
    },

    getServiceability: async ({ lat, lon }) => {
        const params = new URLSearchParams({
            lat: String(lat),
            lon: String(lon),
        });

        const response = await fetch(`${API_BASE_URL}/delivery/serviceability?${params.toString()}`);
        if (!response.ok) throw new Error('Failed to check express delivery availability');
        return response.json();
    },
};

// ----------------------------------------------------------------
// Cart API  — server-side cart persistence (Phase 2, Item 1)
// ----------------------------------------------------------------
const getAuthHeaders = () => {
    const token = localStorage.getItem('authToken');
    return token ? { 'X-Auth-Token': token, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
};

const readCartResponse = async (response, fallbackMessage) => {
    if (response.status === 401) {
        throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody.message || fallbackMessage);
    }
    return response.json();
};

export const cartAPI = {
    /**
     * Fetch the current user's server-side cart.
     * Returns CartResponse: { cartId, items[], totalItems, subtotal }
     */
    getCart: async () => {
        const response = await fetch(`${API_BASE_URL}/cart`, {
            headers: getAuthHeaders(),
        });
        return readCartResponse(response, 'Failed to fetch cart');
    },

    /**
     * Add an item to the server cart (merges qty if already present).
     * @param {{ productId, shopId, quantity, price }} item
     */
    addItem: async (item) => {
        const response = await fetch(`${API_BASE_URL}/cart/items`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(item),
        });
        return readCartResponse(response, 'Failed to add item to cart');
    },

    /**
     * Set an item's absolute quantity (qty=0 removes the item).
     * @param {number} productId
     * @param {number} qty
     */
    updateQuantity: async (productId, qty) => {
        const response = await fetch(`${API_BASE_URL}/cart/items/${productId}?qty=${qty}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
        });
        return readCartResponse(response, 'Failed to update cart item quantity');
    },

    /**
     * Remove a single item from the server cart.
     * @param {number} productId
     */
    removeItem: async (productId) => {
        const response = await fetch(`${API_BASE_URL}/cart/items/${productId}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
        });
        return readCartResponse(response, 'Failed to remove cart item');
    },

    /**
     * Clear all items from the server cart (called after order placed).
     */
    clearCart: async () => {
        const response = await fetch(`${API_BASE_URL}/cart`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
        });
        return readCartResponse(response, 'Failed to clear cart');
    },

    /**
     * Merge guest localStorage cart items into the server cart on login.
     * @param {Array} guestItems — array of { productId, shopId, quantity, price }
     */
    mergeGuestCart: async (guestItems) => {
        if (!guestItems || guestItems.length === 0) return cartAPI.getCart();
        const response = await fetch(`${API_BASE_URL}/cart/merge`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(guestItems),
        });
        return readCartResponse(response, 'Failed to merge guest cart');
    },
};

export const addressAPI = {
    list: async () => {
        const response = await fetch(`${API_BASE_URL}/addresses`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to load addresses'));
        return response.json();
    },

    create: async (address) => {
        const response = await fetch(`${API_BASE_URL}/addresses`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(address),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to save address'));
        return response.json();
    },

    update: async (id, address) => {
        const response = await fetch(`${API_BASE_URL}/addresses/${id}`, {
            method: 'PUT',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(address),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to update address'));
        return response.json();
    },

    setDefault: async (id) => {
        const response = await fetch(`${API_BASE_URL}/addresses/${id}/default`, {
            method: 'PUT',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to set default address'));
        return response.json();
    },

    remove: async (id) => {
        const response = await fetch(`${API_BASE_URL}/addresses/${id}`, {
            method: 'DELETE',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to delete address'));
        return true;
    },
};

export const adminAPI = {
    getOverview: async () => {
        const response = await fetch(`${API_BASE_URL}/admin/overview`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to load admin overview'));
        return response.json();
    },

    getShops: async () => {
        const response = await fetch(`${API_BASE_URL}/admin/shops`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to load shops'));
        return response.json();
    },

    setShopVerified: async (shopId, verified) => {
        const response = await fetch(`${API_BASE_URL}/admin/shops/${shopId}/verify?verified=${verified}`, {
            method: 'PUT',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to update verification'));
        return response.json();
    },

    getDisputes: async () => {
        const response = await fetch(`${API_BASE_URL}/admin/disputes`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to load disputes'));
        return response.json();
    },

    resolveDispute: async (disputeId, payload) => {
        const response = await fetch(`${API_BASE_URL}/admin/disputes/${disputeId}/resolve`, {
            method: 'PUT',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to resolve dispute'));
        return response.json();
    },

    getCoupons: async () => {
        const response = await fetch(`${API_BASE_URL}/admin/coupons`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to load coupons'));
        return response.json();
    },

    createCoupon: async (coupon) => {
        const response = await fetch(`${API_BASE_URL}/admin/coupons`, {
            method: 'POST',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(coupon),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to create coupon'));
        return response.json();
    },

    toggleCoupon: async (couponId) => {
        const response = await fetch(`${API_BASE_URL}/admin/coupons/${couponId}/toggle`, {
            method: 'PUT',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to toggle coupon'));
        return response.json();
    },
};

export const driverAPI = {
    getOrders: async () => {
        const response = await fetch(`${API_BASE_URL}/driver/orders`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to fetch driver queue'));
        return response.json();
    },

    claimOrder: async (orderId) => {
        const response = await fetch(`${API_BASE_URL}/driver/orders/${orderId}/claim`, {
            method: 'POST',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to claim order'));
        return response.json();
    },

    updateLocation: async (orderId, payload) => {
        const response = await fetch(`${API_BASE_URL}/driver/orders/${orderId}/location`, {
            method: 'PUT',
            headers: buildAuthHeaders(true),
            body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to update driver location'));
        return response.json();
    },

    markDelivered: async (orderId) => {
        const response = await fetch(`${API_BASE_URL}/driver/orders/${orderId}/deliver`, {
            method: 'POST',
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) throw new Error(await extractErrorMessage(response, 'Failed to mark delivered'));
        return response.json();
    },
};

export const recommendationAPI = {
    getGeneral: async (limit = 6) => {
        const response = await fetch(`${API_BASE_URL}/discovery/recommendations?limit=${limit}`, {
            headers: buildAuthHeaders(false),
        });
        if (!response.ok) return [];
        return response.json();
    },
};

export const realtimeAPI = {
    subscribe: (onEvent) => {
        const token = localStorage.getItem('authToken');
        if (!token || typeof EventSource === 'undefined') {
            return () => {};
        }

        const source = new EventSource(`${API_BASE_URL}/realtime/stream?token=${encodeURIComponent(token)}`);
        const eventTypes = ['notification', 'order_status', 'order_dispatched', 'driver_location'];

        const handlers = eventTypes.map((type) => {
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
            // EventSource reconnects automatically on transient disconnects
        };

        return () => {
            handlers.forEach(([type, handler]) => source.removeEventListener(type, handler));
            source.close();
        };
    },
};
