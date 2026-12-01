# OrionCart — Hyper-Local Multi-Store Commerce Platform

> **Connecting Neighborhood Shops Directly with Local Customers**

OrionCart is a full-stack hyper-local e-commerce marketplace built with **Spring Boot 3.5.16 (Java 25)** and **React 19 + Vite**. Customers discover nearby stores on an interactive Leaflet map, filter products with fuzzy search and live stock visibility, split multi-store carts into per-shop orders, pay via Card / UPI / COD / Razorpay verification, and track dispatched riders on a live GPS map powered by Server-Sent Events (SSE). Sellers, drivers, and platform admins each have dedicated operational portals.

---

## Implemented Capabilities

### Buyer Storefront & Checkout
* **Geospatial Shop & Product Discovery:** PostgreSQL + PostGIS `GEOGRAPHY(Point,4326)` spatial queries (`ST_DWithin`) with automatic Haversine fallback for H2 local development, paired with an interactive Leaflet map (`DiscoveryMap.jsx`) and location sync across the Navbar, Discovery page, and Checkout.
* **Fuzzy Search & Personalized Recommendations:** Levenshtein typo-tolerant search across nearby shops and products, co-occurrence **Frequently Bought Together** carousels on shop pages, and **Recommended for You** highlights on Discovery.
* **Rich Catalog & Out-of-Stock Alerts:** Unit labels (e.g. `1 kg`, `500 ml`), MRP discount (`% OFF`) badges, **In Stock Only** / **Top Rated (4★+)** / **On Sale** / price sorting filters, shop open/closed operating hours + verified store badges, and **Notify Me** restock alert subscriptions (`POST /api/products/{id}/notify-me`).
* **Server-Synced Multi-Shop Cart & Split Checkout:** Database-backed carts (`cart`, `cart_item`) with pessimistic row locking and guest-to-user merge on login. Multi-shop carts automatically split into individual per-shop orders (`POST /api/payments/split-checkout`) with per-order subtotals, coupons, loyalty points, and fulfillment pricing.
* **3-Tier Fulfillment & Live Delivery Slots:**
  * **Self-Collect (Pickup):** Free store pickup slots (`PICKUP`).
  * **Scheduled Delivery:** Time-window scheduled delivery slots with cutoff enforcement (`SCHEDULED`).
  * **Express Hyperlocal Delivery:** Distance-tiered express rider serviceability (`AGENT`).
* **Saved Addresses, 1-Click Reorder & Invoices:** Customer address book (`GET/POST/PUT/DELETE /api/addresses`) with default selection and checkout quick-pick, **1-click Reorder**, downloadable **jsPDF** order invoices, order cancellation with automatic stock & loyalty point restoration, and 24-hour buyer dispute filing with image evidence.
* **Payment Gateway & Reconciliation:** Persisted `Payment` and `PaymentWebhook` audit records for Card (Luhn + expiry validation), UPI, Cash on Delivery, and a **Razorpay-compatible checkout flow** (`/api/payments/razorpay/create-order`, `sandbox-authorize`, HMAC-SHA256 `verify`).

### Real-Time Updates, Courier Dispatch & Fleet Tracking
* **Live SSE Event Stream:** Zero-dependency Spring `SseEmitter` push stream (`GET /api/realtime/stream`) delivering instant `notification`, `order_status`, `order_dispatched`, and `driver_location` events to authenticated Buyer, Seller, and Fleet sessions.
* **Courier Dispatch & AWB Tracking:** Sellers dispatch ready orders (`POST /api/orders/{id}/dispatch`) to generate AWB tracking numbers (`AWB-...`) and transition orders to `OUT_FOR_DELIVERY`.
* **Driver Fleet Portal (`/driver`) & Live Rider Map:** Dedicated driver workflow (`/api/driver/orders/*`) to claim deliveries, push GPS location steps, and mark orders delivered while buyers watch live rider markers update in `DriverTrackingMap.jsx` on `/account`.

### Seller Operations, Admin Governance & Security
* **Seller Dashboard (`/seller`):** Multi-tab workspace with **Orders & Inventory** (quick stock controls, CSV bulk import/template, MRP & unit label editing, printable slips, courier dispatch), **Analytics & Restock** (7-day / 30-day revenue trends, fulfillment mix, top products, 14-day sales velocity restock suggestions), **Store Coupons** creator/toggler, and **Dispute Resolution** with optional automated refund propagation.
* **Admin Governance (`/admin`):** Platform KPIs overview, store verification approval/revocation (`PUT /api/admin/shops/{shopId}/verify`), platform-wide coupon management, and escalated dispute resolution.
* **Security & Identity:** Stateless JWT authentication (`Authorization: Bearer <token>` and `X-Auth-Token` header compatibility, plus SSE `?token=` extraction), strict role-based access control (`CUSTOMER`, `SHOPKEEPER`, `DRIVER`, `ADMIN`), server-side resource ownership checks on shops/products/orders/disputes/addresses, Google OAuth2 sign-in, and Email OTP password reset.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 7, React Router 7, Tailwind CSS 3, Leaflet / React-Leaflet 5, Lucide Icons, jsPDF, ESLint 9 |
| **Backend** | Java 25, Spring Boot 3.5.16, Spring Security 6, Spring Data JPA / Hibernate, Spring `SseEmitter`, JavaMailSender, Apache Commons CSV |
| **Database** | PostgreSQL 16 + PostGIS (production) / File-backed or In-Memory H2 (local development & tests) |
| **Migrations** | Flyway SQL migrations (`V1` through `V25`) |
| **Security & Auth** | JJWT (HMAC-SHA256), BCrypt Password Hashing, Google ID Token Verifier |
| **Testing** | JUnit 5, Mockito, Spring Boot `MockMvc`, `@DataJpaTest`, Node `node --test` unit suite |

---

## Repository Structure

```text
orioncart-main/
├── backend/
│   ├── src/main/java/com/orioncart/backend/
│   │   ├── config/          # DataSeeder, GlobalExceptionHandler, MailConfig
│   │   ├── controller/      # Auth, Shop, Product, Cart, Order, Payment, Discovery, Delivery,
│   │   │                    # Address, Admin, Dispatch, Realtime, Dispute, Coupon, Loyalty, Review, Wishlist
│   │   ├── converter/       # JPA converters (RoleConverter, StringListConverter)
│   │   ├── dto/             # Request/Response DTOs (OrderDTO, SplitCheckoutRequest, RazorpayVerifyRequest, etc.)
│   │   ├── mapper/          # Entity-to-DTO mappers
│   │   ├── model/           # JPA Entities (User, Shop, Product, Cart, Order, Payment, CustomerAddress, etc.)
│   │   ├── repository/      # Spring Data JPA Repositories
│   │   ├── security/        # SecurityConfig, JwtAuthenticationFilter, JwtTokenProvider
│   │   └── service/         # Domain business logic (Payment, Order, Dispatch, RealtimeEvent, Recommendation, etc.)
│   ├── src/main/resources/db/migration/   # Flyway SQL migrations (V1 - V25)
│   └── src/test/java/com/orioncart/backend/
│       ├── controller/      # CartController, PasswordReset, SecurityAuth, Ownership & Payment, TierABCIntegrationTest
│       ├── migration/       # Phase2MigrationTest (PostgreSQL)
│       └── service/         # CartServiceTest, CartServiceJpaTest, DeliveryServiceTest, DiscoveryServiceTest, LoyaltyServiceTest
├── frontend/
│   ├── src/
│   │   ├── components/      # Navbar, AuthModal, LocationModal, DiscoveryMap, DriverTrackingMap, ProductCard,
│   │   │                    # SellerOperationsPanels, FulfillmentSelector, QuickStockControl, BulkUpload
│   │   ├── pages/           # LandingPage, DiscoveryPage, ProductListPage, ShopDetails, CartPage, CheckoutPage,
│   │   │                    # PaymentPage, OrderSuccessPage, AccountPage, SellerDashboard, DriverDashboard, AdminPage
│   │   ├── services/        # api.js (REST + SSE clients), placesService.js
│   │   └── utils/           # orderUtils.js (order step descriptors, Luhn/UPI validation, discount & split helpers)
│   └── tests/unit/          # Node unit test suite (orderUtils.test.mjs)
├── .github/workflows/       # Backend CI, Frontend CI, and GHCR container publishing workflows
├── docker/                  # Docker Compose setup for PostgreSQL + PostGIS
├── documents/               # Architecture and setup documentation
└── scripts/                 # Repository utility scripts (Flyway validation, startup helpers)
```

---

## Local Development Quickstart

### 1. Start the Backend (`http://localhost:7070`)
By default, `backend/src/main/resources/application.properties` uses a local file-backed H2 database (`./data/orioncart_db`) with Hibernate `ddl-auto=update`. For PostgreSQL + PostGIS + Flyway (`V1`–`V25`), activate the Postgres profile / configure DB credentials in `backend/.env`.

```powershell
cd backend
.\mvnw spring-boot:run
# Or with system Maven + JDK 25:
mvn spring-boot:run
```

### 2. Start the Frontend (`http://localhost:5173`)
Vite proxies all `/api` requests to `http://localhost:7070` (`frontend/vite.config.js`).

```powershell
cd frontend
npm install
npm run dev
```

### Seeded Demo Accounts
When `DataSeeder` initializes locally, these demo accounts use password `password`:
* **Buyer:** `buyer` (`CUSTOMER`)
* **Seller:** `seller` (`SHOPKEEPER`)
* **Driver:** `driver` (`DRIVER`)
* **Admin:** `admin` (`ADMIN`)

The Render demo seeds these accounts with a generated password stored in the Render service environment, rather than using the local default.

---

## Verification & Test Suites

### Backend (JUnit 5 + `MockMvc` + `@DataJpaTest`)
```powershell
mvn -f backend/pom.xml test
```
* Integration suites: `CartControllerIntegrationTest`, `PasswordResetIntegrationTest`, `SecurityAuthenticationIntegrationTest`, `SecurityOwnershipAndPaymentIntegrationTest`, `TierABCIntegrationTest`.
* Service & JPA suites: `CartServiceTest`, `CartServiceJpaTest`, `DeliveryServiceTest`, `DiscoveryServiceTest`, `LoyaltyServiceTest` (`Phase2MigrationTest` runs when PostgreSQL Docker environment is active).

### Frontend (ESLint, Unit Tests & Production Build)
```powershell
cd frontend
npm run lint
npm test
npm run build
```

### Flyway Migration Sequence Check
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\check_flyway_migrations.ps1
```

---

## Docker Images & GitHub Actions CI

The GitHub Actions workflows build and publish the frontend and backend to GitHub Container Registry:

* `ghcr.io/harshitkmr03/orioncart-frontend:latest` serves the React app on port 10000 and forwards `/api` requests to the backend.
* `ghcr.io/harshitkmr03/orioncart-backend:latest` serves the API on port 7070 and requires a PostgreSQL/PostGIS database plus the backend environment variables described in `backend/env.template`.

To enable Google Maps and Google sign-in in the published frontend, add repository Actions variables named `VITE_GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_CLIENT_ID` before running the workflow. These integrations remain unconfigured if the variables are unset.

Pull the images into Docker Desktop with:

```powershell
docker pull ghcr.io/harshitkmr03/orioncart-frontend:latest
docker pull ghcr.io/harshitkmr03/orioncart-backend:latest
```

In GitHub, run **Actions -> Publish OrionCart images -> Run workflow** to publish updated images. The backend CI workflow runs Maven tests; the frontend CI workflow installs dependencies, runs unit tests, and builds the app on pushes, pull requests, and manual workflow dispatches.

## Render Demo Deployment

The root `render.yaml` provisions a temporary free-tier demo:

* `harshitkumar.in` serves the frontend; `api.harshitkumar.in` points to the backend.
* Render Postgres runs PostGIS migrations; the backend health check queries `/api/shops`.
* The demo seed password and JWT secret are generated in Render, not committed to this repository.

To deploy, connect this GitHub repository in Render, choose **New + → Blueprint**, and select `render.yaml`. After the services are created, use each service's **Custom Domains** page to verify the DNS records Render provides, then add those records in GoDaddy. Render issues TLS certificates after DNS verification.

**This is for a disposable demo, not production:** free web services sleep after 15 minutes without traffic, and free Postgres expires 30 days after creation. Its database and user/order data must be migrated to a paid persistent database before relying on it.
