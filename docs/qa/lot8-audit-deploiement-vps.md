# Audit Déploiement VPS & Production Readiness — Lot 8

- **Date de l'audit** : 2026-12-07
- **Branche / Commit** : `feat/refonte-design-makarim-luxe-pdf` (`b09aad2d35bb9a464986cc097ea0cc3722858e7f`, 21 commits en avance sur `origin/main`, 288 fichiers modifiés, `+47 243 / -9 803` lignes)
- **Infrastructure cible** : VPS Hostinger unique (Ubuntu), Docker Compose (`docker-compose.yml` + `docker-compose.prod.yml`), Nginx hôte reverse proxy TLS (Certbot SAN `pms.hotelmakarim.cloud` / `api.hotelmakarim.cloud`), MySQL 8 + Redis 7 conteneurisés, sauvegardes locales + `rclone crypt` (Google Drive)
- **Verdict technique** : **NO-GO en l'état** (1 problème `BLOQUANT` — migration Prisma manquante pour `HotelConfig.loginBackgroundUrl` — à corriger avant merge dans `main` et déploiement VPS)
- **Score final : 77 / 100**

---

## Tableau de conformité par axe

| Axe de contrôle | Pondération | Score | Statut | Synthèse |
| :--- | :---: | :---: | :---: | :--- |
| **1. Packaging, Builds & Migrations Prisma** | 25 pts | **13 / 25** | ❌ BLOQUÉ | Builds backend/frontend verts (0 erreur), Dockerfiles multi-stage et garde `seed.ts` conformes, mais **dérive Prisma bloquante** (`HotelConfig.loginBackgroundUrl` sans migration) et `backend/assets/` non copié dans l'image backend. |
| **2. Infrastructure VPS, Nginx & Sécurité Réseau** | 25 pts | **21 / 25** | ⚠️ À CONFIRMER | Compose prod (`!override` sur `127.0.0.1`), Nginx HSTS/headers/15m/maintenance et `assertStrongSecrets` solides. Contrôle Certbot `[OK*]` du 2026-11-14 à clore et chemin cert commenté à aligner. |
| **3. Sauvegardes, PRA & Rollback** | 25 pts | **23 / 25** | ✅ CONFORME | `backup-mysql.sh` (atomique + `gzip -t`), `offsite-backup.sh` (`rclone crypt` + `check --download`), `restore-mysql.sh`, rollback testé et procédure pré-ouverture J2 bien encadrés. Écarts documentaires mineurs. |
| **4. Hygiène Git, CI/CD & Smoke Tests** | 25 pts | **20 / 25** | ⚠️ À CORRIGER | Zéro secret suivi dans Git, CI complète, machine à états `deploy.yml` rigoureuse, `smoke-test.sh` read-only. Bug majeur dans `deploy.yml` (`deployment-result` skippé sur `workflow_dispatch`). |
| **TOTAL** | **100 pts** | **77 / 100** | **❌ NO-GO** | **1 BLOQUANT, 3 MAJEURS, 7 MINEURS, 2 INFO** |

---

## Vérifications exécutées pendant l'audit

- `cd backend && npm run build` (`nest build`) : **OK** (code de sortie `0`, 0 erreur).
- `cd frontend && npm run build` (`tsc + vite build`) : **OK** (code de sortie `0`, 0 erreur, build en 4,28 s).
- `cd backend && npx prisma validate` : **OK** (schéma valide, avertissement de dépréciation `package.json#prisma` pour Prisma 7).
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet` : **OK** (syntaxe `!override` et `!reset null` valide).
- Revue exhaustive du diff `origin/main..HEAD` sur `backend/prisma/schema.prisma` vs les 4 migrations ajoutées (`lot_b1`, `lot_b2`, `lot_b3`, `lot_b4`).
- Scan des fichiers suivis (`git ls-files`) pour détecter tout `.env`, clé privée, dump SQL ou artefact temporaire : **0 fichier sensible commité**.

---

## Problèmes classés par gravité

### BLOQUANT (1)

#### `[DEP-01]` Dérive de schéma Prisma non migrée : `HotelConfig.loginBackgroundUrl`
- **Localisation** : `backend/prisma/schema.prisma` (ligne 957), `backend/src/modules/parameters/parameters.service.ts` (lignes 68, 77-80), `backend/prisma/migrations/`
- **Constat** : La colonne `loginBackgroundUrl String? @db.LongText` a été ajoutée au modèle `HotelConfig` dans `schema.prisma` et est sélectionnée/écrite par `ParametersService` (dont `GET /api/branding`, endpoint public utilisé par l'écran de connexion et par `infra/scripts/smoke-test.sh`). Cependant, **aucune migration SQL** dans `backend/prisma/migrations/` ne crée cette colonne (les 4 migrations `20261206183000_lot_b1_*` à `20261206223000_lot_b4_*` ne contiennent pas `loginBackgroundUrl`).
- **Impact en production** : Lors du déploiement VPS, `npx prisma migrate deploy` appliquera les 4 migrations sans erreur, mais dès le démarrage du nouveau conteneur backend, toute requête sur `HotelConfig` (`GET /api/branding`, `GET /api/parameters/hotel`, chargement de la page de login) échouera avec une erreur Prisma `P2022` (`Unknown column 'HotelConfig.loginBackgroundUrl' in 'field list'`). Le pipeline CI (`ci.yml`) échouera également dès `npx prisma db seed` / tests e2e.
- **Correctif obligatoire avant merge** : Créer une migration additive dédiée, par exemple `backend/prisma/migrations/20261207XXXXXX_add_hotel_config_login_background_url/migration.sql` :
  ```sql
  ALTER TABLE `HotelConfig`
      ADD COLUMN `loginBackgroundUrl` LONGTEXT NULL;
  ```

---

### MAJEUR (3)

#### `[DEP-02]` Asset `backend/assets/logo-makarim-mark.png` absent de l'image Docker de production
- **Localisation** : `backend/Dockerfile` (stage `production`, lignes 21-34), `backend/src/common/pdf/makarim-pdf-theme.ts` (lignes 46-58)
- **Constat** : Le logo de repli PDF `backend/assets/logo-makarim-mark.png` (82,9 Ko) a été ajouté dans cette branche et recherché au runtime dans `/app/assets/logo-makarim-mark.png`. Or le stage `production` de `backend/Dockerfile` copie `dist`, `prisma` et les répertoires Prisma de `node_modules`, mais **ne copie pas `/app/assets`**.
- **Impact** : En production Docker, tant que `HotelConfig.logoUrl` est vide/null, `resolveHotelLogoDataUri()` retourne silencieusement `null` et les PDF générés (factures, fiches police, rapports) perdent le logo de repli Makarim.
- **Correctif recommandé** : Ajouter `COPY --from=build /app/assets ./assets` dans le stage `production` de `backend/Dockerfile` (avant `RUN chown -R node:node /app`).

#### `[DEP-03]` Job final `deployment-result` systématiquement ignoré en mode `workflow_dispatch`
- **Localisation** : `.github/workflows/deploy.yml` (lignes 19-23, 31 et 563-581)
- **Constat** : Le workflow `deploy.yml` est actuellement limité au déclenchement manuel `workflow_dispatch`. Le job `build-and-push` (ligne 31) a bien été mis à jour avec `if: github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success'`, mais le job conclusif `deployment-result` (ligne 565) conserve `if: ${{ always() && github.event.workflow_run.conclusion == 'success' }}`.
- **Impact** : Tous les steps SSH critiques (`prepare-deploy-state-1/2`, `deploy-attempt-1/2`) ayant `continue-on-error: true`, la détection d'échec global du workflow repose sur `deployment-result`. En `workflow_dispatch`, ce job est toujours `skipped` : un déploiement en échec (ex. échec SSH ou healthcheck) peut donc apparaître **vert** dans GitHub Actions. (Par ailleurs, le commentaire ligne 21 est devenu contradictoire avec la ligne 31.)
- **Correctif recommandé** : Mettre à jour la ligne 565 :
  ```yaml
  if: ${{ always() && (github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success') }}
  ```

#### `[DEP-04]` Réserve Certbot `[OK*]` non close et incohérence du chemin de certificat dans la config Nginx
- **Localisation** : `docs/execution/GO_LIVE_CHECKLIST.md` (lignes 19 et 31), `infra/nginx/pms-hotel-makarim.conf` (lignes 14, 21-22, 42-43)
- **Constat** :
  1. Le point 5 de `GO_LIVE_CHECKLIST.md` reste en `[OK*]` avec une réserve de contrôle datée au **2026-11-14** (date dépassée au 2026-12-07 sans preuve de clôture consignée).
  2. `infra/nginx/pms-hotel-makarim.conf` pointe vers `/etc/letsencrypt/live/hotelmakarim.cloud/{fullchain,privkey}.pem`, tandis que la commande commentée ligne 14 (`sudo certbot --nginx -d pms.hotelmakarim.cloud -d api.hotelmakarim.cloud`) génère par défaut `/etc/letsencrypt/live/pms.hotelmakarim.cloud/` en l'absence de `--cert-name hotelmakarim.cloud`.
- **Correctif recommandé** : Vérifier sur le VPS via `sudo certbot certificates` et `systemctl status certbot.timer`, consigner les nouvelles dates d'expiration dans `GO_LIVE_CHECKLIST.md` pour lever l'astérisque `*`, et préciser `--cert-name hotelmakarim.cloud` dans le commentaire de `pms-hotel-makarim.conf`.

---

### MINEUR (7)

#### `[DEP-05]` Divergence de version Node.js entre `backend/Dockerfile` (`node:20-alpine`) et la CI / Frontend (`node:22-alpine`)
- **Localisation** : `backend/Dockerfile` (lignes 4, 10, 21) vs `.github/workflows/ci.yml` (lignes 68, 115, 180) et `frontend/Dockerfile` (ligne 7)
- **Constat** : Les tests CI backend tournent sous Node 22 mais l'image backend de production est construite sous Node 20. Aligner `backend/Dockerfile` sur `node:22-alpine` élimine le risque d'écart runtime.

#### `[DEP-06]` Rotation des logs Docker non déclarée dans `docker-compose.prod.yml`
- **Localisation** : `docker-compose.prod.yml`, `docs/operations/OPERATIONS_RUNBOOK.md` (§5.2), `docs/execution/GO_LIVE_CHECKLIST.md` (point 8)
- **Constat** : La rotation des logs repose uniquement sur `/etc/docker/daemon.json` sur le VPS (`10m` × `3` selon `GO_LIVE_CHECKLIST.md` vs `20m` × `10` documenté dans `OPERATIONS_RUNBOOK.md`). Déclarer un bloc `logging:` explicite dans `docker-compose.prod.yml` rendrait la protection contre la saturation disque indépendante de la configuration hôte.

#### `[DEP-07]` Dérive documentaire sur le chemin VPS (`/opt/makarimpms` vs `/opt/MakarimPMS`) et le statut du backup hors-site
- **Localisation** : `docs/operations/OPERATIONS_RUNBOOK.md` (§2.2 lignes 69 & 78, §6.2 ligne 162), `infra/scripts/backup-mysql.sh` (lignes 11-16)
- **Constat** :
  - `deploy.yml` et `backup-mysql.sh` ont été mis à jour vers `/opt/MakarimPMS`, mais `OPERATIONS_RUNBOOK.md` référence encore `/opt/makarimpms/.deploy-state/` et `/opt/makarimpms/.deploy.lock` (sensible à la casse sous Linux).
  - `OPERATIONS_RUNBOOK.md` §6.2 et l'en-tête de `backup-mysql.sh` indiquent encore que la copie hors-site « reste à confirmer/activer », alors que `infra/scripts/offsite-backup.sh` (`rclone crypt` vers Google Drive) est déjà déployé et validé dans `GO_LIVE_CHECKLIST.md` point 11.

#### `[DEP-08]` Durcissement mineur de `infra/scripts/smoke-test.sh`
- **Localisation** : `infra/scripts/smoke-test.sh` (lignes 30, 56-59, 69)
- **Constat** : L'utilisation de `eval "$cmd"` avec `${SMOKE_TEST_PASSWORD}` interpolé sans échappement casse (ou risque une interprétation shell) si le mot de passe contient `"`, `$`, `\`, ou `` ` ``. De plus, les fichiers temporaires `/tmp/smoke-test-cookies.txt` et `/tmp/smoke-test-out.txt` utilisent des chemins fixes sans `mktemp` ni `trap ... EXIT`.

#### `[DEP-09]` Vérification d'intégrité `gzip -t` absente de `infra/scripts/restore-mysql.sh`
- **Localisation** : `infra/scripts/restore-mysql.sh` (lignes 23-38)
- **Constat** : Contrairement à `backup-mysql.sh` qui vérifie `gzip -t`, `restore-mysql.sh` streame directement `gunzip -c` vers MySQL sans contrôle préalable d'intégrité de l'archive. Ajouter `gzip -t "${BACKUP_FILE}"` avant la demande de confirmation évite un écrasement partiel en cas d'archive tronquée.

#### `[DEP-10]` Durcissement Nginx complémentaire (`server_tokens off`, `Referrer-Policy`, `X-Forwarded-*` frontend)
- **Localisation** : `infra/nginx/pms-hotel-makarim.conf`
- **Constat** : Les en-têtes essentiels (`HSTS`, `X-Frame-Options`, `X-Content-Type-Options`) et `client_max_body_size 15m` sont présents. L'ajout de `server_tokens off;`, `Referrer-Policy "strict-origin-when-cross-origin" always;` et des en-têtes `X-Forwarded-For` / `X-Forwarded-Proto` sur le bloc `pms.hotelmakarim.cloud` renforcerait la posture de sécurité.

#### `[DEP-11]` Index `Payment(userId)` absent de `schema.prisma` et fichiers d'audit non suivis dans le working tree
- **Localisation** : `backend/prisma/schema.prisma` (modèle `Payment`, lignes 902-922) et `.agents/skills/`
- **Constat** :
  - La migration `20261206223000_lot_b4_payment_cashier/migration.sql` crée `Payment_userId_idx`, mais `@@index([userId])` n'est pas déclaré dans `schema.prisma` (sans impact runtime car MySQL maintient l'index FK, mais pourrait générer un diff parasite lors d'un futur `prisma migrate dev`).
  - `git status` montre 5 répertoires non suivis sous `.agents/skills/` (`audit-deploiement-vps`, `audit-design-a11y`, `audit-fonctionnel`, `audit-securite`, `juge-go-nogo`) : statuer avant merge (commiter ou ignorer).

---

### INFO (2)

#### `[DEP-12]` Points 14 et 15 de `GO_LIVE_CHECKLIST.md` en attente de validation humaine
- **Localisation** : `docs/execution/GO_LIVE_CHECKLIST.md` (lignes 28-29)
- **Constat** : Les points 14 (Approbation Métier) et 15 (Accord Direction) restent non cochés `[ ]`, conformément au protocole avant bascule définitive et purge pré-ouverture J2.

#### `[DEP-13]` Avertissement de dépréciation Prisma 7 (`package.json#prisma`)
- **Localisation** : `backend/package.json` (lignes 87-89)
- **Constat** : `npx prisma validate` signale que `package.json#prisma` sera retiré en Prisma 7 (migration future vers `prisma.config.ts`). Sans impact en Prisma `6.19.3`.

---

## Points forts vérifiés

- **Migrations B1 à B4 propres et non destructives** : Toutes les migrations ajoutées (`lot_b1` à `lot_b4`) sont additives, préservent les contraintes `CHECK` CH-025, et respectent la contrainte MySQL 8 sur `PoliceRecord` (`CREATE INDEX` avant `DROP INDEX` unique sur clé étrangère).
- **Protection `seed.ts` en production** : Garde explicite `if (process.env.NODE_ENV === 'production') throw new Error(...)` en tête de `backend/prisma/seed.ts`, et aucune invocation dans `Dockerfile`, `docker-compose*.yml` ni `deploy.yml`.
- **Healthcheck réel** : `GET /api/health` exécute `SELECT 1` sur MySQL (pas un simple liveness statique) et renvoie `503` si la base est indisponible ; `enableShutdownHooks()` et `trust proxy` (1) sont actifs dans `backend/src/main.ts`.
- **Isolation réseau Docker Compose** : `docker-compose.prod.yml` utilise correctement `!override` pour restreindre `mysql`, `redis`, `backend` et `frontend` à `127.0.0.1` et `!reset null` pour interdire tout build sur le VPS.
- **Chaîne de sauvegarde complète** : Dump InnoDB cohérent (`--single-transaction`), écriture atomique + `gzip -t`, séparation de la base d'audit, transfert chiffré `rclone crypt` vérifié par `rclone check --one-way --download`.

---

## Séquence exacte de déploiement VPS (après correction de `DEP-01` à `DEP-03`)

### Phase 0 — Prérequis avant merge dans `main`
1. Créer et commiter la migration additive manquante pour `HotelConfig.loginBackgroundUrl` (`DEP-01`).
2. Ajouter `COPY --from=build /app/assets ./assets` dans `backend/Dockerfile` (`DEP-02`).
3. Corriger la condition du job `deployment-result` dans `.github/workflows/deploy.yml` (`DEP-03`).
4. Vérifier que la CI complète (`.github/workflows/ci.yml` : `backend`, `frontend`, `e2e-frontend`) est **100 % verte** sur la PR vers `main`, puis fusionner dans `main`.

### Phase 1 — Préparation & sauvegarde pré-déploiement sur le VPS
```bash
ssh <VPS_USER>@<VPS_HOST>
cd /opt/MakarimPMS

# 1. Vérifier l'espace disque, les conteneurs et l'état Certbot (clôture DEP-04)
df -h /
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
sudo certbot certificates
systemctl is-active certbot.timer

# 2. Sauvegarde MySQL pré-déploiement + copie hors-site chiffrée
./infra/scripts/backup-mysql.sh
./infra/scripts/offsite-backup.sh

# 3. Mettre à jour le dépôt local (pour récupérer pms-hotel-makarim.conf, scripts et compose)
git fetch origin main
git checkout main
git pull --ff-only origin main

# 4. Vérifier et appliquer la mise à jour Nginx hôte (client_max_body_size 15m)
diff -u /etc/nginx/sites-available/pms-hotel-makarim.conf infra/nginx/pms-hotel-makarim.conf || true
sudo cp infra/nginx/pms-hotel-makarim.conf /etc/nginx/sites-available/pms-hotel-makarim.conf
sudo nginx -t && sudo systemctl reload nginx
```

### Phase 2 — Déploiement applicatif & migrations Prisma
- **Option A (recommandée — via GitHub Actions `workflow_dispatch`)** :
  1. Lancer manuellement le workflow **Deploy** sur la branche `main` depuis l'onglet *Actions* de GitHub.
  2. Vérifier dans le résumé du run : `build-and-push` → `prepare-deploy-state-1` → `deploy-attempt-1` (`prisma migrate deploy` + `prisma migrate status` + `up -d --no-deps backend frontend` + healthcheck) → `promote-stable` → `deployment-result` = **vert**.

- **Option B (procédure manuelle SSH équivalente)** :
  ```bash
  cd /opt/MakarimPMS
  export IMAGE_TAG="sha-<COMMIT_SHA_COMPLET>"

  # Pull des images pré-construites sur GHCR
  docker compose -f docker-compose.yml -f docker-compose.prod.yml pull backend frontend

  # Migrations Prisma (une seule fois, avant bascule)
  docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm backend npx prisma migrate deploy
  docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm backend npx prisma migrate status

  # Bascule applicative sans recréer MySQL ni Redis
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps backend frontend

  # Contrôle santé local
  curl -fsS http://127.0.0.1:3000/api/health
  ```

### Phase 3 — Vérifications post-déploiement (Smoke Tests)
```bash
cd /opt/MakarimPMS

# Vérifier l'absence d'erreurs au démarrage backend
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=80 backend

# Exécuter le smoke-test automatisé (lecture seule, 7 contrôles)
SMOKE_TEST_EMAIL="<compte_smoke_test>" \
SMOKE_TEST_PASSWORD="<mot_de_passe_smoke_test>" \
./infra/scripts/smoke-test.sh hotelmakarim.cloud

# Vérifier explicitement les en-têtes HTTPS et la nouvelle colonne branding
curl -sI https://pms.hotelmakarim.cloud | grep -iE 'strict-transport-security|x-frame-options|x-content-type-options'
curl -fsS https://api.hotelmakarim.cloud/api/branding | head -c 300
```

### Phase 4 — Plan de rollback en cas d'anomalie post-bascule
- **Note importante** : Ce déploiement applique 5 migrations additives (B1, B2, B3, B4 + `loginBackgroundUrl`). Les 5 migrations étant non destructives (nouvelles colonnes nullables/avec défaut, nouvelles tables, ajout de valeurs d'enum), un rollback applicatif vers `stable` reste compatible si aucun problème de données n'est survenu :
  ```bash
  cd /opt/MakarimPMS
  IMAGE_TAG=stable docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --no-deps backend frontend
  curl -fsS http://127.0.0.1:3000/api/health
  ```
- **En cas de corruption ou d'anomalie BDD** : activer le mode maintenance Nginx (`return 503`), restaurer le dump pré-déploiement via `./infra/scripts/restore-mysql.sh infra/backups/pms_makarim_<TIMESTAMP>.sql.gz`, redémarrer `IMAGE_TAG=stable`, puis retirer le mode maintenance après smoke-test vert.
