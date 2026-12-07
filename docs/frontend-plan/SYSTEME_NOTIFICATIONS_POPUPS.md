# Système unifié de Notifications & Popups — MakarimPMS

Ce document décrit l'architecture, la taxonomie, la stratégie d'interception API et les règles d'intégration UI du **Système unifié de Notifications & Popups** de MakarimPMS (Hôtel Makarim Tétouan — Charte Palace 5*, 100 % Halal).

---

## 1. Architecture d'ensemble

Le système repose sur un **bus central unique** (`frontend/src/lib/app-notifications.ts`) qui orchestre trois surfaces complémentaires sans jamais imposer de contexte React supplémentaire aux appelants :

1. **`toastManager` + `<Toaster />`** (`frontend/src/components/ui/toast.tsx`) : affiche les notifications transitoires (toasts Palace 5*) en bas à droite de l'écran et monte automatiquement `<AppNotificationPopup />`.
2. **`<AppNotificationPopup />`** (`frontend/src/components/ui/AppNotificationPopup.tsx`) : popup modale critique rendue via `createPortal(..., document.body)` pour les incidents bloquants ou les alertes actionnables, avec détails techniques repliables.
3. **`<NotificationCenter />`** (`frontend/src/components/layout/NotificationCenter.tsx`) : cloche du bandeau supérieur offrant deux onglets bornés — **Alertes** (maintenance urgente, stock bas, échecs d'envoi) et **Journal de session** (historique des notifications récentes issues du bus, réouvrables en popup au clic).

```mermaid
flowchart LR
  A["Composants & Formulaires"] --> B["app-notifications.ts\n(Bus central + déduplication 2500 ms\n+ historique 50 entrées)"]
  C["api-client.ts\n(Interception HTTP & Réseau)"] --> B
  B --> D["toastManager / <Toaster />\n(Toasts Palace 5*, z-[70])"]
  B --> E["<AppNotificationPopup />\n(Modale createPortal, z-[80])"]
  B --> F["<NotificationCenter />\n(Onglet Journal de session, z-50)"]
  F -- "Clic sur une entrée" --> E
```

### Fichiers clés

| Fichier | Rôle |
| --- | --- |
| `frontend/src/lib/app-notifications.ts` | Bus central (`notifySuccess`, `notifyInfo`, `notifyWarning`, `notifyError`, `notifyApiError`, `showNotificationPopup`, `dismissNotificationPopup`, `getNotificationHistory`, `clearNotificationHistory`, `subscribeNotifications`). |
| `frontend/src/lib/api-client.ts` | Interception automatique des erreurs HTTP et réseau vers `notifyApiError`, avec garde-fou `silent?: boolean`. |
| `frontend/src/components/ui/toast.tsx` | Rendu Palace 5* des toasts (`success`, `info`, `warning`, `error`), `z-[70]`, et montage global de `<AppNotificationPopup />`. |
| `frontend/src/components/ui/AppNotificationPopup.tsx` | Popup modale critique via `createPortal(..., document.body)`, `z-[80]`, détails techniques repliables et bouton d'action optionnel. |
| `frontend/src/components/layout/NotificationCenter.tsx` | Centre de notifications du bandeau avec onglet *Journal de session*, bouton *Effacer* et réouverture en popup. |

---

## 2. Taxonomie des 5 niveaux

Chaque retour utilisateur doit utiliser le niveau strictement adapté à son impact opérationnel :

| Niveau | Helper | Surface | Usage recommandé |
| --- | --- | --- | --- |
| **`success`** | `notifySuccess(title, opts)` | Toast (bordure émeraude + icône `CheckCircle2`) | Confirmation d'une action réussie (*Réservation confirmée*, *Paiement encaissé*, *Réassort enregistré*). |
| **`info`** | `notifyInfo(title, opts)` | Toast (bordure Bleu Makarim `#1E2D6B` + icône `Info`) | Information neutre de suivi (*Synchronisation effectuée*, *Export CSV lancé*). |
| **`warning`** | `notifyWarning(title, opts)` | Toast (bordure Or Makarim `#C29B59` + icône `AlertTriangle`) | Anomalie métier récupérable ou contrôle refusé (*Données invalides*, *Accès refusé*, *Conflit détecté*). |
| **`error`** | `notifyError(title, opts)` | Toast (bordure destructive + icône `XCircle`) | Échec d'une opération nécessitant l'attention de l'agent (*Impression impossible*, *Action refusée*). |
| **`popup`** | `showNotificationPopup(payload)` ou `notifyError(..., { asPopup: true })` | Modale bloquante/actionnable (`z-[80]`) | Incident serveur (`HTTP 5xx`), coupure réseau (`status: 0`), alerte critique ou réouverture détaillée depuis le *Journal de session*. |

---

## 3. Stratégie d'interception automatique dans `api-client.ts`

Toute requête passant par `apiRequest` (et `apiRequestBlob`) bénéficie automatiquement de la remontée d'erreurs vers `notifyApiError(status, message, path)`, selon les règles suivantes :

| Cas intercepté | Comportement `api-client.ts` | Niveau & Surface déclenchés |
| --- | --- | --- |
| **401 + refresh réussi** | Rejoue silencieusement la requête initiale | **Aucune notification** (transparent pour l'agent). |
| **401 + refresh échoué** | Déclenche `onAuthFailure()` et lève `Error` | `warning` — *Session expirée* (toast). |
| **400 / 422 (Validation)** | Lève `ApiError` avec messages NestJS joints | `warning` — *Données invalides* (toast). |
| **403 (RBAC)** | Lève `ApiError` | `warning` — *Accès refusé* (toast). |
| **404 (Introuvable)** | Lève `ApiError` | `warning` — *Élément introuvable* (toast). |
| **409 (Conflit métier)** | Lève `ApiError` (préserve `code` & `details`) | `warning` — *Conflit détecté* (toast). |
| **5xx (Erreur serveur)** | Lève `ApiError` | `error` — *Incident serveur* (**toast + popup critique** avec détails techniques repliables). |
| **Coupure réseau / Hors-ligne** | Lève l'erreur `fetch` initiale | `error` — *Connexion au serveur impossible* (**toast + popup critique**). |
| **`AbortError`** | Lève l'erreur sans notifier | **Aucune notification** (annulation volontaire d'un composant démonté ou d'une recherche). |
| **`{ silent: true }`** | Lève l'erreur sans appeler `notifyApiError` | **Aucune notification** (contrôles de fond, polling, déconnexion best-effort `logoutRequest`). |

### Règle sur `silent: true`
Passer `{ silent: true }` uniquement pour :
- Les requêtes de fond / polling automatique (ex. rafraîchissement silencieux de compteurs).
- Les vérifications optimistes où l'écran gère déjà un état alternatif dédié.
- Les appels best-effort comme `logoutRequest()`.

---

## 4. Hiérarchie des couches `z-index` et Portails

Pour éviter tout recouvrement ou piégeage de `position: fixed` dans un ancêtre avec `backdrop-blur` ou `transform` :

| Couche | `z-index` | Composants concernés | Portail obligatoire |
| --- | --- | --- | --- |
| Fenêtres flottantes & Dock | `z-[30]` à `z-[39]` | Fenêtres multi-tâches, dock bas de page | `createPortal(..., document.body)` |
| Modales & Popovers | `z-50` | `<FormModal>`, `<Dialog>`, `<GlobalSearch>`, `<NotificationCenter>` | `createPortal(..., document.body)` |
| **Toasts transitoires** | **`z-[70]`** | `<Toaster />` (`ToastPrimitive.Viewport`) | `ToastPrimitive.Portal` |
| **Popups critiques** | **`z-[80]`** | `<AppNotificationPopup />` | `createPortal(..., document.body)` |

---

## 5. Déduplication anti-spam et Journal de session

- **Anti-spam (2500 ms)** : deux appels identiques (même tuple `severity + title + description`) dans une fenêtre de `2500 ms` sont automatiquement fusionnés (le doublon est ignoré). Passer `{ skipDedupe: true }` pour forcer l'émission.
- **Historique de session** : les 50 dernières notifications sont conservées en mémoire de session et consultables dans `<NotificationCenter />` → onglet **Journal de session**.
  - Chaque ligne affiche l'icône de sévérité, le titre, un extrait de description et l'heure (`tabular-nums`).
  - Un clic sur une ligne rouvre son détail complet dans `<AppNotificationPopup />` sans dupliquer l'entrée.
  - Le bouton **Effacer** vide l'historique courant et réinitialise la table de déduplication.

---

## 6. Exemples d'utilisation pour les développeurs

### Confirmation d'action réussie
```ts
import { notifySuccess } from '@/lib/app-notifications';

notifySuccess('Réservation confirmée', {
  description: 'Suite Atlas (Chambre 204) réservée du 12 au 15 mai.',
});
```

### Avertissement métier (ex. stock Mini-POS)
```ts
import { notifyWarning } from '@/lib/app-notifications';

notifyWarning('Stock bas en cuisine', {
  description: 'Thé à la menthe : 3 boîtes restantes avant rupture.',
});
```

### Erreur critique avec popup et action de reprise
```ts
import { notifyError } from '@/lib/app-notifications';

notifyError('Clôture de caisse interrompue', {
  description: 'Le reçu de clôture n’a pas pu être validé par le serveur.',
  details: 'Module : Caisse Réception\nÉtape : Validation du solde final',
  status: 503,
  asPopup: true,
  action: {
    label: 'Réessayer la clôture',
    onClick: () => void retryCashClosing(),
  },
});
```

### Appel API silencieux en tâche de fond
```ts
import { apiRequest } from '@/lib/api-client';

const pending = await apiRequest('/reservations/12/self-checkin-pending', {
  silent: true,
});
```
