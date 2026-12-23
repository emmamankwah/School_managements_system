#!/usr/bin/env bash
set -euo pipefail

# Compressed PostgreSQL backup script for EduPulse Ghana
# Usage: ./scripts/backup-postgres.sh [backup_dir] [retention_days]

BACKUP_DIR="${1:-./backups}"
RETENTION_DAYS="${2:-14}"
CONTAINER_NAME="${PG_CONTAINER:-edupulse-postgres}"
PG_USER="${POSTGRES_USER:-edupulse}"
PG_DB="${POSTGRES_DB:-edupulse_db}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/edupulse_${PG_DB}_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[backup] Dumping ${PG_DB} from container ${CONTAINER_NAME} -> ${OUT_FILE}"
docker exec "${CONTAINER_NAME}" pg_dump -U "${PG_USER}" -d "${PG_DB}" --clean --if-exists \
  | gzip -9 > "${OUT_FILE}"

echo "[backup] Backup complete ($(du -h "${OUT_FILE}" | cut -f1))."

# Prune backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "edupulse_${PG_DB}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[backup] Retention pruning complete (kept last ${RETENTION_DAYS} days)."
