# Contributing to OrionCart

## Pre-PR Verification Checklist

### 1. Flyway Migration Integrity
Ensure migration versions `V1..V26` have unique sequential version numbers:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\check_flyway_migrations.ps1
```
*(CI runs `./scripts/check_flyway_migrations.sh` and tests full PostgreSQL + PostGIS migrations via `Phase2MigrationTest`.)*

### 2. Backend Tests
```powershell
cd backend
..\backend\mvnw.cmd -DskipTests=false test
```
*Production builds with `SPRING_PROFILES_ACTIVE=prod` fail fast on startup if `JWT_SECRET` is missing or shorter than 32 bytes.*

### 3. Frontend Lint, Unit Tests, Build & E2E
```powershell
cd frontend
npm run lint
npm test
npm run build
npx playwright test tests/flow.spec.js
```
