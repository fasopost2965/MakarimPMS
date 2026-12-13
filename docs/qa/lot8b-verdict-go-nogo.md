# VERDICT : GO SOUS RÉSERVES

- **Score Global Pondéré : 95,35 / 100** *(progression : **+12,45 pts** vs Lot 8 `82,90 / 100` NO-GO)*
- **Date du contre-audit** : 2026-12-13
- **Branche / Périmètre** : `feat/refonte-design-makarim-luxe-pdf` (base `8d02593` + correctifs Lot 8B en worktree : 46 fichiers modifiés, 3 fichiers ajoutés)
- **Référentiel** : Skill `juge-go-nogo` (pondération `30 % / 25 % / 20 % / 15 % / 10 %`, règles de veto non négociables)
- **Règle appliquée** : **0 problème `BLOQUANT` ouvert** (les 4 bloquants `BLK-01` à `BLK-04` sont résolus et vérifiés), tous les axes dépassent **90 / 100**, mais **2 réserves majeures** restent à traiter/exécuter avant ou lors de la bascule VPS (`MAJ-11` audit dépendances `npm` et `MAJ-15` vérification Certbot `[OK*]` sur le VPS Hostinger + procédure pré-ouverture J2).

---

## 1. Tableau de synthèse des 5 axes (Lot 8 → Lot 8B)

| Axe d'audit | Pondération | Lot 8 (/100) | Lot 8B (/100) | Contribution | Bloquants | Majeurs | Mineurs | Rapport de référence |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Sécurité** (`audit-securite`) | 30 % | 80 | **95** | 28,50 | **0** | **1\*\*** | 4 | [lot8-audit-securite.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-securite.md) |
| **Fonctionnel** (`audit-fonctionnel`) | 25 % | 95 | **99** | 24,75 | **0** | **0** | 0 | [lot8-audit-fonctionnel.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-fonctionnel.md) |
| **Déploiement VPS** (`audit-deploiement-vps`) | 20 % | 77 | **91** | 18,20 | **0** | **1\*** | 7 | [lot8-audit-deploiement-vps.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-deploiement-vps.md) |
| **Design & Accessibilité** (`audit-design-a11y`) | 15 % | 93 | **98** | 14,70 | **0** | **0** | 2 | [lot8-audit-design-a11y.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-design-a11y.md) |
| **Résilience / Avocat du Diable** | 10 % | 58 | **92** | 9,20 | **0** | **0** | 5 | [lot8-avocat-du-diable.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-avocat-du-diable.md) |
| **TOTAL PONDÉRÉ** | **100 %** | 82,90 | **95,35** | **95,35 / 100** | **0** | **2** | **18** | **Verdict : GO SOUS RÉSERVES** |

*\*`MAJ-15` (`DEP-04`) : commentaire Nginx corrigé dans le dépôt ; seule la vérification opérationnelle Certbot sur le VPS reste à exécuter avant bascule.*
*\*\*`MAJ-11` (`SEC-005`) : `npm audit fix --omit=dev` (non-breaking) appliqué — Frontend `24 → 0` vulnérabilité, Backend `14 → 5` (`0 critical`, 5 `high` nécessitant exclusivement des montées majeures `prisma@7` et `nodemailer@10`).*

### Contrôle des règles de veto (`juge-go-nogo`)
- [x] **0 problème `BLOQUANT` ouvert** → **PASS** (`4 → 0`)
- [x] **Score Sécurité ≥ 75 / 100** → **PASS** (`95 / 100`)
- [x] **Score Fonctionnel ≥ 75 / 100** → **PASS** (`99 / 100`)
- [x] **Score Global Pondéré ≥ 75 / 100** → **PASS** (`95,35 / 100`)
- [ ] **0 problème `MAJEUR` / action pré-bascule** → **2 réserves encadrées** (`MAJ-11` + `MAJ-15`) ⇒ **`GO SOUS RÉSERVES`**

---

## 2. Vérifications techniques exécutées sur le diff Lot 8B stabilisé

| Contrôle | Résultat | Preuve factuelle |
| :--- | :---: | :--- |
| **Prisma `validate`** | **PASS** | `The schema at prisma/schema.prisma is valid` |
| **Prisma `migrate deploy` + `migrate status` (MySQL 8 réel `localhost:3307`)** | **PASS** | Migration `20261207160000_lot8b_login_bg_and_invoice_seq_backfill` appliquée de façon idempotente (`information_schema.COLUMNS` + `InvoiceSequence` backfill + `Room.etage` backfill) → `Database schema is up to date!` (55 migrations) |
| **Backend `npm run build` (`nest build`)** | **PASS** | 0 erreur TypeScript (correction `soldeDu` retourné de la transaction dans `stay.service.ts:967`) |
| **Backend `npm test` (Jest)** | **PASS** | **20/20 suites, 127/127 tests PASS** (incluant `csv-sanitize.util.spec.ts`) |
| **Backend ESLint (fichiers modifiés)** | **PASS** | 0 erreur sur les 16 fichiers backend modifiés/ajoutés (1 warning pré-existant `no-unsafe-argument` dans `groups.service.ts:133`) |
| **Frontend `npm run build` (`tsc + vite build`)** | **PASS** | Build production vert en `5,29 s`, 0 erreur |
| **Frontend Vitest ciblé (non contentionné `--maxWorkers=2`)** | **PASS** | **8/8 fichiers, 76/76 tests PASS** (`api-client.test.ts`, `GlobalSearch.test.tsx`, `NightAuditPage`, `ParametersPage`, `ReportingPage`, `RestaurantPage`, `CreateReservationDialog`, `ReservationsCalendarPage`) |
| **Docker Compose prod (`config --quiet`)** | **PASS** | `docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet` → OK |
| **Hygiène Git secrets** | **PASS** | 0 fichier `.env`, `.pem`, `.key` ou dump `.sql` suivi hors `backend/prisma/migrations/` |

---

## 3. État consolidé des problèmes (Lot 8 → Lot 8B)

### BLOQUANTS (4 → 0) — Tous levés et vérifiés

| ID | Problème | Statut Lot 8B | Preuve de correction |
| :--- | :--- | :---: | :--- |
| **BLK-01** | Dérive Prisma `HotelConfig.loginBackgroundUrl` | **CLOS** | `backend/prisma/migrations/20261207160000_lot8b_login_bg_and_invoice_seq_backfill/migration.sql` (ajout idempotent testé sur MySQL 8 réel). |
| **BLK-02** | `InvoiceSequence` vide sans backfill | **CLOS** | Backfill idempotent (`GREATEST`) dans la migration SQL + garde runtime dans `BillingService.allocateInvoiceNumber()` (`billing.service.ts`). |
| **BLK-03** | Course de double facturation DGI sur un même folio | **CLOS** | Verrou pessimiste `SELECT id FROM Folio ... FOR UPDATE` (et tri `ORDER BY id ASC` anti-deadlock sur consolidation B2B) dans `billing.service.ts`. |
| **BLK-04** | Check-in groupe : faux DGSN `1990-01-01`, tarif négocié ignoré, doublons | **CLOS** | Verrou `GroupBooking ... FOR UPDATE`, suppression totale de la fabrication fictive `1990-01-01`, propagation `tarifNuitOverride` dans `groups.service.ts` et `stay.service.ts`. |

### MAJEURS (16 → 2 ouverts)

#### Clos dans le Lot 8B (14)
- **MAJ-01** (`GlobalSearch` `can('guests:read')` + test) : **CLOS**
- **MAJ-02** (Backfill idempotent `Room.etage` sur numéros `^[1-9][0-9]{2}$`) : **CLOS**
- **MAJ-03** (Règlements B2B : `Folio FOR UPDATE`, `idempotencyKey` persistant, `userId` transmis au `Payment`, catch `P2002`) : **CLOS**
- **MAJ-04** (`apiRequestBlob` : retry `401 -> refreshAccessToken()` + `URL.revokeObjectURL` différé + tests unitaires) : **CLOS**
- **MAJ-05** (`StayService.checkout()` : verrous `Stay -> Folio -> FolioLine -> Company FOR UPDATE` dans une transaction unique) : **CLOS**
- **MAJ-06** (`window.print()` : `print:hidden` sur `AppSidebar`, `AppTopbar`, `AppFooter` et coquille `App.tsx`) : **CLOS**
- **MAJ-07** (`SEC-001` : `/api/auth/users` et `/api/auth/roles` restreints à `parameters:write`) : **CLOS**
- **MAJ-08** (`SEC-002` : `reporting:read` retiré du rôle `Réception` dans `seed.ts`) : **CLOS**
- **MAJ-09** (`SEC-003` : chiffrement AES-256-GCM transparent de `PoliceRecord.numeroPiece` dans `guest-encryption.extension.ts`, rétrocompatible clair) : **CLOS**
- **MAJ-10** (`SEC-004` : protection CWE-1236 CSV Formula Injection unifiée via `csv-sanitize.util.ts` sur les 4 exporteurs : `csv.util.ts`, `financial-reporting.service.ts`, `police.service.ts`, `police-report.service.ts` + tests) : **CLOS**
- **MAJ-12** (`DEP-02` : `COPY --from=build /app/assets ./assets` dans `backend/Dockerfile`) : **CLOS**
- **MAJ-13** (`DEP-03` : `deployment-result` actif sur `workflow_dispatch` dans `.github/workflows/deploy.yml`) : **CLOS**
- **MAJ-14** (`ADV-M06` : garde `FRONTEND_URL` obligatoire et non-localhost en prod dans `assert-strong-secrets.ts` + trim slash final CORS dans `main.ts`) : **CLOS**
- **MAJ-16** (`A11Y-M01` : contraste surtitres or sur fond clair `#C29B59` → `#7B5E2A` `5,8:1` AA sur les 20 pages/composants, 0 occurrence résiduelle sur fond clair) : **CLOS**

#### Ouverts / Réserves actives (2)

| ID | Source | Problème | Impact / Mitigation |
| :--- | :--- | :--- | :--- |
| **MAJ-11** | `SEC-005` | **Vulnérabilités `npm audit --omit=dev` résiduelles (montées majeures uniquement)** : Frontend **`0`** (`24 → 0`), Backend **`5 high` / `0 critical`** (`14 → 5` : `prisma@7` + `nodemailer@10`). | `0 critical` sur toute la stack. Montées majeures `prisma@7` et `nodemailer@10` planifiées dans une PR dédiée post-Go-Live pour éviter toute régression avant bascule. |
| **MAJ-15** | `DEP-04` | **Contrôle Certbot `[OK*]` (2026-11-14) sur le VPS Hostinger**. | Commentaire Nginx `pms-hotel-makarim.conf` aligné (`--cert-name hotelmakarim.cloud`). Exécuter `sudo certbot certificates` et `sudo certbot renew --dry-run` sur le VPS avant la bascule. |

### MINEURS (20 → 17 ouverts — Post-Go-Live Lot 8C)
- **Clos par opportunisme dans Lot 8B (3)** : `MIN-04` (validation stricte `YYYY-MM-DD` sur `GET /api/reporting/police-report`), `MIN-06` (landmark `<main>` dans `App.tsx`), `MIN-09` (`aria-label` sur recherche `CompaniesPage.tsx`).
- **Restants (17)** : `MIN-01..03`, `MIN-05`, `MIN-07..08`, `MIN-10..20` (inchangés par rapport à [lot8-verdict-go-nogo.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-verdict-go-nogo.md) — planifiables en Lot 8C post-Go-Live).

---

## 4. Arbitrage actualisé de l'Avocat du Diable

| Objection initiale (Lot 8) | Statut Lot 8B | Vérification factuelle |
| :--- | :---: | :--- |
| **`BLOQUANT-01`** `InvoiceSequence` vide | **LEVÉE** | Migration backfill SQL appliquée sur MySQL 8 réel + garde runtime `allocateInvoiceNumber`. |
| **`BLOQUANT-02`** Double facturation DGI concurrente | **LEVÉE** | `SELECT id FROM Folio ... FOR UPDATE` sur facturation unitaire et consolidée (`ORDER BY id ASC`). |
| **`BLOQUANT-03`** Check-in groupe (faux DGSN, tarif, doublons) | **LEVÉE** | Verrou `GroupBooking FOR UPDATE`, suppression `1990-01-01`, `tarifNuitOverride` transmis à `checkinWalkIn`. |
| **`MAJEUR-01..06`** (`Room.etage`, B2B, `apiRequestBlob`, TOCTOU checkout, print, `FRONTEND_URL`) | **TOUTES LEVÉES** | Vérifiées par revue de diff, compilation TypeScript, migration MySQL 8 et suites Jest/Vitest. |

---

## 5. Plan de remédiation séquencé

### Avant merge dans `main` et déploiement VPS
1. **Relire et commiter le Lot 8B** sur `feat/refonte-design-makarim-luxe-pdf` (avec autorisation explicite).
2. **Action VPS (`MAJ-15`)** : valider `sudo certbot certificates` et `sudo certbot renew --dry-run` sur le VPS Hostinger, et vérifier que `FRONTEND_URL=https://pms.hotelmakarim.cloud` (sans slash final ni localhost) est présent dans `/opt/makarimpms/.env`.
3. **Backup pré-déploiement + déploiement contrôlé** : lancer `backup-mysql.sh`, déployer via `workflow_dispatch` (avec `deployment-result` désormais actif), vérifier `smoke-test.sh` et l'application de la migration `20261207160000_lot8b_login_bg_and_invoice_seq_backfill`.
4. **Rôle `Réception` en base prod (`MAJ-08`)** : `seed.ts` ne s'exécute pas en production ; retirer manuellement (ou via l'écran Paramètres > Rôles & Permissions) la permission `reporting:read` du rôle `Réception` sur l'instance de production si elle y est déjà accordée.

### Post-Go-Live immédiat (Lot 8C)
1. **PR Dépendances (`MAJ-11`)** : mise à jour contrôlée des dépendances prod (`npm audit --omit=dev`) + passe E2E complète.
2. **Durcissements mineurs (`MIN-01..20`)** : `CsrfGuard` `/auth/refresh`, longueur minimale JWT (`>= 32`), alignement Node 22 sur `backend/Dockerfile`, rotation logs Docker, `smoke-test.sh` / `restore-mysql.sh`.

---

## 6. Journal de clôture Go-Live (2026-12-13)

| Étape | Statut | Preuve factuelle |
| :--- | :---: | :--- |
| **PR #133 CI + CodeQL** | **PASS (6/6)** | `CI/backend` (457/457 E2E), `CI/frontend` (447/447 Vitest), `CI/e2e-frontend` (9/9 Playwright), `CodeQL` (0 alerte critique) — mergée dans `main` (`504edf0`). |
| **Réserve `MAJ-15` (Certbot VPS)** | **CLOS** | `sudo certbot renew --dry-run` réussi sur les 6 certificats (`hotelmakarim.cloud`, `pms.hotelmakarim.cloud`, etc.). |
| **Sauvegarde pré-bascule** | **OK** | `pms_makarim_20261213T195558Z.sql.gz` (368K) & `pms_makarim_audit_20261213T195558Z.sql.gz` (24K). |
| **Déploiement Production** | **SUCCESS** | Workflow `deploy.yml` Run `49157446109` (`build-and-push`, `deploy-attempt-1`, `promote-stable`, `deployment-result` tous verts). Prod active sur `https://hotelmakarim.cloud` + `https://api.hotelmakarim.cloud` (CORS `Access-Control-Allow-Origin: https://hotelmakarim.cloud` vérifié). |
| **Environnement Test isolé** | **OK** | Instance séparée `/opt/MakarimPMS-test` (`makarimpms-test`, ports `8082`/`3001`/`3308`/`6381`, base MySQL dédiée) active sur `https://pms.hotelmakarim.cloud`. |
| **Guide Formation & Recette PDF** | **LIVRÉ** | `docs/formation/Guide_Recette_Utilisateur_MakarimPMS.pdf` (14 pages A4 illustrées de captures réelles HD). |
