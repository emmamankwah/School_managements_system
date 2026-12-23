# EduPulse Ghana — Deployment & CI/CD Guide

This guide explains how to deploy the full-stack EduPulse platform (PostgreSQL 16 + Next.js Backend API + React/Nginx Frontend) using Docker Compose and the included GitHub Actions CI/CD pipelines.

---

## 1. Quick Production Launch (Docker Compose)

```bash
# 1. Create production environment file from template
cp .env.production.example .env.production

# 2. Generate strong JWT secrets (64 hex chars each)
openssl rand -hex 32   # -> JWT_ACCESS_SECRET
openssl rand -hex 32   # -> JWT_REFRESH_SECRET

# 3. Fill in SMTP_USER / SMTP_PASS (Google App Password) and POSTGRES_PASSWORD in .env.production

# 4. Build and start PostgreSQL, Backend API, and Nginx Frontend
docker compose --env-file .env.production up -d --build
```

- **Frontend + Proxied API:** `http://localhost:8080` (Nginx serves the SPA and proxies `/api/*` to `backend:4000`, so `HttpOnly` auth cookies work same-origin).
- **Direct API Health Check:** `http://localhost:4000/api/v1/health`
- **Automatic Migrations:** `RUN_MIGRATIONS=true` runs `prisma migrate deploy` automatically before the backend starts.
- **Initial Seed (optional):** Set `RUN_SEED=true` once on first boot if you want the default Platform Super-Admin (`superadmin@edupulse.gh` / `platform.edupulse.gh`) and Adom Academy demo data seeded.

---

## 2. GitHub Actions CI/CD Workflows

| Workflow | File | Triggers | What It Does |
| --- | --- | --- | --- |
| **CI** | `.github/workflows/ci.yml` | Push & PR to `main` | Runs PostgreSQL 16 service container, validates & deploys Prisma migrations, seeds DB, runs `typecheck`, `vitest`, and production builds for both `backend/` and `makeshift/`, and verifies both Dockerfiles build cleanly. |
| **CD (Docker Release)** | `.github/workflows/cd.yml` | Push to `main`, `v*.*.*` tags, or manual trigger | Builds and publishes `ghcr.io/<owner>/edupulse-backend` and `ghcr.io/<owner>/edupulse-frontend` container images to GitHub Container Registry (GHCR) with SHA, `latest`, and semver tags. |
| **Dependabot** | `.github/dependabot.yml` | Weekly | Opens automated PRs for npm dependencies (`backend/`, `makeshift/`) and GitHub Actions updates. |

---

## 3. PostgreSQL Backups & Restore

### Linux / macOS (Cron-friendly)
```bash
# Create compressed backup and prune backups older than 14 days
./scripts/backup-postgres.sh ./backups 14

# Restore from a backup
./scripts/restore-postgres.sh ./backups/edupulse_edupulse_db_20261223T020000Z.sql.gz
```

Example nightly cron job (`crontab -e`, runs daily at 02:00 UTC):
```cron
0 2 * * * cd /srv/edupulse && ./scripts/backup-postgres.sh /srv/edupulse/backups 14 >> /var/log/edupulse-backup.log 2>&1
```

### Windows PowerShell
```powershell
.\scripts\backup-postgres.ps1 -BackupDir .\backups -RetentionDays 14
```

---

## 4. Production Security Checklist

- Set `VITE_REQUIRE_AUTH=true` (default in `docker-compose.yml`) so `/portal/*` and `/admin` strictly require live authentication.
- Use strong unique values for `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`.
- Terminate TLS/HTTPS in front of Nginx (e.g., Caddy, Cloudflare, or Let's Encrypt) so `Secure` cookies are enforced over HTTPS.
- Configure a Google **App Password** for `SMTP_USER` / `SMTP_PASS` so 2FA login OTPs and school registration verification emails deliver reliably via `smtp.gmail.com:465`.
