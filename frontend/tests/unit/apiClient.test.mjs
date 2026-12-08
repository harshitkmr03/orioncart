import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildAuthHeaders,
    httpRequest,
    parsePaginationMeta,
    productAPI,
} from '../../src/services/api.js';

const createMockStorage = () => {
    const store = new Map();
    return {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, val) => store.set(key, String(val)),
        removeItem: (key) => store.delete(key),
        clear: () => store.clear(),
    };
};

test('parsePaginationMeta parses X-Total-Count and X-Total-Pages headers with safe fallback', () => {
    const headers = new Headers({
        'X-Total-Count': '27',
        'X-Total-Pages': '3',
    });
    assert.deepEqual(parsePaginationMeta(headers, 12), {
        totalCount: 27,
        totalPages: 3,
    });

    assert.deepEqual(parsePaginationMeta(new Headers(), 5), {
        totalCount: 5,
        totalPages: 1,
    });
});

test('buildAuthHeaders includes auth tokens when present in localStorage', () => {
    const storage = createMockStorage();
    storage.setItem('authToken', 'jwt-demo-token');
    globalThis.localStorage = storage;

    const headers = buildAuthHeaders(true, { 'Idempotency-Key': 'key-123' });
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers['X-Auth-Token'], 'jwt-demo-token');
    assert.equal(headers['Authorization'], 'Bearer jwt-demo-token');
    assert.equal(headers['Idempotency-Key'], 'key-123');
});

test('httpRequest clears expired session on 401 and surfaces backend detail', async () => {
    const storage = createMockStorage();
    storage.setItem('authToken', 'expired-token');
    storage.setItem('user', JSON.stringify({ id: 1, username: 'buyer' }));
    globalThis.localStorage = storage;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
        new Response(JSON.stringify({ message: 'Unauthorized', detail: 'Token expired' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });

    try {
        await assert.rejects(
            () => httpRequest('/orders/buyer/1', { auth: true }),
            /Unauthorized: Token expired/
        );
        assert.equal(storage.getItem('authToken'), null);
        assert.equal(storage.getItem('user'), null);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('productAPI.getPage returns items and pagination metadata from headers', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';
    globalThis.fetch = async (url) => {
        capturedUrl = url;
        return new Response(JSON.stringify([{ id: 101, name: 'Organic Milk' }]), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'X-Total-Count': '25',
                'X-Total-Pages': '3',
            },
        });
    };

    try {
        const result = await productAPI.getPage({ page: 1, size: 12 });
        assert.equal(capturedUrl, '/api/products?page=1&size=12');
        assert.equal(result.items.length, 1);
        assert.equal(result.items[0].name, 'Organic Milk');
        assert.equal(result.totalCount, 25);
        assert.equal(result.totalPages, 3);
        assert.equal(result.page, 1);
        assert.equal(result.size, 12);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
