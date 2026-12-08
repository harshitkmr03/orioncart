# OrionCart — Hyper-Local Multi-Store Commerce Platform

> **Connecting Neighborhood Shops Directly with Local Customers**

OrionCart is a full-stack hyper-local e-commerce marketplace built with a **Hybrid Modular Monolith + Async Notification Microservice** architecture using **Spring Boot 3.5.16 (Java 25)**, **React 19 + Vite**, **PostgreSQL 16 + PostGIS**, and **Node 24**.

Customers discover nearby stores on an interactive Leaflet map, search and filter live server-side inventory, split multi-store carts into per-shop orders, pay via Card / UPI / COD / Razorpay verification, track riders on a live GPS map via Server-Sent Events (SSE), and download formatted Tax Invoice PDFs. Sellers manage omnichannel store inventory—including offline walk-in counter deductions and 15-minute customer shelf holds—while Drivers and Platform Admins operate dedicated workspaces.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Client Tier (React 19 + Vite + Tailwind :5173)"]
        UI["Storefront, Discovery Map & Quick View"]
        Portals["PortalShell Workspaces: Account / Seller POS / Driver / Admin Outbox"]
        Demo["Recruiter Demo Tour & 1-Click JWT Role Switcher (/login, /register)"]
        OfflinePOS["Seller Offline POS Queue (localStorage delta sync)"]
    end

    subgraph Edge["API Security & Middleware (Spring Boot 3.5 / Java 25 :7070)"]
        Filters["CorrelationIdFilter (X-Request-Id) -> RateLimitFilter -> JwtAuthenticationFilter"]
        RBAC["Spring Security 6 RBAC (CUSTOMER / SHOPKEEPER / DRIVER / ADMIN)"]
    end

    subgraph Domain["Modular Monolith Domain Services"]
        Catalog["Catalog, Spatial Discovery & Recommendations"]
        Inventory["Lock-Safe Inventory, OfflineReserve & 15-Min StoreHolds"]
        OrdersPay["Split Checkout, Idempotency-Key & Payment Reconciliation"]
        DispatchSSE["Courier Dispatch, GPS Telemetry & SseEmitter Hub (AFTER_COMMIT)"]
        OutboxRelay["OutboxService (@Scheduled HMAC-SHA256 Relay + Exp. Backoff)"]
    end

    subgraph Data["Persistence Tier (Flyway V1 - V28)"]
        PG[("PostgreSQL 16 + PostGIS / H2 Dev DB")]
        OutboxTable["outbox_events & stock_adjustment_events"]
    end

    subgraph Microservice["Async Microservice Tier (Node 24 :7071)"]
        NotifySvc["orioncart-notification-service (HMAC Verify + Idempotency)"]
        DLQ["Dead-Letter Queue (/dlq & Admin Replay /dlq/:id/replay)"]
    end

    Client -->|"REST / SSE Tickets / Demo Login"| Filters
    OfflinePOS -->|"Auto-flush Delta Events (-qty + eventId)"| Filters
    Filters --> RBAC
    RBAC --> Catalog & Inventory & OrdersPay & DispatchSSE
    Catalog & Inventory & OrdersPay & DispatchSSE -->|"Sorted PESSIMISTIC_WRITE Locks"| PG
    OrdersPay & DispatchSSE -->|"Same ACID Tx"| OutboxTable
    OutboxTable --> OutboxRelay
    OutboxRelay -->|"POST /events (X-Service-Signature + Idempotency-Key)"| NotifySvc
    NotifySvc -->|"Max Retries Exhausted"| DLQ
    Portals -.->|"Admin Event Outbox Retry"| OutboxRelay
```

### Key Architectural Flows

1. **Pessimistic Row Locking & Omnichannel Inventory (`OrderService` / `ProductService` / `StoreHoldService`):**
   - Online checkout sorts `OrderItem` rows by `productId` before acquiring `SELECT ... FOR UPDATE` (`findByIdForUpdate`), preventing deadlocks and overselling under concurrent traffic (`onlineAvailableStock = max(0, stockQuantity - offlineReserve)`).
   - Store walk-in counter sales (`POST /api/products/{id}/walk-in-sale`) apply relative `delta` adjustments keyed by a unique `eventId` (`stock_adjustment_events`) so offline-queued store sales sync idempotently without overwriting concurrent online orders.
   - **15-Min Confirm & Hold Before Visiting (`/api/holds`):** Customers request physical shelf confirmation on out-of-stock / reserve-bound SKUs before traveling; stores can approve a 15-minute hold or mark empty to zero online stock immediately and route buyers to in-stock nearby stores.
   - **Unavailable Offline Fallback (`POST /api/orders/{id}/unavailable-offline`):** Lets sellers cancel & auto-refund a `PENDING` order if a physical shelf runs dry before packing, zeroing stock and notifying the buyer via Outbox.
2. **Transactional Outbox + Standalone Notification Microservice (`OutboxService` -> `notification-service`):**
   - Order lifecycle events (`order.placed`, `order.status_updated`, `order.dispatched`) persist into `outbox_events` (`V27`) inside the same ACID database transaction as the order write.
   - `OutboxService` relays events asynchronously over HTTP signed with **HMAC-SHA256 (`X-Service-Signature`)** + `Idempotency-Key` to `services/notification-service` (`:7071`), applying exponential backoff and routing exhausted deliveries to `DEAD_LETTER` for inspection and manual replay in `/admin`.
3. **After-Commit SSE Events & Single-Use Tickets (`RealtimeEventService` / `RealtimeController`):**
   - Domain notifications and driver telemetry dispatch only on `TransactionPhase.AFTER_COMMIT`. Clients exchange JWTs for 60-second opaque tickets (`POST /api/realtime/ticket`) so long-lived JWTs never appear in URL query logs.
4. **End-to-End Idempotency & Observability:**
   - Checkout endpoints (`/api/payments/charge`, `/upi`, `/cod`, `/split-checkout`, `/razorpay/verify`) enforce `(user_id, idempotency_key)` uniqueness (`V26`), paired with Actuator health probes, OpenAPI (`/swagger-ui.html`), MDC `X-Request-Id` JSON logging, and pluggable `RateLimiterStore`.

---

## Implemented Capabilities

### Buyer Storefront, Catalog & Account
* **Hero Video, Duotone Categories & Spatial Discovery:** Auto-playing muted hero media (`video2.mp4`), duotone category icon cards with live store counts on `LandingPage`, PostgreSQL + PostGIS `ST_DWithin` / Haversine store discovery (`DiscoveryMap.jsx`), and typo-tolerant fuzzy search.
* **Server-Side Catalog & Quick View:** Paginated `/api/products` filtering (`q`, `category`, price range, `inStock`, `onSale`, `sortBy`), `/api/products/categories`, inline `+ / -` cart steppers on cards, and `ProductQuickViewModal` with stock freshness timestamps, **Similar In-Stock Alternatives**, **Notify Me** alerts, and **15-Min Shelf Hold Requests**.
* **Multi-Shop Cart & Split Checkout:** Shop-grouped `CartDrawer`, database-synced carts with guest merge on login, split-shop checkout (`POST /api/payments/split-checkout`), and Card / UPI / COD / Razorpay verification flows.
* **Account Workspace (`/account`):** Deep-link hash navigation (`#orders`, `#wishlist`, `#rewards`), live 4-step order tracker with **Leaflet Live Rider Map**, 1-click Reorder, **Tax Invoice PDF (`INV-ORION-...`)** download via `jsPDF`, active 15-min store holds, loyalty points, referrals, saved addresses, and 24-hour dispute filing.

### Seller, Driver Fleet & Admin Portals (Unified `PortalShell`)
* **Seller Operations (`/seller`):** Multi-store selector, **Omnichannel Counter & Offline Sync** (`Simulate Store Offline`, `-1 Walk-In` delta queue with auto-flush, `Offline Reserve` buffer, 15-min customer shelf hold approvals, and `Out Offline` order fallback), inline quick stock updates, CSV bulk upload/template, 7/30-day revenue trends, velocity restock suggestions, store coupons, and dispute resolution.
* **Driver Fleet (`/driver`):** Claim ready deliveries, ping simulated GPS steps (`stepTowardDestination`), view real store names (`OrderDTO.shopName`), and mark orders delivered.
* **Admin Governance (`/admin`):** Platform KPIs, store verification approval, escalated disputes, platform coupons, and **Event Outbox** monitor (`Pending`, `Published`, `Dead Letter`) with manual event retry.
* **Recruiter Demo Mode & Standard Auth Coexistence:** `/login` and `/register` modal routes + **Demo Tour** modal (`POST /api/auth/demo-login` gated by `app.demo-seed.enabled=true` + password-reset guard for seeded accounts), while standard registration, login, Google OAuth2, and OTP password reset remain 100% live.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 7, React Router 7, Tailwind CSS 3, Leaflet / React-Leaflet 5, Lucide Icons, jsPDF, ESLint 9 |
| **Backend** | Java 25, Spring Boot 3.5.16, Spring Security 6, Spring Data JPA / Hibernate, Spring `SseEmitter`, JavaMailSender, Apache Commons CSV |
| **Microservice** | Node 24 HTTP service (`services/notification-service`) with HMAC-SHA256 verification, idempotency cache, & DLQ replay |
| **Database & Migrations** | PostgreSQL 16 + PostGIS (prod) / H2 (local dev & H2 tests); Flyway SQL migrations (`V1` through `V28`) |
| **Testing & CI** | JUnit 5, Spring Boot `MockMvc`, `@DataJpaTest`, Node `node --test`, Playwright (Desktop + Mobile Chromium), GitHub Actions + GHCR + Trivy |

---

## Repository Structure

```text
orioncart-main/
├── backend/
│   ├── src/main/java/com/orioncart/backend/
│   │   ├── config/          # DataSeeder, GlobalExceptionHandler, OpenApiConfig
│   │   ├── controller/      # Auth, Shop, Product, Cart, Order, Payment, Discovery, Delivery,
│   │   │                    # Address, Admin, Dispatch, Realtime, Dispute, Coupon, Loyalty, Review, Wishlist, StoreHold
│   │   ├── dto/             # Request/Response DTOs (OrderDTO, SplitCheckoutRequest, RazorpayVerifyRequest, etc.)
│   │   ├── mapper/          # Entity-to-DTO mappers
│   │   ├── model/           # JPA Entities (Product, StoreHold, StockAdjustmentEvent, OutboxEvent, Order, etc.)
│   │   ├── repository/      # Spring Data JPA Repositories
│   │   ├── security/        # SecurityConfig, CorrelationIdFilter, RateLimitFilter, JwtAuthenticationFilter
│   │   └── service/         # Domain logic (Order, Product, StoreHold, Outbox, Dispatch, RealtimeEvent, Payment, etc.)
│   ├── src/main/resources/db/migration/   # Flyway SQL migrations (V1 - V28)
│   └── src/test/java/com/orioncart/backend/   # JUnit 5 + MockMvc + PostgreSQL migration suites (61 tests)
├── frontend/
│   ├── public/              # video2.mp4 hero video, favicon.svg
│   ├── src/
│   │   ├── components/      # Navbar, AuthModal, RecruiterDemoModal, ProductCard, ProductQuickViewModal,
│   │   │                    # PortalShell, SellerOperationsPanels, DiscoveryMap, DriverTrackingMap, Footer
│   │   ├── features/        # account/invoicePdf.js, seller/sellerUtils.js, checkout helpers
│   │   ├── pages/           # LandingPage, DiscoveryPage, ProductListPage, ShopDetails, CartPage, CheckoutPage,
│   │   │                    # PaymentPage, OrderSuccessPage, AccountPage, SellerDashboard, DriverDashboard, AdminPage
│   │   ├── services/        # api.js (REST + SSE + holds + outbox + walk-in sync clients), placesService.js
│   │   └── utils/           # demoAccounts.js, productImages.js, orderUtils.js, validators.js
│   └── tests/               # Node unit suite (14 tests) + Playwright E2E specs (flow.spec.js: 10 desktop/mobile checks)
├── services/
│   └── notification-service/ # Standalone Node 24 Outbox consumer (:7071) + Dockerfile + unit tests
├── .github/workflows/       # Backend CI, Frontend CI, and GHCR container publishing (backend, frontend, notification-service)
├── docker-compose.yml       # Full 4-service stack: PostGIS + Notification Microservice + Backend + Frontend
├── render.yaml              # Render Blueprint (backend, notification-service, frontend, Postgres)
└── scripts/                 # Flyway sequence check scripts & k6 load benchmark
```

---

## Local Development Quickstart

### 1. Start the Notification Microservice (`http://localhost:7071`)
```powershell
cd services\notification-service
npm test
npm start
```

### 2. Start the Backend (`http://localhost:7070`)
By default, `backend/src/main/resources/application.properties` uses a local file-backed H2 database (`./data/orioncart_db`) with Hibernate `ddl-auto=update`. For PostgreSQL + PostGIS + Flyway (`V1`–`V28`), activate the `prod` profile or run via Docker Compose.
```powershell
cd backend
.\mvnw.cmd spring-boot:run
# Or on Windows with auto JDK 25 + H2 setup:
powershell -ExecutionPolicy Bypass -File .\run_backend_h2.ps1
```

### 3. Start the Frontend (`http://localhost:5173`)
Vite proxies all `/api` requests to `http://localhost:7070` (`frontend/vite.config.js`).
```powershell
cd frontend
npm install
npm run dev
```

### 4. One-Command Full-Stack Container Setup (Docker Compose)
```powershell
docker compose up --build
```
Starts `postgres` (`postgis/postgis:16-3.4`), `notification-service` (port `7071`), `backend` (`SPRING_PROFILES_ACTIVE=prod`, Flyway `V1..V28`, `/actuator/health`, `/swagger-ui.html`), and `frontend` (Nginx non-root + gzip + SSE proxy on `http://localhost:5173`).

### Seeded Demo Accounts & Quick Tour
Click **Demo Tour** in the top navigation bar (or **Recruiter Demo** in the footer) to inspect all 4 portals with 1-click JWT sign-in (`POST /api/auth/demo-login`, active when `app.demo-seed.enabled=true`):
* **Customer:** `buyer` (`CUSTOMER`) — Orders, live rider map, PDF invoices, 15-min holds, wishlist & disputes (`/account`)
* **Seller:** `seller` (`SHOPKEEPER`) — Offline POS counter simulator, reserve buffer, holds, CSV upload & dispatch (`/seller`)
* **Driver:** `driver` (`DRIVER`) — Delivery queue, live GPS step pings & delivery completion (`/driver`)
* **Admin:** `admin` (`ADMIN`) — Governance, verification & Outbox DLQ monitor (`/admin`)

---

## Verification & Test Suites

```powershell
# 1. Flyway Migration Naming & Uniqueness (Count=28)
powershell -ExecutionPolicy Bypass -File .\scripts\check_flyway_migrations.ps1

# 2. Notification Microservice Unit Test (1/1 passed)
npm --prefix .\services\notification-service test

# 3. Backend Unit & Integration Tests (61 run, 0 failed, 2 Postgres-only skipped in H2)
.\backend\mvnw.cmd -f .\backend\pom.xml test

# 4. Frontend ESLint, Unit Tests (14/14), Build & Playwright E2E (10/10 Desktop + Mobile)
npm --prefix .\frontend run lint
npm --prefix .\frontend test
npm --prefix .\frontend run build
npx --prefix .\frontend playwright test --config .\frontend\playwright.config.js tests/flow.spec.js
```

---

## CI/CD, Docker Images & Cloud Deployment

- **GHCR Container Publishing ([`.github/workflows/publish-containers.yml`](./.github/workflows/publish-containers.yml)):** Runs backend Maven CI, frontend CI, and `services/notification-service` tests before publishing `orioncart-backend`, `orioncart-frontend`, and `orioncart-notification-service` images (with Trivy scanning).
- **Render Blueprint ([`render.yaml`](./render.yaml)):** Orchestrates `orioncart-backend`, `orioncart-notification-service`, `orioncart-frontend`, and `orioncart-db` (PostgreSQL 16). *(Note: Render free-tier containers spin down after 15 minutes of idle time; for zero cold-start latency in production, host the frontend on Vercel/Cloudflare Pages and run `docker-compose.yml` on an always-on VPS or Railway/Fly.io.)*
- Optional frontend build args in GitHub Actions / Render: `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_CLIENT_ID`, and `VITE_ENABLE_DEMO_LOGIN`.
