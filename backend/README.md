# ROT Ghana / EduPulse — Backend API (NestJS + Prisma + PostgreSQL)

Multi-tenant REST API for the ROT Ghana / EduPulse School Management Platform, featuring strict 5-role RBAC (`HEADMASTER`, `TEACHER`, `STUDENT`, `PARENT`, `BURSAR`), integer pesewa fee ledgers, server-side grading & bulk re-grading, Paystack webhook verification, and Swagger OpenAPI documentation.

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

# 4. Run development server
npm run start:dev
```

- **API Base URL:** `http://localhost:4000/api/v1`
- **Swagger Docs:** `http://localhost:4000/api/docs`
- **Health Check:** `GET http://localhost:4000/api/v1/health`

## Seeded Demo Accounts (`adom.edupulse.gh`)

All seeded accounts share the development password **`EduPulse@2026`**:

| Role | Email | Scope |
| --- | --- | --- |
| `HEADMASTER` | `headmaster@adom.edupulse.gh` | Full school CRUD, all Reports tabs, School Settings & Audit Trail |
| `TEACHER` | `teacher@adom.edupulse.gh` | Students (read), Attendance & Results CRUD, Calendar, Announcements |
| `BURSAR` | `bursar@adom.edupulse.gh` | Students, Fees, Payments, Announcements, Finance & Payments Reports only |
| `STUDENT` | `student@adom.edupulse.gh` | Read-only own profile (`EP-2024-001`), results, attendance, calendar & announcements |
| `PARENT` | `parent@adom.edupulse.gh` | Read-only linked children (`GuardianStudent`), results, attendance, fees & payments |

## Scripts

| Script | Description |
| --- | --- |
| `npm run start:dev` | Start NestJS in watch mode |
| `npm run typecheck` | Strict TypeScript type checking |
| `npm run build` | Compile production bundle to `dist/` |
| `npm test` | Run Jest unit test suite |
| `npm run prisma:validate` | Validate `prisma/schema.prisma` |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:migrate` | Run Prisma dev migrations |
| `npm run prisma:seed` | Seed Adom Academy & demo accounts |
