import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  Package,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { listTickets } from '@/features/maintenance/api';
import { listStockItems } from '@/features/stock/api';
import { listLogs } from '@/features/notifications/api';
import {
  clearNotificationHistory,
  getNotificationHistory,
  showNotificationPopup,
  subscribeNotifications,
  type NotificationEntry,
  type NotificationSeverity,
} from '@/lib/app-notifications';
import type { Tab } from '@/App';

interface Alert {
  key: string;
  title: string;
  description: string;
  icon: typeof Wrench;
  tone: 'destructive' | 'warning';
  tab: Tab;
}

type CenterTab = 'alerts' | 'session';

const SESSION_SEVERITY_UI: Record<
  NotificationSeverity,
  { icon: typeof Info; color: string }
> = {
  success: { icon: CheckCircle2, color: 'text-emerald-600' },
  info: { icon: Info, color: 'text-[#1E2D6B]' },
  warning: { icon: AlertTriangle, color: 'text-[#9A7435]' },
  error: { icon: XCircle, color: 'text-destructive' },
};

function formatEntryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function NotificationCenter({
  permissions,
  onNavigate,
}: {
  permissions: string[] | null;
  onNavigate: (tab: Tab) => void;
}) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [sessionHistory, setSessionHistory] = useState<NotificationEntry[]>(
    () => getNotificationHistory(),
  );
  const [activeTab, setActiveTab] = useState<CenterTab>('alerts');
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({
    top: 64,
    right: 16,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeNotifications((snapshot) => {
      setSessionHistory([...snapshot.history]);
    });
  }, []);

  const refetch = useCallback(async () => {
    if (!permissions) return;
    const tasks: Promise<Alert[]>[] = [];

    if (permissions.includes('maintenance:read')) {
      tasks.push(
        listTickets({ ouvert: true })
          .then((tickets) =>
            tickets
              .filter((t) => t.priorite === 'URGENTE')
              .map((t) => ({
                key: `maintenance-${t.id}`,
                title: t.room
                  ? `Ticket urgent — Chambre ${t.room.numero}`
                  : 'Ticket urgent — Zone commune',
                description: t.typePanne,
                icon: Wrench,
                tone: 'destructive' as const,
                tab: 'maintenance' as const,
              })),
          )
          .catch(() => []),
      );
    }

    if (permissions.includes('stock:read')) {
      tasks.push(
        listStockItems()
          .then((items) =>
            items
              .filter((i) => i.sousSeuilAlerte)
              .map((i) => ({
                key: `stock-${i.id}`,
                title: `Stock bas — ${i.libelle}`,
                description: `${i.quantiteDisponible} ${i.uniteMesure} restant(s), seuil ${i.seuilAlerte}`,
                icon: Package,
                tone: 'warning' as const,
                tab: 'stock' as const,
              })),
          )
          .catch(() => []),
      );
    }

    if (permissions.includes('notifications:read')) {
      tasks.push(
        listLogs()
          .then((logs) =>
            logs
              .filter((l) => l.statut === 'ECHEC')
              .slice(0, 5)
              .map((l) => ({
                key: `notification-${l.id}`,
                title: `Envoi ${l.canal.toLowerCase()} échoué`,
                description: l.erreur ?? l.destinataire,
                icon: AlertTriangle,
                tone: 'warning' as const,
                tab: 'notifications' as const,
              })),
          )
          .catch(() => []),
      );
    }

    const results = await Promise.all(tasks);
    setAlerts(results.flat());
  }, [permissions]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
    const interval = setInterval(() => void refetch(), 60_000);
    return () => clearInterval(interval);
  }, [refetch]);

  const updateCoords = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setCoords({
      top: Math.max(rect.bottom + 8, 56),
      right: Math.max(window.innerWidth - rect.right, 16),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    updateCoords();
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        !buttonRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }
    function handleKeydown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('resize', updateCoords);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKeydown);
      window.removeEventListener('resize', updateCoords);
    };
  }, [open, updateCoords]);

  const hasSessionError = sessionHistory.some(
    (entry) => entry.severity === 'error',
  );
  const showBadge = alerts.length > 0 || hasSessionError;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        aria-expanded={open}
        className="hover:bg-muted relative flex size-9 items-center justify-center rounded-md"
      >
        <Bell className="size-4.5 text-[#1E2D6B]" />
        {showBadge && (
          <span className="bg-destructive border-card absolute top-1 right-1.5 size-2 rounded-full border" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            data-slot="notification-center-portal"
            style={{ top: coords.top, right: coords.right }}
            className="fixed z-50 flex max-h-[26rem] w-88 flex-col overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xl"
          >
            <div className="border-b border-[#E6E0D4] bg-[#FAF8F4] px-3.5 pt-2.5 pb-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-serif text-sm font-bold text-[#141C2F]">
                  Centre de notifications
                </p>
                {activeTab === 'session' && sessionHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => clearNotificationHistory()}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#5A6275] transition-colors hover:bg-[#E6E0D4]/60 hover:text-[#141C2F]"
                  >
                    <Trash2 className="size-3" />
                    Effacer
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Catégories de notifications"
                className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE5] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'alerts'}
                  onClick={() => setActiveTab('alerts')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    activeTab === 'alerts'
                      ? 'bg-white text-[#1E2D6B] shadow-xs'
                      : 'text-[#5A6275] hover:text-[#141C2F]'
                  }`}
                >
                  <span>Alertes</span>
                  <span className="rounded-full bg-[#1E2D6B]/10 px-1.5 text-[10px] font-semibold text-[#1E2D6B] tabular-nums">
                    {alerts.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'session'}
                  onClick={() => setActiveTab('session')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    activeTab === 'session'
                      ? 'bg-white text-[#1E2D6B] shadow-xs'
                      : 'text-[#5A6275] hover:text-[#141C2F]'
                  }`}
                >
                  <span>Journal de session</span>
                  <span className="rounded-full bg-[#C29B59]/20 px-1.5 text-[10px] font-semibold text-[#9A7435] tabular-nums">
                    {sessionHistory.length}
                  </span>
                </button>
              </div>
            </div>

            {activeTab === 'alerts' ? (
              <div className="overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="text-muted-foreground px-4 py-6 text-center text-xs">
                    Aucune alerte opérationnelle en ce moment.
                  </p>
                ) : (
                  alerts.map((alert) => (
                    <button
                      key={alert.key}
                      type="button"
                      onClick={() => {
                        onNavigate(alert.tab);
                        setOpen(false);
                      }}
                      className="flex w-full items-start gap-2.5 border-b border-[#E6E0D4]/60 px-3.5 py-2.5 text-left transition-colors last:border-b-0 hover:bg-[#FAF8F4]"
                    >
                      <alert.icon
                        className={`mt-0.5 size-4 shrink-0 ${
                          alert.tone === 'destructive'
                            ? 'text-destructive'
                            : 'text-warning'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-[#141C2F]">
                          {alert.title}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {alert.description}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="overflow-y-auto">
                {sessionHistory.length === 0 ? (
                  <p className="text-muted-foreground px-4 py-6 text-center text-xs">
                    Aucune notification enregistrée durant cette session.
                  </p>
                ) : (
                  sessionHistory.map((entry) => {
                    const ui = SESSION_SEVERITY_UI[entry.severity];
                    const Icon = ui.icon;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => {
                          showNotificationPopup(entry);
                          setOpen(false);
                        }}
                        className="flex w-full items-start gap-2.5 border-b border-[#E6E0D4]/60 px-3.5 py-2.5 text-left transition-colors last:border-b-0 hover:bg-[#FAF8F4]"
                      >
                        <Icon
                          className={`mt-0.5 size-4 shrink-0 ${ui.color}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[#141C2F]">
                              {entry.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-[#5A6275] tabular-nums">
                              {formatEntryTime(entry.createdAt)}
                            </span>
                          </span>
                          {entry.description && (
                            <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                              {entry.description}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
