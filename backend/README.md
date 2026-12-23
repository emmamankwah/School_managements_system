# ROT Ghana / EduPulse — Backend API (Next.js App Router + Prisma + PostgreSQL)

Multi-tenant REST API built with **Next.js 15 App Router Route Handlers**, **Prisma ORM**, **PostgreSQL**, **Zod**, and **Jose JWT**, featuring strict 5-role RBAC (`HEADMASTER`, `TEACHER`, `STUDENT`, `PARENT`, `BURSAR`), integer pesewa fee ledgers, server-side grading & bulk re-grading, Paystack webhook HMAC verification, Google SMTP Email OTP delivery, and CORS/security middleware.

## Quick Start

```sh
cd backend
cp .env.example .env

# 1. Start PostgreSQL 16 via Docker Compose
docker compose up -d

# 2. Install dependencies & generate Prisma client
npm install
npm run prisma:generate

# 3. Apply schema & seed Adom Academy demo data
npm run prisma:migrate -- --name init
npm run prisma:seed

# 4. Run development server (port 4000)
npm run dev
```

- **API Index:** `http://localhost:4000`
- **API Base URL:** `http://localhost:4000/api/v1`
- **Health Check:** `GET http://localhost:4000/api/v1/health`

## Seeded Demo Accounts (`adom.edupulse.gh`)

All seeded accounts share the development password **`EduPulse@2026`**:

| Role | Email | Scope |
| --- | --- | --- |
| `SUPER_ADMIN` | `superadmin@edupulse.gh` (`platform.edupulse.gh`) | Platform-wide Super-Admin console (`/admin`): manage all schools, suspend/reactivate tenants, oversee all users & audits |
| `HEADMASTER` | `headmaster@adom.edupulse.gh` | Full school CRUD, all Reports tabs, School Settings & Audit Trail |
| `TEACHER` | `teacher@adom.edupulse.gh` | Students (read), Attendance & Results CRUD, Calendar, Announcements |
| `BURSAR` | `bursar@adom.edupulse.gh` | Students, Fees, Payments, Announcements, Finance & Payments Reports only |
| `STUDENT` | `student@adom.edupulse.gh` | Read-only own profile (`EP-2024-001`), results, attendance, calendar & announcements |
| `PARENT` | `parent@adom.edupulse.gh` | Read-only linked children (`GuardianStudent`), results, attendance, fees & payments |

## Key API Endpoints

- `GET /api/v1/health` — service + database health check
- `GET /api/v1/admin/overview`, `GET|POST /api/v1/admin/schools`, `GET|PATCH|DELETE /api/v1/admin/schools/:id`, `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id` (`SUPER_ADMIN`-only platform management)
- `POST /api/v1/auth/register-school`, `POST /api/v1/auth/login`, `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`, `GET /api/v1/auth/me` (supports both `HttpOnly` cookies and `Authorization: Bearer`)
- `GET|POST /api/v1/users`, `GET|PATCH|DELETE /api/v1/users/:id` (Headmaster-only user provisioning & role management)
- `GET|POST /api/v1/students`, `GET|PATCH|DELETE /api/v1/students/:id`
- `GET|POST /api/v1/teachers`, `GET|PATCH|DELETE /api/v1/teachers/:id`
- `GET|POST /api/v1/attendance`, `POST /api/v1/attendance/bulk`, `PATCH|DELETE /api/v1/attendance/:id`
- `GET|POST /api/v1/results`, `POST /api/v1/results/bulk`, `PATCH|DELETE /api/v1/results/:id`
- `GET|POST /api/v1/academics/classes`, `PATCH|DELETE /api/v1/academics/classes/:id`, `GET|POST /api/v1/academics/subjects`, `DELETE /api/v1/academics/subjects/:id`, `GET|POST /api/v1/academics/timetable`, `DELETE /api/v1/academics/timetable/:id`
- `GET /api/v1/academics/report-cards`, `POST /api/v1/academics/promote`, `GET|POST /api/v1/academics/assignments`, `PATCH|DELETE /api/v1/academics/assignments/:id`, `GET|POST /api/v1/academics/assignments/:id/submissions`
- `GET|POST /api/v1/fees`, `PATCH|DELETE /api/v1/fees/:id`
- `GET|POST /api/v1/payments`, `PATCH|DELETE /api/v1/payments/:id`, `POST /api/v1/payments/webhooks/paystack`
- `GET|POST /api/v1/announcements`, `PATCH|DELETE /api/v1/announcements/:id`
- `GET|POST /api/v1/calendar`, `PATCH|DELETE /api/v1/calendar/:id`
- `GET|PATCH /api/v1/settings`, `GET /api/v1/settings/audit`
- `GET /api/v1/reports/overview`, `GET|POST /api/v1/reports/snapshots`, `DELETE /api/v1/reports/snapshots/:id`
- `POST /api/v1/import/csv` (CSV bulk import with `dryRun` preview for `students`, `teachers`, and `results`)
- `POST /api/v1/media/upload`, `GET|DELETE /api/v1/media/:id` (magic-byte verified image & document uploads for school logos, student/teacher photos, and assignment attachments)
- `POST /api/v1/notifications/dispatch` (dispatches fee reminders, attendance alerts, and weekly leadership digests via Google SMTP / SMS gateway)

## Google SMTP (Email OTP & 2FA)

Both **password sign-in (`POST /api/v1/auth/login`)** and **school registration (`POST /api/v1/auth/register-school`)** enforce a 6-digit Email OTP challenge via `POST /api/v1/auth/otp/verify` before issuing JWTs and `HttpOnly` auth cookies.

To deliver 6-digit OTP emails through Gmail / Google Workspace SMTP, set these variables in `backend/.env`:

```env
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER="your-account@gmail.com"
SMTP_PASS="your-16-char-google-app-password"
SMTP_FROM="EduPulse Ghana <your-account@gmail.com>"
```

When `SMTP_USER` / `SMTP_PASS` are omitted in local development (`NODE_ENV=development`), OTP codes are logged to the server console and returned in `devOtpCode` so you can test locally before adding a Google App Password.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Next.js API server on port `4000` |
| `npm run typecheck` | Strict TypeScript type checking |
| `npm run build` | Production Next.js build |
| `npm test` | Run Vitest unit test suite |
| `npm run prisma:validate` | Validate `prisma/schema.prisma` |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:migrate` | Run Prisma dev migrations |
| `npm run prisma:seed` | Seed Adom Academy & demo accounts |
