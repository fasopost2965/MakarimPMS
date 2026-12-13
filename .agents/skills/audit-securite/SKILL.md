---
name: audit-securite
description: >-
  Audit de sécurité offensive et défensive pour MakarimPMS, strictement limité
  à localhost / staging (OWASP Top 10, JWT/cookies httpOnly, CSRF, RBAC,
  chiffrement AES-256-GCM, injections, en-têtes HTTP, exposition de secrets).
  Produit un rapport Markdown avec score /100 et problèmes classés par gravité.
---

# Skill — Audit Sécurité & Attaquant Contrôlé (`audit-securite`)

## Périmètre strict (non négociable)
- **Cibles autorisées uniquement** : `http://localhost:3100`, `http://localhost:5173` (ou environnement de staging explicitement désigné) et le code source local.
- **Interdit** : toute attaque contre un domaine de production, toute exfiltration de secrets réels, toute action destructive sur la base de données.

## Axes de contrôle obligatoires (100 points)
1. **Authentification & Sessions (25 pts)** : cookies `httpOnly` / `SameSite`, protection CSRF double-submit, rotation/révocation refresh tokens, `forgot-password` sans fuite de token, garde `assertStrongSecrets`.
2. **Contrôle d'accès RBAC & Isolation (25 pts)** : vérification `401` sans auth, `403` sur rôle restreint (ex. Réception/Restaurant tentant d'accéder à `reporting`, `parameters`, `audit`, `users`), isolation stricte de `/reporting/agent-activity/me` (impossibilité de forger `userId`), absence de contournement IDOR.
3. **Protection des données & Injections (25 pts)** : chiffrement `Guest.pieceIdentite` (AES-256-GCM), validation DTOs (`class-validator`, `whitelist: true`), résistance SQLi/XSS/path traversal/CSV formula injection, absence de secrets hardcodés.
4. **Durcissement HTTP & Surface d'exposition (25 pts)** : Helmet, CORS strict, rate limiting (`@nestjs/throttler`), gestion d'erreurs sans stack trace en prod, conformité dépendances critiques.

## Format de rapport obligatoire (Markdown)
- **En-tête** : Date, Cible (`localhost`), Version/Commit, **Score final : XX / 100**.
- **Tableau des scores par axe**.
- **Preuves d'attaques contrôlées** (commandes `curl`/tests exécutés sur `localhost` et réponses HTTP observées).
- **Problèmes classés par gravité** :
  - `BLOQUANT` (empêche le Go-Live)
  - `MAJEUR` (à corriger avant ou juste après mise en prod contrôlée)
  - `MINEUR` (amélioration recommandée)
  - `INFO` (constat / bonne pratique)
  Chaque entrée indique : ID, Gravité, Fichier/Endpoint, Preuve, Remédiation concrète.
