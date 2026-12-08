import { authAPI } from '../services/api';

/**
 * Showcase role personas backed by real Spring Boot seeded accounts (`DataSeeder`).
 * Can be disabled completely in strict production via `VITE_ENABLE_DEMO_LOGIN=false`.
 */
export const DEMO_ROLES = [
    {
        id: 'buyer',
        stepNumber: 1,
        label: 'Customer',
        personaName: 'Demo Buyer',
        roleBadge: 'CUSTOMER',
        username: 'buyer',
        password: 'password',
        route: '/account',
        exploreRoute: '/discover',
        accentClass: 'border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100',
        pillClass: 'bg-indigo-100 text-indigo-700',
        summary: 'Browse nearby shops, split-cart checkout, track live driver map, leave reviews & raise disputes.',
        technicalHighlight: 'Order checkout triggers transactional "order.placed" write into "outbox_events".',
    },
    {
        id: 'seller',
        stepNumber: 2,
        label: 'Seller',
        personaName: 'Sharma Storekeeper',
        roleBadge: 'SHOPKEEPER',
        username: 'seller',
        password: 'password',
        route: '/seller',
        exploreRoute: '/seller',
        accentClass: 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100',
        pillClass: 'bg-amber-100 text-amber-700',
        summary: 'Update stock inline, CSV bulk import products, manage coupons & dispatch incoming orders.',
        technicalHighlight: 'Order confirmation & dispatch enqueue async "order.status_updated" events.',
    },
    {
        id: 'driver',
        stepNumber: 3,
        label: 'Driver',
        personaName: 'Orion Express Rider',
        roleBadge: 'DRIVER',
        username: 'driver',
        password: 'password',
        route: '/driver',
        exploreRoute: '/driver',
        accentClass: 'border-sky-200 bg-sky-50/70 text-sky-800 hover:bg-sky-100',
        pillClass: 'bg-sky-100 text-sky-700',
        summary: 'Claim dispatch queue, ping simulated live GPS steps & mark orders delivered.',
        technicalHighlight: 'Live GPS updates feed real-time customer map telemetry & SSE streams.',
    },
    {
        id: 'admin',
        stepNumber: 4,
        label: 'Admin',
        personaName: 'Platform Admin',
        roleBadge: 'ADMIN',
        username: 'admin',
        password: 'password',
        route: '/admin',
        exploreRoute: '/admin',
        accentClass: 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100',
        pillClass: 'bg-emerald-100 text-emerald-700',
        summary: 'Verify stores, resolve disputes, inspect analytics & monitor the Microservice Event Outbox.',
        technicalHighlight: 'Inspect HMAC-signed Outbox relay & trigger manual Dead-Letter Queue retries.',
    },
];

export const isDemoModeEnabled = () => import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false';

export const getDemoRoleByExpectedRoles = (allowedRoles = []) => {
    if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) {
        return DEMO_ROLES[0];
    }
    return DEMO_ROLES.find((role) => allowedRoles.includes(role.roleBadge)) || DEMO_ROLES[0];
};

/**
 * Authenticates via the real `/api/auth/login` endpoint so JWTs, protected routes,
 * carts, and microservice events execute end-to-end without mocks.
 */
export async function loginWithDemoRole(roleConfig) {
    const resp = typeof authAPI.demoLogin === 'function'
        ? await authAPI.demoLogin(roleConfig.username)
        : await authAPI.login({
            email: roleConfig.username,
            username: roleConfig.username,
            password: roleConfig.password,
        });

    if (resp?.token) {
        localStorage.setItem('authToken', resp.token);
    }
    if (resp?.user) {
        localStorage.setItem('user', JSON.stringify(resp.user));
    }

    try {
        window.dispatchEvent(new CustomEvent('authChanged', { detail: { user: resp?.user, token: resp?.token } }));
    } catch {
        // Ignore CustomEvent failure in non-DOM environments
    }

    return resp;
}
