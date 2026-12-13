import { toastManager } from '@/components/ui/toast';

export type NotificationSeverity = 'success' | 'info' | 'warning' | 'error';

export interface NotificationAction {
  label: string;
  onClick: () => void;
}

export interface NotificationOptions {
  description?: string;
  details?: string;
  source?: string;
  status?: number;
  /** Ouvre également la notification dans la popup modale critique (`AppNotificationPopup`). */
  asPopup?: boolean;
  action?: NotificationAction;
  /** Désactive la déduplication anti-spam de 2500 ms pour cet envoi. */
  skipDedupe?: boolean;
}

export interface NotificationEntry {
  id: string;
  severity: NotificationSeverity;
  title: string;
  description?: string;
  details?: string;
  source?: string;
  status?: number;
  createdAt: string;
  displayedAsPopup: boolean;
  action?: NotificationAction;
}

export interface NotificationPopupPayload {
  id?: string;
  severity?: NotificationSeverity;
  title: string;
  description?: string;
  details?: string;
  source?: string;
  status?: number;
  action?: NotificationAction;
}

export interface NotificationSnapshot {
  history: readonly NotificationEntry[];
  activePopup: NotificationEntry | null;
}

export type NotificationListener = (snapshot: NotificationSnapshot) => void;

export const NOTIFICATION_DEDUPE_WINDOW_MS = 2500;
const MAX_HISTORY_ITEMS = 50;

let history: NotificationEntry[] = [];
let activePopup: NotificationEntry | null = null;
const listeners = new Set<NotificationListener>();
const dedupeTimestamps = new Map<string, number>();
let sequence = 0;

function generateNotificationId(): string {
  sequence += 1;
  return `notif-${Date.now()}-${sequence}`;
}

function getSnapshot(): NotificationSnapshot {
  return {
    history: [...history],
    activePopup,
  };
}

function emitChange(): void {
  const snapshot = getSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function normalizeOptions(
  options?: string | NotificationOptions,
): NotificationOptions {
  if (typeof options === 'string') {
    return { description: options };
  }
  return options ?? {};
}

function buildDedupeKey(
  severity: NotificationSeverity,
  title: string,
  description?: string,
): string {
  return `${severity}::${title.trim()}::${(description ?? '').trim()}`;
}

function isDuplicate(
  severity: NotificationSeverity,
  title: string,
  description?: string,
): boolean {
  const now = Date.now();
  const key = buildDedupeKey(severity, title, description);
  const lastSeen = dedupeTimestamps.get(key);

  if (
    lastSeen !== undefined &&
    now - lastSeen < NOTIFICATION_DEDUPE_WINDOW_MS
  ) {
    return true;
  }

  dedupeTimestamps.set(key, now);

  // Nettoyage opportuniste pour borner la mémoire sur une longue session.
  if (dedupeTimestamps.size > 100) {
    for (const [entryKey, ts] of dedupeTimestamps.entries()) {
      if (now - ts >= NOTIFICATION_DEDUPE_WINDOW_MS) {
        dedupeTimestamps.delete(entryKey);
      }
    }
  }

  return false;
}

function pushToHistory(entry: NotificationEntry): void {
  history = [entry, ...history].slice(0, MAX_HISTORY_ITEMS);
}

function dispatchToast(entry: NotificationEntry): void {
  try {
    toastManager.add({
      title: entry.title,
      description: entry.description,
      type: entry.severity,
    });
  } catch {
    // Tolère un contexte sans DOM ou un test isolé qui ne monte pas <Toaster />.
  }
}

function notify(
  severity: NotificationSeverity,
  title: string,
  rawOptions?: string | NotificationOptions,
): NotificationEntry | null {
  const options = normalizeOptions(rawOptions);

  if (
    !options.skipDedupe &&
    isDuplicate(severity, title, options.description)
  ) {
    return null;
  }

  const entry: NotificationEntry = {
    id: generateNotificationId(),
    severity,
    title,
    description: options.description,
    details: options.details,
    source: options.source,
    status: options.status,
    createdAt: new Date().toISOString(),
    displayedAsPopup: Boolean(options.asPopup),
    action: options.action,
  };

  pushToHistory(entry);
  dispatchToast(entry);

  if (options.asPopup) {
    activePopup = entry;
  }

  emitChange();
  return entry;
}

export function notifySuccess(
  title: string,
  options?: string | NotificationOptions,
): NotificationEntry | null {
  return notify('success', title, options);
}

export function notifyInfo(
  title: string,
  options?: string | NotificationOptions,
): NotificationEntry | null {
  return notify('info', title, options);
}

export function notifyWarning(
  title: string,
  options?: string | NotificationOptions,
): NotificationEntry | null {
  return notify('warning', title, options);
}

export function notifyError(
  title: string,
  options?: string | NotificationOptions,
): NotificationEntry | null {
  return notify('error', title, options);
}

/**
 * Traduit une erreur HTTP ou réseau interceptée par `api-client.ts` en
 * notification utilisateur cohérente (toast + popup sur erreur serveur / réseau).
 */
export function notifyApiError(
  status: number,
  message: string,
  path?: string,
  details?: string,
): NotificationEntry | null {
  const cleanMessage = message.trim() || `Erreur ${status || 'réseau'}`;
  const technicalLines = [
    path ? `Ressource : ${path}` : null,
    status > 0 ? `Code HTTP : ${status}` : 'Code HTTP : Hors-ligne / Réseau',
    details ? details.trim() : null,
  ].filter((line): line is string => Boolean(line));
  const technicalDetails = technicalLines.join('\n');

  if (status === 0) {
    return notifyError('Connexion au serveur impossible', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status: 0,
      asPopup: true,
    });
  }

  if (status === 401) {
    return notifyWarning('Session expirée', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
    });
  }

  if (status === 403) {
    return notifyWarning('Accès refusé', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
    });
  }

  if (status === 404) {
    return notifyWarning('Élément introuvable', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
    });
  }

  if (status === 409) {
    return notifyWarning('Conflit détecté', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
    });
  }

  if (status === 400 || status === 422) {
    return notifyWarning('Données invalides', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
    });
  }

  if (status >= 500) {
    return notifyError('Incident serveur', {
      description: cleanMessage,
      details: technicalDetails,
      source: path,
      status,
      asPopup: true,
    });
  }

  return notifyError('Action impossible', {
    description: cleanMessage,
    details: technicalDetails,
    source: path,
    status,
  });
}

export function showNotificationPopup(
  payload: NotificationPopupPayload,
): NotificationEntry {
  const existing = payload.id
    ? history.find((item) => item.id === payload.id)
    : undefined;

  if (existing) {
    const updated: NotificationEntry = {
      ...existing,
      displayedAsPopup: true,
    };
    history = history.map((item) => (item.id === existing.id ? updated : item));
    activePopup = updated;
    emitChange();
    return updated;
  }

  const entry: NotificationEntry = {
    id: payload.id ?? generateNotificationId(),
    severity: payload.severity ?? 'error',
    title: payload.title,
    description: payload.description,
    details: payload.details,
    source: payload.source,
    status: payload.status,
    createdAt: new Date().toISOString(),
    displayedAsPopup: true,
    action: payload.action,
  };

  pushToHistory(entry);
  activePopup = entry;
  emitChange();
  return entry;
}

export function dismissNotificationPopup(): void {
  if (activePopup === null) return;
  activePopup = null;
  emitChange();
}

export function getNotificationHistory(): NotificationEntry[] {
  return [...history];
}

export function getActiveNotificationPopup(): NotificationEntry | null {
  return activePopup;
}

export function clearNotificationHistory(): void {
  history = [];
  dedupeTimestamps.clear();
  emitChange();
}

export function subscribeNotifications(
  listener: NotificationListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
