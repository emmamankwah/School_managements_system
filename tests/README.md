# EduPulse Ghana — Test Suite (`tests/`)

Centralized test runner and live full-stack API integration suites for the **ROT Ghana / EduPulse** platform.

## Directory Layout

```text
tests/
├── README.md
├── run-all.mjs                            # Unified runner for unit & live integration tests
├── helpers/
│   └── api.mjs                            # Zero-dependency HTTP client with HttpOnly cookie jar & assertions
└── integration/
    ├── auth-and-otp.test.mjs              # 2FA OTP login, HttpOnly cookies, refresh rotation & logout
    ├── admin-and-rbac.test.mjs            # SUPER_ADMIN console APIs, RBAC guards, tenant suspend/reactivate
    └── academics-media-csv.test.mjs       # Classes, roll-call, gradebook, report cards, assignments, uploads, CSV & maintenance lock
```

## Running Tests

### 1. All Unit Tests (Backend + Frontend)
```bash
npm test
```
Runs:
- `backend`: Vitest unit suite (`auth`, `domain`, `validators`, `mailer`, `csv`, `media`)
- `makeshift`: Vitest unit suite (`data`, `utils`, `queries`, `backendRepo`)

### 2. Live API Integration Tests (Requires Backend Running on Port 4000)
```bash
# Terminal 1: start backend API
cd backend && npm run dev

# Terminal 2: run live integration tests
npm run test:live
```

You can override the target API base URL with `API_BASE_URL`:
```bash
API_BASE_URL=http://localhost:4000/api/v1 npm run test:live
```

### 3. Browser E2E Tests (Playwright)
```bash
cd makeshift && npm run test:e2e
```
