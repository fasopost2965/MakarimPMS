# VERDICT : NO-GO

- **Score Global Pondéré : 82,9 / 100**
- **Application** : MakarimPMS — Lot 8 (Pré-production)
- **Branche / Commit audité** : `feat/refonte-design-makarim-luxe-pdf` (`b09aad2`)
- **Date du jugement** : 2026-12-07
- **Règle de veto déclenchée** : **Veto automatique `NO-GO`** — **4 problèmes `BLOQUANTS`** ouverts (seuil toléré : `0`). Bien que le score global pondéré (`82,9 / 100`), la Sécurité (`80 / 100`) et le Fonctionnel (`95 / 100`) dépassent tous le seuil minimal de `75 / 100`, la mise en production en l'état provoquerait un crash immédiat au démarrage (`P2022` sur `HotelConfig.loginBackgroundUrl`), un blocage de la facturation en production (`InvoiceSequence` vide), un risque de double facturation DGI immuable, et des déclarations DGSN falsifiées sur les check-ins de groupe.

---

## 1. Tableau de synthèse des 5 audits

| Axe d'audit | Pondération | Score (/100) | Contribution | Bloquants | Majeurs | Mineurs | Info | Rapport complet |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Sécurité** (`audit-securite`) | 30 % | **80** | 24,00 | 0 | 5 | 5 | 2 | [lot8-audit-securite.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-securite.md) |
| **Fonctionnel** (`audit-fonctionnel`) | 25 % | **95** | 23,75 | 0 | 1 | 1 | 2 | [lot8-audit-fonctionnel.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-fonctionnel.md) |
| **Déploiement VPS** (`audit-deploiement-vps`) | 20 % | **77** | 15,40 | **1** | 3 | 7 | 2 | [lot8-audit-deploiement-vps.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-deploiement-vps.md) |
| **Design & Accessibilité** (`audit-design-a11y`) | 15 % | **93** | 13,95 | 0 | 1 | 3 | 2 | [lot8-audit-design-a11y.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-audit-design-a11y.md) |
| **Résilience / Avocat du Diable** | 10 % | **58** | 5,80 | **3** | 6 | 5 | 2 | [lot8-avocat-du-diable.md](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/docs/qa/lot8-avocat-du-diable.md) |
| **TOTAL PONDÉRÉ** | **100 %** | — | **82,90 / 100** | **4** | **16** | **20\*** | **10** | **Verdict : NO-GO** |

*\*21 mineurs bruts consolidés en **20 mineurs dédupliqués** après fusion de `SEC-006` et `ADV-MINEUR-03` (deux faces du même comportement de `CsrfGuard` sur `/api/auth/refresh`).*

### Contrôle des règles de veto
- [ ] **0 problème `BLOQUANT` ouvert** → **ÉCHEC (4 bloquants ouverts → VETO `NO-GO`)**
- [x] **Score Sécurité ≥ 75 / 100** → **PASS (`80 / 100`)**
- [x] **Score Fonctionnel ≥ 75 / 100** → **PASS (`95 / 100`)**
- [x] **Score Global Pondéré ≥ 75 / 100** → **PASS (`82,9 / 100`)**

---

## 2. Liste consolidée et dédupliquée des problèmes

### BLOQUANT (4) — Veto absolu avant merge & déploiement

| ID | Source | Problème | Localisation | Impact en production |
| :--- | :--- | :--- | :--- | :--- |
| **BLK-01** | `DEP-01` | **Dérive Prisma non migrée : `HotelConfig.loginBackgroundUrl`** | `backend/prisma/schema.prisma:957`, `backend/prisma/migrations/` | Crash Prisma `P2022` dès le démarrage sur `GET /api/branding`, page de login et `smoke-test.sh`. |
| **BLK-02** | `ADV-B01` | **`InvoiceSequence` créée vide sans backfill depuis `Invoice`** | `backend/prisma/migrations/20261206183000_lot_b1_*/migration.sql`, `billing.service.ts:226-245` | Blocage total et définitif de la facturation (`P2002` en boucle sur `FAC-YYYYMM-000001`) si au moins une facture existe sur le mois en cours en prod. |
| **BLK-03** | `ADV-B02` | **Course critique de double facturation DGI sur un même folio** | `backend/src/modules/billing/billing.service.ts:247-272, 426-466` | Double-clic ou 2 réceptionnistes → création de 2 factures officielles DGI `EMISE` immuables sur le même séjour (et doublons `TAXE_SEJOUR`). |
| **BLK-04** | `ADV-B03` | **Check-in de groupe : falsification DGSN (`1990-01-01`), tarif négocié ignoré & doublons concurrents** | `backend/src/modules/groups/groups.service.ts:552-680` | Fausse déclaration légale DGSN (`dateNaissance: '1990-01-01'`, `nationalite: 'Marocaine'`), perte du tarif négocié `alloc.tarifNuit`, et séjours fantômes sur double-clic. |

---

### MAJEUR (16) — À corriger avant `GO` (ou à mitiger explicitement pour `GO SOUS RÉSERVES`)

#### A. Intégrité métier, finance & exploitation (6)
| ID | Source | Problème | Localisation |
| :--- | :--- | :--- | :--- |
| **MAJ-01** | `FONC-01` | **Recherche Globale (`Ctrl+K`) muette sur les entreprises B2B** : vérifie `can('companies:read')` (permission inexistante) au lieu de `can('guests:read')`. | `frontend/src/components/layout/GlobalSearch.tsx:170` |
| **MAJ-02** | `ADV-M01` | **Dérive prod `Room.etage = null` sur les 24 chambres existantes** (et anciens numéros `401..502`) → Housekeeping & Paramètres regroupés sous « Sans étage ». | `backend/prisma/migrations/`, `HousekeepingRoomsView.tsx`, `RoomsSection.tsx` |
| **MAJ-03** | `ADV-M02` | **Règlements B2B fragiles** : `idempotencyKey` régénéré au submit (risque double encaissement sur retry), `userId` absent sur `Payment` (Z-Caisse faux), pas de catch `P2002`. | `CompanyLedgerView.tsx:274-280`, `companies.service.ts:448-517`, `companies.controller.ts:91` |
| **MAJ-04** | `ADV-M03` | **`apiRequestBlob` cassé après 15 min + révocation Blob synchrone** : pas de retry `401 -> refreshAccessToken()` sur les PDF/CSV et `URL.revokeObjectURL` immédiat. | `frontend/src/lib/api-client.ts:248-283` |
| **MAJ-05** | `ADV-M04` | **Fenêtre TOCTOU dans `StayService.checkout()`** : `soldeDu`, `restaurantNonAcquittee` et `plafondCredit` calculés hors transaction et sans verrou `Folio`/`Company`. | `backend/src/modules/stay/stay.service.ts:695-796` |
| **MAJ-06** | `ADV-M05` | **Impression navigateur (`window.print()`) polluée par le shell** : Sidebar, Topbar, Footer et Fenêtres flottantes imprimés sur Reporting, RH et Restaurant. | `frontend/src/index.css`, `App.tsx`, `AppSidebar`, `AppTopbar`, `AppFooter` |

#### B. Sécurité & conformité données (5)
| ID | Source | Problème | Localisation |
| :--- | :--- | :--- | :--- |
| **MAJ-07** | `SEC-001` | **Sur-privilège RBAC (`parameters:read`)** : `Réception` et `Comptable` peuvent lister tous les utilisateurs (`GET /api/auth/users`) et lire la matrice RBAC complète. | `backend/src/modules/auth/auth.controller.ts:162-176`, `seed.ts` |
| **MAJ-08** | `SEC-002` | **Sur-privilège RBAC (`reporting:read`)** : `Réception` accède à la vue Direction (`agent-activity`, `agents`) et aux synthèses financières (`financial-summary`). | `backend/src/modules/reporting/reporting.controller.ts`, `seed.ts:694` |
| **MAJ-09** | `SEC-003` | **`PoliceRecord.numeroPiece` stocké en clair en base MySQL** (écart avec `Guest.pieceIdentite` chiffré en AES-256-GCM). | `backend/src/prisma/guest-encryption.extension.ts`, `schema.prisma:613` |
| **MAJ-10** | `SEC-004` | **Absence de protection CSV Formula Injection (CWE-1236)** dans les 3 utilitaires d'export CSV (cellules débutant par `=`, `+`, `-`, `@`). | `csv.util.ts`, `police-report.service.ts`, `police.service.ts` |
| **MAJ-11** | `SEC-005` | **Vulnérabilités `CRITICAL` et `HIGH` en dépendances prod** (`npm audit --omit=dev` : `proxy-addr`, `axios`, `multer`, `nodemailer`, `body-parser`, `undici`, etc.). | `backend/package-lock.json`, `frontend/package-lock.json` |

#### C. Infrastructure, CI/CD & Déploiement VPS (4)
| ID | Source | Problème | Localisation |
| :--- | :--- | :--- | :--- |
| **MAJ-12** | `DEP-02` | **Asset `backend/assets/logo-makarim-mark.png` absent de l'image Docker prod** : perte silencieuse du logo de repli PDF tant que `HotelConfig.logoUrl` est vide. | `backend/Dockerfile:21-34` |
| **MAJ-13** | `DEP-03` | **Job `deployment-result` skippé en `workflow_dispatch`** : un déploiement en échec SSH/healthcheck peut apparaître vert dans GitHub Actions. | `.github/workflows/deploy.yml:565` |
| **MAJ-14** | `ADV-M06` | **`FRONTEND_URL` et `PUBLIC_API_URL` non vérifiés en prod** : risque de fallback silencieux `localhost` ou casse CORS sur slash final. | `backend/src/common/config/assert-strong-secrets.ts`, `main.ts:96` |
| **MAJ-15** | `DEP-04` | **Réserve Certbot `[OK*]` (2026-11-14) non close** + incohérence commentaire `--cert-name` dans `pms-hotel-makarim.conf` *(action VPS + doc)*. | `docs/execution/GO_LIVE_CHECKLIST.md`, `infra/nginx/pms-hotel-makarim.conf` |

#### D. Design & Accessibilité WCAG 2.1 AA (1)
| ID | Source | Problème | Localisation |
| :--- | :--- | :--- | :--- |
| **MAJ-16** | `A11Y-M01` | **Contraste insuffisant WCAG 1.4.3 AA (`2.44:1` < `4.5:1`)** sur les surtitres or `#C29B59` sur fond sable `#FAF8F4` (76 occurrences). | `frontend/src/features/**`, `frontend/src/index.css` |

---

### MINEUR (20 consolidés) — Planifiables Post-Go-Live (Lot 8C)

| ID | Source(s) | Résumé |
| :--- | :--- | :--- |
| **MIN-01** | `SEC-006` + `ADV-M03` | **Cohérence `CsrfGuard` sur `/api/auth/refresh`** : d'un côté `CsrfGuard` s'efface si `accessCookie` est expiré (`SEC-006`), de l'autre il renvoie `403` sur `/auth/refresh` après F5 en cas de clock-skew (`ADV-M03`). Traiter `/auth/refresh` via contrôle `Origin` strict + aligner `maxAge` CSRF sur refresh. |
| **MIN-02** | `SEC-007` | `assertStrongSecrets()` ne contrôle pas la longueur minimale (`>= 32`) des secrets JWT en production. |
| **MIN-03** | `SEC-008` | Énumération mineure des rôles (`GET /api/auth/roles-actifs` public) et message de verrouillage compte après 5 échecs. |
| **MIN-04** | `SEC-009` | Paramètre `date` de `GET /api/reporting/police-report` non validé par DTO avant interpolation dans `Content-Disposition`. |
| **MIN-05** | `SEC-010` | Plafond JSON body parser global relevé à `10mb` (à borner globalement à `1mb` et réserver `10mb` aux photos maintenance). |
| **MIN-06** | `FONC-02` | Absence de balise landmark `<main>` dans `frontend/src/App.tsx`. |
| **MIN-07** | `A11Y-M01` | Contraste `#7A8294`/`#7B8394` sur `#FAF8F4` (`3.59–3.63:1`) dans `AppFooter.tsx` et `LoginPage.tsx`. |
| **MIN-08** | `A11Y-M02` | Contraste `#8C7242`/`#9A7738` (`3.91–4.30:1`) dans `AppTopbar.tsx` et deux badges Check-in. |
| **MIN-09** | `A11Y-M03` | Champ de recherche sans `aria-label` dans `CompaniesPage.tsx:350`. |
| **MIN-10** | `DEP-05` | Divergence Node.js entre `backend/Dockerfile` (`node:20-alpine`) et CI/Frontend (`node:22-alpine`). |
| **MIN-11** | `DEP-06` | Rotation des logs Docker non déclarée dans `docker-compose.prod.yml`. |
| **MIN-12** | `DEP-07` | Dérive documentaire `/opt/makarimpms` vs `/opt/MakarimPMS` et statut backup hors-site dans `OPERATIONS_RUNBOOK.md` & `backup-mysql.sh`. |
| **MIN-13** | `DEP-08` | Durcissement `infra/scripts/smoke-test.sh` (supprimer `eval "$cmd"`, utiliser `mktemp` + `trap EXIT`). |
| **MIN-14** | `DEP-09` | Ajouter vérification d'intégrité `gzip -t` avant restauration dans `infra/scripts/restore-mysql.sh`. |
| **MIN-15** | `DEP-10` | Durcissement Nginx complémentaire (`server_tokens off`, `Referrer-Policy`, `X-Forwarded-*` frontend). |
| **MIN-16** | `DEP-11` | Ajouter `@@index([userId])` sur `Payment` dans `schema.prisma` et statuer sur les dossiers `.agents/skills/` non suivis. |
| **MIN-17** | `ADV-M01` | Synchroniser `GroupAllocation` dans `StayService.changeRoom()` + verrouillage par PK `FolioLine.id` dans `payments.service.ts` et `companies.service.ts`. |
| **MIN-18** | `ADV-M02` | Brouillon `sessionStorage` / `beforeunload` sur saisie Police DGSN + `try/catch` autour de `fetch` dans `refreshAccessToken()`. |
| **MIN-19** | `ADV-M04` | Compléter les `deleteMany()` de `backend/prisma/seed.ts` pour le reseed local après tests Lots B2/B3/Night Audit. |
| **MIN-20** | `ADV-M05` | Ajouter `-f docker-compose.yml -f docker-compose.prod.yml` dans `infra/scripts/backup-mysql.sh`. |

---

## 3. Arbitrage explicite de l'Avocat du Diable

| Objection Avocat du Diable | Décision du Juge | Justification factuelle |
| :--- | :--- | :--- |
| **`BLOQUANT-01`** — `InvoiceSequence` non initialisée | **CONFIRMÉE BLOQUANTE (avant déploiement)** | Preuve irréfutable dans la migration B1 et `allocateInvoiceNumber`. Toute base prod ayant déjà émis ≥ 1 facture sur le mois courant subirait un blocage total de la facturation (`P2002` en boucle). |
| **`BLOQUANT-02`** — Double facturation DGI concurrente | **CONFIRMÉE BLOQUANTE (avant déploiement)** | En comptabilité marocaine (CGI/DGI), deux factures `EMISE` immuables sur un même folio constituent une anomalie fiscale majeure. Verrouiller `Folio ... FOR UPDATE` prend ~10 lignes et élimine le risque. |
| **`BLOQUANT-03`** — Check-in groupe (DGSN `1990-01-01`, tarif négocié ignoré, doublons) | **CONFIRMÉE BLOQUANTE (avant déploiement)** | Générer de fausses données légales dans le registre Police DGSN est réglementairement inacceptable, et ignorer `alloc.tarifNuit` fausse directement la facturation contractuelle des groupes. |
| **`MAJEUR-01`** — 24 chambres prod avec `etage = null` | **RETENUE — PRÉREQUIS LOT 8B / EXPLOITATION** | N'empêche pas le backend de démarrer, mais dégrade immédiatement Housekeeping et Paramètres le jour J. À corriger par migration/script d'exploitation validé + fallback UI sur préfixe. |
| **`MAJEUR-02`** — Double règlement B2B + `userId` manquant + `P2002` | **RETENUE — LOT 8B AVANT DÉPLOIEMENT** | Risque financier direct (double encaissement) et Z-Caisse incomplet. Correctif court et calqué sur `PaymentsService` / `RecordPaymentDialog` déjà en place. |
| **`MAJEUR-03`** — `apiRequestBlob` 401 après 15 min + `revokeObjectURL` | **RETENUE — LOT 8B AVANT DÉPLOIEMENT** | Panne UX récurrente toutes les 15 minutes sur les exports critiques (Facture PDF, DGSN, DGI). Correctif trivial dans `api-client.ts`. |
| **`MAJEUR-04`** — TOCTOU dans `StayService.checkout()` | **RETENUE — LOT 8B AVANT DÉPLOIEMENT** | Faille d'intégrité financière réelle (départ avec note restaurant impayée ou dépassement crédit B2B). Correctif localisé dans `stay.service.ts`. |
| **`MAJEUR-05`** — Impression `window.print()` polluée par le shell | **RÉSERVE GÉRABLE (intégrée Lot 8B par opportunisme)** | Les documents officiels (Factures, Police) passent par PDFKit serveur, donc pas de blocage légal. Cependant le fix (`print:hidden`) prend 10 minutes : à inclure dans Lot 8B. |
| **`MAJEUR-06`** — `FRONTEND_URL` / `PUBLIC_API_URL` non vérifiés | **RÉSERVE GÉRABLE (garde rapide Lot 8B)** | Non bloquant si le `.env` VPS est déjà conforme, mais une garde de 6 lignes dans `assert-strong-secrets.ts` + trim du slash final sécurise définitivement le déploiement. |
| **`MINEUR-01` à `MINEUR-05`** | **ÉCARTÉES DU BLOQUANT (Lot 8C Post-Go-Live)** | Scénarios rares ou limités à la dev/staging (`seed.ts`), sans impact critique au jour J. Planifiés en Lot 8C. |

---

## 4. Plan de remédiation séquencé — Lot 8B (Passage au `GO` en une seule passe)

### Étape 1 — Levée des 4 Veto `BLOQUANTS` (Obligatoire avant merge)
1. **Migrations Prisma (`BLK-01` + `BLK-02` + `MAJ-02`)** :
   - Créer une migration additive `20261207XXXXXX_lot8b_fixes/migration.sql` contenant :
     - `ALTER TABLE HotelConfig ADD COLUMN loginBackgroundUrl LONGTEXT NULL;` (`BLK-01`).
     - Backfill idempotent de `InvoiceSequence` à partir du `MAX` existant dans `Invoice` par `scope` (`BLK-02`) + garde dans `allocateInvoiceNumber()`.
     - Mise à jour conditionnelle / script validé pour `Room.etage` sur les 24 chambres prod (`MAJ-02`).
2. **Verrouillage facturation DGI (`BLK-03`)** :
   - Dans `billing.service.ts` (`generateInvoice` et `generateConsolidatedInvoice`), poser `SELECT id FROM Folio WHERE id IN (...) ORDER BY id ASC FOR UPDATE` en tête de transaction avant le contrôle `factureActive`.
3. **Correction Check-in Groupe (`BLK-04`)** :
   - Dans `groups.service.ts` : supprimer l'écriture codée en dur (`1990-01-01` / `Marocaine`) dans `PoliceRecord`, transmettre `alloc.tarifNuit` à `checkinWalkIn()`, et verrouiller `GroupBooking` (`FOR UPDATE`) / `GroupAllocation` (`WHERE stayId IS NULL`).

### Étape 2 — Correctifs `MAJEURS` rapides en une passe (Viser `GO` / `≥ 85` partout)
4. **Intégrité financière & Fonctionnel (`MAJ-01`, `MAJ-03`, `MAJ-04`, `MAJ-05`)** :
   - `GlobalSearch.tsx:170` : remplacer `can('companies:read')` par `can('guests:read')` + mettre à jour `GlobalSearch.test.tsx`.
   - `CompanyLedgerView.tsx` + `companies.service.ts` + `companies.controller.ts` : figer `idempotencyKey` dans `useState`, passer `user.sub` comme `userId`, ajouter `catch (P2002)`.
   - `frontend/src/lib/api-client.ts` : ajouter le retry `401 -> refreshAccessToken()` dans `apiRequestBlob` et différer `URL.revokeObjectURL` (`setTimeout(..., 1500)`).
   - `backend/src/modules/stay/stay.service.ts` : déplacer le calcul `soldeDu` / `restaurantNonAcquittee` / `plafondCredit` sous verrou à l'intérieur de la transaction `checkout()`.
5. **Sécurité (`MAJ-07` à `MAJ-11`)** :
   - RBAC (`MAJ-07`, `MAJ-08`) : créer `users:read` (Administrateur uniquement) pour `/auth/users` & `/auth/rbac-matrix`, et dissocier `reporting:financial` / `reporting:agents` de `reporting:read` pour retirer la vue Direction/CA au rôle `Réception`.
   - Chiffrement (`MAJ-09`) : étendre `guest-encryption.extension.ts` à `PoliceRecord.numeroPiece` (préfixe `enc:v1:`).
   - CSV (`MAJ-10`) : centraliser l'échappement anti-formule (`/^[ \t\r]*[=+\-@]/` → préfixe `'`) dans un utilitaire partagé.
   - Dépendances (`MAJ-11`) : exécuter `npm audit fix` ciblé (`proxy-addr`, `axios`, `multer`, `nodemailer`, `body-parser`, `undici`) sur `backend/` et `frontend/`, puis vérifier la non-régression.
6. **Build, CI/CD & Garde prod (`MAJ-12`, `MAJ-13`, `MAJ-14`)** :
   - `backend/Dockerfile` : ajouter `COPY --from=build /app/assets ./assets` avant `chown`.
   - `.github/workflows/deploy.yml:565` : corriger la condition de `deployment-result` pour inclure `github.event_name == 'workflow_dispatch'`.
   - `assert-strong-secrets.ts` + `main.ts` : vérifier `FRONTEND_URL` / `PUBLIC_API_URL` (`https://`, sans `localhost`), supprimer tout slash final, et exiger secrets JWT `>= 32` chars (`MIN-02`).
7. **Design, A11y & Impression (`MAJ-16`, `MAJ-06`)** :
   - Introduire un token or texte accessible (`#7B5E2A`, ratio `5.6:1`) pour les textes sur fond clair `#FAF8F4` (`text-[#C29B59]` → `text-[#7B5E2A]` sur les 76 surtitres).
   - Ajouter `print:hidden` sur Sidebar, Topbar, Footer et `FloatingWindowsHost` + ajuster `@media print`.

### Étape 3 — Vérification Lot 8B & Actions manuelles VPS pré-bascule
- Relancer `npm run build` (backend + frontend), la suite Jest complète (`110+` tests), les tests frontend et la CI GitHub Actions (100 % verte) avant merge dans `main`.
- Sur le VPS avant bascule :
  1. Clore **`MAJ-15` (`DEP-04`)** : exécuter `sudo certbot certificates` et `systemctl is-active certbot.timer`, consigner les dates dans `GO_LIVE_CHECKLIST.md`.
  2. Vérifier `.env` VPS (`FRONTEND_URL=https://pms.hotelmakarim.cloud`, `PUBLIC_API_URL=https://api.hotelmakarim.cloud/api`) et sauvegarder MySQL + hors-site (`backup-mysql.sh` + `offsite-backup.sh`).
  3. Recueillir les validations humaines des points 14 (Approbation Métier) et 15 (Accord Direction) avant purge J2.

### Étape 4 — Post-Go-Live (Lot 8C — Non bloquant)
- Planifier dans un sprint de consolidation post-ouverture les **20 mineurs** (`MIN-01` à `MIN-20`) : refonte `CsrfGuard` sur `/auth/refresh`, `<main>` landmark, contrastes secondaires `#7A8294`/`#8C7242`, `aria-label` `CompaniesPage`, alignement `node:22-alpine`, rotation logs Compose, durcissement `smoke-test.sh`/`restore-mysql.sh`/Nginx, synchronisation `GroupAllocation` sur `changeRoom`, brouillon Police `sessionStorage`, et nettoyage `seed.ts`.
