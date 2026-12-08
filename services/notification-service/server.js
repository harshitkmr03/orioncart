import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const DEFAULT_HMAC_SECRET = process.env.OUTBOX_HMAC_SECRET || 'orioncart-outbox-dev-secret';
const DEFAULT_PORT = Number(process.env.NOTIFICATION_SERVICE_PORT || process.env.PORT || 7071);

export const verifyHmacSignature = (rawBody, signature, secret) => {
    if (!signature || typeof signature !== 'string') {
        return false;
    }
    const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const readBody = (req) =>
    new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });

const sendJson = (res, statusCode, payload) => {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
};

const resolveNotificationChannel = (eventType = '') => {
    if (eventType.includes('otp') || eventType.includes('password')) return 'EMAIL_OTP';
    if (eventType.includes('dispatched')) return 'SMS_AND_PUSH';
    if (eventType.includes('placed') || eventType.includes('status')) return 'REALTIME_AND_EMAIL';
    return 'INTERNAL_AUDIT';
};

export const createNotificationServer = ({
    hmacSecret = DEFAULT_HMAC_SECRET,
    maxHistory = 100,
    startedAt = Date.now(),
} = {}) => {
    const processedEvents = new Map();
    const history = [];
    const dlq = new Map();

    const recordEvent = (entry) => {
        history.unshift(entry);
        if (history.length > maxHistory) {
            history.length = maxHistory;
        }
    };

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');

        if (req.method === 'GET' && url.pathname === '/health') {
            return sendJson(res, 200, {
                status: 'UP',
                service: 'orioncart-notification-service',
                processedCount: processedEvents.size,
                dlqCount: dlq.size,
                uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
            });
        }

        if (req.method === 'GET' && url.pathname === '/events') {
            return sendJson(res, 200, {
                totalProcessed: processedEvents.size,
                events: history,
            });
        }

        if (req.method === 'GET' && url.pathname === '/dlq') {
            return sendJson(res, 200, {
                count: dlq.size,
                items: Array.from(dlq.values()),
            });
        }

        if (req.method === 'POST' && url.pathname.startsWith('/dlq/') && url.pathname.endsWith('/replay')) {
            const eventId = decodeURIComponent(url.pathname.slice('/dlq/'.length, -'/replay'.length));
            const deadLetter = dlq.get(eventId);
            if (!deadLetter) {
                return sendJson(res, 404, { message: 'DLQ event not found' });
            }
            dlq.delete(eventId);
            const dispatched = {
                ...deadLetter.envelope,
                channel: resolveNotificationChannel(deadLetter.envelope.eventType),
                replayedAt: new Date().toISOString(),
            };
            processedEvents.set(eventId, dispatched);
            recordEvent(dispatched);
            return sendJson(res, 200, { status: 'replayed', eventId });
        }

        if (req.method === 'POST' && url.pathname === '/events') {
            const rawBody = await readBody(req);
            const signature = req.headers['x-service-signature'];
            if (!verifyHmacSignature(rawBody, signature, hmacSecret)) {
                return sendJson(res, 401, { message: 'Invalid service HMAC signature' });
            }

            let envelope;
            try {
                envelope = JSON.parse(rawBody);
            } catch {
                return sendJson(res, 400, { message: 'Invalid JSON event payload' });
            }

            const eventId = envelope.eventId || req.headers['idempotency-key'];
            if (!eventId || !envelope.eventType) {
                return sendJson(res, 400, { message: 'eventId and eventType are required' });
            }

            if (processedEvents.has(eventId)) {
                return sendJson(res, 200, { status: 'duplicate', eventId });
            }

            if (envelope.payload?.forceDlq === true) {
                dlq.set(eventId, {
                    eventId,
                    reason: 'Simulated downstream provider outage',
                    failedAt: new Date().toISOString(),
                    envelope,
                });
                return sendJson(res, 502, { status: 'moved_to_dlq', eventId });
            }

            const entry = {
                eventId,
                aggregateType: envelope.aggregateType || 'UNKNOWN',
                aggregateId: envelope.aggregateId || '',
                eventType: envelope.eventType,
                channel: resolveNotificationChannel(envelope.eventType),
                receivedAt: new Date().toISOString(),
                payload: envelope.payload || {},
            };
            processedEvents.set(eventId, entry);
            recordEvent(entry);

            return sendJson(res, 202, {
                status: 'accepted',
                eventId,
                channel: entry.channel,
            });
        }

        return sendJson(res, 404, { message: 'Not found' });
    });

    return { server, processedEvents, dlq, history };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { server } = createNotificationServer();
    server.listen(DEFAULT_PORT, '0.0.0.0', () => {
        console.log(`OrionCart Notification Microservice listening on http://localhost:${DEFAULT_PORT}`);
    });
}
