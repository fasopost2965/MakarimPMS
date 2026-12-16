import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppWindow,
  ArrowLeft,
  KeyRound,
  LogOut,
  Menu,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AttendanceWidget } from '@/features/hr/components/AttendanceWidget';
import {
  getPermittedFloatingModules,
  type FloatingModuleId,
} from '@/components/floating';
import { NAV_ITEMS } from './nav-items';
import { NotificationCenter } from './NotificationCenter';
import { GlobalSearch, type NavigationIntent } from './GlobalSearch';
import { TopbarClockShift } from './TopbarClockShift';
import type { Tab } from '@/App';

interface Props {
  activeTab: Tab;
  onLogout: () => void;
  // CH-034 — ouvre le tiroir de navigation, visible seulement sous `md`
  // (AppSidebar.tsx ignore cette prop au-delà de ce seuil).
  onOpenMobileNav: () => void;
  onNavigate: (tab: Tab) => void;
  onNavigateIntent?: (intent: NavigationIntent) => void;
  canGoBack?: boolean;
  previousTabLabel?: string;
  onGoBack?: () => void;
  permissions: string[] | null;
  onOpenFloating?: (id: FloatingModuleId) => void;
  openFloatingIds?: FloatingModuleId[];
}

export function AppTopbar({
  activeTab,
  onLogout,
  onOpenMobileNav,
  onNavigate,
  onNavigateIntent,
  canGoBack = false,
  previousTabLabel,
  onGoBack,
  permissions,
  onOpenFloating,
  openFloatingIds = [],
}: Props) {
  const activeItem = NAV_ITEMS.find((item) => item.tab === activeTab);
  const title = activeItem?.label ?? '';

  const permittedFloating = useMemo(
    () => getPermittedFloatingModules(permissions),
    [permissions],
  );
  const [windowsMenuOpen, setWindowsMenuOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ top: number; right: number }>({
    top: 64,
    right: 16,
  });
  const windowsBtnRef = useRef<HTMLButtonElement>(null);
  const windowsMenuRef = useRef<HTMLDivElement>(null);

  const updateMenuCoords = useCallback(() => {
    const rect = windowsBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuCoords({
      top: Math.max(rect.bottom + 8, 56),
      right: Math.max(window.innerWidth - rect.right, 16),
    });
  }, []);

  useEffect(() => {
    if (!windowsMenuOpen) return;

    updateMenuCoords();
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        !windowsBtnRef.current?.contains(target) &&
        !windowsMenuRef.current?.contains(target)
      ) {
        setWindowsMenuOpen(false);
      }
    }
    function handleKeydown(e: KeyboardEvent) {
      if (e.key === 'Escape') setWindowsMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('resize', updateMenuCoords);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeydown);
      window.removeEventListener('resize', updateMenuCoords);
    };
  }, [windowsMenuOpen, updateMenuCoords]);

  return (
    <header className="bg-background/95 border-border flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 backdrop-blur-sm sm:px-6 print:hidden">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-11 shrink-0 md:hidden"
          onClick={onOpenMobileNav}
          aria-label="Ouvrir la navigation"
        >
          <Menu />
        </Button>
        {canGoBack && onGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            title={
              previousTabLabel ? `Retour vers ${previousTabLabel}` : 'Retour'
            }
            aria-label={
              previousTabLabel ? `Retour vers ${previousTabLabel}` : 'Retour'
            }
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface/90 px-2.5 text-xs font-medium text-primary transition-colors hover:border-primary/40 hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ArrowLeft className="size-3.5 text-gold" aria-hidden="true" />
            <span className="hidden sm:inline">Retour</span>
          </button>
        )}
        <div className="min-w-0">
          <h1 className="font-serif truncate text-[19px] leading-6 font-semibold tracking-tight text-foreground sm:text-[22px]">
            {title}
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <TopbarClockShift />
        <GlobalSearch
          permissions={permissions}
          onNavigate={onNavigate}
          onNavigateIntent={onNavigateIntent}
        />

        {onOpenFloating && permittedFloating.length > 0 && (
          <div className="relative">
            <button
              ref={windowsBtnRef}
              type="button"
              onClick={() => setWindowsMenuOpen((o) => !o)}
              aria-label="Fenêtres flottantes"
              aria-expanded={windowsMenuOpen}
              className="hidden h-8.5 items-center gap-1.5 rounded-md border border-border bg-surface/90 px-2.5 text-xs font-medium text-primary transition-colors hover:border-primary/40 hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex"
            >
              <AppWindow className="size-3.5 text-gold" />
              <span>Fenêtres</span>
              {openFloatingIds.length > 0 && (
                <span className="flex size-4 items-center justify-center rounded-full bg-primary font-mono text-[10px] font-semibold text-primary-ink tabular-nums">
                  {openFloatingIds.length}
                </span>
              )}
            </button>

            {windowsMenuOpen &&
              createPortal(
                <div
                  ref={windowsMenuRef}
                  data-slot="floating-launcher-portal"
                  style={{ top: menuCoords.top, right: menuCoords.right }}
                  className="fixed z-50 flex w-72 flex-col overflow-hidden rounded-xl bg-surface shadow-[var(--shadow-elevated)]"
                >
                  <div className="border-b border-border bg-background px-3.5 py-2.5">
                    <p className="font-serif text-sm font-semibold text-foreground">
                      Fenêtres flottantes
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      Détachez un module en 1 clic (jusqu&apos;à 3 fenêtres)
                    </p>
                  </div>
                  <div className="p-1.5">
                    {permittedFloating.map((mod) => {
                      const Icon = mod.icon;
                      const isOpen = openFloatingIds.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => {
                            onOpenFloating(mod.id);
                            setWindowsMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <span className="truncate">{mod.title}</span>
                              {isOpen && (
                                <span className="shrink-0 rounded-full bg-gold-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-gold-ink">
                                  Ouverte
                                </span>
                              )}
                            </span>
                            <span className="text-muted-foreground block truncate text-[11px]">
                              {mod.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>,
                document.body,
              )}
          </div>
        )}

        {permissions?.includes('checkin:write') && activeTab !== 'checkin' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="hidden h-8 text-xs lg:inline-flex"
            onClick={() => onNavigate('checkin')}
          >
            <KeyRound className="mr-1 h-3.5 w-3.5" />
            Walk-in
          </Button>
        )}
        {permissions?.includes('reservations:write') &&
          activeTab !== 'reservations' && (
            <Button
              type="button"
              size="sm"
              className="hidden h-8 text-xs lg:inline-flex"
              onClick={() => onNavigate('reservations')}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Réservation
            </Button>
          )}
        <NotificationCenter permissions={permissions} onNavigate={onNavigate} />
        <AttendanceWidget />
        <Button
          id="btn-logout"
          variant="ghost"
          size="sm"
          className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-0"
          onClick={onLogout}
          aria-label="Déconnexion"
        >
          <LogOut />
          <span className="hidden sm:inline">Déconnexion</span>
        </Button>
      </div>
    </header>
  );
}
