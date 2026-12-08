import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createNotificationServer } from './server.js';

const sign = (body, secret) =>
    crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');

test('notification microservice verifies HMAC, deduplicates, and replays DLQ events', async () => {
    const secret = 'test-interservice-secret';
    const { server } = createNotificationServer({ hmacSecret: secret });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        const healthRes = await fetch(`${baseUrl}/health`);
        assert.equal(healthRes.status, 200);
        const health = await healthRes.json();
        assert.equal(health.status, 'UP');

        const envelope = JSON.stringify({
            eventId: 'evt-100',
            aggregateType: 'ORDER',
            aggregateId: '42',
            eventType: 'order.placed',
            payload: { totalAmount: 199.5 },
        });

        const badSigRes = await fetch(`${baseUrl}/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Service-Signature': 'bad-signature',
            },
            body: envelope,
        });
        assert.equal(badSigRes.status, 401);

        const okRes = await fetch(`${baseUrl}/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Service-Signature': sign(envelope, secret),
            },
            body: envelope,
        });
        assert.equal(okRes.status, 202);
        const okJson = await okRes.json();
        assert.equal(okJson.status, 'accepted');
        assert.equal(okJson.channel, 'REALTIME_AND_EMAIL');

        const dupRes = await fetch(`${baseUrl}/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Service-Signature': sign(envelope, secret),
            },
            body: envelope,
        });
        assert.equal(dupRes.status, 200);
        assert.equal((await dupRes.json()).status, 'duplicate');

        const dlqBody = JSON.stringify({
            eventId: 'evt-dlq-1',
            eventType: 'order.dispatched',
            payload: { forceDlq: true },
        });
        const dlqRes = await fetch(`${baseUrl}/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Service-Signature': sign(dlqBody, secret),
            },
            body: dlqBody,
        });
        assert.equal(dlqRes.status, 502);

        const dlqList = await (await fetch(`${baseUrl}/dlq`)).json();
        assert.equal(dlqList.count, 1);

        const replayRes = await fetch(`${baseUrl}/dlq/evt-dlq-1/replay`, { method: 'POST' });
        assert.equal(replayRes.status, 200);
        assert.equal((await replayRes.json()).status, 'replayed');
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});
