import test from 'node:test';
import assert from 'node:assert/strict';
import {
    generateIdempotencyKey,
    isValidEmail,
    normalizeProductInput,
    parseSafeJson,
    validateProductInput,
} from '../../src/utils/validators.js';

test('normalizeProductInput preserves mrp and unitLabel and computes numeric fields', () => {
    const payload = normalizeProductInput({
        name: '  Organic Milk  ',
        sku: 'MILK-1',
        category: 'Dairy',
        price: '58',
        mrp: '65',
        unitLabel: '500 ml',
        stock: '12',
    }, 4);

    assert.equal(payload.name, 'Organic Milk');
    assert.equal(payload.price, 58);
    assert.equal(payload.mrp, 65);
    assert.equal(payload.unitLabel, '500 ml');
    assert.equal(payload.stockQuantity, 12);
    assert.equal(payload.shopId, 4);
});

test('validateProductInput rejects invalid mrp < price and negative stock', () => {
    assert.equal(validateProductInput({ name: 'Rice', price: 100, mrp: 80, stockQuantity: 5 }), 'MRP must be greater than or equal to selling price');
    assert.equal(validateProductInput({ name: 'Rice', price: 100, mrp: 120, stockQuantity: -1 }), 'Stock cannot be negative');
    assert.equal(validateProductInput({ name: 'Rice', price: 100, mrp: 120, stockQuantity: 5 }), null);
});

test('isValidEmail, parseSafeJson, and generateIdempotencyKey handle edge cases safely', () => {
    assert.equal(isValidEmail('buyer@orioncart.in'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.deepEqual(parseSafeJson('{"ok":true}', null), { ok: true });
    assert.equal(parseSafeJson('invalid{json', null), null);
    assert.match(generateIdempotencyKey('pay'), /^pay_/);
});
