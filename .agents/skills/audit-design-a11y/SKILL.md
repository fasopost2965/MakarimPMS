---
name: audit-design-a11y
description: >-
  Audit Design Palace 5*, Ergonomie & Accessibilité (WCAG 2.1 AA) pour MakarimPMS :
  cohérence visuelle Bleu/Or/Sable, conformité 100 % Halal, navigation clavier,
  ARIA/contrastes, portails & hiérarchie z-index (fenêtres flottantes/modales/toasts),
  responsive et absence de scroll infini ou chevauchements. Produit un rapport Markdown
  avec score /100 et problèmes classés par gravité.
---

# Skill — Audit Design Palace 5* & Accessibilité (`audit-design-a11y`)

## Axes de contrôle obligatoires (100 points)
1. **Accessibilité WCAG 2.1 AA (30 pts)** : navigation clavier (`Tab`, `Escape`, `Enter`), focus visible, rôles ARIA (`dialog`, `alertdialog`, `tablist`, `tab`, `tabpanel`), labels de formulaires (`htmlFor`/`aria-label`), contrastes texte/fond ≥ 4.5:1.
2. **Cohérence Visuelle Palace 5* & Charte 100 % Halal (25 pts)** : `Playfair Display` (`font-serif`), palette `#1E2D6B` / `#C29B59` / `#E6E0D4` / `#FAF8F4`, `tabular-nums`, footer global respirant, zéro `variant="link"`, zéro `User #`, zéro terme non-Halal.
3. **Layout, Portails, Z-Index & Fenêtres Flottantes (25 pts)** : aucun débordement horizontal, aucune troncature dans les toolbars (`720px` et `1440px`), hiérarchie `z-index` respectée (`30–39` flottantes < `50` modales < `70` toasts < `80` popups), zéro `fixed inset-0` piégé dans un conteneur `backdrop-blur` ou `transform`.
4. **Ergonomie Métier & Zéro Scroll Infini (20 pts)** : pagination/conteneurs bornés sur listes longues, boutons Retour/Navigation clairs, états vides/erreurs/chargement explicites, fluidité des parcours réception & direction.

## Format de rapport obligatoire (Markdown)
- **En-tête** : Date, Cible (`http://localhost:5173`), Commit, **Score final : XX / 100**.
- **Tableau des scores par axe** + **Preuves navigateur / DOM** (Playwright headless sur `localhost:5173` : résolutions desktop `1440×900` & fenêtre flottante `720px`, vérifications console errors, contrastes, ARIA, débordements).
- **Problèmes classés par gravité** (`BLOQUANT`, `MAJEUR`, `MINEUR`, `INFO`) avec écran, sélecteur/fichier et correction attendue.
