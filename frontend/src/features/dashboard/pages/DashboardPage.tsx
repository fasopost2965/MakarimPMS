import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { KpiCardSkeleton } from '@/components/ui/kpi-card';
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
import { ATraiterPanel } from '../components/ATraiterPanel';
import { TodayPanel } from '../components/TodayPanel';
import { RoomContextModal } from '../components/RoomContextModal';

// DESIGN-005 (intégration Prototype D3 validée, /design-preview/d3) —
// remplace l'ancienne prévision en aire (OccupancyForecastCard, fichier
// conservé mais plus monté ici) par la présentation horizontale compacte
// validée. Recharts n'étant plus utilisé sur ce composant, ce lazy import
// reste néanmoins nécessaire pour ne charger le calcul/l'appel réseau que
// si reporting:read est accordée (même logique qu'avant ce lot).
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
  // DESIGN-010 — la tuile "Facturation" ouvre désormais le vrai module
  // Billing Center (`/billing`, billing:read) au lieu de `checkin`.
  | 'billing';

interface Props {
  onNavigate: (target: DashboardTarget) => void;
  permissions: string[] | null;
}

function dateDuJour() {
  return new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// Vue d'ensemble opérationnelle — DESIGN-005 (intégration du Prototype D3
// validé par le propriétaire produit, ce lot transplante sa composition
// dans les composants réels : header compact, Accès rapides, KPI, grille
// opérationnelle Chambres/À traiter/Aujourd'hui, prévision). Toutes les
// valeurs proviennent des mêmes endpoints REAL déjà utilisés par l'écran
// précédent (GET /dashboard/resume, GET /rooms, GET /maintenance-tickets,
// GET /reservations/arrivees-du-jour, GET /stays/departs-du-jour, GET
// /reporting/yield-forecast) : aucun indicateur inventé, aucune nouvelle
// route. RevPAR/ADR restent volontairement absents — aucun endpoint ne les
// expose.
export function DashboardPage({ onNavigate, permissions }: Props) {
  const [resume, setResume] = useState<DashboardResume | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [tickets, setTickets] = useState<MaintenanceTicket[] | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [opsTab, setOpsTab] = useState<'today' | 'tasks'>('today');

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

  const can = (permission: string) =>
    permissions?.includes(permission) ?? false;

  // Chambres/tickets : sections non critiques (RoomsStateGrid/ATraiterPanel/
  // badges Accès rapides), échec silencieux comme les anciens widgets
  // qu'elles remplacent — jamais de bannière d'erreur pour ces deux appels,
  // seule la section correspondante reste simplement non affichée.
  const refreshRooms = useCallback(() => {
    if (!can('housekeeping:read')) return;
    listRooms()
      .then(setRooms)
      .catch(() => setRooms(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissions]);

  useEffect(() => {
    refreshRooms();
  }, [refreshRooms]);

  useEffect(() => {
    if (!can('maintenance:read')) return;

    listTickets({ ouvert: true })
      .then(setTickets)
      .catch(() => setTickets(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissions]);

  const urgentTickets = tickets?.filter((t) => t.priorite === 'URGENTE') ?? [];
  const toCleanCount =
    rooms?.filter((r) => r.statut === 'A_NETTOYER').length ?? 0;
  const openTasksCount = toCleanCount + (tickets?.length ?? 0);

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-6 p-5 sm:p-7">
      {/* En-tête éditorial Direction 1 — Playfair Display + Bleu Logo Makarim */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[30px]">
            Bonjour · <span className="capitalize">{dateDuJour()}</span>
          </h1>
          <p className="mt-1 text-sm text-[#535C6E]">
            Aperçu opérationnel de la réception et de l&apos;état des chambres.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          {urgentTickets.length > 0 && (
            <Badge variant="destructive" className="gap-1 px-2.5 py-1">
              <AlertTriangle className="size-3.5" />
              {urgentTickets.length} urgent
              {urgentTickets.length > 1 ? 's' : ''}
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-lg border-[#DED7C9] bg-white px-3.5 text-xs font-medium text-[#141C2F] hover:bg-[#F4F0E8]"
            onClick={() => void refetch()}
            disabled={loading}
            aria-label="Actualiser les indicateurs"
          >
            <RefreshCw className={cn('mr-1.5 size-3.5', loading && 'animate-spin')} />
            Actualiser
          </Button>
        </div>
      </div>

      {loading && (
        <div
          aria-label="Chargement des indicateurs"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <KpiCardSkeleton key={index} />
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
          <div
            role={can('housekeeping:read') ? 'button' : undefined}
            tabIndex={can('housekeeping:read') ? 0 : undefined}
            onClick={() => can('housekeeping:read') && onNavigate('housekeeping')}
            className="group cursor-pointer rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] transition-all hover:border-[#C29B59]/50 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-medium text-[#535C6E]">
                Taux d&apos;occupation
              </span>
              <span className="text-xs font-semibold text-[#535C6E] tabular-nums">
                {resume.chambresOccupees} / {resume.totalChambres} ch.
              </span>
            </div>
            <p className="font-serif mt-3 text-3xl font-semibold tracking-tight text-[#141C2F] tabular-nums">
              {resume.tauxOccupation}%
            </p>
            <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F2ECE0]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.max(4, resume.tauxOccupation))}%`,
                  background:
                    'linear-gradient(90deg, #1E2D6B 0%, #C29B59 100%)',
                }}
              />
            </div>
          </div>

          <div
            role={can('checkin:read') ? 'button' : undefined}
            tabIndex={can('checkin:read') ? 0 : undefined}
            onClick={() => can('checkin:read') && onNavigate('checkin')}
            className="group cursor-pointer rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] transition-all hover:border-[#C29B59]/50 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#535C6E]">
                Arrivées du jour
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#EAEFF9] text-[#1E2D6B]">
                <LogIn className="size-4" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <p className="font-serif text-3xl font-semibold text-[#141C2F] tabular-nums">
                {resume.arriveesAujourdhui}
              </p>
              <span className="text-xs text-[#535C6E]">Check-in prévus</span>
            </div>
          </div>

          <div
            role={can('checkin:read') ? 'button' : undefined}
            tabIndex={can('checkin:read') ? 0 : undefined}
            onClick={() => can('checkin:read') && onNavigate('checkin')}
            className="group cursor-pointer rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] transition-all hover:border-[#C29B59]/50 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#535C6E]">
                Départs du jour
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#FEF3DC] text-[#A85A0C]">
                <LogOut className="size-4" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <p className="font-serif text-3xl font-semibold text-[#141C2F] tabular-nums">
                {resume.departsAujourdhui}
              </p>
              <span className="text-xs text-[#535C6E]">Check-out prévus</span>
            </div>
          </div>

          <div
            role={can('billing:read') ? 'button' : undefined}
            tabIndex={can('billing:read') ? 0 : undefined}
            onClick={() => can('billing:read') && onNavigate('billing')}
            className="group cursor-pointer rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] transition-all hover:border-[#C29B59]/50 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#535C6E]">
                Encaissé aujourd&apos;hui
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#F7EFE0] text-[#9A7432]">
                <Banknote className="size-4" />
              </span>
            </div>
            <div className="mt-3">
              <MoneyDisplay
                value={resume.encaisseAujourdhui}
                className="font-serif text-2xl font-semibold whitespace-nowrap text-[#141C2F]"
              />
              <p className="mt-0.5 text-xs text-[#535C6E]">
                {resume.chambresANettoyer} chambre
                {resume.chambresANettoyer > 1 ? 's' : ''} à nettoyer
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Zone opérationnelle asymétrique Direction 1 (65% Room Board / 35% Panneau unifié) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.85fr_1fr]">
        {can('housekeeping:read') && (
          <RoomsStateGrid
            rooms={rooms}
            onNavigate={() => onNavigate('housekeeping')}
            onRoomClick={setSelectedRoom}
          />
        )}

        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="flex items-center border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 pt-3">
            <button
              type="button"
              onClick={() => setOpsTab('today')}
              className={cn(
                'relative px-3 pb-3 text-sm font-semibold transition-colors',
                opsTab === 'today'
                  ? 'text-[#1E2D6B] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#C29B59]'
                  : 'text-[#535C6E] hover:text-[#141C2F]',
              )}
            >
              Arrivées &amp; Départs
            </button>
            {(can('housekeeping:read') || can('maintenance:read')) && (
              <button
                type="button"
                onClick={() => setOpsTab('tasks')}
                className={cn(
                  'relative flex items-center gap-1.5 px-3 pb-3 text-sm font-semibold transition-colors',
                  opsTab === 'tasks'
                    ? 'text-[#1E2D6B] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#C29B59]'
                    : 'text-[#535C6E] hover:text-[#141C2F]',
                )}
              >
                À traiter
                {openTasksCount > 0 && (
                  <span className="rounded-full bg-[#F4F0E8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E2D6B]">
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
                onNavigate={() => onNavigate('checkin')}
              />
            ) : (
              <ATraiterPanel
                rooms={can('housekeeping:read') ? rooms : null}
                tickets={can('maintenance:read') ? tickets : null}
              />
            )}
          </div>
        </div>
      </div>

      {can('reporting:read') && (
        <Suspense fallback={<Skeleton className="h-[130px] w-full" />}>
          <OperationalForecastStrip />
        </Suspense>
      )}

      <RoomContextModal
        room={selectedRoom}
        rooms={rooms ?? []}
        permissions={permissions}
        onClose={() => setSelectedRoom(null)}
        onNavigate={onNavigate}
        onRoomsChanged={refreshRooms}
      />
    </div>
  );
}
