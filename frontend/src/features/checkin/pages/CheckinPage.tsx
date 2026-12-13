import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Skeleton } from '@/components/ui/skeleton';
import { toastManager } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { RoomContextModal } from '../../dashboard/components/RoomContextModal';
import type { DashboardTarget } from '../../dashboard/pages/DashboardPage';
import { arrivalsToday, listRooms, markNoShow } from '../../reservations/api';
import { toISODate } from '../../reservations/date-utils';
import { NoShowDialog } from '../../reservations/components/NoShowDialog';
import type { Reservation, Room } from '../../reservations/types';
import {
  changeRoom,
  checkinFromReservation,
  checkinWalkIn,
  checkoutStay,
  extendStay,
  getStay,
  listDepartsDuJour,
  listStaysEnCours,
} from '../api';
import type { Stay, WalkinCheckinInput } from '../types';
import { WalkinCheckinDialog } from '../components/WalkinCheckinDialog';
import { ReservationCheckinDialog } from '../components/ReservationCheckinDialog';
import { ExtendStayDialog } from '../components/ExtendStayDialog';
import { ChangeRoomDialog } from '../components/ChangeRoomDialog';
import { ArrivalContextPanel } from '../components/ArrivalContextPanel';
import { StayContextPanel } from '../components/StayContextPanel';
import { DepartureContextPanel } from '../components/DepartureContextPanel';
import type { FrontDeskView } from '../components/FrontDeskToolbar';
import { ArrivalsView } from '../components/ArrivalsView';
import { ActiveStaysView } from '../components/ActiveStaysView';
import { DeparturesView } from '../components/DeparturesView';

const FRONT_DESK_TABS: {
  key: FrontDeskView;
  label: string;
  subtitle: string;
  icon: typeof LogIn;
}[] = [
  {
    key: 'arrivees',
    label: 'Arrivées',
    subtitle:
      'Réservations confirmées attendues aujourd’hui · Check-in et gestion no-show',
    icon: LogIn,
  },
  {
    key: 'sejours',
    label: 'Séjours',
    subtitle:
      'Clients actuellement hébergés · Fiches de police DGSN, prolongations et changements de chambre',
    icon: BedDouble,
  },
  {
    key: 'departs',
    label: 'Départs',
    subtitle:
      'Départs prévus aujourd’hui · Solde folio, mise en compte City Ledger et check-out',
    icon: LogOut,
  },
];

// DESIGN-009 — un séjour créé via le check-in walk-in (StayService.
// checkinWalkIn) n'a jamais de Reservation associée (reservationId reste
// null) : seul ce chemin produit un séjour sans réservation.
function notifyCheckinDone(
  guest: { nom: string; prenom: string },
  room: { numero: string },
) {
  toastManager.add({
    title: 'Check-in effectué',
    description: `${guest.prenom} ${guest.nom} — Chambre ${room.numero} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
    type: 'success',
  });
}

function matchesSearch(
  query: string,
  guest: { nom: string; prenom: string },
  roomNumero: string,
) {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    guest.nom.toLowerCase().includes(q) ||
    guest.prenom.toLowerCase().includes(q) ||
    roomNumero.toLowerCase().includes(q)
  );
}

// Écran Front Desk Palace 5* (Accueil / Check-in / Check-out) : en-tête
// Playfair Display, 4 cartes KPI animées, onglets Arrivées / Séjours / Départs
// et panneaux contextuels complets (Check-in, Walk-in, Fiche de Police,
// Prolongation, Changement de chambre, Check-out).
export function CheckinPage({
  permissions,
  onNavigate,
}: {
  permissions: string[] | null;
  onNavigate?: (target: DashboardTarget) => void;
}) {
  const [view, setView] = useState<FrontDeskView>('arrivees');
  const [search, setSearch] = useState('');

  const [arrivals, setArrivals] = useState<Reservation[]>([]);
  const [staysEnCours, setStaysEnCours] = useState<Stay[]>([]);
  const [departs, setDeparts] = useState<Stay[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Panneau contextuel — Arrivée.
  const [selectedArrival, setSelectedArrival] = useState<Reservation | null>(
    null,
  );

  // Check-in réel (dialogue de confirmation existant, ReservationCheckinDialog).
  const [checkingInReservationId, setCheckingInReservationId] = useState<
    number | null
  >(null);
  const [checkingInReservation, setCheckingInReservation] =
    useState<Reservation | null>(null);

  // No-show (DESIGN-007, réutilisé tel quel — NoShowDialog + markNoShow).
  const [noShowReservation, setNoShowReservation] =
    useState<Reservation | null>(null);
  const [noShowMotif, setNoShowMotif] = useState('');
  const [noShowSubmitting, setNoShowSubmitting] = useState(false);
  const [noShowError, setNoShowError] = useState<string | null>(null);

  const [walkinOpen, setWalkinOpen] = useState(false);
  const [walkinSubmitting, setWalkinSubmitting] = useState(false);
  const [walkinError, setWalkinError] = useState<string | null>(null);

  // Panneau contextuel — Séjour en cours / Départ du jour.
  const [viewingStay, setViewingStay] = useState<Stay | null>(null);
  const [viewingKind, setViewingKind] = useState<'sejour' | 'depart' | null>(
    null,
  );
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [soldeDu, setSoldeDu] = useState<string | null>(null);
  const [forcingCheckout, setForcingCheckout] = useState(false);

  const [extendDialogOpen, setExtendDialogOpen] = useState(false);
  const [extending, setExtending] = useState(false);
  const [extendError, setExtendError] = useState<unknown>(null);

  const [changeRoomDialogOpen, setChangeRoomDialogOpen] = useState(false);
  const [changingRoom, setChangingRoom] = useState(false);
  const [changeRoomError, setChangeRoomError] = useState<unknown>(null);

  // RoomContextModal (DESIGN-006). Toujours ouvert après fermeture du panneau parent.
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  const todayISO = toISODate(new Date());

  const refetch = useCallback(async () => {
    setLoadError(null);
    try {
      const [arrivalsData, staysData, departsData, roomsData] =
        await Promise.all([
          arrivalsToday(),
          listStaysEnCours(),
          listDepartsDuJour(),
          listRooms(),
        ]);
      setArrivals(arrivalsData);
      setStaysEnCours(staysData);
      setDeparts(departsData);
      setRooms(roomsData);
      setViewingStay((current) =>
        current
          ? ([...staysData, ...departsData].find((s) => s.id === current.id) ??
            current)
          : null,
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refetch());
  }, [refetch]);

  function handleRefresh() {
    setRefreshing(true);
    void refetch();
  }

  function openStayPanel(stay: Stay, kind: 'sejour' | 'depart') {
    setSoldeDu(null);
    setCheckoutError(null);
    setExtendError(null);
    setChangeRoomError(null);
    setViewingKind(kind);
    setViewingStay(stay);
  }

  function closeStayPanel() {
    setViewingStay(null);
    setViewingKind(null);
    setCheckoutError(null);
    setSoldeDu(null);
  }

  async function handleCheckin(reservationId: number, nombreOccupants: number) {
    setActionError(null);
    setCheckingInReservationId(reservationId);
    try {
      const stay = await checkinFromReservation(reservationId, nombreOccupants);
      notifyCheckinDone(stay.guest, stay.room);
      setCheckingInReservation(null);
      setView('sejours');
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur de check-in');
    } finally {
      setCheckingInReservationId(null);
    }
  }

  async function handleNoShowConfirm() {
    if (!noShowReservation) return;
    setNoShowSubmitting(true);
    setNoShowError(null);
    try {
      await markNoShow(noShowReservation.id, noShowMotif);
      toastManager.add({
        title: 'Non-présentation enregistrée',
        description: `${noShowReservation.guest.prenom} ${noShowReservation.guest.nom}`,
        type: 'success',
      });
      setNoShowReservation(null);
      setNoShowMotif('');
      await refetch();
    } catch (err) {
      setNoShowError(
        err instanceof Error ? err.message : 'Erreur lors du no-show',
      );
    } finally {
      setNoShowSubmitting(false);
    }
  }

  async function handleWalkinConfirm(input: WalkinCheckinInput) {
    setWalkinSubmitting(true);
    setWalkinError(null);
    try {
      const stay = await checkinWalkIn(input);
      notifyCheckinDone(stay.guest, stay.room);
      setWalkinOpen(false);
      setView('sejours');
      await refetch();
    } catch (err) {
      setWalkinError(err instanceof Error ? err.message : 'Erreur de check-in');
    } finally {
      setWalkinSubmitting(false);
    }
  }

  async function handleCheckout() {
    if (!viewingStay) return;
    setCheckingOut(true);
    setCheckoutError(null);
    try {
      const result = await checkoutStay(viewingStay.id);
      setSoldeDu(result.soldeDu);
      setViewingStay(result);
      await refetch();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Erreur de check-out',
      );
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleCheckoutOnAccount(companyId: number) {
    if (!viewingStay) return;
    setCheckingOut(true);
    setCheckoutError(null);
    try {
      const result = await checkoutStay(viewingStay.id, {
        miseEnCompte: true,
        companyId,
      });
      setSoldeDu(result.soldeDu);
      setViewingStay(result);
      toastManager.add({
        title: 'Check-out mis en compte entreprise',
        description: `${result.guest.prenom} ${result.guest.nom} — Chambre ${result.room.numero} (City Ledger)`,
        type: 'success',
      });
      await refetch();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Erreur de mise en compte B2B',
      );
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleForceCheckout(motif: string) {
    if (!viewingStay) return;
    setForcingCheckout(true);
    setCheckoutError(null);
    try {
      const result = await checkoutStay(viewingStay.id, {
        force: true,
        motif,
      });
      setSoldeDu(result.soldeDu);
      setViewingStay(result);
      toastManager.add({
        title: 'Check-out forcé effectué',
        description: `${result.guest.prenom} ${result.guest.nom} — Chambre ${result.room.numero}`,
        type: 'success',
      });
      await refetch();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Erreur de check-out forcé',
      );
    } finally {
      setForcingCheckout(false);
    }
  }

  async function handleExtendStay(
    nouvelleDateCheckoutPrevue: string,
    motif: string,
  ) {
    if (!viewingStay) return;
    const stayId = viewingStay.id;
    setExtending(true);
    setExtendError(null);
    try {
      await extendStay(stayId, nouvelleDateCheckoutPrevue, motif);
      setExtendDialogOpen(false);
      try {
        const refreshed = await getStay(stayId);
        setViewingStay(refreshed);
        toastManager.add({
          title: 'Séjour prolongé',
          description: `Nouvelle date de départ prévue : ${nouvelleDateCheckoutPrevue}`,
          type: 'success',
        });
      } catch {
        toastManager.add({
          title: 'Prolongation enregistrée',
          description:
            "L'affichage n'a pas pu être actualisé immédiatement — rafraîchissement en cours.",
          type: 'success',
        });
      }
      await refetch();
    } catch (err) {
      setExtendError(err);
    } finally {
      setExtending(false);
    }
  }

  async function handleChangeRoom(
    newRoomId: number,
    motif: string,
    pricingFingerprint: string,
  ) {
    if (!viewingStay) return;
    const stayId = viewingStay.id;
    setChangingRoom(true);
    setChangeRoomError(null);
    try {
      await changeRoom(stayId, newRoomId, motif, pricingFingerprint);
      setChangeRoomDialogOpen(false);
      try {
        const refreshed = await getStay(stayId);
        setViewingStay(refreshed);
        toastManager.add({
          title: 'Chambre changée',
          description: `Chambre ${refreshed.room.numero} — ${refreshed.room.roomType.nom}`,
          type: 'success',
        });
      } catch {
        toastManager.add({
          title: 'Changement de chambre enregistré',
          description:
            "L'affichage n'a pas pu être actualisé immédiatement — rafraîchissement en cours.",
          type: 'success',
        });
      }
      await refetch();
    } catch (err) {
      setChangeRoomError(err);
    } finally {
      setChangingRoom(false);
    }
  }

  const filteredArrivals = arrivals.filter((r) =>
    matchesSearch(search, r.guest, r.room.numero),
  );
  const filteredStaysEnCours = staysEnCours.filter((s) =>
    matchesSearch(search, s.guest, s.room.numero),
  );
  const filteredDeparts = departs.filter((s) =>
    matchesSearch(search, s.guest, s.room.numero),
  );

  const fichesPoliceACompleter =
    staysEnCours.filter((s) => !s.policeRecord).length +
    departs.filter((s) => !s.policeRecord).length;

  const availableRoomsCount = rooms.filter(
    (r) => r.statut === 'LIBRE_PROPRE',
  ).length;

  const canWalkin = permissions?.includes('checkin:write') ?? false;
  const canForceCheckout =
    permissions?.includes('checkin:force-checkout') ?? false;

  const ContextPanel =
    viewingKind === 'depart' ? DepartureContextPanel : StayContextPanel;

  const activeTabMeta =
    FRONT_DESK_TABS.find((t) => t.key === view) ?? FRONT_DESK_TABS[0];

  return (
    <div className="min-h-full w-full bg-[#FAF8F4]">
      <div className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-5 p-4 sm:p-6">
        {/* En-tête Palace 5* */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
              <span className="h-0.5 w-5 rounded-full bg-[#C29B59]" />
              Réception &amp; Accueil · Makarim Palace
            </span>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[30px]">
              Accueil · Check-in &amp; Check-out
            </h1>
            <p className="text-xs text-[#535C6E] capitalize">
              {new Date().toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-2 rounded-xl border-[#E6E0D4] bg-white text-[#1E2D6B] hover:border-[#C29B59] hover:bg-[#FAF8F4]"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RefreshCw
                className={cn('size-4', refreshing && 'animate-spin')}
              />
              Actualiser
            </Button>

            {canWalkin && (
              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5 rounded-xl bg-[#1E2D6B] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#162254]"
                onClick={() => setWalkinOpen(true)}
              >
                <Plus className="size-4 text-[#E6D2A8]" />
                Check-in walk-in
              </Button>
            )}
          </div>
        </header>

        {/* Bandeau de 4 KPI Palace 5* */}
        <section
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          aria-label="Indicateurs Front Desk"
        >
          {loading ? (
            Array.from({ length: 4 }, (_, index) => (
              <KpiCardSkeleton
                key={index}
                className="border-[#E6E0D4] bg-white"
              />
            ))
          ) : (
            <>
              <KpiCard
                label="Arrivées attendues"
                value={String(arrivals.length)}
                hint="Réservations confirmées aujourd'hui"
                icon={LogIn}
                tone="primary"
                onClick={() => setView('arrivees')}
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  view === 'arrivees' &&
                    'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15',
                )}
              />
              <KpiCard
                label="Séjours en cours"
                value={String(staysEnCours.length)}
                hint={
                  fichesPoliceACompleter > 0
                    ? `${fichesPoliceACompleter} fiche${fichesPoliceACompleter > 1 ? 's' : ''} de police DGSN à compléter`
                    : 'Toutes les fiches de police DGSN sont complètes'
                }
                icon={BedDouble}
                tone={fichesPoliceACompleter > 0 ? 'warning' : 'success'}
                onClick={() => setView('sejours')}
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  view === 'sejours' &&
                    'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15',
                )}
              />
              <KpiCard
                label="Départs du jour"
                value={String(departs.length)}
                hint="Check-out prévus aujourd'hui"
                icon={LogOut}
                tone={departs.length > 0 ? 'warning' : 'neutral'}
                onClick={() => setView('departs')}
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  view === 'departs' &&
                    'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15',
                )}
              />
              <KpiCard
                label="Walk-in express"
                value={String(availableRoomsCount)}
                hint={
                  canWalkin
                    ? 'Chambres libres prêtes · Accueil sans réservation'
                    : 'Chambres libres propres disponibles'
                }
                icon={UserPlus}
                tone="primary"
                onClick={canWalkin ? () => setWalkinOpen(true) : undefined}
                className="border-[#C29B59]/50 bg-white [&>div>p]:text-[#7B5E2A] [&>div>span]:bg-[#C29B59]/15 [&>div>span]:text-[#C29B59]"
              />
            </>
          )}
        </section>

        {/* Barre d'onglets métiers & recherche */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label="Vue Accueil"
              className="flex w-fit shrink-0 flex-wrap gap-1 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1"
            >
              {FRONT_DESK_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = view === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setView(tab.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#1E2D6B] text-[#FAF8F4] shadow-xs'
                        : 'text-[#535C6E] hover:bg-white hover:text-[#141C2F]',
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        'size-3.5',
                        active ? 'text-[#E6D2A8]' : 'text-[#7D5E29]',
                      )}
                    />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full min-w-0 lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#535C6E]" />
              <Input
                aria-label="Rechercher un client ou une chambre"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un client ou une chambre…"
                className="h-9 border-[#E6E0D4] bg-[#FAF8F4]/50 pr-8 pl-8 focus-visible:bg-white"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  onClick={() => setSearch('')}
                  aria-label="Vider la recherche"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4]/70 pt-2.5 text-xs text-[#535C6E]">
            <div className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-[#C29B59]" />
              <span>{activeTabMeta.subtitle}</span>
            </div>
            {!loading && fichesPoliceACompleter > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C29B59]/40 bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#7B5E2A]">
                <AlertTriangle className="size-3 text-[#C29B59]" />
                {fichesPoliceACompleter} fiche
                {fichesPoliceACompleter > 1 ? 's' : ''} de police à compléter
              </span>
            )}
          </div>
        </section>

        {loadError && (
          <ErrorState
            title="Erreur de chargement du Front Desk"
            description={loadError}
            onRetry={handleRefresh}
          />
        )}
        {actionError && (
          <Alert
            tone="destructive"
            title="Action impossible"
            description={actionError}
          />
        )}

        {/* Contenu métier borné */}
        <section className="min-w-0 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)] sm:p-5">
          <div className="max-h-[calc(100vh-360px)] min-h-[280px] overflow-y-auto pr-0.5">
            {loading ? (
              <div className="flex flex-col gap-2.5">
                {Array.from({ length: 4 }, (_, index) => (
                  <Skeleton key={index} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <>
                {view === 'arrivees' && (
                  <ArrivalsView
                    arrivals={filteredArrivals}
                    hasAnyArrival={arrivals.length > 0}
                    onSelect={(reservation) => {
                      setActionError(null);
                      setSelectedArrival(reservation);
                    }}
                  />
                )}
                {view === 'sejours' && (
                  <ActiveStaysView
                    stays={filteredStaysEnCours}
                    hasAnyStay={staysEnCours.length > 0}
                    onSelect={(stay) => openStayPanel(stay, 'sejour')}
                  />
                )}
                {view === 'departs' && (
                  <DeparturesView
                    stays={filteredDeparts}
                    hasAnyStay={departs.length > 0}
                    todayISO={todayISO}
                    onSelect={(stay) => openStayPanel(stay, 'depart')}
                  />
                )}
              </>
            )}
          </div>
        </section>

        <WalkinCheckinDialog
          open={walkinOpen}
          rooms={rooms}
          onClose={() => {
            setWalkinOpen(false);
            setWalkinError(null);
          }}
          onConfirm={handleWalkinConfirm}
          submitting={walkinSubmitting}
          error={walkinError}
        />

        <ArrivalContextPanel
          reservation={selectedArrival}
          permissions={permissions}
          onClose={() => setSelectedArrival(null)}
          onViewRoom={(reservation) => {
            setSelectedArrival(null);
            setSelectedRoom(reservation.room);
          }}
          onCheckinClick={(reservation) => {
            setSelectedArrival(null);
            setActionError(null);
            setCheckingInReservation(reservation);
          }}
          onNoShowClick={(reservation) => {
            setSelectedArrival(null);
            setNoShowMotif('');
            setNoShowError(null);
            setNoShowReservation(reservation);
          }}
        />

        <ReservationCheckinDialog
          reservation={checkingInReservation}
          roomStatus={
            rooms.find((room) => room.id === checkingInReservation?.roomId)
              ?.statut ?? null
          }
          permissions={permissions}
          onClose={() => {
            if (checkingInReservationId !== null) return;
            setCheckingInReservation(null);
            setActionError(null);
          }}
          onConfirm={(nombreOccupants) => {
            if (checkingInReservation) {
              void handleCheckin(checkingInReservation.id, nombreOccupants);
            }
          }}
          submitting={checkingInReservationId !== null}
          error={actionError}
        />

        <NoShowDialog
          reservation={noShowReservation}
          motif={noShowMotif}
          setMotif={setNoShowMotif}
          submitting={noShowSubmitting}
          error={noShowError}
          onClose={() => {
            if (noShowSubmitting) return;
            setNoShowReservation(null);
            setNoShowError(null);
          }}
          onConfirm={handleNoShowConfirm}
        />

        <ContextPanel
          stay={viewingStay}
          onClose={closeStayPanel}
          onCheckout={handleCheckout}
          onCheckoutOnAccount={handleCheckoutOnAccount}
          checkingOut={checkingOut}
          error={checkoutError}
          soldeDu={soldeDu}
          onPoliceRecordSaved={refetch}
          permissions={permissions}
          onExtendClick={() => {
            setExtendError(null);
            setExtendDialogOpen(true);
          }}
          onChangeRoomClick={() => {
            setChangeRoomError(null);
            setChangeRoomDialogOpen(true);
          }}
          canForceCheckout={canForceCheckout}
          onForceCheckout={handleForceCheckout}
          forcingCheckout={forcingCheckout}
          onViewRoom={(stay) => {
            closeStayPanel();
            setSelectedRoom(stay.room);
          }}
        />

        <ExtendStayDialog
          stay={extendDialogOpen ? viewingStay : null}
          onClose={() => {
            if (extending) return;
            setExtendDialogOpen(false);
            setExtendError(null);
          }}
          onConfirm={handleExtendStay}
          submitting={extending}
          error={extendError}
        />

        <ChangeRoomDialog
          stay={changeRoomDialogOpen ? viewingStay : null}
          rooms={rooms}
          onClose={() => {
            if (changingRoom) return;
            setChangeRoomDialogOpen(false);
            setChangeRoomError(null);
          }}
          onConfirm={handleChangeRoom}
          submitting={changingRoom}
          error={changeRoomError}
        />

        <RoomContextModal
          room={selectedRoom}
          rooms={rooms}
          permissions={permissions}
          onClose={() => setSelectedRoom(null)}
          onNavigate={(target) => {
            setSelectedRoom(null);
            onNavigate?.(target);
          }}
        />
      </div>
    </div>
  );
}
