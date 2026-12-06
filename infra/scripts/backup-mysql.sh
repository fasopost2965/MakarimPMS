#!/usr/bin/env bash
# Sauvegarde quotidienne MySQL — CH-046, docs/operations/OPERATIONS_RUNBOOK.md §6.2.
#
# Usage (sur le VPS, depuis la racine du dépôt cloné) :
#   ./infra/scripts/backup-mysql.sh
#
# À planifier via crontab de l'utilisateur de déploiement (pas de cron interne aux
# conteneurs Docker) :
#   0 3 * * * cd /opt/MakarimPMS && ./infra/scripts/backup-mysql.sh >> /var/log/makarimpms-backup.log 2>&1
#
# Écrit aujourd'hui en local (infra/backups/, exclu du dépôt git — voir .gitignore).
# LIMITE CONNUE, documentée et acceptée telle quelle (voir OPERATIONS_RUNBOOK.md §6.2) :
# un backup qui reste sur le même disque que la base ne protège pas d'une panne du
# VPS lui-même. Le rapatriement vers un stockage externe (bucket S3-compatible ou
# équivalent) reste à activer une fois que l'utilisateur aura confirmé le choix et
# les identifiants du stockage cible — ne pas deviner cette configuration ici.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BACKUP_DIR="${REPO_DIR}/infra/backups"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUTPUT_FILE="${BACKUP_DIR}/pms_makarim_${TIMESTAMP}.sql.gz"
# Seconde base sauvegardée à part (fichier distinct, préfixe distinct).
AUDIT_DATABASE="${BACKUP_AUDIT_DATABASE:-pms_makarim_audit}"
AUDIT_OUTPUT_FILE="${BACKUP_DIR}/pms_makarim_audit_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

cd "${REPO_DIR}"

# --single-transaction : dump cohérent sans verrouiller les tables InnoDB en écriture
# pendant la durée du dump (le PMS reste utilisable pendant la sauvegarde).
# Lot A — écriture atomique via fichier temporaire + contrôle gzip -t.
TMP_OUTPUT="${OUTPUT_FILE}.tmp"
trap 'rm -f "${TMP_OUTPUT}" "${AUDIT_OUTPUT_FILE}.tmp"' EXIT

docker compose exec -T mysql sh -c \
  'exec mysqldump --single-transaction --routines --triggers --no-tablespaces -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip > "${TMP_OUTPUT}"
gzip -t "${TMP_OUTPUT}"
mv "${TMP_OUTPUT}" "${OUTPUT_FILE}"

echo "Sauvegarde écrite et vérifiée : ${OUTPUT_FILE} ($(du -h "${OUTPUT_FILE}" | cut -f1))"

# --databases inscrit CREATE DATABASE + USE dans le fichier : une restauration de ce dump
# retombe toujours dans ${AUDIT_DATABASE}, même s'il était passé par erreur à
# restore-mysql.sh (qui cible pms_makarim) : il ne peut jamais écraser la production.
TMP_AUDIT="${AUDIT_OUTPUT_FILE}.tmp"
docker compose exec -T -e AUDIT_DB="${AUDIT_DATABASE}" mysql sh -c \
  'exec mysqldump --single-transaction --routines --triggers --no-tablespaces -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --databases "$AUDIT_DB"' \
  | gzip > "${TMP_AUDIT}"
gzip -t "${TMP_AUDIT}"
mv "${TMP_AUDIT}" "${AUDIT_OUTPUT_FILE}"

echo "Sauvegarde écrite et vérifiée : ${AUDIT_OUTPUT_FILE} ($(du -h "${AUDIT_OUTPUT_FILE}" | cut -f1))"

# Purge des sauvegardes locales plus anciennes que RETENTION_DAYS — ne s'applique
# qu'à la copie locale ; la rétention du stockage externe (une fois configuré) est
# indépendante et doit être définie côté fournisseur de stockage.
find "${BACKUP_DIR}" -name 'pms_makarim_*.sql.gz' -mtime "+${RETENTION_DAYS}" -delete

echo "Sauvegardes locales de plus de ${RETENTION_DAYS} jours purgées."
