# Intégration Booking.com & Channel Manager — MakarimPMS

> **Statut :** Documenté pour implémentation ultérieure (non bloquant pour la mise en production comptoir).  
> **Fondations déjà en base :** `ChannelRoomMapping` et `ChannelReservationImport` dans [schema.prisma](../../backend/prisma/schema.prisma) (idempotence garantie sur `(canal, otaReservationId)`).

---

## 1. Principe fondamental : votre compte Booking.com Extranet

Votre compte **Booking.com Extranet** actuel est **conservé intégralement** (classement, avis, tarifs, contrats, commissions).  
Booking.com n'ouvrant plus son API *Connectivity* directe aux PMS indépendants non certifiés, la connexion se fait selon deux options progressives :

| Critère | Option A — Synchro iCal (Direct Extranet) | Option B — Channel Manager certifié *(Recommandé)* |
| :--- | :--- | :--- |
| **Fournisseur pont** | Aucun (URL `.ics` native Booking Extranet) | **Channex.io** (~1–2 $/ch./mois), Beds24 ou WuBook |
| **Disponibilités** | Blocage dates (15–60 min de latence) | **Temps réel 2-way** (< 10 sec) |
| **Tarifs & Restrictions** | Non (gestion manuelle sur Booking) | **Oui** (BAR, MinLOS, Stop-Sell depuis MakarimPMS) |
| **Import réservations** | Dates + résumé basique uniquement | **Complet** (client, montants, taxes, carte virtuelle, annulations) |
| **Multi-OTA** | Booking seul (ou iCal par OTA) | Booking.com + Expedia + Airbnb + Agoda simultanément |
| **Risque surréservation** | Moyen en haute saison | Quasi nul |
| **Effort d'intégration** | 1 à 2 jours | 5 à 7 jours |

---

## 2. Architecture cible — Option B (Pont Channex.io recommandé)

```
Booking.com Extranet (Compte Hôtel Makarim)
        ▲  ▼  (Connexion certifiée Booking Connectivity)
   Channex.io (API REST + Webhooks temps réel)
        ▲  ▼  (Clé API + Signature HMAC)
MakarimPMS Backend (`ChannelManagerModule`)
  ├── Push ARI (Disponibilités, Tarifs, Restrictions) → Channex
  ├── Webhook Réservation / Modification / Annulation ← Channex
  ├── Mapping types de chambres (`ChannelRoomMapping`)
  └── Idempotence import (`ChannelReservationImport`) → `Reservation`
```

### Configuration côté Booking.com Extranet (5 minutes)
1. Se connecter à **admin.booking.com** (Extranet Hôtel Makarim).
2. Aller dans **Compte → Fournisseur de connectivité**.
3. Rechercher et autoriser le pont retenu (ex. **Channex**).
4. Valider la demande de liaison côté Channex et mapper les catégories de chambres Booking ↔ `RoomType` MakarimPMS.

---

## 3. Plan d'implémentation phasé (quand on l'attaquera)

### Phase 1 — Quick Win iCal (optionnel, 1–2 jours)
- Endpoint public sécurisé par token : `GET /api/channel-manager/ical/:roomTypeId.ics` (export des réservations MakarimPMS vers Booking).
- Cron toutes les 15 min : import du flux `.ics` Booking dans `ChannelReservationImport` (création de blocage / pré-réservation).

### Phase 2 — Vraie synchro 2-way via Channex.io (5–7 jours)
1. **Paramétrage UI (`Paramètres → Canaux OTA`)** : saisie clé API Channex, ID propriété, mapping `RoomType` ↔ `externalRoomTypeId`.
2. **Webhook sécurisé (`POST /api/channel-manager/webhooks/channex`)** :
   - Vérification signature HMAC + idempotence via `ChannelReservationImport`.
   - Création / modification / annulation automatique dans `Reservation` (avec `canal = 'BOOKING'`).
   - Notification temps réel à la réception + entrée dans `AuditLog`.
3. **Push ARI automatique (Event-driven)** :
   - Sur chaque création/annulation/check-out/changement de chambre/modification de tarif saisonnier → recalcul de l'inventaire disponible par `RoomType` et push vers Channex (file BullMQ avec retry exponentiel).
4. **Journal de synchronisation & alertes** :
   - Écran de suivi des derniers push/imports et bouton « Resynchroniser l'inventaire ».

---

## 4. Points de vigilance métier (Maroc)
- **Taxes de séjour (TPT + TS 4,30 MAD/pers/nuit)** : vérifier sur Booking si la taxe de séjour est paramétrée *en supplément à régler sur place* (recommandé au Maroc) pour éviter le double calcul à l'import.
- **Facturation B2C vs Commission Booking** : la facture client CGI Art. 145 reste émise sur le montant brut payé par le client ; la commission Booking est comptabilisée en charge fournisseur séparée.
