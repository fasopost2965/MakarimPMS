import { KeyRound, LogOut, Menu, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AttendanceWidget } from '@/features/hr/components/AttendanceWidget';
import { NAV_CATEGORIES, NAV_ITEMS } from './nav-items';
import { NotificationCenter } from './NotificationCenter';
import { GlobalSearch } from './GlobalSearch';
import { TopbarClockShift } from './TopbarClockShift';
import type { Tab } from '@/App';

interface Props {
  activeTab: Tab;
  onLogout: () => void;
  // CH-034 — ouvre le tiroir de navigation, visible seulement sous `md`
  // (AppSidebar.tsx ignore cette prop au-delà de ce seuil).
  onOpenMobileNav: () => void;
  onNavigate: (tab: Tab) => void;
  permissions: string[] | null;
}

export function AppTopbar({
  activeTab,
  onLogout,
  onOpenMobileNav,
  onNavigate,
  permissions,
}: Props) {
  const activeItem = NAV_ITEMS.find((item) => item.tab === activeTab);
  const title = activeItem?.label ?? '';
  const categoryLabel = NAV_CATEGORIES.find(
    (category) => category.key === activeItem?.category,
  )?.label;

  return (
    // DESIGN-002 (§1.1bis) — chrome clair unifié avec la sidebar : la
    // topbar reste --surface, seul le contenu passe en --background.
    // Aucune fonctionnalité retirée (recherche globale, notifications,
    // pointage, déconnexion) — seules la hiérarchie et la densité changent.
    <header className="bg-[#FAF8F4]/95 border-[#E6E0D4] flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 backdrop-blur-sm sm:px-6">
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
        <div className="min-w-0">
          {categoryLabel && (
            <p className="text-[#8C7242] hidden truncate text-[10.5px] leading-3 font-semibold tracking-[0.06em] uppercase sm:block">
              {categoryLabel}
            </p>
          )}
          <h1 className="font-serif truncate text-[19px] leading-6 font-semibold tracking-tight text-[#141C2F] sm:text-[22px]">
            {title}
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <TopbarClockShift />
        <GlobalSearch permissions={permissions} onNavigate={onNavigate} />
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
          // §8 — 44×44px minimum en mobile, où le libellé est masqué et le
          // bouton se réduit à sa seule icône.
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
