# Audit « Avocat du Diable » — Pré-Production Lot 8 (MakarimPMS)

- **Date** : 2026-12-07
- **Branche auditée** : `feat/refonte-design-makarim-luxe-pdf` (`b09aad2`, 21 commits au-dessus de `origin/main`)
- **Périmètre** : Concurrence & courses critiques, dérives migration / données prod vs dev, angles morts UX & exploitation 24/7, dette technique & fragilités des 21 commits récents.
- **Verdict** : **NO-GO en l'état** — 3 défauts **BLOQUANTS** (dont un blocage complet de la facturation dès la 1re facture prod si des factures existent déjà sur le mois en cours) et 6 défauts **MAJEURS** à corriger avant mise en production.

---

## Score de Résilience : **58 / 100**

| Gravité | Nombre | Résumé |
|---|---:|---|
| **BLOQUANT** | **3** | Collision `InvoiceSequence` en prod, double facturation DGI concurrente, falsification DGSN (`1990-01-01`) & tarif négocié ignoré sur les groupes |
| **MAJEUR** | **6** | 24 chambres prod avec `etage = null`, double règlement B2B + Z-Caisse orphelin, `apiRequestBlob` cassé après 15 min (401), TOCTOU `checkout()`, impression `window.print()` polluée par le shell, `FRONTEND_URL`/`PUBLIC_API_URL` non vérifiés en prod |
| **MINEUR** | **5** | `changeRoom` désynchronisé des groupes + deadlocks next-key résiduels, pas de brouillon sur saisie Police, 403 CSRF sur `/auth/refresh` en cas de clock-skew, `seed.ts` cassé au reseed, `backup-mysql.sh` sans `-f` prod |
| **INFO** | **2** | Forces confirmées (Night Audit, Réservations, Payments standard, ChangeRoom, déduplication notifications) & recommandations de vérification pré-bascule |

---

## 1. Objections BLOQUANTES

### [BLOQUANT-01] Blocage total de la facturation dès la 1re facture prod (`InvoiceSequence` non initialisée)
- **Scénario de panne jour J** : En production, si au moins une facture a déjà été émise sur le mois courant avant le déploiement (format `FAC-202612-000001`), la toute première facturation après déploiement tente d'insérer `FAC-202612-000001` et échoue sur contrainte unique (`P2002` sur `Invoice.numero`). Comme la transaction est annulée (`rollback`), `InvoiceSequence` n'avance pas : **chaque tentative suivante échoue indéfiniment sur `000001`** jusqu'à une intervention SQL manuelle sur le VPS.
- **Preuves dans le code** :
  - `backend/prisma/migrations/20261206183000_lot_b1_fiscalite_dgi_facture/migration.sql:33-41` crée la table `InvoiceSequence` **vide**, sans aucun backfill depuis la table `Invoice` existante.
  - `backend/src/modules/billing/billing.service.ts:226-245` (`allocateInvoiceNumber`) exécute `INSERT IGNORE INTO InvoiceSequence (scope, lastNumber, updatedAt) VALUES (scope, 0, NOW(3))`, lit `0`, incrémente à `1` et formate `FAC-YYYYMM-000001`.
  - `backend/src/modules/billing/utils/invoice-calc.ts:249-250` confirme que l'ancien générateur `generateInvoiceNumber(id)` produisait exactement le même format `FAC-YYYYMM-NNNNNN`.
- **Remédiation** : Ajouter une migration corrective (ou un backfill idempotent dans la migration B1 avant déploiement) initialisant `InvoiceSequence.lastNumber` au maximum des séquences déjà présentes dans `Invoice` pour chaque `scope`, et/ou initialiser `allocateInvoiceNumber` en calculant le max existant lors de la création d'un nouveau scope.

### [BLOQUANT-02] Course critique de double facturation DGI sur un même folio (`generateInvoice` & `generateConsolidatedInvoice`)
- **Scénario de panne jour J** : Deux réceptionnistes (ou un double-clic rapide) lancent la génération de facture sur le même folio ou la même sélection B2B. Sous MySQL 8 (`REPEATABLE READ`), les deux transactions lisent « 0 facture `EMISE` », attendent tour à tour le verrou `InvoiceSequence FOR UPDATE`, obtiennent deux numéros séquentiels distincts (`000001` et `000002`) et créent **deux factures officielles DGI `EMISE` immuables pour le même séjour**. Sur les séjours legacy (`nombreOccupants === null`), les lignes `TAXE_SEJOUR` sont en prime insérées en double.
- **Preuves dans le code** :
  - `backend/src/modules/billing/billing.service.ts:247-272` (`generateInvoice`) lit `tx.folio.findUnique(...)` **sans `SELECT ... FOR UPDATE`** avant de vérifier `factureActive`.
  - `backend/src/modules/billing/billing.service.ts:426-466` (`generateConsolidatedInvoice`) lit `tx.folio.findMany(...)` **sans `SELECT ... FOR UPDATE`**.
  - `backend/prisma/schema.prisma:56-78` ne porte aucune contrainte d'unicité empêchant deux factures `statut = 'EMISE'` sur le même `folioId` (seul `numero` est `@unique`).
- **Remédiation** : Verrouiller systématiquement les lignes `Folio` ciblées en tout début de transaction (`SELECT id FROM Folio WHERE id = ? FOR UPDATE`, triées par `id ASC` pour la facturation consolidée afin d'éviter tout deadlock) avant de vérifier l'absence de facture `EMISE`.

### [BLOQUANT-03] Check-in de groupe : falsification silencieuse du registre légal Police DGSN, tarif négocié ignoré et doublons concurrents
- **Scénario de panne jour J** :
  1. Lors du check-in d'un groupe dont les participants ont un CIN dans la rooming list, le PMS enregistre silencieusement **`dateNaissance = '1990-01-01'`** et **`nationalite = 'Marocaine'`** dans la table légale `PoliceRecord`, qui est ensuite exportée telle quelle à la DGSN (fausse déclaration réglementaire).
  2. Le tarif négocié du groupe (`GroupAllocation.tarifNuit`) n'est **jamais transmis** à `stayService.checkinWalkIn(...)` : chaque chambre est facturée au tarif public/saisonnier standard au lieu du prix contractuel du groupe.
  3. Un double-clic sur « Check-in du groupe » exécute deux boucles concurrentes sans verrou DB : chaque boucle choisit des chambres libres distinctes (car `usedRoomIds` est en mémoire locale), crée **deux séjours walk-in par participant** et écrase `GroupAllocation.stayId`, laissant des séjours fantômes occupant l'inventaire.
- **Preuves dans le code** :
  - `backend/src/modules/groups/groups.service.ts:634-650` : `checkinWalkIn` ne reçoit pas `alloc.tarifNuit`.
  - `backend/src/modules/groups/groups.service.ts:658-672` : `nationalite: 'Marocaine'` et `dateNaissance: '1990-01-01'` codés en dur.
  - `backend/src/modules/groups/groups.service.ts:552-680` : aucun verrou `FOR UPDATE` sur `GroupBooking` / `GroupAllocation`, et `policeService.upsert` exécuté hors transaction après `groupAllocation.update`.
- **Remédiation** :
  - Ne jamais écrire de fausses données légales (`1990-01-01`) dans `PoliceRecord` : pré-remplir uniquement un brouillon ou exiger la saisie réelle en fiche de police.
  - Passer et appliquer `alloc.tarifNuit` lors du check-in de groupe.
  - Verrouiller `GroupBooking` (`FOR UPDATE`) ou poser un verrou atomique par allocation (`UPDATE GroupAllocation SET stayId = ... WHERE id = ? AND stayId IS NULL`) pour empêcher tout double check-in.

---

## 2. Objections MAJEURES

### [MAJEUR-01] Dérive prod : les 24 chambres existantes ont `etage = null` (et anciens numéros `401..502`)
- **Scénario de panne jour J** : Avant cette branche, les 24 chambres de prod étaient créées avec `etage = null` (et selon l'ancien plan `101-106`, `201-208`, `301-304`, `401-404`, `501-502`). `seed.ts` a été refondu sur 3 étages (`101-108`, `201-208`, `301-308`, `etage: 1|2|3`), mais `seed.ts` refuse de s'exécuter en `NODE_ENV=production` et **aucune migration SQL** ne renseigne `Room.etage` sur les données existantes.
  - **Housekeeping** : 100 % des 24 chambres apparaissent regroupées sous « Sans étage ».
  - **Paramètres > Chambres** : tous les filtres par étage disparaissent et la colonne Étage affiche `—`.
  - **Dashboard / Agenda Réception** : si les chambres `401..404` et `501..502` existent encore en prod avec `etage = null`, elles ne matchent pas le fallback `1xx–3xx` et tombent dans « Sans étage ».
- **Preuves dans le code** :
  - `backend/prisma/seed.ts:18-22` (interdiction prod) et `254-293` (nouveau plan 3 étages).
  - Aucune migration `UPDATE Room SET etage = ...` dans `backend/prisma/migrations/20261206*`.
  - `frontend/src/features/housekeeping/components/HousekeepingRoomsView.tsx:66-87` et `frontend/src/features/rooms/components/RoomsSection.tsx:89-96` (aucun fallback par préfixe).
  - `frontend/src/features/dashboard/components/RoomsStateGrid.tsx:111-120` et `ReceptionAgendaView.tsx:55` (fallback limité à `1xx–3xx`).
- **Remédiation** : Prévoir une migration SQL ou un script d'exploitation post-déploiement validé avec la direction de l'hôtel pour renseigner `Room.etage` (1, 2 ou 3) sur les 24 chambres réelles de production avant ouverture du comptoir.

### [MAJEUR-02] Règlements B2B : double encaissement possible sur coupure réseau, Z-Caisse orphelin et erreur 500 sur course `P2002`
- **Scénario de panne jour J** :
  1. Le comptable saisit un règlement B2B partiel (ex. 1 500 MAD sur un folio de 4 000 MAD). Une micro-coupure Wi-Fi / timeout 504 survient après l'écriture serveur. Il reclique « Valider le règlement » : le frontend régénère un **nouveau UUID** pour `idempotencyKey`, ce qui encaisse **3 000 MAD au lieu de 1 500 MAD**.
  2. Le règlement B2B enregistré n'a **aucun `userId`** sur `Payment`, faussant la ventilation par caissier du Z-Caisse (Lot B4).
  3. Contrairement à `PaymentsService.createPayment`, `recordCompanyPayment` ne rattrape pas `P2002` sur `idempotencyKey` en cas de requête concurrente identique.
- **Preuves dans le code** :
  - `frontend/src/features/companies/components/CompanyLedgerView.tsx:274-280` (`idempotencyKey: crypto.randomUUID()` dans le handler de soumission, alors que `RecordPaymentDialog.tsx:70` la fige correctement dans `useState`).
  - `backend/src/modules/guests/companies.service.ts:448-517` (`userId` absent de la signature et de `tx.payment.create`, aucun `catch (P2002)`).
  - `backend/src/modules/guests/companies.controller.ts:91` (ne transmet pas `@CurrentUser()` à `recordCompanyPayment`).
- **Remédiation** : Figer `idempotencyKey` à l'ouverture de la modale de règlement B2B (et la régénérer uniquement après succès ou changement de folio), transmettre `user.sub` comme `userId` sur `Payment`, et ajouter le filet `catch (P2002)` identique à `PaymentsService`.

### [MAJEUR-03] Téléchargements PDF & Exports CSV (`apiRequestBlob`) cassés après 15 min + révocation Blob prématurée
- **Scénario de panne jour J** : L'access token expire au bout de 15 minutes (`JWT_ACCESS_EXPIRES_IN=15m`). Un réceptionniste ouvert sur un écran depuis 16 minutes clique sur « Télécharger Facture PDF », « Export DGSN » ou « Export DGI » : `apiRequestBlob` n'intercepte pas le `401` pour lancer `refreshAccessToken()` et renvoie une **erreur 401 bloquante**. De plus, `URL.revokeObjectURL(url)` est appelé de façon synchrone juste après `link.click()` (sans rattacher `link` au DOM), ce qui provoque des téléchargements vides ou annulés sur Firefox/Safari.
- **Preuves dans le code** :
  - `frontend/src/lib/api-client.ts:248-283` (`apiRequestBlob` sans gestion `res.status === 401` + `link.click(); URL.revokeObjectURL(url);` immédiat).
  - Comparer avec `apiRequest` (`api-client.ts:193-208`) qui mutualise bien `refreshPromise`.
- **Remédiation** : Mutualiser le retry `401 -> refreshAccessToken()` dans `apiRequestBlob`, attacher temporairement `<a>` au `document.body`, et différer `URL.revokeObjectURL(url)` via `setTimeout(..., 1500)`.

### [MAJEUR-04] Fenêtre TOCTOU sur le solde et le plafond de crédit B2B dans `StayService.checkout()`
- **Scénario de panne jour J** : Au moment où le réceptionniste clique sur « Check-out », le serveur du restaurant poste un ticket sur la chambre (`POST /restaurant/charges`). Comme `soldeDu` et `restaurantNonAcquittee` sont calculés **avant** l'ouverture de la transaction et sans verrou sur `Folio`/`FolioLine`, le check-out normal réussit **avec une note restaurant impayée**. Même faille sur `company.plafondCredit` : deux check-outs B2B simultanés peuvent dépasser le plafond autorisé.
- **Preuves dans le code** :
  - `backend/src/modules/stay/stay.service.ts:695-773` (calcul de `soldeDu`, `restaurantNonAcquittee` et `encoursProjete` hors transaction).
  - `backend/src/modules/stay/stay.service.ts:778-796` (la transaction ne verrouille que `Stay`, jamais `Folio` / `FolioLine` / `Company`, et ne recalcule pas le solde sous verrou).
- **Remédiation** : Déplacer le verrouillage (`Stay`, `Folio`, `FolioLine`, et `Company` si `miseEnCompte`) et le calcul de `soldeDu` / `restaurantNonAcquittee` / `plafondCredit` **à l'intérieur** de la transaction `checkout()`.

### [MAJEUR-05] Impression navigateur (`window.print()`) pollue tous les rapports avec le shell applicatif
- **Scénario de panne jour J** : La direction ou la réception clique sur « Imprimer » depuis Reporting, RH (fiches de paie / pointage) ou Restaurant : l'imprimante sort la barre latérale de navigation, la barre supérieure (horloge, recherche globale, profil), le footer global et les éventuelles fenêtres flottantes ouvertes par-dessus le document.
- **Preuves dans le code** :
  - 6 boutons appellent `window.print()` : `ReportingPage.tsx:397`, `DailyDirectorReportView.tsx:228`, `OperationalReportsSection.tsx:189`, `HrPage.tsx:1552,1698`, `RestaurantPage.tsx:623`.
  - Aucune classe `print:hidden` dans `frontend/src/components/` ni `frontend/src/App.tsx`.
  - `frontend/src/index.css:327-343` (`@media print`) ne masque ni `aside`, ni `nav`, ni `header`, ni `footer`, ni les conteneurs de fenêtres flottantes.
- **Remédiation** : Ajouter `print:hidden` sur la Sidebar, la Topbar, le GlobalFooter et le portail `FloatingWindow` (et réinitialiser les marges/largeurs du `<main>` en `@media print`).

### [MAJEUR-06] Validation insuffisante de la configuration prod (`FRONTEND_URL`, `PUBLIC_API_URL`) au démarrage
- **Scénario de panne jour J** : Si `.env` sur le VPS omet `FRONTEND_URL` ou `PUBLIC_API_URL`, `docker-compose.yml` injecte silencieusement `http://localhost:5173` et `http://localhost:3000/api`. Le backend démarre sans erreur en `NODE_ENV=production`, **CORS bloque 100 % des requêtes** venant de `https://pms.hotelmakarim.cloud`, et les liens de factures envoyés aux clients pointent vers `localhost`. De même, un slash final dans `FRONTEND_URL` (`https://pms.hotelmakarim.cloud/`) casse la comparaison exacte d'origine CORS.
- **Preuves dans le code** :
  - `backend/src/common/config/assert-strong-secrets.ts:18-35` ne vérifie ni `FRONTEND_URL` ni `PUBLIC_API_URL`.
  - `docker-compose.yml:52-53` définit des fallbacks `localhost`.
  - `backend/src/main.ts:96` passe `process.env.FRONTEND_URL` brut sans `.replace(/\/+$/, '')`.
- **Remédiation** : En `NODE_ENV=production`, refuser le démarrage si `FRONTEND_URL` ou `PUBLIC_API_URL` est absent, contient `localhost`, ou n'est pas en `https://` ; normaliser `FRONTEND_URL` en supprimant tout slash final.

---

## 3. Objections MINEURES

### [MINEUR-01] `changeRoom()` désynchronisé de `GroupAllocation` + deadlocks next-key InnoDB résiduels
- **Preuves** :
  - `backend/src/modules/stay/stay.service.ts` ne met jamais à jour `GroupAllocation.roomId` / `roomTypeId` lors d'un changement de chambre en cours de séjour : le dossier groupe continue d'afficher l'ancienne chambre.
  - `backend/src/modules/stay/stay.service.ts:1595-1599` documente qu'un `SELECT id FROM FolioLine WHERE folioId = ? FOR UPDATE` sur index secondaire non-unique provoque des deadlocks next-key InnoDB entre deux transactions sur des folios indépendants — ce pattern est encore utilisé tel quel dans `payments.service.ts:84` et `companies.service.ts:463`.
- **Remédiation** : Synchroniser `GroupAllocation` dans `changeRoom()` si le séjour est rattaché à un groupe, et appliquer le verrouillage en deux temps par clé primaire `FolioLine.id` dans `payments.service.ts` et `companies.service.ts`.

### [MINEUR-02] Perte de saisie en cas de coupure réseau/F5 sur la Police DGSN + exception réseau non notifiée dans `refreshAccessToken()`
- **Preuves** :
  - Aucune persistance brouillon (`sessionStorage`) ni alerte `beforeunload` dans `frontend/src/features/police/`. Sur une fiche famille/groupe avec plusieurs co-occupants, un rechargement ou une perte de session efface la saisie en cours.
  - `frontend/src/lib/api-client.ts:129-143` : si le réseau coupe précisément au moment où `apiRequest` tente `POST /auth/refresh` après un 401, `fetch` lève une exception hors `try/catch`, court-circuitant `notifyApiError`.
- **Remédiation** : Entourer `fetch` dans `refreshAccessToken()` d'un `try/catch` qui notifie proprement l'erreur réseau, et sauvegarder un brouillon temporaire en `sessionStorage` sur les formulaires Police (effacé au submit/logout).

### [MINEUR-03] `POST /auth/refresh` rejeté en 403 CSRF en cas de décalage d'horloge après F5
- **Preuves** : `backend/src/common/guards/csrf.guard.ts:28-35` et `frontend/src/lib/api-client.ts:130-136`. Après un F5, `getCsrfToken()` est `null` (stocké uniquement en mémoire JS). Si le JWT dans `makarim_access_token` est expiré mais que le cookie n'a pas encore été purgé par le navigateur (décalage d'horloge VPS/poste réception), `CsrfGuard` voit `accessCookie` présent et `csrfHeader === ''` -> **403 Forbidden** sur `/auth/refresh` au lieu de rafraîchir la session.
- **Remédiation** : Exempter ou traiter spécifiquement `/api/auth/refresh` dans `CsrfGuard` lorsque le cookie `makarim_refresh_token` (`SameSite=Lax`, `HttpOnly`, `Path=/api/auth`) est utilisé avec vérification d'en-tête `Origin` stricte.

### [MINEUR-04] Script `seed.ts` cassé au reseed local après test des Lots B2, B3 ou Night Audit
- **Preuves** : `backend/prisma/seed.ts:26-85` omet `invoiceFolio.deleteMany()`, `groupAllocation.deleteMany()`, `groupBooking.deleteMany()`, `nightAuditException.deleteMany()`, `nightAuditStep.deleteMany()`, `nightAuditRun.deleteMany()` et `businessDay.deleteMany()` avant les `deleteMany()` parents (`user`, `folio`, `roomType`). Sans impact prod (`NODE_ENV=production` bloqué), mais fragilise l'environnement de staging/dev.

### [MINEUR-05] `infra/scripts/backup-mysql.sh` sans fichiers Compose explicites
- **Preuves** : `infra/scripts/backup-mysql.sh:39,51` exécute `docker compose exec -T mysql ...` sans `-f docker-compose.yml -f docker-compose.prod.yml`. Fonctionne tant que le cron tourne dans le bon répertoire avec le même nom de projet Compose, mais fragile si un `COMPOSE_FILE` ou un autre contexte diffère.

---

## 4. Points INFO & Forces Confirmées

### [INFO-01] Mécanismes déjà robustes (vérifiés dans le code)
- **Night Audit anti-double exécution** : `NightAuditRun.activeBusinessDayKey @unique`, `BusinessDay.openLock @unique` et `SELECT status FROM NightAuditRun WHERE id = ? FOR UPDATE` dans `night-audit.service.ts:383-430,842-929` empêchent réellement deux lancements ou deux clôtures simultanés.
- **Anti-double réservation** : `ReservationsService.create()` (`reservations.service.ts:204`) verrouille la chambre (`lockRoomForUpdate`) et s'appuie sur `RoomNight @@unique([roomId, date])`.
- **Encaissement standard (hors B2B)** : `PaymentsService.createPayment()` + `RecordPaymentDialog.tsx` utilise correctement une `idempotencyKey` figée à l'ouverture, des verrous `FOR UPDATE` et un filet `P2002`.
- **Changement de chambre** : `StayService.changeRoom()` verrouille les deux chambres par ID croissant (anti-deadlock) et impose un `pricingFingerprint` recalculé sous verrou.
- **Anti-orage de popups (commit `b09aad2`)** : `app-notifications.ts` applique une déduplication 2 500 ms et n'affiche qu'un seul `activePopup` à la fois.
- **RBAC fail-closed** : toutes les nouvelles routes des 21 commits utilisent des permissions déjà présentes en base avant cette branche (`billing`, `checkin`, `guests`, `parameters`, `payments`, `reporting`, `reservations`, `rooms`).

### [INFO-02] Checklist minimale avant bascule VPS
1. Corriger **BLOQUANT-01** (backfill `InvoiceSequence`), **BLOQUANT-02** (`FOR UPDATE` sur `Folio` en facturation) et **BLOQUANT-03** (DGSN + tarif + concurrence groupes).
2. Corriger **MAJEUR-01** (plan de migration `Room.etage` des 24 chambres prod), **MAJEUR-02** (`idempotencyKey` + `userId` B2B), **MAJEUR-03** (`apiRequestBlob` 401 refresh) et **MAJEUR-04** (verrouillage dans `checkout()`).
3. Vérifier sur le VPS avant redémarrage que `.env` définit bien `FRONTEND_URL=https://pms.hotelmakarim.cloud` (sans slash final) et `PUBLIC_API_URL=https://api.hotelmakarim.cloud/api`.
