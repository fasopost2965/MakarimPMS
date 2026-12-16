# Threat model: MakarimPMS
<!-- threat-model-format: 1 -->

> **Statut : brouillon initial** généré depuis le code source, à valider par le propriétaire du projet. Les points suivis de `(assumed)` reposent sur des hypothèses de déploiement à confirmer.

## System

MakarimPMS est le Property Management System interne de l'Hôtel Makarim (Tétouan, Maroc — établissement 100 % Halal). Il combine un backend NestJS/Prisma/MySQL/Redis (`backend/src/**`) et une interface web React/Vite (`frontend/src/**`), déployés sur un VPS via Docker Compose derrière Nginx avec HTTPS (assumed). L'API expose des routes internes authentifiées (`/api/*`), des surfaces publiques dédiées aux clients (`/api/booking/*`, `/api/self-checkin/*`), un périmètre mobile gouvernance (`/api/mobile/housekeeping/*`) et des webhooks channel manager. Les répertoires de tests (`*.spec.ts`, `*.test.ts`, `frontend/e2e/**`), `docs/**` et `.agents/**` ne sont pas déployés en production.

## Principals

- P1 Internaute non authentifié : visiteur externe atteignant Nginx / API publique. Controls: requêtes HTTP, en-têtes `Origin`/`X-Forwarded-For`, paramètres de disponibilité, formulaires booking et jetons URL de self check-in. Trusted for: nothing.
- P2 Webhook OTA / Channel Manager : système externe appelant les endpoints de synchronisation. Controls: corps JSON et en-têtes de signature HMAC/secret webhook. Trusted for: mise à jour de réservations uniquement après vérification du secret partagé.
- P3 Agent mobile Housekeeping : personnel d'étage authentifié avec un jeton `mobile-housekeeping` à durée courte (`MOBILE_JWT_EXPIRES_IN`). Controls: appels Bearer vers `/api/mobile/housekeeping/*`. Trusted for: consultation et mise à jour de statut ménage uniquement.
- P4 Employé authentifié (Réception, Gouvernante, Comptable, Maintenance, RH, Restaurateur) : utilisateur interne authentifié par cookies `httpOnly` (`makarim_access_token` / `makarim_refresh_token`) + double-submit `X-CSRF-Token`. Controls: toutes requêtes API dans la limite de ses permissions RBAC. Trusted for: opérations métier autorisées par son rôle en base.
- P5 Administrateur : utilisateur disposant des permissions d'administration (utilisateurs, rôles, paramètres, audit). Controls: configuration applicative et gestion des accès. Trusted for: administration interne (toujours soumise à la journalisation d'audit).

## Assets

- A1 Données personnelles & pièces d'identité clients (DGSN — CIN, passeport, scans OCR) : chiffrées au repos via AES-256-GCM (`ENCRYPTION_KEY`) ; une fuite ou déchiffrement non autorisé expose l'hôtel légalement.
- A2 Intégrité financière et fiscale (CGI Art. 145) : factures numérotées séquentiellement, avoirs, paiements, caisse, City Ledger B2B et clôture de nuit (`night-audit`) ; une falsification ou contourne­ment d'audit permet la fraude comptable.
- A3 Sessions & jetons d'authentification : cookies `httpOnly` JWT access/refresh, jetons mobiles et jetons de réinitialisation mot de passe ; un vol ou détournement permet l'usurpation d'un rôle interne.
- A4 Disponibilité opérationnelle de la réception : check-in/out, état des chambres et réservations ; un blocage ou corruption d'état bloque l'exploitation quotidienne de l'hôtel.

## Wanted

- W1 Contournement d'authentification, d'isolation de scope mobile (`mobile-housekeeping`) ou de contrôle RBAC permettant à P1, P3 ou P4 d'accéder à un module ou une action hors de ses permissions (assumed). Where: S1, S2, S3, S4. Why: violation directe des frontières de rôles internes.
- W2 Exposition, fuite en clair ou accès inter-dossier aux données clients DGSN et documents OCR chiffrés (assumed). Where: S3, S4, S5. Why: obligation réglementaire et protection des données d'identité.
- W3 Falsification, suppression ou contournement de séquence/audit sur la facturation, les paiements, les avoirs ou la clôture de nuit (assumed). Where: S4. Why: conformité fiscale CGI Art. 145 et prévention de la fraude interne.
- W4 Contournement CSRF, faiblesse CORS ou mauvaise gestion du cycle de vie des sessions/refresh tokens permettant d'exécuter une action mutante au nom d'un employé (assumed). Where: S1, S2. Why: protection des postes de réception ouverts toute la journée.
- W5 Injection (SQL via Prisma raw, XSS stocké dans le frontend ou PDF, SSRF/path traversal sur upload/OCR ou webhook) exploitable par P1, P2 ou P4 (assumed). Where: S2, S3, S5, S6. Why: exécution de code ou compromission d'un poste interne.

## Not wanted

- N1 Absence d'attribut `HttpOnly` sur le cookie `makarim_csrf_token`.
  Reason: intentionnel pour le pattern double-submit CSRF ; ce cookie seul ne porte aucune autorité de session sans `makarim_access_token` (`httpOnly: true`). Source: `backend/src/modules/auth/auth-cookie.service.ts`.
- N2 Absence d'en-tête `X-CSRF-Token` exigé sur `POST /api/auth/refresh` lorsque `makarim_access_token` (15m) a expiré.
  Reason: `makarim_csrf_token` partage le TTL court de l'access token et est conservé uniquement en mémoire côté client ; `/api/auth/refresh` s'appuie sur `SameSite=Lax`, `path: '/api/auth'` et CORS strict (`FRONTEND_URL`) (assumed — à reconfirmer par le propriétaire). Source: `backend/src/common/guards/csrf.guard.ts`.

## Validation

- V1 Tout constat doit nommer le principal (P1–P5), la route ou fonction exacte, le chemin de code jusqu'au sink, le contrôle contourné et l'impact concret sur un actif (A1–A4).
- V2 Vérification locale : tests unitaires/E2E Jest dans `backend/` (`npm test`) et Vitest dans `frontend/` (`npx vitest run`), sans jamais cibler la production ni utiliser de secrets réels.

## Surfaces

### S1 Authentification, sessions, cookies & CORS
- paths: `backend/src/main.ts`, `backend/src/common/config/**`, `backend/src/common/guards/**`, `backend/src/modules/auth/**`
- reached by: P1, P3, P4, P5
- input: identifiants de connexion, cookies `makarim_access_token` / `makarim_refresh_token` / `makarim_csrf_token`, en-têtes `Authorization`, `X-CSRF-Token`, `Origin`.
- invariants:
  - I1 Toute route est protégée par défaut sauf décorateur explicite `@Public()`. Enforced: `backend/src/common/guards/jwt-auth.guard.ts` `JwtAuthGuard`.
  - I2 Un jeton `mobile-housekeeping` est strictement borné au préfixe de segment `/api/mobile/housekeeping`. Enforced: `backend/src/common/guards/jwt-auth.guard.ts` `isMobileHousekeepingPath`.
  - I3 Le carve-out CORS public (`origin: true, credentials: false`) n'autorise que les segments exacts `/api/booking` et `/api/self-checkin` après normalisation d'URL. Enforced: `backend/src/common/config/cors-route-matcher.ts` `isPublicCorsRoute`.
  - I4 Toute requête mutante authentifiée par cookie `makarim_access_token` valide `X-CSRF-Token` en temps constant. Enforced: `backend/src/common/guards/csrf.guard.ts` `CsrfGuard`.
- sinks: émission/révocation de sessions JWT, cookies d'authentification, réinitialisation mot de passe.

### S2 Surfaces publiques & intégrations externes
- paths: `backend/src/modules/booking-engine/**`, `backend/src/modules/self-checkin/**`, `backend/src/modules/channel-manager/**`
- reached by: P1, P2
- input: recherches de disponibilité, création de réservations publiques, jetons URL self check-in, données client, payloads webhook OTA.
- invariants:
  - I5 Validation stricte des DTO entrants (`whitelist: true`, `forbidNonWhitelisted: true`). Enforced: `backend/src/main.ts` `ValidationPipe`.
  - I6 Limite de débit globale et lecture d'IP derrière reverse-proxy (`trust proxy: 1`). Enforced: `backend/src/main.ts` `bootstrap`.
- sinks: écriture de réservations, accès/mise à jour de fiche client par jeton public, synchronisation de disponibilités.

### S3 Gestion clients, fiches DGSN & OCR pièces d'identité
- paths: `backend/src/modules/guests/**`, `backend/src/modules/police/**`, `backend/src/modules/document-ocr/**`
- reached by: P4, P5
- input: données d'identité, images/uploads de pièces d'identité, requêtes de recherche et export registre de police.
- invariants:
  - I7 `ENCRYPTION_KEY` est obligatoire au démarrage dans tous les environnements avant toute lecture/écriture client. Enforced: `backend/src/main.ts` `assertEncryptionKeyConfigured`.
  - I8 Vérification RBAC explicite sur chaque route non publique. Enforced: `backend/src/common/guards/permissions.guard.ts` `PermissionsGuard`.
- sinks: chiffrement/déchiffrement PII, traitement d'images OCR, génération d'exports DGSN.

### S4 Opérations cœur, facturation, paiements & clôture de nuit
- paths: `backend/src/modules/reservations/**`, `backend/src/modules/stay/**`, `backend/src/modules/billing/**`, `backend/src/modules/payments/**`, `backend/src/modules/night-audit/**`, `backend/src/modules/groups/**`, `backend/src/modules/restaurant/**`, `backend/src/modules/audit/**`
- reached by: P4, P5
- input: créations/modifications de séjours, factures, avoirs, paiements, remises, motifs d'audit et clôtures journalières.
- invariants:
  - I9 Contrôle RBAC *fail-closed* évalué en base Prisma à chaque requête (sans cache) avec journalisation des refus 403. Enforced: `backend/src/common/guards/permissions.guard.ts` `PermissionsGuard`.
- sinks: transactions Prisma financières, génération de factures PDF, journaux d'audit.

### S5 Exploitation interne & administration
- paths: `backend/src/modules/rooms/**`, `backend/src/modules/housekeeping/**`, `backend/src/modules/maintenance/**`, `backend/src/modules/hr/**`, `backend/src/modules/stock/**`, `backend/src/modules/purchase-orders/**`, `backend/src/modules/reporting/**`, `backend/src/modules/notifications/**`, `backend/src/modules/parameters/**`, `backend/src/modules/dashboard/**`
- reached by: P3, P4, P5
- input: mises à jour de chambres, tickets maintenance (incluant data URI photos bornés à 10 Mo), données RH/stock, modèles de notifications et paramètres hôtel.
- invariants:
  - I10 Chaque route interne exige `@RequirePermission` ou `@AuthenticatedOnly` explicite. Enforced: `backend/src/common/guards/permissions.guard.ts` `PermissionsGuard`.
- sinks: stockage/rendu de fichiers et paramètres, envoi SMTP/Twilio, requêtes d'agrégation reporting.

### S6 Frontend SPA & rendu client
- paths: `frontend/src/**`
- reached by: P1, P4, P5
- input: réponses API, saisie utilisateur, données clients/réservations affichées, fenêtres flottantes et impression facture.
- invariants:
  - I11 Le jeton CSRF est conservé en mémoire uniquement (jamais en `localStorage`) et injecté sur les requêtes mutantes. Enforced: `frontend/src/lib/api-client.ts` `apiRequest`.
- sinks: rendu DOM React, gestion d'URLs configurables (logo, fond d'écran login), impression PDF/HTML.

## Global invariants

- G1 `assertStrongSecrets()` bloque le démarrage en `NODE_ENV=production` si les secrets JWT sont absents ou par défaut. Enforced: `backend/src/main.ts` `bootstrap`.
- G2 Swagger (`/api/docs`) n'est jamais monté lorsque `NODE_ENV=production`. Enforced: `backend/src/main.ts` `bootstrap`.
- G3 En-têtes HTTP de sécurité appliqués globalement via Helmet (CSP stricte en production). Enforced: `backend/src/main.ts` `helmet`.
- G4 `PermissionsGuard` rejette en 403 toute route non `@Public()` et non `@AuthenticatedOnly()` dépourvue de `@RequirePermission`. Enforced: `backend/src/common/guards/permissions.guard.ts` `PermissionsGuard`.
