# Audit Design Palace 5* & Accessibilité WCAG 2.1 AA — Lot 8

- **Date** : 2026-12-07
- **Cible** : `http://localhost:5173` (backend `http://localhost:3000/api/health` OK `200`)
- **Commit** : `b09aad2` (`feat(ui+docs): système unifié Notifications & Popups d'erreur (api-client + Journal session) et boutons Retour/Navigation globaux & fenêtres flottantes`)
- **Méthodologie** : Inspection DOM réelle via **Playwright headless** (Chromium) authentifié (`admin@makarim.test`) sur **10 écrans clés** aux résolutions `1440×900` (desktop) et `1280×720`, test interactif **Fenêtre Flottante (`720×560`)**, **Recherche Globale (`Ctrl+K`)**, navigation clavier, et scans statiques charte Palace 5* / 100 % Halal sur `frontend/src` & `backend/`.
- **Score final : 93 / 100**

---

## 1. Tableau des scores par axe

| Axe de contrôle | Pondération | Score | Synthèse |
| --- | ---: | ---: | --- |
| **1. Accessibilité WCAG 2.1 AA** | 30 pts | **23 / 30** | 0 bouton icône sans label, rôles ARIA complets (`tablist`, `tab`, `dialog`), `Escape`/`Ctrl+K` OK. Déductions : contraste insuffisant sur les surtitres or `#C29B59` sur fond sable `#FAF8F4` (`2.44:1`), textes secondaires `#7A8294`/`#8C7242` (< `4.5:1`), et 1 champ de recherche sans `aria-label` (`CompaniesPage`). |
| **2. Cohérence Visuelle Palace 5* & Charte 100 % Halal** | 25 pts | **25 / 25** | 100 % Halal (0 terme non-Halal), 0 `variant="link"`, 0 `User #`, 129 usages `font-serif` (100 % des `h1`/`h2` visibles), 446 usages `tabular-nums`, palette `#1E2D6B`/`#C29B59`/`#E6E0D4`/`#FAF8F4` uniforme, footer global respirant (`49px`) présent partout. |
| **3. Layout, Portails, Z-Index & Fenêtres Flottantes** | 25 pts | **25 / 25** | 0 débordement horizontal (`1440×900`, `1280×720` et fenêtre flottante `720×560`), 0 troncature de toolbar, 0 erreur console/page/réseau, 0 `fixed inset-0` piégé hors portail, hiérarchie `z-index` respectée (`30–39` < `50` < `70` < `80`). |
| **4. Ergonomie Métier & Zéro Scroll Infini** | 20 pts | **20 / 20** | Coquille bornée (`scrollHeight == clientHeight`), listes paginées/bornées (`max-h-[60vh]`–`62vh`, `limit: 50`), bouton Retour global accessible dans la topbar, ouverture/fermeture fluide des fenêtres flottantes et de `Ctrl+K`. |
| **TOTAL** | **100 pts** | **93 / 100** | **Conforme Palace 5* & WCAG AA sous réserve du renforcement de contraste des surtitres or sur fond clair.** |

---

## 2. Preuves navigateur / DOM (Playwright headless)

### 2.1 Matrice des 10 écrans audités (`1440×900` & `1280×720`)

> **Résultat global exécution Playwright** : `consoleErrors = 0`, `pageErrors = 0`, `failedRequests (>= 400) = 0`.

| Écran | Débord. H (`1440` / `1280`) | Toolbar tronquée | Footer visible (`px`) | Titres `h1/h2` `font-serif` | `tabular-nums` (DOM) | ARIA `tablist` / `tab` | Boutons icônes sans label | Inputs visibles sans label\* | Contrastes < AA (groupes) | Erreurs console / HTTP |
| --- | :---: | :---: | :---: | :---: | ---: | :---: | ---: | ---: | ---: | :---: |
| **Login** | `false` | — | — | — | — | `0 / 0` | 0 | 0 | 1 | `0 / 0` |
| **Dashboard — Cockpit** | `false / false` | 0 / 0 | Oui (`49px`) | `5 / 5` | 44 | `1 / 3` | 0 | 0 | 2 | `0 / 0` |
| **Dashboard — Agenda Réception** | `false / false` | 0 / 0 | Oui (`49px`) | `3 / 3` | 46 | `1 / 3` | 0 | 0 | 2 | `0 / 0` |
| **Réservations** | `false / false` | 0 / 0 | Oui (`49px`) | `2 / 2` | 29 | `1 / 2` | 0 | 0 | 2 | `0 / 0` |
| **Check-in & séjours** | `false / false` | 0 / 0 | Oui (`49px`) | `2 / 2` | 17 | `1 / 3` | 0 | 0 | 5 | `0 / 0` |
| **Housekeeping** | `false / false` | 0 / 0 | Oui (`49px`) | `5 / 5` | 98 | `1 / 2` | 0 | 0 | 3 | `0 / 0` |
| **Restaurant** | `false / false` | 0 / 0 | Oui (`49px`) | `2 / 2` | 27 | `1 / 2` | 0 | 0 | 2 | `0 / 0` |
| **Facturation** | `false / false` | 0 / 0 | Oui (`49px`) | `2 / 2` | 162 | `1 / 3` | 0 | 0 | 3 | `0 / 0` |
| **Entreprises** | `false / false` | 0 / 0 | Oui (`49px`) | `2 / 2` | 45 | `0 / 0` | 0 | **1** | 3 | `0 / 0` |
| **Reporting** | `false / false` | 0 / 0 | Oui (`49px`) | `3 / 3` | 26 / 62 | `1 / 5` | 0 | 0 | 3 / 5 | `0 / 0` |
| **Paramètres** | `false / false` | 0 / 0 | Oui (`49px`) | `3 / 3` | 15 | `1 / 6` | 0 | 0 | 3 | `0 / 0` |

*\*Note méthodologique* : `@base-ui/react/select` injecte un `<input type="text">` interne masqué visuellement (`1×1px`) pour la soumission de formulaire natif ; seuls les champs réellement interactifs visibles par l'utilisateur ont été comptabilisés ci-dessus (`CompaniesPage.tsx:350`).

### 2.2 Vérifications interactives : Fenêtre Flottante, Recherche Globale & Hiérarchie `z-index`

| Contrôle | Résultat Playwright / DOM | Verdict |
| --- | --- | :---: |
| **Fenêtre Flottante (`Réservations`)** | Ouverte via `button[aria-label="Fenêtres flottantes"]` → `[data-slot="floating-launcher-portal"]`. Rendue via `createPortal` dans `document.body` (hors `<main>` et `<header>`). Dimensions `720×560 px`, `bodyScrollWidth = 718 / bodyClientWidth = 718` (**0 débordement interne**), `docHorizontalOverflow = false`, **0 bouton icône sans label**, `zIndex = 31` (borné `30–39`, dock `z-[39]`). | **PASS** |
| **Recherche Globale (`Ctrl+K`)** | Ouverte au clavier (`Control+k`), portail `[data-slot="global-search-portal"]` directement dans `document.body` (`insideHeader = false`), conteneur `fixed inset-0 z-50`, boîte interne `role="dialog" aria-modal="true" aria-label="Recherche globale"`, focus automatique sur le champ de saisie (`inputFocused = true`), `horizontalOverflow = false`, fermeture par `Escape` (`closedByEscape = true`). | **PASS** |
| **Bouton Retour global** | Présent dans `<header>` après navigation (`visibleCount = 1`, `ariaCount = 1`). | **PASS** |
| **Hiérarchie `z-index`** | Fenêtres flottantes `30–39` (`FloatingWindowsHost.tsx`, mesuré `31`, dock `z-[39]`) **<** Modales / Dialogs / `GlobalSearch` / menus portail topbar `z-50` (`dialog.tsx`, `GlobalSearch.tsx:361`, `AppTopbar.tsx:171`, `NotificationCenter.tsx:220`) **<** Toasts `z-[70]` (`toast.tsx:59`) **<** Popups d'erreur critiques `z-[80]` (`AppNotificationPopup.tsx:116`). | **PASS** |

### 2.3 Scans statiques Charte Palace 5* & 100 % Halal

| Scan statique | Périmètre | Résultat | Verdict |
| --- | --- | --- | :---: |
| **Conformité 100 % Halal** (`vin`, `alcool`, `bière`, `cocktail`, `bar`, `porc`, `jambon`, `bacon`, `whisky`, `champagne`, `vodka`, `rhum`, `apéritif`, `sommelier`, `cave à vin`) | `frontend/src/` & `backend/src/` & `backend/prisma/` | **0 occurrence métier** (uniquement le composant graphique Recharts `<Bar>` et une variable de test `bar` dans `kpi-card.test.tsx`). | **PASS** |
| **Zéro `variant="link"`** | `frontend/src/` | **0 occurrence** | **PASS** |
| **Zéro `User #`** | `frontend/src/` | **0 occurrence** | **PASS** |
| **Typographie `font-serif` (`Playfair Display`)** | `frontend/src/` | **129 occurrences** (`frontend/index.html:10` + `frontend/src/index.css:9-10`) | **PASS** |
| **Alignement numérique `tabular-nums`** | `frontend/src/` | **446 occurrences** | **PASS** |
| **Portails & `fixed inset-0`** | `frontend/src/` | 5 occurrences (`dialog.tsx:32`, `AppNotificationPopup.tsx:116`, `GlobalSearch.tsx:361,365`, `AppSidebar.tsx:132` tiroir mobile). **0 `fixed inset-0` piégé** dans un conteneur `backdrop-blur` ou `transform` : tous les overlays desktop passent par `createPortal` (`document.body`). | **PASS** |

---

## 3. Problèmes classés par gravité

### BLOQUANT (0)

*Aucun problème bloquant détecté.*

---

### MAJEUR (1)

#### [MAJEUR-01] Contraste insuffisant (WCAG 1.4.3 AA) sur les surtitres or `#C29B59` sur fond sable `#FAF8F4` (`2.44:1` < `4.5:1`)
- **Écrans concernés** : Check-in & séjours, Housekeeping, Facturation, Entreprises, Reporting, Paramètres (et 76 occurrences de `text-[#C29B59]` dans `frontend/src/features/`).
- **Sélecteurs / Exemples mesurés dans le DOM** :
  - Check-in : `span` `"Réception & Accueil · Makarim Palace"` (`11px`, `rgb(194, 155, 89)` sur `rgb(250, 248, 244)` → **2.44:1**)
  - Housekeeping : `p` `"Exploitation hôtel · Gouvernance"` (`text-[11px] font-semibold tracking-widest text-[#C29B59] uppercase` → **2.44:1**)
  - Facturation : `span` `"Finance & Trésorerie · Makarim Palace"` (**2.44:1**)
  - Entreprises : `span` `"City Ledger · Comptes débiteurs B2B"` (**2.44:1**)
  - Reporting : `span` `"Direction financière & exploitation"` (**2.44:1**)
  - Paramètres : `span` `"Administration & Gouvernance"` (**2.44:1**)
- **Correction attendue** : Introduire un token or texte accessible sur fond clair (ex. `--gold-text: #7B5E2A`, ratio **5.6:1** sur `#FAF8F4`, ou `#80632C`, ratio **5.1:1**) pour tous les textes `text-[#C29B59]` posés sur fond clair (`#FAF8F4` / `#FFFFFF`), en réservant `#C29B59` aux bordures, filets, puces décoratives et textes sur fond Bleu Nuit `#1E2D6B`.

---

### MINEUR (3)

#### [MINEUR-01] Contraste insuffisant (`3.59:1`–`3.63:1`) sur les textes secondaires gris `#7A8294` / `#7B8394` sur fond `#FAF8F4`
- **Écrans / Fichiers concernés** :
  - Global (tous les écrans) : `frontend/src/components/layout/AppFooter.tsx:24` — `<p className="text-[11px] text-[#7A8294] tabular-nums">` (`"© 2026 Hôtel Makarim — Exploitation Palace"`, ratio mesuré **3.63:1** < `4.5:1`).
  - Page de connexion : `frontend/src/features/auth/pages/LoginPage.tsx` — `<p className="mt-5 text-center text-[11px] text-[#7B8394]">` (`"Hôtel Makarim · Système de Gestion Hôtelière…"`, ratio mesuré **3.59:1** < `4.5:1`).
- **Correction attendue** : Remplacer `#7A8294` / `#7B8394` par `#535C6E` ou `#5A6275` (ratio **≥ 5.8:1** sur `#FAF8F4`, déjà utilisé sur la partie gauche de `AppFooter.tsx`).

#### [MINEUR-02] Contraste légèrement sous le seuil AA (`3.91:1`–`4.30:1`) sur le libellé de catégorie topbar `#8C7242` et deux badges or `#9A7738` dans Check-in
- **Écrans / Fichiers concernés** :
  - Topbar globale (`frontend/src/components/layout/AppTopbar.tsx`) : libellé de catégorie en `text-[#8C7242]` (`10.5px` sur `#FAF8F4` → ratio **4.30:1**, seuil `4.5:1`).
  - Check-in (`frontend/src/features/checkin/`) : `"Walk-in express"` (`#9A7738` sur `#FFFFFF` → **4.14:1**) et pill `"2 fiches de police à compléter"` (`#9A7738` sur `#FAF8F4` → **3.91:1**).
- **Correction attendue** : Assombrir légèrement ces deux nuances d'or texte vers `#7B5E2A` (ratio **≥ 5.6:1** sur `#FAF8F4` et **≥ 6.0:1** sur `#FFFFFF`).

#### [MINEUR-03] Champ de recherche sans label accessible dans la page Entreprises (WCAG 1.3.1 / 4.1.2)
- **Écran / Fichier concerné** : Entreprises — `frontend/src/features/companies/pages/CompaniesPage.tsx:350` (`<Input placeholder="Rechercher entreprise ou ICE…" />`).
- **Problème** : Le champ ne possède ni `<label htmlFor>`, ni `aria-label`, ni `aria-labelledby` (le `placeholder` seul ne constitue pas un nom accessible fiable selon WCAG 2.1 AA).
- **Correction attendue** : Ajouter `aria-label="Rechercher une entreprise ou un ICE"` sur le composant `<Input>`.

---

### INFO (2)

#### [INFO-01] Chargement externe de `Playfair Display` (Google Fonts) en environnement isolé
- **Fichier** : `frontend/index.html:10`
- **Observation** : En navigation headless sans accès externe à `fonts.googleapis.com`, `document.fonts` rapporte `playfairLoaded = false` et bascule proprement sur la police de repli `Georgia, serif`.
- **Recommandation** : Auto-héberger les fontes `.woff2` (via `@fontsource/playfair-display` ou `frontend/public/fonts/`) afin de garantir la typographie Palace 5* même sur un réseau local hôtelier déconnecté d'Internet.

#### [INFO-02] Cohérence des rôles `tablist` et focus clavier
- **Observation** : Tous les modules multi-onglets exposent correctement `role="tablist"` et `role="tab"`. La sidebar (`AppSidebar.tsx:237`) applique `focus-visible:ring-2 focus-visible:ring-[#C29B59]/50` au clavier ; sur fond Bleu Nuit `#1E2D6B`, renforcer l'opacité de l'anneau à `focus-visible:ring-[#C29B59]` (100 % au lieu de 50 %) améliorerait encore la visibilité du focus clavier (WCAG 2.4.7).
