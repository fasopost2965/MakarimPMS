# Audit de Sécurité — MakarimPMS (Lot 8)

- **Date** : 2026-12-07
- **Cible** : Environnement local uniquement — Backend `http://localhost:3100`, Frontend `http://localhost:5173`, code source `/home/prodesk/Bureau/HM_PS/MakarimPMS`
- **Version / Commit** : `b09aad2` (`feat(ui+docs): système unifié Notifications & Popups d'erreur ...`)
- **Méthodologie** : Skill `audit-securite` (sondes contrôlées `curl` sur `localhost` + audit statique du code source + `npm audit --omit=dev`)
- **Score final : 80 / 100**

---

## 1. Synthèse des scores par axe

| Axe de contrôle | Score | Max | Appréciation |
|---|---:|---:|---|
| 1. Authentification & Sessions | **22** | 25 | Solide (cookies `HttpOnly`/`SameSite=Lax`, double-submit CSRF, rotation refresh tokens, lockout, `forgot-password` sans fuite) |
| 2. Contrôle d'accès RBAC & Isolation | **19** | 25 | Guards fail-closed et isolation `me` excellents, mais sur-privilège `Réception` sur `parameters:read` et `reporting:read` |
| 3. Protection des données & Injections | **19** | 25 | `Guest.pieceIdentite` chiffré AES-256-GCM, 0 SQLi/Path Traversal, mais `PoliceRecord.numeroPiece` en clair et CSV formula injection |
| 4. Durcissement HTTP & Surface d'exposition | **20** | 25 | Helmet, CORS, Throttler (`429`), `AllExceptionsFilter` en place, mais vulnérabilités `npm audit` (critiques/élevées) à corriger |
| **TOTAL** | **80** | **100** | **0 BLOQUANT · 5 MAJEUR · 5 MINEUR · 2 INFO** |

---

## 2. Preuves des sondes contrôlées (`localhost:3100`)

### 2.1 Accès non authentifié (`401 Unauthorized`)

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/api/reporting/financial-summary
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/api/reporting/agent-activity/me
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/api/police/1/csv
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/api/auth/users
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/api/audit-logs
```

| Endpoint testé | Statut HTTP observé | Corps observé | Verdict |
|---|---:|---|---|
| `GET /api/reporting/financial-summary` | `401` | `{"message":"Unauthorized","statusCode":401}` | CONFORME |
| `GET /api/reporting/agent-activity/me` | `401` | `{"message":"Unauthorized","statusCode":401}` | CONFORME |
| `GET /api/police/1/csv` | `401` | `{"message":"Unauthorized","statusCode":401}` | CONFORME |
| `GET /api/auth/users` | `401` | `{"message":"Unauthorized","statusCode":401}` | CONFORME |
| `GET /api/audit-logs` | `401` | `{"message":"Unauthorized","statusCode":401}` | CONFORME |
| `GET /api/users` / `GET /api/audit` | `404` | Routes inexistantes (routes réelles : `/api/auth/users`, `/api/audit-logs`) | INFO |

### 2.2 Authentification, cookies et protection CSRF

Connexion avec `admin@makarim.test` (`POST /api/auth/login`) :
- **Réponse JSON** : `{"ok":true,"csrfToken":"<64 hex chars>"}` (aucun JWT exposé dans le corps JSON).
- **En-têtes `Set-Cookie` observés** :
  - `makarim_access_token=<JWT>; Max-Age=900; Path=/api; HttpOnly; SameSite=Lax` (`Secure` activé automatiquement si `NODE_ENV=production`)
  - `makarim_refresh_token=<JWT+jti>; Max-Age=604800; Path=/api/auth; HttpOnly; SameSite=Lax`
  - `makarim_csrf_token=<64 hex>; Max-Age=900; Path=/api; SameSite=Lax` (non-`HttpOnly` par conception pour double-submit)

Tests de mutation (`POST /api/rooms` avec cookies Admin) :

| Scénario CSRF | Statut HTTP | Réponse observée | Verdict |
|---|---:|---|---|
| Sans en-tête `X-CSRF-Token` | `403` | `{"message":"Forbidden resource","error":"Forbidden","statusCode":403}` | CONFORME |
| Avec en-tête `X-CSRF-Token: invalid-token` | `403` | `{"message":"Forbidden resource","error":"Forbidden","statusCode":403}` | CONFORME |
| Avec en-tête `X-CSRF-Token` valide + corps `{}` | `400` | Erreurs `ValidationPipe` (`numero`, `roomTypeId`, `motif`) | CONFORME (CsrfGuard passé) |
| `POST /api/auth/refresh` avec cookies mais sans `X-CSRF-Token` | `403` | `{"message":"Forbidden resource","error":"Forbidden","statusCode":403}` | CONFORME |

### 2.3 Escalade de privilèges, RBAC et isolation `/agent-activity/me`

Tests exécutés avec **`restaurant@makarim.test`** (rôle `RESTAURATEUR`, unique permission `restaurant:write`) et **`reception@makarim.test`** (rôle `Réception`) :

| Endpoint | Rôle `RESTAURATEUR` | Rôle `Réception` | Attendu | Verdict |
|---|---|---|---|---|
| `GET /api/auth/users` | `403` (`parameters:read`) | **`200 OK`** (liste tous les comptes) | `403` | **MAJEUR (`SEC-001`)** |
| `GET /api/auth/rbac-matrix` | `403` (`parameters:read`) | **`200 OK`** (matrice RBAC complète) | `403` | **MAJEUR (`SEC-001`)** |
| `GET /api/audit-logs` | `403` (`audit:read`) | `403` (`audit:read`) | `403` | CONFORME |
| `GET /api/reporting/agent-activity?userId=8` | `403` (`reporting:read`) | **`200 OK`** (activité de l'Admin `id=8`) | `403` | **MAJEUR (`SEC-002`)** |
| `GET /api/reporting/financial-summary?...` | `403` (`reporting:read`) | **`200 OK`** (CA, TVA, taxes) | `403` | **MAJEUR (`SEC-002`)** |
| `GET /api/police/1/csv` | `403` (`checkin:read`) | Autorisé par métier (`checkin:read`) | `403` (Rest.) | CONFORME |
| `POST /api/rooms` (avec CSRF valide) | `403` (`rooms:write`) | `403` (`rooms:write`) | `403` | CONFORME |
| `GET /api/reporting/agent-activity/me?userId=1` | `400` (`property userId should not exist`) | `400` (`property userId should not exist`) | Rejet / borné `user.sub` | CONFORME |
| `GET /api/reporting/agent-activity/me` | `200` (strictement `id: 14`, Restaurant) | `200` (strictement `id: 9`, Réception) | Borné `user.sub` | CONFORME |

### 2.4 `forgot-password`, Rate Limiting, Validation, Helmet & CORS

- **`POST /api/auth/forgot-password`** :
  - Email existant (`admin@makarim.test`) : `HTTP 201` -> `{"message":"Si ce compte existe, un lien a été envoyé par email."}` (aucun `resetToken` dans la réponse).
  - Email inexistant (`inexistant@makarim.test`) : `HTTP 201` -> `{"message":"Si ce compte existe, un lien a été envoyé par email."}` (réponse strictement identique).
- **Rate Limiting (`@Throttle` 5/min/IP sur `/api/auth/forgot-password`)** :
  - Appels #1 à #5 : `HTTP 201`
  - Appel #6 : `HTTP 429` -> `"ThrottlerException: Too Many Requests"` (CONFORME).
- **Validation des entrées (`ValidationPipe` + `ParseIntPipe`)** :
  - `GET /api/police/not-a-number/csv` -> `HTTP 400` (`Validation failed (numeric string is expected)`).
  - `GET /api/reporting/financial-summary?dateDebut=invalid-date&dateFin=2026-12-31` -> `HTTP 400` (`dateDebut must be a valid ISO 8601 date string`).
- **En-têtes Helmet (`GET /api/health`)** :
  - `Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer`, `X-DNS-Prefetch-Control: off`.
- **CORS (`Origin: https://evil.example.com`)** :
  - Route interne (`/api/health`) : `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Credentials: true` (l'origine malveillante n'est **pas** reflétée).
  - Route publique (`/api/booking/room-types`) : `Access-Control-Allow-Origin: https://evil.example.com` **sans** `Access-Control-Allow-Credentials` (carve-out documenté pour le Booking Engine sans cookies ni Bearer).

---

## 3. Problèmes identifiés classés par gravité

### BLOQUANT (0)
*Aucun problème bloquant empêchant un Go-Live contrôlé n'a été identifié.*

---

### MAJEUR (5)

#### `SEC-001` — Sur-privilège RBAC : `Réception` (et `Comptable`) peuvent lister les utilisateurs et lire la matrice RBAC
- **Gravité** : `MAJEUR`
- **Fichier / Endpoint** :
  - `backend/src/modules/auth/auth.controller.ts` (`GET /api/auth/users`, `GET /api/auth/rbac-matrix`, lignes 162–176)
  - `backend/prisma/seed.ts` (lignes 695 et 757)
- **Preuve** : Connecté en tant que `reception@makarim.test`, `GET /api/auth/users` retourne `HTTP 200` avec la liste complète des comptes utilisateurs (noms, emails, rôles, statuts) et `GET /api/auth/rbac-matrix` retourne `HTTP 200` avec l'intégralité des permissions du PMS. Les deux routes réutilisent `parameters:read`, qui est aussi accordé à `Réception` et `Comptable` pour lire la configuration hôtel/TVA.
- **Remédiation concrète** : Créer une permission dédiée `users:read` / `users:write` (ou exiger `parameters:write` / `audit:read`) sur `GET /api/auth/users` et `GET /api/auth/rbac-matrix`, réservée exclusivement au rôle `Administrateur`.

#### `SEC-002` — Sur-privilège RBAC : `Réception` accède à la vue Direction (`agent-activity`) et aux synthèses financières
- **Gravité** : `MAJEUR`
- **Fichier / Endpoint** :
  - `backend/src/modules/reporting/reporting.controller.ts` (`GET /api/reporting/agent-activity`, `GET /api/reporting/agents`, `GET /api/reporting/financial-summary`)
  - `backend/prisma/seed.ts` (ligne 694 : `'reporting:read'` accordé à `Réception`)
- **Preuve** : Connecté en tant que `reception@makarim.test`, `GET /api/reporting/agent-activity?userId=8` retourne `HTTP 200` (liste des agents actifs et KPIs de performance de l'Administrateur `id=8`) et `GET /api/reporting/financial-summary?dateDebut=2026-01-01&dateFin=2026-12-31` retourne `HTTP 200` avec le CA et les taxes consolidées de l'hôtel.
- **Remédiation concrète** : Dissocier les rapports opérationnels de comptoir (Main Courante, Feuille Restaurant, Contrôle de Caisse personnel) des rapports de Direction/Finance (`financial-summary`, `taxes`, `agent-activity`, `agents`, `yield-forecast`) en introduisant une permission distincte (ex. `reporting:financial` ou `reporting:agents`) ou en retirant `reporting:read` du rôle `Réception` au profit d'une permission opérationnelle dédiée.

#### `SEC-003` — `PoliceRecord.numeroPiece` stocké en clair en base de données (écart de chiffrement PII)
- **Gravité** : `MAJEUR`
- **Fichier / Endpoint** :
  - `backend/src/prisma/guest-encryption.extension.ts` (lignes 68–100)
  - `backend/prisma/schema.prisma` (`model PoliceRecord`, ligne 613)
- **Preuve** : `guestEncryptionExtension` chiffre de manière transparente `Guest.pieceIdentite` en AES-256-GCM (`enc:v1:...`), mais n'intercepte ni les écritures ni les lectures de `PoliceRecord.numeroPiece`. Or `PoliceRecord` stocke les mêmes numéros de CIN/Passeport (occupant principal + co-occupants) en texte clair en base MySQL.
- **Remédiation concrète** : Étendre `guest-encryption.extension.ts` (ou créer une extension sœur `piiEncryptionExtension`) pour chiffrer/déchiffrer `PoliceRecord.numeroPiece` avec `encryptField` / `decryptField` (rétrocompatible grâce au préfixe `enc:v1:`), puis exécuter un script de chiffrement des lignes historiques existantes.

#### `SEC-004` — Absence de protection contre la CSV Formula Injection (CWE-1236)
- **Gravité** : `MAJEUR`
- **Fichier / Endpoint** :
  - `backend/src/modules/reporting/utils/csv.util.ts` (`escapeCsvField`, lignes 11–17)
  - `backend/src/modules/reporting/police-report.service.ts` (`escapeExcelCsvCell`, lignes 14–20)
  - `backend/src/modules/police/police.service.ts` (`escapeCell`, lignes 319–325)
- **Preuve** : Les trois fonctions d'échappement CSV appliquent uniquement le quoting RFC 4180 sur guillemets/séparateurs/retours à la ligne. Toute valeur saisie par un client (via booking engine ou self check-in : nom, prénom, nationalité, ville) ou un agent commençant par `=`, `+`, `-`, `@`, `\t` ou `\r` est exportée telle quelle et peut être interprétée comme une formule lors de l'ouverture dans Excel ou LibreOffice Calc.
- **Remédiation concrète** : Centraliser l'échappement CSV dans un utilitaire unique et préfixer d'une apostrophe (`'`) toute cellule chaîne correspondant à `/^[\t\r ]*[=+\-@]/` avant l'encapsulation RFC 4180 (sauf valeurs numériques négatives strictement typées `number`).

#### `SEC-005` — Vulnérabilités `CRITICAL` et `HIGH` dans les dépendances de production (`npm audit --omit=dev`)
- **Gravité** : `MAJEUR`
- **Fichier / Endpoint** : `backend/package-lock.json`, `frontend/package-lock.json`
- **Preuve** :
  - Backend (`npm audit --omit=dev`) : **1 critique** (`proxy-addr 1.1.0 - 2.0.7`), **12 élevées** (`@nestjs/platform-express`, `axios`, `body-parser`, `multer`, `nodemailer`, `follow-redirects`, `js-yaml`, `@nestjs/swagger`, `prisma`, `@prisma/config`, `deepmerge-ts`, `effect`), 1 modérée.
  - Frontend (`npm audit --omit=dev`) : **2 critiques** (`cross-spawn`, `proxy-addr`), **13 élevées** (`@modelcontextprotocol/sdk`, `body-parser`, `undici`, `zod`, `nanoid`, `js-yaml`, `brace-expansion`, `browserslist`, `fast-uri`, `ip-address`, `shadcn`, `source-map-js`, `systeminformation`), 9 modérées.
- **Remédiation concrète** : Mettre à jour les dépendances critiques et élevées (`npm audit fix` + mise à jour ciblée de `proxy-addr`, `axios`, `multer`, `nodemailer`, `body-parser`, `undici`), puis rejouer la suite de tests backend/frontend avant mise en production.

---

### MINEUR (5)

#### `SEC-006` — `CsrfGuard` désactivé dès que `makarim_access_token` est absent/expiré
- **Gravité** : `MINEUR`
- **Fichier / Endpoint** : `backend/src/common/guards/csrf.guard.ts` (lignes 28–30)
- **Preuve** : `if (!accessCookie) return true;`. Après expiration du cookie d'accès (15 min), le cookie `makarim_refresh_token` reste valide 7 jours mais `POST /api/auth/refresh` et `POST /api/auth/logout` ne sont plus vérifiés par `CsrfGuard` (risque fortement atténué par `SameSite=Lax`, mais défense en profondeur incomplète).
- **Remédiation concrète** : Activer le contrôle `CsrfGuard` dès que `makarim_access_token` **ou** `makarim_refresh_token` est présent (et aligner `maxAge` de `makarim_csrf_token` sur `refreshMaxAge`).

#### `SEC-007` — `assertStrongSecrets()` ne contrôle pas la longueur/entropie minimale des secrets JWT
- **Gravité** : `MINEUR`
- **Fichier / Endpoint** : `backend/src/common/config/assert-strong-secrets.ts` (lignes 18–35)
- **Preuve** : En production, la fonction vérifie uniquement l'égalité stricte aux valeurs de `.env.example`. Un secret faible (ex. `"secret123"`) passerait la garde.
- **Remédiation concrète** : Exiger en production `secret.length >= 32` (non vide et différent de la valeur d'exemple) pour `JWT_ACCESS_SECRET` et `JWT_REFRESH_SECRET`.

#### `SEC-008` — Énumération mineure des rôles actifs et du verrouillage de compte
- **Gravité** : `MINEUR`
- **Fichier / Endpoint** : `backend/src/modules/auth/auth.controller.ts` (`GET /api/auth/roles-actifs`, `@Public()`), `backend/src/modules/auth/auth.service.ts` (lignes 67–69)
- **Preuve** : `GET /api/auth/roles-actifs` expose la structure des rôles sans authentification ; après 5 échecs, le message « Compte temporairement verrouillé » distingue un email existant d'un email inexistant (compromis OWASP déjà documenté dans le code).
- **Remédiation concrète** : Acceptable pour un PMS interne ; envisager un message générique en cas d'exposition sur Internet public.

#### `SEC-009` — Paramètre `date` non validé par DTO avant interpolation dans `Content-Disposition`
- **Gravité** : `MINEUR`
- **Fichier / Endpoint** : `backend/src/modules/reporting/reporting.controller.ts` (`GET /api/reporting/police-report`, lignes 100–111)
- **Preuve** : `res.setHeader('Content-Disposition', \`attachment; filename="rapport-police-${date}.csv"\`)` est exécuté avant `policeReportService.exportDailyReportCsv(date)` et sans DTO `class-validator` (`@IsDateString()`). Des caractères spéciaux (ex. guillemets ou caractères de contrôle) peuvent altérer le nom de fichier ou provoquer une erreur d'en-tête HTTP.
- **Remédiation concrète** : Valider `date` via un DTO dédié (`@Matches(/^\d{4}-\d{2}-\d{2}$/)`) et poser l'en-tête `Content-Disposition` après génération du CSV.

#### `SEC-010` — Plafond JSON body parser global relevé à `10mb`
- **Gravité** : `MINEUR`
- **Fichier / Endpoint** : `backend/src/main.ts` (ligne 49 : `app.useBodyParser('json', { limit: '10mb' })`)
- **Preuve** : La limite de 10 Mo s'applique à toutes les routes JSON de l'API (au lieu de la seule route photo maintenance), augmentant l'exposition mémoire face à des requêtes volumineuses répétées.
- **Remédiation concrète** : Maintenir une limite globale stricte (`512kb` ou `1mb`) et n'autoriser `10mb` que sur le endpoint photo maintenance (ou migrer vers `multipart/form-data` avec `multer` borné).

---

### INFO (2)

#### `SEC-011` — Utilisation de `doc.write(content.outerHTML)` dans les modales d'impression frontend
- **Gravité** : `INFO`
- **Fichier / Endpoint** : `frontend/src/features/billing/components/InvoicePrintModal.tsx` (lignes 162, 167), `frontend/src/features/purchase-orders/components/PurchaseOrderPrintModal.tsx` (lignes 73, 78)
- **Preuve** : Les deux modales sérialisent le DOM React déjà échappé (`content.outerHTML`) dans une fenêtre d'impression via `doc.write()`. Aucun `dangerouslySetInnerHTML` ni `eval()` n'est présent ailleurs dans `frontend/src`.
- **Remédiation concrète** : Aucune urgence ; privilégier à terme `window.print()` avec `@media print` CSS pour éliminer tout appel à `document.write()`.

#### `SEC-012` — Vérification statique positive (SQLi, Path Traversal, Secrets, Omissions Prisma)
- **Gravité** : `INFO`
- **Fichier / Endpoint** : Ensemble de `backend/src` et `backend/src/prisma/prisma.module.ts`
- **Preuve** :
  - **0** appel `$queryRawUnsafe` / `$executeRawUnsafe` (100 % des requêtes SQL brutes utilisent les template literals Prisma paramétrés).
  - **0** lecture/envoi dynamique de fichiers depuis un chemin utilisateur (`fs.readFileSync` uniquement pour le logo/police PDF).
  - **0** fichier `.env` ou secret réel suivi par Git.
  - `omit` global Prisma actif sur `Guest.pieceIdentiteHash` et `User.motDePasseHash`, complété par la redaction Pino sur `authorization`, `cookie`, `set-cookie`, `motDePasse`, `nouveauMotDePasse`, `refreshToken`.
