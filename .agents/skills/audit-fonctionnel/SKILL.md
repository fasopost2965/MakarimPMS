---
name: audit-fonctionnel
description: >-
  Audit fonctionnel de bout en bout (E2E métier) pour MakarimPMS : réservations,
  check-in/out, fiche de police DGSN, extras restaurant 100 % Halal, facturation
  CGI Art. 145 & avoirs, B2B City Ledger, clôture de nuit, reporting et cohérence
  des routes API. Produit un rapport Markdown avec score /100 et problèmes par gravité.
---

# Skill — Audit Fonctionnel Métier (`audit-fonctionnel`)

## Axes de contrôle obligatoires (100 points)
1. **Cycle Réception & Séjour (25 pts)** : création réservation, Agenda Réception, check-in / walk-in, changement de chambre, prolongation, check-out bloqué si solde impayé (`409`), cohérence des 3 étages (`Room.etage`).
2. **Conformité DGSN & Exploitation (20 pts)** : fiche de police (template, sélecteur pays, co-occupants 1-to-N, PDF officiel, CSV UTF-8 BOM), Housekeeping par vrais étages, Maintenance & photos, Restaurant 100 % Halal.
3. **Intégrité Financière & B2B (30 pts)** : ventilation TTC/HT/TVA 10 %/20 %/TPT+TS (`CGI Art. 145`), facture PDF sans chevauchement, avoirs sans altération de facture émise, B2B ICE 15 chiffres, règlement B2B, relevé de compte.
4. **Pilotage, Reporting & Fiabilité Technique (25 pts)** : Night Audit, Reporting Directeur (5 onglets dont Performance par Agent), Yield annuel paginé, Recherche Globale deep-link, Notifications/Popups d'erreur, suites tests unitaires/E2E.

## Format de rapport obligatoire (Markdown)
- **En-tête** : Date, Périmètre testé (`localhost:5173` & `localhost:3100`), Commit, **Score final : XX / 100**.
- **Matrice des scénarios vérifiés** (scénario, méthode : Playwright / API / Vitest / Jest, résultat PASS/FAIL).
- **Problèmes classés par gravité** (`BLOQUANT`, `MAJEUR`, `MINEUR`, `INFO`) avec reproduction exacte et fichier/route concerné.
