---
name: audit-deploiement-vps
description: >-
  Audit d'exploitation et de mise en production VPS Hostinger pour MakarimPMS :
  Docker Compose, Nginx, HTTPS/Certbot, secrets .env, migrations Prisma, backups
  MySQL + rclone crypt, rollback, smoke-test et hygiène Git avant merge main.
  Produit un rapport Markdown avec score /100 et problèmes par gravité.
---

# Skill — Audit Déploiement VPS & Production Readiness (`audit-deploiement-vps`)

## Axes de contrôle obligatoires (100 points)
1. **Packaging, Builds & Migrations Prisma (25 pts)** : builds backend/frontend propres (0 erreur), Dockerfiles multi-stage, cohérence `prisma/migrations` vs `schema.prisma`, zéro migration destructrice non encadrée, gestion de `seed.ts` (jamais lancé automatiquement en prod).
2. **Infrastructure VPS, Nginx & Sécurité Réseau (25 pts)** : `docker-compose.yml`, `infra/nginx/pms-hotel-makarim.conf` (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, proxy API/Frontend, mode maintenance), HTTPS/Certbot (contrôle renouvellement), rotation des logs Docker.
3. **Sauvegardes, PRA & Rollback (25 pts)** : `infra/scripts/backup-mysql.sh`, `offsite-backup.sh` (rclone crypt), `restore-mysql.sh`, procédure rollback testée (`OPERATIONS_RUNBOOK.md`), procédure pré-ouverture / purge J2 sécurisée.
4. **Hygiène Git, CI/CD & Smoke Tests (25 pts)** : état de la branche vs `origin/main`, absence de fichiers sensibles/temporaires commités, `.github/workflows/deploy.yml`, `infra/scripts/smoke-test.sh`, cohérence `GO_LIVE_CHECKLIST.md`.

## Format de rapport obligatoire (Markdown)
- **En-tête** : Date, Branche/Commit, Infrastructure cible (VPS Hostinger), **Score final : XX / 100**.
- **Tableau de conformité par axe**.
- **Problèmes classés par gravité** (`BLOQUANT`, `MAJEUR`, `MINEUR`, `INFO`) + checklist exacte de commandes de déploiement.
