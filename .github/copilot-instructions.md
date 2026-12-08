# OrionCart Copilot & Engineering Guidelines

## Stack & Ports
- **Backend (`backend/`):** Java 25, Spring Boot 3.5.16, port `7070`, base package `com.orioncart.backend`.
  - Default profile (`application.properties`): H2 file DB (`./data/orioncart_db`) with `DataSeeder` enabled.
  - Production profile (`application-prod.properties`): PostgreSQL 16 + PostGIS, Flyway enabled (`V1..V26`), `ddl-auto=validate`, fail-fast `JWT_SECRET`, `open-in-view=false`, structured JSON logs.
- **Frontend (`frontend/`):** React 19 + Vite 7 (`http://localhost:5173`), proxying `/api/*` to `http://localhost:7070`.

## Architecture Rules
- **Security:** `SecurityConfig` is the single source of truth for CORS and RBAC. Public registration (`POST /api/auth/register`) accepts `RegisterRequest` only and unconditionally assigns `Role.CUSTOMER`. Never expose `@RequestBody` JPA entities on auth/order creation endpoints.
- **Concurrency:** Sort `OrderItem`s by `productId` before `findByIdForUpdate` (`PESSIMISTIC_WRITE`) to avoid deadlocks. Emit SSE events via `ApplicationEventPublisher` + `@TransactionalEventListener(AFTER_COMMIT)`.
- **Frontend:** Use `useToast()` from `src/context/toastStore.js` instead of `alert()`/`window.confirm()`/`window.prompt()`. Keep heavy routes lazy-loaded in `src/App.jsx`.

## Verification Commands
- Backend: `mvn -f backend/pom.xml test`
- Frontend: `npm --prefix frontend run lint && npm --prefix frontend test && npm --prefix frontend run build`
- Flyway: `powershell -ExecutionPolicy Bypass -File .\scripts\check_flyway_migrations.ps1`
