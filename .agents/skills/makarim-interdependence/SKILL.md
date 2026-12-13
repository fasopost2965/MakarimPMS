---
name: makarim-interdependence
description: >-
  Charte qualité transversale et protocole d'audit d'interdépendances pour MakarimPMS
  (Hôtel Makarim Tétouan — 100 % Halal, Design Palace 5*, zéro scroll infini,
  modales/portails sûrs, traduction FR intégrale et vérification cross-écrans).
  Activer avant toute création ou modification d'écran, de composant partagé,
  d'API ou de PDF dans MakarimPMS.
---

# MakarimPMS — Charte Transversale & Protocole d'Interdépendance

L'objectif de ce skill est **d'éliminer les allers-retours** : chaque fois qu'un défaut ou une amélioration est identifié sur un écran, il faut immédiatement vérifier si d'autres écrans ou modules du projet présentent le même schéma et les corriger en cohérence.

---

## 1. Règles Métier Non Négociables (Hôtel Makarim — 100 % Halal)

- **Politique 100 % Halal stricte** : l'établissement est un hôtel sans alcool ni porc.
  - **INTERDIT** dans tout le codebase (UI, placeholders, exemples, presets Mini-POS, seeds Prisma, PDF, tests, documentation) : toute mention d'alcool, vin, bière, champagne, whisky, vodka, cocktail alcoolisé, spiritueux, bar alcoolisé, porc, jambon, etc.
  - Privilégier des exemples marocains Palace authentiques : *Thé à la menthe, Jus d'orange frais, Tajine, Petit-déjeuner Palace, Room Service, Table terrasse, sans sucre, allergie noix*.
- **Conformité ADR-005 (Audit & Motif)** :
  - Motif obligatoire (≥ 10 car.) **uniquement** sur les actes financiers, fiscaux, légaux ou anti-fraude (annulations, avoirs, remises manuelles, taxes, ICE/IF/RC/DGI, rôles critiques, blacklist).
  - Motif **optionnel** (auto-renseigné côté serveur si vide) sur les réglages cosmétiques, coordonnées et textes de modèles de notifications.
  - **Zéro `User #N`** dans l'interface : toujours résoudre `nom` + `role.nom` côté backend.
  - **Zéro clé JSON technique anglaise** visible (`checkedOutCount`, `errorsCount`, etc.) : toujours passer par `audit-field-labels.ts` ou des libellés métier 100 % français.

---

## 2. Règles UI / UX Palace 5* & Anti-Bugs Structurels

1. **Portails obligatoires pour toute modale/overlay lancée depuis le `<header>` ou un conteneur `backdrop-blur` / `transform`** :
   - Un ancêtre avec `backdrop-filter` (`backdrop-blur-*`) ou `transform` crée un *CSS containing block* qui piège `position: fixed` à l'intérieur du bandeau !
   - Toujours rendre les palettes (`GlobalSearch`), modales et fenêtres flottantes via `createPortal(..., document.body)` avec un `z-index` dédié (`z-50` pour overlays/modales, `z-40` pour fenêtres flottantes & dock).
2. **Zéro scroll vertical infini** :
   - Toute vue longue (Paramètres, Reporting, Stock, Notifications, Groupes, Night Audit) doit être structurée en **onglets métiers** ou **split-pane à scrolls indépendants**.
   - Tout tableau pouvant dépasser 31 lignes (ex. Prévision d'occupation annuelle, Clients, Mouvements Stock, Historique Audit/Night Audit) doit proposer une **agrégation** (ex. *Par mois / Par jour*), une **pagination** (25 lignes/page) ou un **conteneur borné** (`max-h-[...] overflow-y-auto`).
3. **Charte visuelle Palace 5*** :
   - En-têtes de page en `Playfair Display` (`font-serif`), palette Bleu Makarim `#1E2D6B`, Or `#C29B59`, bordures `#E6E0D4`, chiffres alignés en `tabular-nums`.
   - Zéro `variant="link"` sur `<Button>`, zéro libellé interne (`Lot B4`, `Sprint 001`, etc.) visible à l'écran.
   - Modales de saisie unifiées via `<FormModal>`, cartes de synthèse via `<KpiCard>`.
4. **PDF Officiels** :
   - Tous les PDF (factures clients, entreprises, groupes nominatifs, relevés) doivent utiliser `backend/src/common/pdf/makarim-pdf-theme.ts`.

---

## 3. Protocole Systématique d'Interdépendance (Avant chaque livraison)

Avant de considérer une modification terminée, poser systématiquement ces **5 questions** :

1. **Même bug ailleurs ?** — Si j'ai corrigé un `fixed inset-0` dans un composant du header, vérifier `NotificationCenter`, `AppTopbar`, `AppSidebar` et tous les menus déroulants.
2. **Même problème de volumétrie ailleurs ?** — Si j'ai borné/paginé un tableau (ex. Yield annuel), vérifier les autres tableaux de la même famille (Registre de Police, Main Courante, Historique Night Audit, Rooming List Groupes).
3. **Même besoin côté Agent & Direction ?** — Quand une statistique ou un historique est créé pour la Direction, vérifier s'il doit aussi exister en version personnelle pour l'agent connecté (et réciproquement).
4. **Cohérence des permissions RBAC** — Tout nouvel endpoint backend doit déclarer explicitement ses guards (`JwtAuthGuard`, et `@RequirePermission(...)` ou accès strictement borné à `req.user.id` pour les vues `/me`).
5. **Gate automatisé obligatoire** :
   ```bash
   # 1. Scan Halal (doit retourner 0 occurrence)
   grep -rniE "alcool|alcohol|bière|biere|whisky|vodka|champagne|porc|jambon|spiritueux|liqueur" frontend/src backend/src

   # 2. Scan conformité UI (doit retourner 0 occurrence)
   grep -rn 'variant="link"' frontend/src/
   grep -rn 'User #' frontend/src/ --include="*.tsx"

   # 3. Builds & Tests
   cd backend && npm run build && npm test
   cd frontend && npm run build && npx vitest run <fichiers impactés>
   ```
