import { lazy, Suspense, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import type { Tab } from '@/App';
import {
  FLOATING_MODULE_MAP,
  type FloatingModuleId,
} from './floating-modules';
import type { FloatingWindowState } from './useFloatingWindows';

const RestaurantPage = lazy(() =>
  import('@/features/restaurant/pages/RestaurantPage').then((m) => ({
    default: m.RestaurantPage,
  })),
);
const CheckinPage = lazy(() =>
  import('@/features/checkin/pages/CheckinPage').then((m) => ({
    default: m.CheckinPage,
  })),
);
const ReservationsCalendarPage = lazy(() =>
  import('@/features/reservations/pages/ReservationsCalendarPage').then(
    (m) => ({ default: m.ReservationsCalendarPage }),
  ),
);
const HousekeepingPage = lazy(() =>
  import('@/features/housekeeping/pages/HousekeepingPage').then((m) => ({
    default: m.HousekeepingPage,
  })),
);
const AgentActivityPage = lazy(() =>
  import('@/features/agent-activity/pages/AgentActivityPage').then((m) => ({
    default: m.AgentActivityPage,
  })),
);

export interface FloatingWindowsHostProps {
  windows: FloatingWindowState[];
  permissions: string[] | null;
  userName?: string | null;
  userRole?: string | null;
  onFocus: (id: FloatingModuleId) => void;
  onMove: (id: FloatingModuleId, x: number, y: number) => void;
  onMinimize: (id: FloatingModuleId) => void;
  onRestore: (id: FloatingModuleId) => void;
  onToggleExpand: (id: FloatingModuleId) => void;
  onIntegrate: (id: FloatingModuleId, tab: Tab) => void;
  onClose: (id: FloatingModuleId) => void;
  /** Optionnel : surcharge le rendu interne pour les tests unitaires. */
  renderModule?: (id: FloatingModuleId) => ReactNode;
}

interface FloatingWindowCardProps {
  win: FloatingWindowState;
  permissions: string[] | null;
  userName?: string | null;
  userRole?: string | null;
  onFocus: (id: FloatingModuleId) => void;
  onMove: (id: FloatingModuleId, x: number, y: number) => void;
  onMinimize: (id: FloatingModuleId) => void;
  onToggleExpand: (id: FloatingModuleId) => void;
  onIntegrate: (id: FloatingModuleId, tab: Tab) => void;
  onClose: (id: FloatingModuleId) => void;
  renderModule?: (id: FloatingModuleId) => ReactNode;
}

function FloatingWindowCard({
  win,
  permissions,
  userName,
  userRole,
  onFocus,
  onMove,
  onMinimize,
  onToggleExpand,
  onIntegrate,
  onClose,
  renderModule,
}: FloatingWindowCardProps) {
  const meta = FLOATING_MODULE_MAP[win.id];
  const Icon = meta.icon;
  const dragOriginRef = useRef<{
    mouseX: number;
    mouseY: number;
    winX: number;
    winY: number;
  } | null>(null);

  function handleHeaderMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    // Ne pas démarrer le drag si l'utilisateur clique sur un bouton d'action
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    if (win.expanded) return;

    e.preventDefault();
    dragOriginRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      winX: win.x,
      winY: win.y,
    };

    function handleMouseMove(ev: MouseEvent) {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const dx = ev.clientX - origin.mouseX;
      const dy = ev.clientY - origin.mouseY;
      onMove(win.id, origin.winX + dx, origin.winY + dy);
    }

    function handleMouseUp() {
      dragOriginRef.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }

  function renderContent() {
    if (renderModule) return renderModule(win.id);
    switch (win.id) {
      case 'restaurant':
        return <RestaurantPage />;
      case 'checkin':
        return (
          <CheckinPage
            permissions={permissions}
            onNavigate={(targetTab) => onIntegrate(win.id, targetTab)}
          />
        );
      case 'reservations':
        return <ReservationsCalendarPage permissions={permissions ?? []} />;
      case 'housekeeping':
        return (
          <HousekeepingPage
            permissions={permissions}
            onNavigate={(targetTab) => onIntegrate(win.id, targetTab)}
          />
        );
      case 'my-activity':
        return <AgentActivityPage userName={userName} userRole={userRole} />;
    }
  }

  const boundedZIndex = Math.min(39, 30 + (win.zOrder % 10));

  const expandedStyle: React.CSSProperties = {
    top: '7vh',
    left: 0,
    right: 0,
    marginInline: 'auto',
    zIndex: boundedZIndex,
  };

  const compactStyle: React.CSSProperties = {
    top: win.y,
    left: win.x,
    zIndex: boundedZIndex,
  };

  return (
    <section
      data-slot="floating-window"
      data-module-id={win.id}
      data-expanded={win.expanded ? 'true' : 'false'}
      aria-label={`Fenêtre flottante ${meta.title}`}
      onMouseDown={() => onFocus(win.id)}
      style={win.expanded ? expandedStyle : compactStyle}
      className={`fixed z-30 flex flex-col overflow-hidden rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] shadow-2xl transition-[width,height] duration-150 ${
        win.expanded
          ? 'h-[86vh] w-[92vw] max-w-[1160px]'
          : 'h-[560px] max-h-[calc(100vh-5rem)] w-[720px] max-w-[calc(100vw-2rem)]'
      }`}
    >
      <div
        data-slot="floating-window-header"
        onMouseDown={handleHeaderMouseDown}
        className={`flex shrink-0 items-center justify-between gap-2 bg-[#1E2D6B] px-3.5 py-2.5 text-white select-none ${
          win.expanded ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0 text-[#E6D2A8]" aria-hidden="true" />
          <h2 className="font-serif truncate text-sm font-semibold tracking-tight text-white">
            {meta.title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onMinimize(win.id)}
            title="Réduire dans la barre"
            aria-label={`Réduire ${meta.title}`}
            className="flex size-7 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            <Minus className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onToggleExpand(win.id)}
            title={win.expanded ? 'Taille normale' : 'Agrandir'}
            aria-label={
              win.expanded
                ? `Taille normale ${meta.title}`
                : `Agrandir ${meta.title}`
            }
            className="flex size-7 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            {win.expanded ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onIntegrate(win.id, meta.tab)}
            title="Intégrer (Plein écran)"
            aria-label={`Intégrer ${meta.title} en plein écran`}
            className="flex size-7 items-center justify-center rounded-md text-[#E6D2A8] transition-colors hover:bg-white/15 hover:text-white"
          >
            <ExternalLink className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onClose(win.id)}
            title="Fermer"
            aria-label={`Fermer ${meta.title}`}
            className="flex size-7 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-rose-500/80 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto bg-[#FAF8F4]">
        <ErrorBoundary resetKey={win.id} onReset={() => onClose(win.id)}>
          <Suspense
            fallback={
              <p className="text-muted-foreground p-6 text-sm">Chargement…</p>
            }
          >
            {renderContent()}
          </Suspense>
        </ErrorBoundary>
      </div>
    </section>
  );
}

export function FloatingWindowsHost({
  windows,
  permissions,
  userName,
  userRole,
  onFocus,
  onMove,
  onMinimize,
  onRestore,
  onToggleExpand,
  onIntegrate,
  onClose,
  renderModule,
}: FloatingWindowsHostProps) {
  if (windows.length === 0) return null;

  const activeWindows = windows.filter((w) => !w.minimized);
  const minimizedWindows = windows.filter((w) => w.minimized);

  return createPortal(
    <div data-slot="floating-windows-portal">
      {activeWindows.map((win) => (
        <FloatingWindowCard
          key={win.id}
          win={win}
          permissions={permissions}
          userName={userName}
          userRole={userRole}
          onFocus={onFocus}
          onMove={onMove}
          onMinimize={onMinimize}
          onToggleExpand={onToggleExpand}
          onIntegrate={onIntegrate}
          onClose={onClose}
          renderModule={renderModule}
        />
      ))}

      {minimizedWindows.length > 0 && (
        <div
          data-slot="floating-dock"
          aria-label="Fenêtres réduites"
          className="fixed right-4 bottom-4 z-[39] flex flex-wrap items-center justify-end gap-2"
        >
          {minimizedWindows.map((win) => {
            const meta = FLOATING_MODULE_MAP[win.id];
            const Icon = meta.icon;
            return (
              <div
                key={win.id}
                data-slot="floating-dock-pill"
                data-module-id={win.id}
                className="flex items-center overflow-hidden rounded-full border border-[#C29B59]/60 bg-[#1E2D6B] text-white shadow-lg"
              >
                <button
                  type="button"
                  onClick={() => onRestore(win.id)}
                  title={`Restaurer ${meta.title}`}
                  aria-label={`Restaurer ${meta.title}`}
                  className="flex items-center gap-2 py-1.5 pr-2.5 pl-3 text-xs font-medium transition-colors hover:bg-white/10"
                >
                  <Icon
                    className="size-3.5 text-[#E6D2A8]"
                    aria-hidden="true"
                  />
                  <span>{meta.shortTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onClose(win.id)}
                  title={`Fermer ${meta.title}`}
                  aria-label={`Fermer ${meta.title}`}
                  className="border-l border-white/15 px-2 py-1.5 text-white/75 transition-colors hover:bg-rose-500/80 hover:text-white"
                >
                  <X className="size-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>,
    document.body,
  );
}
