import { test, expect } from '@playwright/test';

test.describe('OrionCart E2E Smoke Flows', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('**/api/shops', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    {
                        id: 1,
                        name: 'Sharma General Store',
                        category: 'Grocery',
                        address: '12 MG Road',
                        isOpen: true,
                        verified: true,
                    },
                ]),
            });
        });
    });

    test('Customer: Landing Page renders seeded shops and 404 fallback works', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByText('OrionCart').first()).toBeVisible();
        await expect(page.getByText('Sharma General Store')).toBeVisible();

        await page.goto('/nonexistent-route-check');
        await expect(page.getByText('Page not found')).toBeVisible();
    });

    test('Protected Route: Non-admin user sees access restriction on /admin', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('authToken', 'mock-buyer-token');
            localStorage.setItem('user', JSON.stringify({ id: 99, email: 'buyer@test.local', role: 'CUSTOMER' }));
        });
        await page.route('**/api/cart', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
        await page.route('**/api/holds/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/notifications', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], unreadCount: 0 }) }));
        await page.route('**/api/realtime/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticket: 'mock-ticket' }) }));
        await page.goto('/admin');
        await expect(page.getByText('Access Restricted')).toBeVisible();
    });

    test('Seller Dashboard: Quick Stock Update via /seller', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('authToken', 'mock-seller-token');
            localStorage.setItem('user', JSON.stringify({ id: 10, email: 'seller@test.local', role: 'SHOPKEEPER' }));
        });
        await page.route('**/api/cart', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
        await page.route('**/api/holds/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/notifications', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], unreadCount: 0 }) }));
        await page.route('**/api/realtime/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticket: 'mock-ticket' }) }));

        await page.route('**/api/shops/owner/10', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 1, name: 'Sharma General Store', category: 'Grocery', address: '12 MG Road', isOpen: true },
                ]),
            });
        });

        await page.route('**/api/products/shop/1', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 1, name: 'Maggi', category: 'Instant Food', sku: 'MAG-1', price: 14, stockQuantity: 10, lowStockThreshold: 5 },
                ]),
            });
        });

        await page.route('**/api/orders/shop/1', async (route) => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        });

        await page.route('**/api/shops/1/analytics/overview*', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ totalRevenue: 0, totalOrders: 0, lowStockCount: 0, outOfStockCount: 0 }),
            });
        });

        await page.route('**/api/products/1/quick-stock-update', async (route) => {
            const payload = JSON.parse(route.request().postData() || '{}');
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ id: 1, name: 'Maggi', category: 'Instant Food', sku: 'MAG-1', price: 14, stockQuantity: payload.quantity, lowStockThreshold: 5 }),
            });
        });

        await page.goto('/seller');

        const row = page.getByRole('row', { name: /Maggi/i });
        await expect(row).toBeVisible();

        const stockValue = row.getByTestId('stock-value');
        const incrementBtn = row.getByTestId('increment-btn');

        await expect(stockValue).toHaveText('10');
        await incrementBtn.click();
        await expect(stockValue).toHaveText('11');
    });

    test('Catalog & Shop Details: Server-side filters, cart stepper, and products-first shop tabs', async ({ page }) => {
        await page.route('**/api/products/categories', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(['Bakery', 'Dairy']),
            });
        });

        await page.route('**/api/products?*', async (route) => {
            const url = new URL(route.request().url());
            const category = url.searchParams.get('category');
            const items = category === 'Dairy'
                ? [{ id: 11, name: 'Fresh Milk 1L', category: 'Dairy', price: 60, stockQuantity: 15, shopId: 4, shopName: 'Amul Milk Parlour' }]
                : [
                    { id: 10, name: 'Chocolate Cake 500g', category: 'Bakery', price: 450, mrp: 540, stockQuantity: 5, shopId: 3, shopName: 'Fresh Bakes' },
                    { id: 11, name: 'Fresh Milk 1L', category: 'Dairy', price: 60, stockQuantity: 15, shopId: 4, shopName: 'Amul Milk Parlour' },
                ];
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                headers: { 'X-Total-Count': String(items.length), 'X-Total-Pages': '1' },
                body: JSON.stringify(items),
            });
        });

        await page.goto('/products');
        await expect(page.getByText('Chocolate Cake 500g')).toBeVisible();

        await page.getByRole('button', { name: 'Add Chocolate Cake 500g to cart' }).click();
        await expect(page.getByRole('main').getByRole('button', { name: 'Increase quantity of Chocolate Cake 500g' })).toBeVisible();
        await page.getByRole('button', { name: 'Close cart drawer' }).click();

        const mobileFiltersBtn = page.getByRole('button', { name: 'Filters' });
        if (await mobileFiltersBtn.isVisible()) {
            await mobileFiltersBtn.click();
        }
        await page.getByRole('button', { name: 'Dairy', exact: true }).first().click();
        await expect(page.getByText('Fresh Milk 1L')).toBeVisible();

        await page.route('**/api/shops/3', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ id: 3, name: 'Fresh Bakes', category: 'Bakery', address: 'MG Road', isOpen: true }),
            });
        });
        await page.route('**/api/products/shop/3', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([{ id: 10, name: 'Chocolate Cake 500g', category: 'Bakery', price: 450, stockQuantity: 5 }]),
            });
        });
        await page.route('**/api/shops/3/reviews', async (route) => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        });
        await page.route('**/api/products/10/recommendations*', async (route) => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        });

        await page.goto('/shop/3');
        await expect(page.getByText('Chocolate Cake 500g')).toBeVisible();
        await page.getByRole('button', { name: /Reviews \(0\)/i }).click();
        await expect(page.getByText('Customer Reviews')).toBeVisible();
    });

    test('Recruiter Demo Tour, 1-Click Demo Auth, and Footer links work cleanly', async ({ page }) => {
        await page.route('**/api/auth/login', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    token: 'demo-jwt-token',
                    user: { id: 2, name: 'Demo Buyer', email: 'buyer', role: 'CUSTOMER' },
                }),
            });
        });
        await page.route('**/api/auth/demo-login', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    token: 'demo-jwt-token',
                    user: { id: 2, name: 'Demo Buyer', email: 'buyer', role: 'CUSTOMER' },
                }),
            });
        });
        await page.route('**/api/cart', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
        await page.route('**/api/holds/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/notifications', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], unreadCount: 0 }) }));
        await page.route('**/api/realtime/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ticket: 'mock-ticket' }) }));
        await page.route('**/api/orders/buyer/2', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/wishlist', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/loyalty/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ points: 0, tier: 'BRONZE' }) }));
        await page.route('**/api/referrals/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ referralCode: 'LC-BUYER01', referralsCount: 0 }) }));
        await page.route('**/api/disputes/**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        await page.route('**/api/addresses', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));

        // Verify /login opens AuthModal instead of hitting 404
        await page.goto('/login');
        await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
        await page.getByRole('button', { name: 'Close sign in dialog' }).click();

        // Verify Footer links point to valid routes (no dead /wishlist link)
        const footer = page.locator('footer');
        await expect(footer.locator('a[href="/wishlist"]')).toHaveCount(0);
        await expect(footer.getByRole('link', { name: 'Rewards & wishlist' })).toHaveAttribute('href', '/account#wishlist');
        await expect(footer.getByRole('link', { name: 'Order tracking & disputes' })).toHaveAttribute('href', '/account#orders');

        // Open Recruiter Demo Tour from Footer and verify all 4 roles render
        await footer.getByRole('button', { name: 'Recruiter Demo', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Explore All 4 Portals in 1 Click' })).toBeVisible();
        await expect(page.getByText('Step 4 · Admin')).toBeVisible();

        // Launch Customer stage with 1 click
        await page.getByRole('button', { name: /Sign in as Customer/i }).click();
        await expect(page).toHaveURL(/\/account$/);
    });
});
