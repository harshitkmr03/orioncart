import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildReorderCartItems,
    formatStatusLabel,
    getDiscountPercent,
    getOrderStepDescriptors,
    getRealOrderStatus,
    groupItemsByShop,
    isOrderActiveForPolling,
    isOrderCancellable,
    isOrderDisputeEligible,
    statusBadgeClass,
    validateCardLuhn,
    validateUpiId,
} from '../../src/utils/orderUtils.js';

test('getRealOrderStatus uses authoritative status even when scheduled time has passed', () => {
    const pastOrder = {
        status: 'PENDING',
        fulfillmentType: 'SCHEDULED',
        scheduleTime: '2020-01-01T10:00:00Z',
    };
    assert.equal(getRealOrderStatus(pastOrder), 'PENDING');
    assert.equal(isOrderDisputeEligible(pastOrder), false);
    assert.equal(isOrderCancellable(pastOrder), true);
    assert.equal(isOrderActiveForPolling(pastOrder), true);
});

test('getOrderStepDescriptors reflects pickup, delivery, and cancelled flows accurately', () => {
    const pickupReady = getOrderStepDescriptors({ fulfillmentType: 'PICKUP', status: 'READY' });
    assert.equal(pickupReady.length, 4);
    assert.equal(pickupReady[2].label, 'Ready for Pickup');
    assert.equal(pickupReady[2].done, true);
    assert.equal(pickupReady[3].done, false);

    const cancelled = getOrderStepDescriptors({ fulfillmentType: 'AGENT', status: 'CANCELLED' });
    assert.equal(cancelled.length, 2);
    assert.equal(cancelled[1].cancelled, true);
    assert.equal(isOrderCancellable({ status: 'CANCELLED' }), false);
    assert.equal(isOrderActiveForPolling({ status: 'CANCELLED' }), false);
    assert.match(statusBadgeClass('CANCELLED'), /bg-red-100/);
});

test('formatStatusLabel formats enum values cleanly', () => {
    assert.equal(formatStatusLabel('OUT_FOR_DELIVERY'), 'Out For Delivery');
    assert.equal(formatStatusLabel(null), 'Unknown');
});

test('validateCardLuhn and validateUpiId validate payment inputs', () => {
    assert.equal(validateCardLuhn('4242 4242 4242 4242'), true);
    assert.equal(validateCardLuhn('4242 4242 4242 4241'), false);
    assert.equal(validateCardLuhn('12345'), false);

    assert.equal(validateUpiId('buyer@okaxis'), true);
    assert.equal(validateUpiId('invalid-upi'), false);
    assert.equal(validateUpiId('a@1'), false);
});

test('getDiscountPercent computes whole-percentage discounts cleanly', () => {
    assert.equal(getDiscountPercent(80, 100), 20);
    assert.equal(getDiscountPercent(100, 100), 0);
    assert.equal(getDiscountPercent(120, 100), 0);
    assert.equal(getDiscountPercent(50, null), 0);
});

test('groupItemsByShop splits multi-shop carts and sums subtotals accurately', () => {
    const groups = groupItemsByShop([
        { id: 1, name: 'Milk', price: 60, quantity: 2, shopId: 10, shopName: 'Fresh Dairy' },
        { id: 2, name: 'Bread', price: 40, quantity: 1, shopId: 20, shopName: 'Bake House' },
        { id: 3, name: 'Butter', price: 55, quantity: 1, shopId: 10, shopName: 'Fresh Dairy' },
    ]);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].shopId, 10);
    assert.equal(groups[0].items.length, 2);
    assert.equal(groups[0].subtotal, 175);
    assert.equal(groups[1].shopId, 20);
    assert.equal(groups[1].subtotal, 40);
});

test('buildReorderCartItems converts order line items to cart payloads', () => {
    const items = buildReorderCartItems({
        id: 77,
        shopId: 5,
        shopName: 'City Mart',
        items: [
            { productId: 9, productName: 'Rice', priceAtPurchase: 120, quantity: 3, imageUrl: '/rice.png' },
        ],
    });
    assert.equal(items.length, 1);
    assert.equal(items[0].id, 9);
    assert.equal(items[0].price, 120);
    assert.equal(items[0].quantity, 3);
    assert.equal(items[0].shopId, 5);
});
