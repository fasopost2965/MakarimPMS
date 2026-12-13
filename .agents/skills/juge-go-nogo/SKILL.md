---
name: juge-go-nogo
description: >-
  Juge impartial GO / NO-GO pour la mise en production de MakarimPMS. Synthétise
  les rapports d'audits (Sécurité, Fonctionnel, Design/A11y, Déploiement VPS,
  Avocat du Diable), calcule le score pondéré /100, applique les règles de veto
  et rend un verdict exécutif GO, GO SOUS RÉSERVES ou NO-GO.
---

# Skill — Juge GO / NO-GO (`juge-go-nogo`)

## Pondération officielle du score global (/100)
- **Sécurité (`audit-securite`)** : **30 %**
- **Fonctionnel (`audit-fonctionnel`)** : **25 %**
- **Déploiement VPS (`audit-deploiement-vps`)** : **20 %**
- **Design & Accessibilité (`audit-design-a11y`)** : **15 %**
- **Résilience / Avocat du Diable** : **10 %**

## Règles de veto (non négociables)
- **NO-GO** automatique si :
  - Au moins **1 problème `BLOQUANT`** reste ouvert dans n'importe quel rapport ; OU
  - Score `audit-securite` < **75 / 100** ; OU
  - Score `audit-fonctionnel` < **75 / 100** ; OU
  - Score global pondéré < **75 / 100**.
- **GO SOUS RÉSERVES** si :
  - **0 problème `BLOQUANT`**, score global **≥ 75 / 100**, mais présence de problèmes `MAJEUR` ou d'actions manuelles pré-bascule (ex. validation Direction, contrôle Certbot sur VPS, purge J2).
- **GO** si :
  - **0 `BLOQUANT`**, **0 `MAJEUR`** non mitigé, tous les axes ≥ **85 / 100**, score global ≥ **85 / 100**.

## Format de rapport obligatoire (Markdown)
1. **Verdict Exécutif** en tête de document (`# VERDICT : GO | GO SOUS RÉSERVES | NO-GO` + **Score Global Pondéré : XX / 100**).
2. **Tableau de synthèse** des 5 rapports (Score, Nb Bloquants, Nb Majeurs, Nb Mineurs, Lien vers le rapport).
3. **Liste consolidée et dédupliquée des problèmes** triés par gravité (`BLOQUANT` → `MAJEUR` → `MINEUR`).
4. **Arbitrage de l'Avocat du Diable** (objections retenues vs écartées avec justification).
5. **Plan de remédiation séquencé** (ce qui doit être corrigé AVANT merge/déploiement vs ce qui peut être planifié post-Go-Live).
