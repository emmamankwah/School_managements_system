#!/usr/bin/env bash
set -euo pipefail

# Restore PostgreSQL backup (.sql.gz) into running EduPulse Postgres container
# Usage: ./scripts/restore-postgres.sh ./backups/edupulse_edupulse_db_20261223T000000Z.sql.gz

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>" >&2
  exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

CONTAINER_NAME="${PG_CONTAINER:-edupulse-postgres}"
PG_USER="${POSTGRES_USER:-edupulse}"
PG_DB="${POSTGRES_DB:-edupulse_db}"

echo "[restore] Restoring ${BACKUP_FILE} into ${PG_DB} (${CONTAINER_NAME})..."
gunzip -c "${BACKUP_FILE}" | docker exec -i "${CONTAINER_NAME}" psql -U "${PG_USER}" -d "${PG_DB}" --single-transaction
echo "[restore] Database restore complete."
