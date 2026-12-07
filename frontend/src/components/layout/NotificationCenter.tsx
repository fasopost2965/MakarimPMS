import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Bell, Package, Wrench } from 'lucide-react';
import { listTickets } from '@/features/maintenance/api';
import { listStockItems } from '@/features/stock/api';
import { listLogs } from '@/features/notifications/api';
import type { Tab } from '@/App';

interface Alert {
  key: string;
  title: string;
  description: string;
  icon: typeof Wrench;
  tone: 'destructive' | 'warning';
  tab: Tab;
}

export function NotificationCenter({
  permissions,
  onNavigate,
}: {
  permissions: string[] | null;
  onNavigate: (tab: Tab) => void;
}) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({
    top: 64,
    right: 16,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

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
        {alerts.length > 0 && (
          <span className="bg-destructive border-card absolute top-1 right-1.5 size-2 rounded-full border" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            data-slot="notification-center-portal"
            style={{ top: coords.top, right: coords.right }}
            className="fixed z-50 flex max-h-96 w-80 flex-col overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xl"
          >
            <div className="border-b border-[#E6E0D4] bg-[#FAF8F4] px-3.5 py-2.5">
              <p className="text-sm font-bold text-[#141C2F]">
                Alertes opérationnelles
              </p>
              <p className="text-muted-foreground text-xs">
                {alerts.length === 0
                  ? 'Aucune alerte en ce moment'
                  : `${alerts.length} point${alerts.length > 1 ? 's' : ''} à traiter`}
              </p>
            </div>
            <div className="overflow-y-auto">
              {alerts.map((alert) => (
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
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
