import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toastManager } from '@/components/ui/toast';
import {
  NOTIFICATION_DEDUPE_WINDOW_MS,
  clearNotificationHistory,
  dismissNotificationPopup,
  getActiveNotificationPopup,
  getNotificationHistory,
  notifyApiError,
  notifyError,
  notifyInfo,
  notifySuccess,
  notifyWarning,
  showNotificationPopup,
  subscribeNotifications,
} from './app-notifications';
import { apiRequest } from './api-client';

describe('app-notifications — Bus central de notifications et popups', () => {
  beforeEach(() => {
    clearNotificationHistory();
    dismissNotificationPopup();
    toastManager.close();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearNotificationHistory();
    dismissNotificationPopup();
    toastManager.close();
  });

  it('enregistre dans l’historique et déclenche un toast pour chaque sévérité', () => {
    const addSpy = vi.spyOn(toastManager, 'add');

    const s = notifySuccess(
      'Réservation confirmée',
      'Chambre 204 — Suite Atlas',
    );
    const i = notifyInfo('Synchronisation effectuée');
    const w = notifyWarning(
      'Stock bas',
      'Thé à la menthe : 3 boîtes restantes',
    );
    const e = notifyError(
      'Impression impossible',
      'Imprimante réception hors-ligne',
    );

    expect(s?.severity).toBe('success');
    expect(i?.severity).toBe('info');
    expect(w?.severity).toBe('warning');
    expect(e?.severity).toBe('error');

    expect(addSpy).toHaveBeenCalledTimes(4);
    expect(addSpy).toHaveBeenNthCalledWith(1, {
      title: 'Réservation confirmée',
      description: 'Chambre 204 — Suite Atlas',
      type: 'success',
    });
    expect(addSpy).toHaveBeenNthCalledWith(4, {
      title: 'Impression impossible',
      description: 'Imprimante réception hors-ligne',
      type: 'error',
    });

    const history = getNotificationHistory();
    expect(history).toHaveLength(4);
    expect(history[0].title).toBe('Impression impossible');
    expect(history[3].title).toBe('Réservation confirmée');
  });

  it('déduplique les notifications identiques dans la fenêtre de 2500 ms', () => {
    vi.useFakeTimers();
    const addSpy = vi.spyOn(toastManager, 'add');

    const first = notifyWarning('Conflit détecté', 'Chambre 105 déjà occupée');
    const duplicate = notifyWarning(
      'Conflit détecté',
      'Chambre 105 déjà occupée',
    );
    const differentDesc = notifyWarning(
      'Conflit détecté',
      'Chambre 106 déjà occupée',
    );

    expect(first).not.toBeNull();
    expect(duplicate).toBeNull();
    expect(differentDesc).not.toBeNull();
    expect(addSpy).toHaveBeenCalledTimes(2);
    expect(getNotificationHistory()).toHaveLength(2);

    vi.advanceTimersByTime(NOTIFICATION_DEDUPE_WINDOW_MS + 10);

    const afterWindow = notifyWarning(
      'Conflit détecté',
      'Chambre 105 déjà occupée',
    );
    expect(afterWindow).not.toBeNull();
    expect(addSpy).toHaveBeenCalledTimes(3);
    expect(getNotificationHistory()).toHaveLength(3);
  });

  it('permet de contourner la déduplication avec skipDedupe: true', () => {
    const first = notifyInfo('Rappel réception', {
      description: 'Arrivée VIP dans 10 min',
    });
    const forced = notifyInfo('Rappel réception', {
      description: 'Arrivée VIP dans 10 min',
      skipDedupe: true,
    });

    expect(first).not.toBeNull();
    expect(forced).not.toBeNull();
    expect(getNotificationHistory()).toHaveLength(2);
  });

  it('ouvre la popup critique quand notifyError est appelé avec asPopup: true', () => {
    const entry = notifyError('Incident serveur', {
      description: 'Impossible de finaliser la clôture journalière.',
      status: 500,
      asPopup: true,
    });

    expect(entry).not.toBeNull();
    expect(entry?.displayedAsPopup).toBe(true);
    expect(getActiveNotificationPopup()?.id).toBe(entry?.id);

    dismissNotificationPopup();
    expect(getActiveNotificationPopup()).toBeNull();
  });

  it('traduit les erreurs API (403, 409, 500, réseau) avec le bon niveau et popup adaptée', () => {
    const rbac = notifyApiError(403, 'Permission insuffisante', '/roles');
    expect(rbac?.severity).toBe('warning');
    expect(rbac?.title).toBe('Accès refusé');
    expect(getActiveNotificationPopup()).toBeNull();

    const conflict = notifyApiError(
      409,
      'Chambre déjà réservée sur ces dates',
      '/reservations',
    );
    expect(conflict?.severity).toBe('warning');
    expect(conflict?.title).toBe('Conflit détecté');
    expect(getActiveNotificationPopup()).toBeNull();

    const serverErr = notifyApiError(
      500,
      'Erreur interne du serveur',
      '/night-audit/run',
    );
    expect(serverErr?.severity).toBe('error');
    expect(serverErr?.displayedAsPopup).toBe(true);
    expect(getActiveNotificationPopup()?.id).toBe(serverErr?.id);

    dismissNotificationPopup();

    const networkErr = notifyApiError(0, 'Serveur injoignable', '/stays');
    expect(networkErr?.severity).toBe('error');
    expect(networkErr?.displayedAsPopup).toBe(true);
    expect(getActiveNotificationPopup()?.status).toBe(0);
  });

  it('rouvre une entrée existante en popup sans la dupliquer dans l’historique et notifie les abonnés', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeNotifications(listener);

    const entry = notifyWarning('Facture en attente', 'Séjour #42 non soldé');
    expect(entry).not.toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    const reopened = showNotificationPopup(entry!);
    expect(reopened.id).toBe(entry!.id);
    expect(getNotificationHistory()).toHaveLength(1);
    expect(getActiveNotificationPopup()?.id).toBe(entry!.id);
    expect(listener).toHaveBeenCalledTimes(2);

    clearNotificationHistory();
    expect(getNotificationHistory()).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    notifyInfo('Après désabonnement');
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('respecte l’option silent: true dans apiRequest et ignore AbortError', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve(JSON.stringify({ message: 'Panne serveur' })),
      json: () => Promise.resolve({ message: 'Panne serveur' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/health-check', { silent: true })).rejects.toThrow(
      'Panne serveur',
    );
    expect(getNotificationHistory()).toHaveLength(0);
    expect(getActiveNotificationPopup()).toBeNull();

    await expect(apiRequest('/health-check')).rejects.toThrow('Panne serveur');
    expect(getNotificationHistory()).toHaveLength(1);
    expect(getActiveNotificationPopup()?.status).toBe(500);

    clearNotificationHistory();
    dismissNotificationPopup();

    const abortErr = new DOMException('Requête annulée', 'AbortError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortErr));
    await expect(apiRequest('/stays')).rejects.toThrow();
    expect(getNotificationHistory()).toHaveLength(0);
  });
});
