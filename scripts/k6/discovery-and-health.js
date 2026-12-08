import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    stages: [
        { duration: '10s', target: 15 },
        { duration: '20s', target: 30 },
        { duration: '10s', target: 0 },
    ],
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<400'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:7070';

export default function () {
    const shopsRes = http.get(`${BASE_URL}/api/shops`);
    check(shopsRes, {
        'shops status 200': (r) => r.status === 200,
    });

    const discoveryRes = http.get(`${BASE_URL}/api/discovery/nearby?lat=22.7196&lon=75.8577&radiusKm=10`);
    check(discoveryRes, {
        'discovery status 200': (r) => r.status === 200,
    });

    const healthRes = http.get(`${BASE_URL}/actuator/health`);
    check(healthRes, {
        'actuator UP': (r) => r.status === 200,
    });

    sleep(0.5);
}
