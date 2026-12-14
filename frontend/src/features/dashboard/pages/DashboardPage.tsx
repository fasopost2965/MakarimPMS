import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  PictureInPicture2,
  Receipt,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type { Tab } from '@/App';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { MoneyDisplay } from '@/components/ui/money-display';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getDashboardResume } from '../api';
import { listRooms } from '../../reservations/api';
import { listTickets } from '../../maintenance/api';
import type { DashboardResume } from '../types';
import type { Room } from '../../reservations/types';
import type { MaintenanceTicket } from '../../maintenance/types';
import { RoomsStateGrid } from '../components/RoomsStateGrid';
import { ReceptionAgendaView } from '../components/ReceptionAgendaView';
import { ATraiterPanel } from '../components/ATraiterPanel';
import { TodayPanel } from '../components/TodayPanel';
import { RoomContextModal } from '../components/RoomContextModal';
import { AiBriefingCard } from '../components/AiBriefingCard';

const OperationalForecastStrip = lazy(() =>
  import('../components/OperationalForecastStrip').then((m) => ({
    default: m.OperationalForecastStrip,
  })),
);

export type DashboardTarget =
  | 'reservations'
  | 'checkin'
  | 'housekeeping'
  | 'maintenance'
  | 'restaurant'
  | 'guests'
  | 'billing';

export type FloatingModuleId =
  'restaurant' | 'checkin' | 'reservations' | 'housekeeping' | 'my-activity';

export interface DashboardNavigationIntent {
  entityType?: string;
  entityId?: number;
  nonce?: number;
}

export interface DashboardPageProps {
  onNavigate?: (tab: Tab) => void;
  permissions?: string[] | null;
  userName?: string | null;
  userRole?: string | null;
  onOpenFloating?: (moduleId: FloatingModuleId) => void;
  navigationIntent?: DashboardNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}

function getTimeGreeting(date: Date = new Date()): 'Bonjour' | 'Bonsoir' {
  return date.getHours() < 18 ? 'Bonjour' : 'Bonsoir';
}

function extractFirstName(userName?: string | null): string | null {
  if (!userName) return null;
  const trimmed = userName.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0] ?? null;
}

function formatFrenchDate(date: Date = new Date()): string {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

interface PriorityAction {
  id: string;
  label: string;
  detail: string;
  count?: number;
  tone: 'urgent' | 'warning' | 'primary' | 'neutral';
  tab: Tab;
  icon: typeof LogIn;
}

const PRIORITY_TONE_STYLE: Record<
  PriorityAction['tone'],
  { iconBg: string; badge: 'destructive' | 'warning' | 'brand' | 'outline' }
> = {
  urgent: {
    iconBg: 'bg-[#FDECEB] text-[#8F241D]',
    badge: 'destructive',
  },
  warning: {
    iconBg: 'bg-[#FEF4E1] text-[#8A5008]',
    badge: 'warning',
  },
  primary: {
    iconBg: 'bg-[#EAEFF9] text-[#1E2D6B]',
    badge: 'brand',
  },
  neutral: {
    iconBg: 'bg-[#F7EFE0] text-[#8A682B]',
    badge: 'outline',
  },
};

export function DashboardPage({
  onNavigate,
  permissions = [],
  userName,
  userRole,
  onOpenFloating,
  navigationIntent,
  onClearNavigationIntent,
}: DashboardPageProps) {
  const [resume, setResume] = useState<DashboardResume | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [tickets, setTickets] = useState<MaintenanceTicket[] | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [dashboardView, setDashboardView] = useState<
    'cockpit' | 'agenda' | 'rooms'
  >('cockpit');
  const [opsTab, setOpsTab] = useState<'today' | 'tasks'>('today');

  const navigate = useCallback(
    (tab: Tab) => {
      onNavigate?.(tab);
    },
    [onNavigate],
  );

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResume(await getDashboardResume());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refetch());
  }, [refetch]);

  const can = useCallback(
    (permission: string) => permissions?.includes(permission) ?? false,
    [permissions],
  );

  const refreshRooms = useCallback(() => {
    if (!can('housekeeping:read')) return;
    listRooms()
      .then(setRooms)
      .catch(() => setRooms(null));
  }, [can]);

  useEffect(() => {
    refreshRooms();
  }, [refreshRooms]);

  useEffect(() => {
    if (!can('maintenance:read')) return;
    listTickets({ ouvert: true })
      .then(setTickets)
      .catch(() => setTickets(null));
  }, [can]);

  useEffect(() => {
    if (
      !navigationIntent ||
      navigationIntent.entityType !== 'room' ||
      typeof navigationIntent.entityId !== 'number' ||
      !rooms
    ) {
      return;
    }
    const targetRoom = rooms.find((r) => r.id === navigationIntent.entityId);
    if (targetRoom) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedRoom(targetRoom);
      onClearNavigationIntent?.();
    }
  }, [navigationIntent, rooms, onClearNavigationIntent]);

  const now = new Date();
  const greeting = getTimeGreeting(now);
  const firstName = extractFirstName(userName);
  const formattedDate = formatFrenchDate(now);

  const urgentTickets = useMemo(
    () => tickets?.filter((t) => t.priorite === 'URGENTE') ?? [],
    [tickets],
  );
  const toCleanCount = useMemo(
    () =>
      rooms?.filter(
        (r) => r.statut === 'A_NETTOYER' || r.statut === 'EN_NETTOYAGE',
      ).length ?? 0,
    [rooms],
  );
  const blockedRoomsCount = useMemo(
    () => rooms?.filter((r) => r.statut === 'EN_MAINTENANCE').length ?? 0,
    [rooms],
  );
  const openTasksCount = toCleanCount + (tickets?.length ?? 0);

  const quickActions = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      icon: typeof CalendarPlus;
      tab?: Tab;
      floatingId?: FloatingModuleId;
      primary?: boolean;
    }> = [];

    if (can('reservations:read') || can('reservations:write')) {
      items.push({
        id: 'reservations',
        label: 'Nouvelle réservation',
        icon: CalendarPlus,
        tab: 'reservations',
        floatingId: 'reservations',
        primary: true,
      });
    }
    if (can('checkin:read')) {
      items.push({
        id: 'checkin',
        label: 'Check-in',
        icon: KeyRound,
        tab: 'checkin',
        floatingId: 'checkin',
      });
    }
    if (can('restaurant:write')) {
      items.push({
        id: 'restaurant',
        label: 'Mini-POS Restaurant',
        icon: UtensilsCrossed,
        tab: 'restaurant',
        floatingId: 'restaurant',
      });
    }
    if (can('housekeeping:read')) {
      items.push({
        id: 'housekeeping',
        label: 'Housekeeping',
        icon: Sparkles,
        tab: 'housekeeping',
        floatingId: 'housekeeping',
      });
    }
    if (onOpenFloating) {
      items.push({
        id: 'my-activity',
        label: 'Mon activité',
        icon: Activity,
        floatingId: 'my-activity',
      });
    }
    return items;
  }, [can, onOpenFloating]);

  const priorityActions = useMemo<PriorityAction[]>(() => {
    const list: PriorityAction[] = [];

    if (can('maintenance:read') && urgentTickets.length > 0) {
      list.push({
        id: 'urgent-maintenance',
        label: 'Interventions urgentes à traiter',
        detail:
          blockedRoomsCount > 0
            ? `${blockedRoomsCount} chambre${blockedRoomsCount > 1 ? 's' : ''} bloquée${blockedRoomsCount > 1 ? 's' : ''} en maintenance`
            : 'Tickets prioritaires en attente d’affectation',
        count: urgentTickets.length,
        tone: 'urgent',
        tab: 'maintenance',
        icon: Wrench,
      });
    }

    if (resume && resume.arriveesAujourdhui > 0 && can('checkin:read')) {
      list.push({
        id: 'arrivals-today',
        label: 'Arrivées en attente de check-in',
        detail: 'Préparer les clés, fiches de police et accueil client',
        count: resume.arriveesAujourdhui,
        tone: 'primary',
        tab: 'checkin',
        icon: LogIn,
      });
    }

    if (resume && resume.departsAujourdhui > 0 && can('checkin:read')) {
      list.push({
        id: 'departures-today',
        label: 'Départs à clôturer',
        detail: 'Vérifier les folios et libérer les chambres pour le ménage',
        count: resume.departsAujourdhui,
        tone: 'warning',
        tab: 'checkin',
        icon: LogOut,
      });
    }

    const effectiveToClean =
      rooms !== null ? toCleanCount : (resume?.chambresANettoyer ?? 0);
    if (effectiveToClean > 0 && can('housekeeping:read')) {
      list.push({
        id: 'rooms-to-clean',
        label: 'Chambres à remettre en état',
        detail: 'Coordonner l’équipe d’étage avant les prochaines arrivées',
        count: effectiveToClean,
        tone: 'warning',
        tab: 'housekeeping',
        icon: Sparkles,
      });
    }

    if (
      can('maintenance:read') &&
      tickets &&
      tickets.length > 0 &&
      urgentTickets.length === 0
    ) {
      list.push({
        id: 'open-maintenance',
        label: 'Tickets de maintenance ouverts',
        detail: 'Suivi technique courant des chambres et équipements',
        count: tickets.length,
        tone: 'neutral',
        tab: 'maintenance',
        icon: Wrench,
      });
    }

    if (can('billing:read') && resume) {
      list.push({
        id: 'billing-review',
        label: 'Suivi caisse & facturation du jour',
        detail: `Encaissé : ${resume.encaisseAujourdhui} MAD`,
        tone: 'neutral',
        tab: 'billing',
        icon: Receipt,
      });
    }

    return list;
  }, [
    blockedRoomsCount,
    can,
    resume,
    rooms,
    tickets,
    toCleanCount,
    urgentTickets.length,
  ]);

  const roomStatusBreakdown = useMemo(() => {
    if (!rooms || rooms.length === 0) return null;
    const free = rooms.filter((r) => r.statut === 'LIBRE_PROPRE').length;
    const reserved = rooms.filter((r) => r.statut === 'RESERVEE').length;
    const occupied = rooms.filter(
      (r) => r.statut === 'OCCUPEE' || r.statut === 'DEPART_PREVU',
    ).length;
    const dirty = rooms.filter(
      (r) => r.statut === 'A_NETTOYER' || r.statut === 'EN_NETTOYAGE',
    ).length;
    const maintenance = rooms.filter(
      (r) => r.statut === 'EN_MAINTENANCE',
    ).length;
    return {
      total: rooms.length,
      free,
      reserved,
      occupied,
      dirty,
      maintenance,
    };
  }, [rooms]);

  const canReadRooms = can('housekeeping:read');
  const canReadAgenda =
    canReadRooms && (can('reservations:read') || can('reservations:write'));

  return (
    <div className="animate-makarim-in mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-5 pb-8 sm:p-7 sm:pb-10">
      {/* En-tête d'accueil compact Palace 5* */}
      <section
        aria-label="Accueil tableau de bord"
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] pb-4"
      >
        <div className="min-w-0">
          <h1 className="font-serif text-xl font-semibold tracking-tight text-[#141C2F] sm:text-2xl">
            Tableau de bord
            <span className="mx-2 text-[#C29B59]" aria-hidden="true">
              ·
            </span>
            {greeting}
            {firstName ? (
              <>
                {' '}
                <span className="text-[#1E2D6B]">{firstName}</span>
              </>
            ) : null}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7D5E29]">
              <span className="size-1.5 rounded-full bg-[#C29B59]" />
              <span className="capitalize">{formattedDate}</span>
            </span>
            {userRole && (
              <span className="inline-flex items-center rounded-full border border-[#C29B59]/40 bg-[#F7EFE0] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#7D5E29]">
                {userRole}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {urgentTickets.length > 0 && (
            <Badge variant="destructive" className="gap-1 px-2.5 py-1">
              <AlertTriangle className="size-3.5" />
              {urgentTickets.length} urgent
              {urgentTickets.length > 1 ? 's' : ''}
            </Badge>
          )}

          {quickActions.map((action) => {
            const Icon = action.icon;
            const isFloatingOnly = !action.tab && action.floatingId;
            return (
              <div
                key={action.id}
                className={cn(
                  'inline-flex items-center overflow-hidden rounded-lg border transition-shadow',
                  action.primary
                    ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white shadow-2xs hover:bg-[#162254]'
                    : 'border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]/60 hover:bg-[#FAF8F4]',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (action.tab) {
                      navigate(action.tab);
                    } else if (action.floatingId && onOpenFloating) {
                      onOpenFloating(action.floatingId);
                    }
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]"
                >
                  <Icon
                    className={cn(
                      'size-3.5',
                      action.primary ? 'text-[#E6D2A8]' : 'text-[#1E2D6B]',
                    )}
                  />
                  {action.label}
                </button>
                {onOpenFloating && action.floatingId && !isFloatingOnly && (
                  <button
                    type="button"
                    onClick={() => onOpenFloating(action.floatingId!)}
                    aria-label={`Ouvrir ${action.label} en fenêtre flottante`}
                    title="Ouvrir en fenêtre flottante"
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center border-l px-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]',
                      action.primary
                        ? 'border-white/20 text-white/80 hover:bg-white/10 hover:text-white'
                        : 'border-[#E6E0D4] text-[#535C6E] hover:bg-[#F4F0E8] hover:text-[#1E2D6B]',
                    )}
                  >
                    <PictureInPicture2 className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-lg border-[#DED7C9] bg-white px-3 text-xs font-medium text-[#141C2F] hover:bg-[#F4F0E8]"
            onClick={() => void refetch()}
            disabled={loading}
            aria-label="Actualiser les indicateurs"
          >
            <RefreshCw
              className={cn('mr-1.5 size-3.5', loading && 'animate-spin')}
            />
            Actualiser
          </Button>
        </div>
      </section>

      {/* Navigation par onglets Palace 5* : Cockpit Exploitation | Agenda Réception | Plan par étage */}
      <div
        role="tablist"
        aria-label="Vues du tableau de bord"
        className="flex shrink-0 flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={dashboardView === 'cockpit'}
          onClick={() => setDashboardView('cockpit')}
          className={cn(
            'relative inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]',
            dashboardView === 'cockpit'
              ? 'border-transparent text-white'
              : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/60 hover:bg-[#FAF8F4] hover:text-[#141C2F]',
          )}
        >
          {dashboardView === 'cockpit' && (
            <motion.span
              layoutId="dashboard-view-pill"
              aria-hidden="true"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="pointer-events-none absolute -inset-px rounded-xl bg-[#1E2D6B] shadow-xs"
            />
          )}
          <LayoutDashboard
            className={cn(
              'relative z-10 size-4',
              dashboardView === 'cockpit' ? 'text-[#E6D2A8]' : 'text-[#1E2D6B]',
            )}
          />
          <span className="relative z-10">Cockpit Exploitation</span>
        </button>

        {canReadAgenda && (
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'agenda'}
            onClick={() => setDashboardView('agenda')}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]',
              dashboardView === 'agenda'
                ? 'border-transparent text-white'
                : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/60 hover:bg-[#FAF8F4] hover:text-[#141C2F]',
            )}
          >
            {dashboardView === 'agenda' && (
              <motion.span
                layoutId="dashboard-view-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="pointer-events-none absolute -inset-px rounded-xl bg-[#1E2D6B] shadow-xs"
              />
            )}
            <CalendarDays
              className={cn(
                'relative z-10 size-4',
                dashboardView === 'agenda'
                  ? 'text-[#E6D2A8]'
                  : 'text-[#1E2D6B]',
              )}
            />
            <span className="relative z-10">Agenda Réception</span>
          </button>
        )}

        {canReadRooms && (
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'rooms'}
            onClick={() => setDashboardView('rooms')}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]',
              dashboardView === 'rooms'
                ? 'border-transparent text-white'
                : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/60 hover:bg-[#FAF8F4] hover:text-[#141C2F]',
            )}
          >
            {dashboardView === 'rooms' && (
              <motion.span
                layoutId="dashboard-view-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="pointer-events-none absolute -inset-px rounded-xl bg-[#1E2D6B] shadow-xs"
              />
            )}
            <Building2
              className={cn(
                'relative z-10 size-4',
                dashboardView === 'rooms' ? 'text-[#E6D2A8]' : 'text-[#1E2D6B]',
              )}
            />
            <span className="relative z-10">Plan par étage</span>
            {rooms && rooms.length > 0 && (
              <span
                className={cn(
                  'relative z-10 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                  dashboardView === 'rooms'
                    ? 'bg-white/15 text-[#E6D2A8]'
                    : 'bg-[#F4F0E8] text-[#1E2D6B]',
                )}
              >
                {rooms.length}
              </span>
            )}
          </button>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={dashboardView}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-5"
        >
          {dashboardView === 'cockpit' ? (
            <>
              {/* 4 KPI Palace 5* */}
              {loading && (
                <div
                  aria-label="Chargement des indicateurs"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
                >
                  {Array.from({ length: 4 }, (_, index) => (
                    <KpiCardSkeleton key={index} className="border-[#E6E0D4]" />
                  ))}
                </div>
              )}

              {error && !loading && (
                <ErrorState
                  title="Impossible de charger les indicateurs"
                  description={error}
                  onRetry={() => void refetch()}
                />
              )}

              {resume && !loading && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.4,
                      delay: 0,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <KpiCard
                      label="Taux d'occupation"
                      value={
                        <AnimatedNumber
                          value={resume.tauxOccupation}
                          suffix="%"
                        />
                      }
                      progress={resume.tauxOccupation}
                      hint={`${resume.chambresOccupees} / ${resume.totalChambres} chambres occupées · maintenance incluse`}
                      icon={BedDouble}
                      tone="primary"
                      className="h-full border-[#E6E0D4] transition-shadow hover:border-[#C29B59]/70 hover:shadow-md"
                      onClick={
                        canReadRooms
                          ? () => setDashboardView('rooms')
                          : undefined
                      }
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.4,
                      delay: 0.07,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <KpiCard
                      label="Arrivées du jour"
                      value={
                        <AnimatedNumber value={resume.arriveesAujourdhui} />
                      }
                      hint={
                        resume.arriveesAujourdhui > 0
                          ? 'Check-in attendus aujourd’hui'
                          : 'Aucune arrivée prévue'
                      }
                      icon={LogIn}
                      tone={
                        resume.arriveesAujourdhui > 0 ? 'success' : 'neutral'
                      }
                      className="h-full border-[#E6E0D4] transition-shadow hover:border-[#C29B59]/70 hover:shadow-md"
                      onClick={
                        can('checkin:read')
                          ? () => navigate('checkin')
                          : undefined
                      }
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.4,
                      delay: 0.14,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <KpiCard
                      label="Départs du jour"
                      value={
                        <AnimatedNumber value={resume.departsAujourdhui} />
                      }
                      hint={
                        resume.departsAujourdhui > 0
                          ? 'Check-out à clôturer'
                          : 'Aucun départ prévu'
                      }
                      icon={LogOut}
                      tone={
                        resume.departsAujourdhui > 0 ? 'warning' : 'neutral'
                      }
                      className="h-full border-[#E6E0D4] transition-shadow hover:border-[#C29B59]/70 hover:shadow-md"
                      onClick={
                        can('checkin:read')
                          ? () => navigate('checkin')
                          : undefined
                      }
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.4,
                      delay: 0.21,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <KpiCard
                      label="Encaissé aujourd'hui"
                      value={
                        <MoneyDisplay
                          value={resume.encaisseAujourdhui}
                          className="font-mono text-2xl font-semibold whitespace-nowrap text-[#141C2F] tabular-nums"
                        />
                      }
                      hint={`${resume.chambresANettoyer} chambre${resume.chambresANettoyer > 1 ? 's' : ''} à nettoyer`}
                      icon={Banknote}
                      tone="neutral"
                      className="h-full border-[#E6E0D4] transition-shadow hover:border-[#C29B59]/70 hover:shadow-md"
                      onClick={
                        can('billing:read')
                          ? () => navigate('billing')
                          : undefined
                      }
                    />
                  </motion.div>
                </div>
              )}

              {resume && !loading && (
                <AiBriefingCard
                  resume={resume}
                  toCleanCount={toCleanCount}
                  blockedRoomsCount={blockedRoomsCount}
                  urgentTicketsCount={urgentTickets.length}
                  canReadRooms={canReadRooms}
                  canReadCheckin={can('checkin:read')}
                  canReadHousekeeping={can('housekeeping:read')}
                  canReadMaintenance={can('maintenance:read')}
                  canReadBilling={can('billing:read')}
                  onNavigate={navigate}
                  onOpenRoomsView={() => setDashboardView('rooms')}
                />
              )}

              {/* Priorités immédiates du jour + Mouvements du jour (Arrivées / Départs / À traiter) */}
              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.25fr_1fr]">
                <section
                  aria-labelledby="dashboard-priority-actions"
                  className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-center justify-between gap-2 pb-3">
                    <div>
                      <h2
                        id="dashboard-priority-actions"
                        className="font-serif text-lg font-semibold text-[#141C2F]"
                      >
                        Actions prioritaires du jour
                      </h2>
                      <p className="text-xs text-[#535C6E]">
                        Accès direct aux points d&apos;attention opérationnels.
                      </p>
                    </div>
                    {priorityActions.length > 0 && (
                      <span className="rounded-full border border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold text-[#1E2D6B] tabular-nums">
                        {priorityActions.length}
                      </span>
                    )}
                  </div>

                  {priorityActions.length === 0 ? (
                    <div className="flex items-center gap-3 rounded-xl border border-[#CBE8DA] bg-[#E8F5EE]/60 px-4 py-3.5 text-sm text-[#154A34]">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>
                        Toutes les opérations prioritaires du jour sont sous
                        contrôle.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {priorityActions.map((item) => {
                        const Icon = item.icon;
                        const style = PRIORITY_TONE_STYLE[item.tone];
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigate(item.tab)}
                            className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E6E0D4]/90 bg-[#FAF8F4]/50 px-3.5 py-2.5 text-left transition-all hover:border-[#C29B59]/60 hover:bg-[#FAF8F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={cn(
                                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                  style.iconBg,
                                )}
                              >
                                <Icon className="size-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#141C2F]">
                                  {item.label}
                                </p>
                                <p className="truncate text-xs text-[#535C6E]">
                                  {item.detail}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {item.count !== undefined && (
                                <Badge
                                  variant={style.badge}
                                  className="tabular-nums"
                                >
                                  {item.count}
                                </Badge>
                              )}
                              <ArrowRight className="size-4 text-[#535C6E] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1E2D6B]" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Mouvements du jour : Arrivées / Départs / À traiter */}
                <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
                  <div className="flex items-center border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 pt-3">
                    <button
                      type="button"
                      onClick={() => setOpsTab('today')}
                      className={cn(
                        'relative cursor-pointer px-3 pb-3 text-sm font-semibold transition-colors',
                        opsTab === 'today'
                          ? 'text-[#1E2D6B] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#C29B59]'
                          : 'text-[#535C6E] hover:text-[#141C2F]',
                      )}
                    >
                      Arrivées &amp; Départs
                    </button>
                    {(canReadRooms || can('maintenance:read')) && (
                      <button
                        type="button"
                        onClick={() => setOpsTab('tasks')}
                        className={cn(
                          'relative flex cursor-pointer items-center gap-1.5 px-3 pb-3 text-sm font-semibold transition-colors',
                          opsTab === 'tasks'
                            ? 'text-[#1E2D6B] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#C29B59]'
                            : 'text-[#535C6E] hover:text-[#141C2F]',
                        )}
                      >
                        À traiter
                        {openTasksCount > 0 && (
                          <span className="rounded-full bg-[#F4F0E8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E2D6B] tabular-nums">
                            {openTasksCount}
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                  <div className="p-2 [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:shadow-none">
                    {opsTab === 'today' ? (
                      <TodayPanel
                        canRead={can('checkin:read')}
                        onNavigate={() => navigate('checkin')}
                      />
                    ) : (
                      <ATraiterPanel
                        rooms={canReadRooms ? rooms : null}
                        tickets={can('maintenance:read') ? tickets : null}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Synthèse rapide du parc chambres — Palace 5* */}
              <section
                aria-label="Synthèse du parc chambres"
                className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E0D4] pb-4">
                  <div>
                    <div className="mb-1.5 h-0.5 w-8 rounded-full bg-[#C29B59]" />
                    <h2 className="font-serif text-lg font-semibold text-[#141C2F]">
                      Synthèse rapide du parc chambres
                    </h2>
                    <p className="mt-0.5 text-xs text-[#535C6E]">
                      Répartition en temps réel des statuts d&apos;hébergement.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canReadAgenda && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-lg border-[#E6E0D4] text-xs font-medium text-[#1E2D6B] hover:border-[#C29B59] hover:bg-[#FAF8F4]"
                        onClick={() => setDashboardView('agenda')}
                      >
                        <CalendarDays className="mr-1.5 size-3.5 text-[#C29B59]" />
                        Agenda Réception
                      </Button>
                    )}
                    {canReadRooms && (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        className="h-8 rounded-lg bg-[#1E2D6B] text-xs font-semibold text-white hover:bg-[#162254]"
                        onClick={() => setDashboardView('rooms')}
                      >
                        <Building2 className="mr-1.5 size-3.5 text-[#E6D2A8]" />
                        Ouvrir le plan par étage
                      </Button>
                    )}
                    {canReadRooms && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-lg border-[#E6E0D4] text-xs font-medium text-[#1E2D6B] hover:bg-[#FAF8F4]"
                        onClick={() => navigate('housekeeping')}
                      >
                        Housekeeping
                      </Button>
                    )}
                  </div>
                </div>

                {roomStatusBreakdown ? (
                  <div className="space-y-5 pt-5">
                    {/* Barre horizontale segmentée + total */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#535C6E]">
                        <span className="font-medium text-[#141C2F]">
                          Parc total
                        </span>
                        <span className="font-mono font-semibold text-[#1E2D6B] tabular-nums">
                          {roomStatusBreakdown.total} chambre
                          {roomStatusBreakdown.total > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div
                        role="img"
                        aria-label={`Répartition visuelle : ${roomStatusBreakdown.free} libres, ${roomStatusBreakdown.occupied} occupées, ${roomStatusBreakdown.dirty} à nettoyer, ${roomStatusBreakdown.maintenance} en maintenance sur ${roomStatusBreakdown.total} chambres`}
                        className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full bg-[#F4F0E8] p-0.5"
                      >
                        {roomStatusBreakdown.free > 0 && (
                          <div
                            title={`Libres & propres : ${roomStatusBreakdown.free}`}
                            style={{
                              width: `${(roomStatusBreakdown.free / roomStatusBreakdown.total) * 100}%`,
                            }}
                            className="h-full rounded-full bg-[#166E4D] transition-all"
                          />
                        )}
                        {roomStatusBreakdown.reserved > 0 && (
                          <div
                            title={`Réservées : ${roomStatusBreakdown.reserved}`}
                            style={{
                              width: `${(roomStatusBreakdown.reserved / roomStatusBreakdown.total) * 100}%`,
                            }}
                            className="h-full rounded-full bg-sky-500 transition-all"
                          />
                        )}
                        {roomStatusBreakdown.occupied > 0 && (
                          <div
                            title={`Occupées / Départs : ${roomStatusBreakdown.occupied}`}
                            style={{
                              width: `${(roomStatusBreakdown.occupied / roomStatusBreakdown.total) * 100}%`,
                            }}
                            className="h-full rounded-full bg-[#1E2D6B] transition-all"
                          />
                        )}
                        {roomStatusBreakdown.dirty > 0 && (
                          <div
                            title={`À nettoyer / Ménage : ${roomStatusBreakdown.dirty}`}
                            style={{
                              width: `${(roomStatusBreakdown.dirty / roomStatusBreakdown.total) * 100}%`,
                            }}
                            className="h-full rounded-full bg-amber-500 transition-all"
                          />
                        )}
                        {roomStatusBreakdown.maintenance > 0 && (
                          <div
                            title={`En maintenance : ${roomStatusBreakdown.maintenance}`}
                            style={{
                              width: `${(roomStatusBreakdown.maintenance / roomStatusBreakdown.total) * 100}%`,
                            }}
                            className="h-full rounded-full bg-rose-500 transition-all"
                          />
                        )}
                      </div>
                    </div>

                    {/* Tuiles de statut aérées */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-[#CBE8DA] bg-[#FAFDFB] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#154A34]">
                            <span className="size-2 rounded-full bg-[#166E4D]" />
                            Libres &amp; propres
                          </span>
                          <span className="font-mono text-[11px] text-[#535C6E] tabular-nums">
                            {Math.round(
                              (roomStatusBreakdown.free /
                                roomStatusBreakdown.total) *
                                100,
                            )}
                            %
                          </span>
                        </div>
                        <p className="font-serif mt-2 text-2xl font-semibold text-[#154A34] tabular-nums">
                          {roomStatusBreakdown.free}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#1E2D6B]/20 bg-[#F8FAFE] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E2D6B]">
                            <span className="size-2 rounded-full bg-[#1E2D6B]" />
                            Occupées / Départs
                          </span>
                          <span className="font-mono text-[11px] text-[#535C6E] tabular-nums">
                            {Math.round(
                              (roomStatusBreakdown.occupied /
                                roomStatusBreakdown.total) *
                                100,
                            )}
                            %
                          </span>
                        </div>
                        <p className="font-serif mt-2 text-2xl font-semibold text-[#1E2D6B] tabular-nums">
                          {roomStatusBreakdown.occupied}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#F5D79E] bg-[#FFFDF8] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7D4508]">
                            <span className="size-2 rounded-full bg-amber-500" />
                            À nettoyer / Ménage
                          </span>
                          <span className="font-mono text-[11px] text-[#535C6E] tabular-nums">
                            {Math.round(
                              (roomStatusBreakdown.dirty /
                                roomStatusBreakdown.total) *
                                100,
                            )}
                            %
                          </span>
                        </div>
                        <p className="font-serif mt-2 text-2xl font-semibold text-[#7D4508] tabular-nums">
                          {roomStatusBreakdown.dirty}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#F6C8C5] bg-[#FFFBFB] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F241D]">
                            <span className="size-2 rounded-full bg-rose-500" />
                            En maintenance
                          </span>
                          <span className="font-mono text-[11px] text-[#535C6E] tabular-nums">
                            {Math.round(
                              (roomStatusBreakdown.maintenance /
                                roomStatusBreakdown.total) *
                                100,
                            )}
                            %
                          </span>
                        </div>
                        <p className="font-serif mt-2 text-2xl font-semibold text-[#8F241D] tabular-nums">
                          {roomStatusBreakdown.maintenance}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] px-4 py-6 text-center text-xs text-[#535C6E]">
                    {resume
                      ? `${resume.chambresOccupees} occupées sur ${resume.totalChambres} chambres (${resume.chambresANettoyer} à nettoyer).`
                      : 'Synthèse du parc indisponible.'}
                  </div>
                )}
              </section>

              {can('reporting:read') && (
                <div className="pb-6">
                  <Suspense
                    fallback={
                      <Skeleton className="h-[180px] w-full rounded-2xl" />
                    }
                  >
                    <OperationalForecastStrip />
                  </Suspense>
                </div>
              )}
            </>
          ) : dashboardView === 'agenda' ? (
            <div className="pb-6">
              <ReceptionAgendaView
                rooms={rooms}
                permissions={permissions}
                onSelectRoom={setSelectedRoom}
                onNavigate={(target) => navigate(target)}
                onOpenFloating={onOpenFloating}
                onRoomsChanged={refreshRooms}
              />
            </div>
          ) : (
            <div className="pb-6">
              {canReadRooms && (
                <RoomsStateGrid
                  rooms={rooms}
                  onNavigate={() => navigate('housekeeping')}
                  onRoomClick={setSelectedRoom}
                />
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <RoomContextModal
        room={selectedRoom}
        rooms={rooms ?? []}
        permissions={permissions ?? []}
        onClose={() => setSelectedRoom(null)}
        onNavigate={(target) => navigate(target)}
        onRoomsChanged={refreshRooms}
      />
    </div>
  );
}
