# Audit Fonctionnel Métier — Lot 8 (MakarimPMS)

- **Date** : 2026-12-07
- **Périmètre testé** : Frontend `http://localhost:5173` (Playwright headless Chromium 1440×900) & Backend API `http://localhost:3100` (auth dev `admin@makarim.test`) + Suites Jest backend + Analyse statique conformité Halal
- **Commit** : `b09aad2`
- **Score final** : **95 / 100**

| Axe de contrôle | Pondération | Score obtenu | Synthèse |
| --- | ---: | ---: | --- |
| 1. Cycle Réception & Séjour | 25 pts | **25 / 25** | Parcours complet, 3 vrais étages (`Room.etage` 1..3), garde check-out `409` impayé vérifiée |
| 2. Conformité DGSN & Exploitation | 20 pts | **20 / 20** | Fiches police 1-to-N, PDF officiel, CSV UTF-8 BOM, Housekeeping 3 étages, Maintenance photos, 100 % Halal |
| 3. Intégrité Financière & B2B | 30 pts | **30 / 30** | Ventilation CGI Art. 145, PDF facture sans chevauchement, avoirs immuables, ICE 15 chiffres & City Ledger |
| 4. Pilotage, Reporting & Fiabilité Technique | 25 pts | **20 / 25** | Night Audit, 5 onglets Reporting, 110/110 tests Jest, 0 erreur console/page/API ; 1 bug **MAJEUR** dans `GlobalSearch` (`companies:read`) |
| **Total** | **100 pts** | **95 / 100** | **0 BLOQUANT · 1 MAJEUR · 1 MINEUR · 2 INFO** |

---

## Matrice des scénarios vérifiés

| # | Axe | Scénario métier vérifié | Méthode | Résultat | Détails / Preuves |
| :-: | --- | --- | --- | :-: | --- |
| 1 | Réception & Séjour | Connexion (`admin@makarim.test`) & Dashboard Cockpit | Playwright | **PASS** | Chargement `http://localhost:5173/`, KPIs visibles, 0 console error, 0 page error |
| 2 | Réception & Séjour | Dashboard — Vue Agenda Réception (`ReceptionAgendaView`) | Playwright | **PASS** | Vue agenda chargée avec chambres des 3 étages (`101`, `201`, `301`) |
| 3 | Réception & Séjour | Dashboard — Plan par étage (`RoomsStateGrid`, 3 vrais étages) | Playwright | **PASS** | `Étage 1`, `Étage 2`, `Étage 3` affichés avec chambres `101`, `201`, `301` |
| 4 | Réception & Séjour | Cohérence des étages API (`GET /api/rooms`) | API | **PASS** | `200 OK`, 24 chambres, `etages: [1, 2, 3]` |
| 5 | Réception & Séjour | Réservations & Séjours (`GET /api/reservations`, `/stays/en-cours`, `/stays/departs-du-jour`) | API + Playwright | **PASS** | `200 OK` (1 réservation, 3 séjours en cours, 2 départs du jour), écran Check-in & Walk-in opérationnel |
| 6 | Réception & Séjour | Garde check-out bloqué si solde impayé (`409 ConflictException`) | Code + Jest | **PASS** | `stay.service.ts:768-770` bloque solde > 0, notes restaurant non soldées et dépassement plafond crédit B2B ; `solde.spec.ts` PASS |
| 7 | DGSN & Exploitation | Fiche de police DGSN — co-occupants 1-to-N, PDF officiel & CSV UTF-8 BOM | API | **PASS** | `GET /api/police/3/records` & `/11/records` (`200`), `/police/3/pdf` & `/11/pdf` (`200`, `%PDF`, 84–85 Ko), `/police/3/csv`, `/11/csv` & `/reporting/police-register` (`200`, BOM `EF BB BF` présent) |
| 8 | DGSN & Exploitation | Housekeeping — Plan par vrais étages (`1er`, `2e`, `3e étage`) & tâches | Playwright + API + Jest | **PASS** | `GET /api/housekeeping/tasks` (`200`), 3 étages visibles en UI, `housekeeping-task.service.reconcile.spec.ts` PASS |
| 9 | DGSN & Exploitation | Maintenance — Liste tickets & validation photos base64 (≤ 5 Mo) | Playwright + API + Code | **PASS** | `GET /api/maintenance-tickets` (`200`, 2 tickets), validation `photoUrl` data URI dans `create-maintenance-ticket.dto.ts` |
| 10 | DGSN & Exploitation | Restaurant & Codebase — Conformité 100 % Halal | Grep + Playwright + API | **PASS** | `GET /api/restaurant/stays-in-house` (`200`, 3 séjours), 0 référence alcool/porc dans `frontend/src`, `backend/src`, `backend/prisma` et UI live |
| 11 | Financier & B2B | Ventilation CGI Art. 145 (TTC/HT/TVA 10 %/20 %/TPT+TS) & montants en lettres | Jest | **PASS** | `invoice-calc.spec.ts`, `tarif-decomposition.spec.ts`, `ttc-ventilation.spec.ts`, `ventilation-fiscale.util.spec.ts`, `montant-en-lettres.spec.ts` PASS |
| 12 | Financier & B2B | Facturation (`GET /api/stays/facturables`, `/invoices`, `/billing/kpis`, `/invoices/11/pdf`) | API + Playwright + Jest | **PASS** | `200 OK`, PDF facture réel valide (`%PDF`, 85 240 octets), `invoice.pdf.spec.ts` & `nominative-group-invoice.pdf.spec.ts` PASS |
| 13 | Financier & B2B | Avoirs sans altération de facture émise (`INV-FAC-001`) | Code | **PASS** | `billing.service.ts:640-686` passe la facture d'origine en `ANNULEE_PAR_AVOIR` sans altérer ses lignes ; permission `billing:credit-note` séparée de Réception |
| 14 | Financier & B2B | B2B City Ledger — ICE 15 chiffres, créances & relevé de compte | API + Playwright + Jest | **PASS** | `GET /api/companies` (`200`, `Amendis Tétouan` ICE `002270052000202`), `/companies/receivables` (`200`), `/companies/2/ledger` (`200`), regex `/^\d{15}$/` en DTO, `aging-balance.spec.ts` PASS |
| 15 | Pilotage & Reporting | Clôture de nuit (`GET /api/night-audit/current`, `/history`) | API + Playwright | **PASS** | `200 OK`, écran Night Audit chargé (onglets Clôture du jour & Historique) sans erreur |
| 16 | Pilotage & Reporting | Reporting Directeur (5 onglets dont Yield & Performance par Agent) | API + Playwright + Jest | **PASS** | 5 onglets présents et cliqués sans erreur (`Rapport Journalier`, `Pilotage Analytique & Graphiques`, `Exploitation & Contrôle Caisse`, `Fiscalité & Registre de Police`, `Performance par Agent`) ; `GET /reporting/agent-activity`, `/agent-activity/me`, `/financial-summary`, `/taxes`, `/yield-forecast`, `/main-courante`, `/cashier-control`, `/restaurant-prep` tous `200 OK` ; `agent-activity.spec.ts` PASS |
| 17 | Pilotage & Reporting | Mon activité (`AgentActivityPage`) | API + Playwright | **PASS** | `GET /api/reporting/agent-activity/me` (`200`), chargement UI sans erreur |
| 18 | Pilotage & Reporting | Recherche Globale (`Ctrl+K`) — Chambre vs Entreprise B2B | Playwright | **FAIL** | Recherche `"101"` retourne bien `Chambre 101` (PASS), mais recherche `"Amendis"` retourne 0 résultat (FAIL — bug permission `companies:read`) |
| 19 | Pilotage & Reporting | Stabilité runtime & Suites tests backend complètes | Playwright + Jest | **PASS** | **0 console error**, **0 page error**, **0 requête API ≥ 400** sur l'ensemble du parcours ; **19/19 suites Jest (110/110 tests) PASS** |

---

## Problèmes classés par gravité

### BLOQUANT (0)

Aucun problème bloquant détecté.

### MAJEUR (1)

#### 1. Recherche Globale (`Ctrl+K`) incapable de rechercher les entreprises B2B (permission inexistante `companies:read`)
- **Fichier concerné** : [GlobalSearch.tsx](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/frontend/src/components/layout/GlobalSearch.tsx#L170) (et test masquant le bug : [GlobalSearch.test.tsx](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/frontend/src/components/layout/GlobalSearch.test.tsx#L153))
- **Cause racine** : `GlobalSearch.tsx:170` conditionne l'appel `searchCompanies(trimmed)` à `if (can('companies:read'))`. Or la permission `companies:read` n'existe pas dans le RBAC backend : `CompaniesController` et `nav-items.ts:169` réutilisent `guests:read`. Par conséquent, même le rôle `Administrateur` ne possède pas `companies:read`, et la recherche globale n'interroge jamais `/api/companies`.
- **Reproduction exacte** :
  1. Se connecter sur `http://localhost:5173` avec `admin@makarim.test` / `Password123!`.
  2. Ouvrir la Recherche Globale via `Ctrl+K`.
  3. Saisir `Amendis` (entreprise pourtant présente dans `GET /api/companies` avec ICE `002270052000202`).
  4. **Résultat observé** : Aucun résultat d'entreprise affiché (`foundAmendis=false`).
  5. **Résultat attendu** : L'entreprise `Amendis Tétouan` apparaît et le clic navigue en deep-link vers l'onglet Entreprises.
- **Correction recommandée** : Remplacer `can('companies:read')` par `can('guests:read')` dans `GlobalSearch.tsx:170` et aligner `GlobalSearch.test.tsx:153` sur les vraies permissions RBAC.

### MINEUR (1)

#### 2. Absence de balise landmark `<main>` dans le shell applicatif
- **Fichier concerné** : [App.tsx](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/frontend/src/App.tsx)
- **Constat** : Le conteneur de vue principale n'utilise pas d'élément `<main>` (détecté lors du test Playwright `page.locator('main')` qui expire en timeout).
- **Impact** : Réduit la robustesse des sélecteurs E2E standards et l'accessibilité clavier/lecteur d'écran (navigation par régions).
- **Correction recommandée** : Envelopper la zone de contenu principal de l'application dans une balise `<main>`.

### INFO (2)

#### 3. Terminologie « minibar / mini-bar » dans des commentaires techniques et 2 fixtures de tests unitaires
- **Fichiers concernés** : [invoice-calc.spec.ts](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/backend/src/modules/billing/utils/invoice-calc.spec.ts#L125), [invoice.pdf.spec.ts](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/backend/src/modules/billing/utils/invoice.pdf.spec.ts#L63), [stock.controller.ts](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/backend/src/modules/stock/stock.controller.ts#L36), [StockPage.tsx](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/frontend/src/features/stock/pages/StockPage.tsx#L874)
- **Constat** : Aucune référence à l'alcool ni au porc n'existe dans le codebase ou l'interface (conformité Halal 100 % respectée). Seul le terme générique « minibar / mini-bar » (boissons sans alcool/snacks en chambre) apparaît dans quelques commentaires internes et 2 fixtures de tests. Optionnellement remplaçable par « rafraîchissements chambre » pour une cohérence éditoriale absolue.

#### 4. Commentaire obsolète dans `nav-items.ts` concernant l'accès Facturation du rôle Réception
- **Fichier concerné** : [nav-items.ts](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/frontend/src/components/layout/nav-items.ts#L148-L153)
- **Constat** : Le commentaire indique que le rôle `Réception` n'aurait pas `billing:read`/`billing:write`, alors que [seed.ts](file:///home/prodesk/Bureau/HM_PS/MakarimPMS/backend/prisma/seed.ts) lui attribue bien `billing:read`, `billing:write` et `billing:send` (tout en conservant la séparation des tâches sur `billing:credit-note`). Aucun impact fonctionnel, simple documentation interne à rafraîchir.
