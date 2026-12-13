import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/error-state';
import { MoneyDisplay } from '@/components/ui/money-display';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  createReservation,
  listReservations,
  updateReservation,
} from '../../reservations/api';
import {
  CreateReservationDialog,
  type CreateReservationConfirmInput,
  type CreateReservationSelection,
} from '../../reservations/components/CreateReservationDialog';
import {
  addDays,
  formatDayLabel,
  getDateRange,
  startOfDay,
  toDateOnly,
  toISODate,
} from '../../reservations/date-utils';
import type {
  Reservation,
  Room,
  StatutReservation,
} from '../../reservations/types';
import type { DashboardTarget, FloatingModuleId } from '../pages/DashboardPage';

type FloorKey = number | 'UNASSIGNED';

function resolveFloor(room: Room): FloorKey {
  if (typeof room.etage === 'number' && Number.isFinite(room.etage)) {
    return room.etage;
  }
  const n = parseInt(room.numero, 10);
  if (!Number.isNaN(n) && n >= 100 && n < 400) {
    return Math.floor(n / 100);
  }
  return 'UNASSIGNED';
}

function formatFloorLabel(floor: FloorKey, compact = false): string {
  if (floor === 'UNASSIGNED') return 'Étage non défini';
  if (floor === 0) return compact ? 'RDC' : 'Rez-de-chaussée';
  if (floor === 1) return '1er étage';
  return `${floor}e étage`;
}

function compareFloors(a: FloorKey, b: FloorKey): number {
  if (a === b) return 0;
  if (a === 'UNASSIGNED') return 1;
  if (b === 'UNASSIGNED') return -1;
  return a - b;
}

const RESA_STATUT_LABEL: Record<StatutReservation, string> = {
  CONFIRMEE: 'Confirmée',
  TRANSFORMEE_EN_SEJOUR: 'En séjour',
  ANNULEE: 'Annulée',
  NO_SHOW: 'No-show',
};

const CANAL_LABEL: Record<Reservation['canal'], string> = {
  DIRECT: 'Direct',
  WALK_IN: 'Walk-in',
  BOOKING_COM: 'Booking.com',
  EXPEDIA: 'Expedia',
  AIRBNB: 'Airbnb',
};

const ROOM_DOT: Record<Room['statut'], string> = {
  LIBRE_PROPRE: 'bg-emerald-500',
  RESERVEE: 'bg-sky-500',
  OCCUPEE: 'bg-[#1E2D6B]',
  DEPART_PREVU: 'bg-indigo-500',
  A_NETTOYER: 'bg-amber-500',
  EN_NETTOYAGE: 'bg-violet-500',
  EN_MAINTENANCE: 'bg-rose-500',
};

function formatShortFrenchDate(isoDate: string): string {
  const d = new Date(`${toDateOnly(isoDate)}T12:00:00Z`);
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export interface ReceptionAgendaViewProps {
  rooms: Room[] | null;
  permissions?: string[] | null;
  onSelectRoom: (room: Room) => void;
  onNavigate: (tab: DashboardTarget) => void;
  onOpenFloating?: (moduleId: FloatingModuleId) => void;
  onRoomsChanged?: () => void;
}

export function ReceptionAgendaView({
  rooms,
  permissions = [],
  onSelectRoom,
  onNavigate,
  onOpenFloating,
  onRoomsChanged,
}: ReceptionAgendaViewProps) {
  const [windowDays, setWindowDays] = useState<7 | 14>(7);
  const [startDate, setStartDate] = useState<Date>(() =>
    startOfDay(new Date()),
  );
  const [selectedFloor, setSelectedFloor] = useState<FloorKey | 'ALL'>('ALL');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modale création réservation (clic sur cellule libre)
  const [createSelection, setCreateSelection] =
    useState<CreateReservationSelection | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Modale d'actions rapides (clic sur cellule occupée / réservée)
  const [activeCell, setActiveCell] = useState<{
    room: Room;
    reservation: Reservation;
  } | null>(null);

  const canReadReservations =
    (permissions?.includes('reservations:read') ?? false) ||
    (permissions?.includes('reservations:write') ?? false);
  const canWriteReservations =
    permissions?.includes('reservations:write') ?? false;

  const days = useMemo(
    () => getDateRange(startDate, windowDays),
    [startDate, windowDays],
  );
  const dayIsoList = useMemo(() => days.map((d) => toISODate(d)), [days]);
  const todayIso = toISODate(startOfDay(new Date()));

  const du = dayIsoList[0];
  const au = toISODate(addDays(days[days.length - 1], 1));

  const fetchReservations = useCallback(async () => {
    if (!canReadReservations) {
      setReservations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listReservations({ du, au });
      setReservations(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les réservations.',
      );
    } finally {
      setLoading(false);
    }
  }, [canReadReservations, du, au]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchReservations();
  }, [fetchReservations]);

  // Index rapide : `${roomId}:${YYYY-MM-DD}` -> Reservation active
  const occupancyMap = useMemo(() => {
    const map = new Map<string, Reservation>();
    for (const r of reservations) {
      if (r.statut === 'ANNULEE' || r.statut === 'NO_SHOW') continue;
      const arr = toDateOnly(r.dateArrivee);
      const dep = toDateOnly(r.dateDepart);
      for (const dayIso of dayIsoList) {
        if (dayIso >= arr && dayIso < dep) {
          map.set(`${r.roomId}:${dayIso}`, r);
        }
      }
    }
    return map;
  }, [reservations, dayIsoList]);

  const floorCounts = useMemo(() => {
    const map = new Map<FloorKey, number>();
    if (!rooms) return map;
    for (const r of rooms) {
      const fl = resolveFloor(r);
      map.set(fl, (map.get(fl) ?? 0) + 1);
    }
    return map;
  }, [rooms]);

  const floors = useMemo(
    () => [...floorCounts.keys()].sort(compareFloors),
    [floorCounts],
  );

  const groupedRooms = useMemo(() => {
    if (!rooms) return [];
    const filtered = rooms.filter((r) =>
      selectedFloor === 'ALL' ? true : resolveFloor(r) === selectedFloor,
    );
    const map = new Map<FloorKey, Room[]>();
    for (const r of filtered) {
      const fl = resolveFloor(r);
      const list = map.get(fl) ?? [];
      list.push(r);
      map.set(fl, list);
    }
    return [...map.entries()]
      .sort((a, b) => compareFloors(a[0], b[0]))
      .map(
        ([fl, list]) =>
          [
            fl,
            [...list].sort((a, b) =>
              a.numero.localeCompare(b.numero, 'fr', { numeric: true }),
            ),
          ] as [FloorKey, Room[]],
      );
  }, [rooms, selectedFloor]);

  async function handleConfirmCreate(input: CreateReservationConfirmInput) {
    const { prixTotalFinal, motifAjustement, ...createInput } = input;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await createReservation(createInput);
      if (prixTotalFinal !== undefined && motifAjustement !== undefined) {
        await updateReservation(created.id, {
          prixTotalFinal,
          motifAjustement,
        });
      }
      setCreateSelection(null);
      await fetchReservations();
      onRoomsChanged?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Erreur lors de la création.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleFreeCellClick(room: Room, day: Date) {
    if (canWriteReservations) {
      setSubmitError(null);
      setCreateSelection({
        room,
        dateArrivee: toISODate(day),
        dateDepart: toISODate(addDays(day, 1)),
      });
    } else {
      onSelectRoom(room);
    }
  }

  function handleAddExtra() {
    setActiveCell(null);
    if (onOpenFloating) {
      onOpenFloating('restaurant');
    } else {
      onNavigate('restaurant');
    }
  }

  function handleOpenRoomModal() {
    if (!activeCell) return;
    const target = activeCell.room;
    setActiveCell(null);
    onSelectRoom(target);
  }

  function handleOpenReservations() {
    setActiveCell(null);
    onNavigate('reservations');
  }

  const periodLabel = `${formatDayLabel(days[0])} — ${formatDayLabel(days[days.length - 1])}`;

  return (
    <section
      aria-labelledby="reception-agenda-title"
      className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      {/* En-tête Palace 5* avec filet doré */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div>
          <div className="mb-1.5 h-0.5 w-8 rounded-full bg-[#C29B59]" />
          <h2
            id="reception-agenda-title"
            className="font-serif text-lg font-semibold text-[#141C2F] sm:text-xl"
          >
            Agenda Réception (Jours × Chambres)
          </h2>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            Cliquez sur une cellule libre pour réserver, ou sur un séjour pour
            ajouter un extra ou consulter le folio.
          </p>
        </div>

        {/* Contrôles période & fenêtre */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Durée de la fenêtre"
            className="inline-flex rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-0.5"
          >
            <button
              type="button"
              onClick={() => setWindowDays(7)}
              aria-pressed={windowDays === 7}
              className={cn(
                'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                windowDays === 7
                  ? 'bg-[#1E2D6B] text-white'
                  : 'text-[#535C6E] hover:text-[#141C2F]',
              )}
            >
              7 jours
            </button>
            <button
              type="button"
              onClick={() => setWindowDays(14)}
              aria-pressed={windowDays === 14}
              className={cn(
                'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                windowDays === 14
                  ? 'bg-[#1E2D6B] text-white'
                  : 'text-[#535C6E] hover:text-[#141C2F]',
              )}
            >
              14 jours
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E6E0D4] bg-white p-0.5">
            <button
              type="button"
              aria-label="Période précédente"
              onClick={() => setStartDate((d) => addDays(d, -windowDays))}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#1E2D6B]"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setStartDate(startOfDay(new Date()))}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[#1E2D6B] hover:bg-[#FAF8F4]"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              aria-label="Période suivante"
              onClick={() => setStartDate((d) => addDays(d, windowDays))}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#1E2D6B]"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-lg border-[#E6E0D4] bg-white px-2.5 text-xs font-medium text-[#141C2F] hover:bg-[#FAF8F4]"
            onClick={() => void fetchReservations()}
            disabled={loading}
            aria-label="Actualiser l'agenda"
          >
            <RefreshCw
              className={cn('mr-1.5 size-3.5', loading && 'animate-spin')}
            />
            Actualiser
          </Button>
        </div>
      </div>

      {/* Barre de filtres étages + légende */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div
          role="group"
          aria-label="Filtrer l'agenda par étage"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setSelectedFloor('ALL')}
            className={cn(
              'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
              selectedFloor === 'ALL'
                ? 'bg-[#1E2D6B] text-white'
                : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]',
            )}
          >
            Tous ({rooms?.length ?? 0})
          </button>
          {floors.map((fl) => (
            <button
              key={String(fl)}
              type="button"
              onClick={() => setSelectedFloor(fl)}
              className={cn(
                'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                selectedFloor === fl
                  ? 'bg-[#1E2D6B] text-white'
                  : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]',
              )}
            >
              {formatFloorLabel(fl, true)} ({floorCounts.get(fl) ?? 0})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#535C6E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm border border-[#E6E0D4] bg-[#FAF8F4]" />
            Libre
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#C9E2F6] ring-1 ring-sky-400/50" />
            Confirmée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#1E2D6B]" />
            En séjour
          </span>
          <span className="hidden font-medium text-[#7D5E29] capitalize sm:inline">
            {periodLabel}
          </span>
        </div>
      </div>

      {!canReadReservations ? (
        <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] px-4 py-8 text-center text-sm text-[#535C6E]">
          Vous n&apos;avez pas la permission de consulter le planning des
          réservations.
        </div>
      ) : error ? (
        <ErrorState
          title="Impossible de charger l'agenda réception"
          description={error}
          onRetry={() => void fetchReservations()}
        />
      ) : loading && reservations.length === 0 ? (
        <div className="space-y-2 py-2" aria-label="Chargement de l'agenda">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : !rooms || groupedRooms.length === 0 ? (
        <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] px-4 py-8 text-center text-sm text-[#535C6E]">
          Aucune chambre disponible pour afficher l&apos;agenda.
        </div>
      ) : (
        <div className="max-h-[600px] overflow-auto rounded-xl border border-[#E6E0D4]">
          <table className="w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-20 bg-[#FAF8F4]">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-30 min-w-[168px] border-r border-b border-[#E6E0D4] bg-[#FAF8F4] px-3.5 py-2.5 text-[11px] font-bold tracking-wider text-[#7D5E29] uppercase"
                >
                  Chambre / Type
                </th>
                {days.map((day, index) => {
                  const iso = dayIsoList[index];
                  const isToday = iso === todayIso;
                  return (
                    <th
                      key={iso}
                      scope="col"
                      className={cn(
                        'border-r border-b border-[#E6E0D4] px-2 py-2 text-center font-semibold last:border-r-0',
                        windowDays === 7 ? 'min-w-[118px]' : 'min-w-[92px]',
                        isToday
                          ? 'border-t-2 border-t-[#C29B59] bg-[#F7EFE0]/70 text-[#1E2D6B]'
                          : 'text-[#141C2F]',
                      )}
                    >
                      <div className="capitalize">{formatDayLabel(day)}</div>
                      {isToday && (
                        <span className="mt-0.5 inline-block rounded-full bg-[#C29B59]/20 px-1.5 text-[9px] font-bold tracking-wide text-[#7D5E29] uppercase">
                          Auj.
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {groupedRooms.map(([fl, flRooms]) => (
                <FragmentFloorGroup
                  key={String(fl)}
                  floorLabel={formatFloorLabel(fl)}
                  roomCount={flRooms.length}
                  colSpan={days.length + 1}
                  rooms={flRooms}
                  days={days}
                  dayIsoList={dayIsoList}
                  todayIso={todayIso}
                  occupancyMap={occupancyMap}
                  canWriteReservations={canWriteReservations}
                  onFreeCellClick={handleFreeCellClick}
                  onOccupiedCellClick={(room, reservation) =>
                    setActiveCell({ room, reservation })
                  }
                  onRoomHeaderClick={onSelectRoom}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Boîte de dialogue création de réservation pré-remplie (clic cellule libre) */}
      <CreateReservationDialog
        open={createSelection !== null}
        selection={createSelection}
        rooms={rooms ?? []}
        onClose={() => {
          setCreateSelection(null);
          setSubmitError(null);
        }}
        onConfirm={(input) => void handleConfirmCreate(input)}
        submitting={submitting}
        error={submitError}
      />

      {/* Modale d'actions rapides (clic cellule occupée / réservée) */}
      <Dialog
        open={activeCell !== null}
        onOpenChange={(open) => {
          if (!open) setActiveCell(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {activeCell && (
            <>
              <DialogHeader>
                <div className="mb-1 h-0.5 w-8 rounded-full bg-[#C29B59]" />
                <DialogTitle className="font-serif text-xl text-[#141C2F]">
                  Chambre {activeCell.room.numero} ·{' '}
                  {activeCell.reservation.guest.prenom}{' '}
                  {activeCell.reservation.guest.nom}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge
                    variant={
                      activeCell.reservation.statut === 'TRANSFORMEE_EN_SEJOUR'
                        ? 'brand'
                        : 'info'
                    }
                  >
                    {RESA_STATUT_LABEL[activeCell.reservation.statut]}
                  </Badge>
                  <span className="text-xs font-medium text-[#535C6E]">
                    {activeCell.room.roomType?.nom} ·{' '}
                    {CANAL_LABEL[activeCell.reservation.canal]}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-[#141C2F]">
                  <span className="inline-flex items-center gap-1.5 text-[#535C6E]">
                    <Calendar className="size-3.5 text-[#C29B59]" />
                    {formatShortFrenchDate(
                      activeCell.reservation.dateArrivee,
                    )}{' '}
                    → {formatShortFrenchDate(activeCell.reservation.dateDepart)}
                  </span>
                  <MoneyDisplay
                    value={activeCell.reservation.prixTotalFinal}
                    className="font-mono font-semibold text-[#1E2D6B] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <Button
                  type="button"
                  variant="default"
                  className="w-full justify-start gap-2.5 bg-[#1E2D6B] text-white hover:bg-[#162254]"
                  onClick={handleAddExtra}
                >
                  <UtensilsCrossed className="size-4 text-[#E6D2A8]" />
                  Ajouter une note / extra (Room Service &amp; Restaurant)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start gap-2.5 border-[#E6E0D4] text-[#141C2F] hover:bg-[#FAF8F4]"
                  onClick={handleOpenRoomModal}
                >
                  <BedDouble className="size-4 text-[#1E2D6B]" />
                  Voir la chambre / folio
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start gap-2.5 border-[#E6E0D4] text-[#141C2F] hover:bg-[#FAF8F4]"
                  onClick={handleOpenReservations}
                >
                  <ExternalLink className="size-4 text-[#7D5E29]" />
                  Ouvrir dans Réservations
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

interface FragmentFloorGroupProps {
  floorLabel: string;
  roomCount: number;
  colSpan: number;
  rooms: Room[];
  days: Date[];
  dayIsoList: string[];
  todayIso: string;
  occupancyMap: Map<string, Reservation>;
  canWriteReservations: boolean;
  onFreeCellClick: (room: Room, day: Date) => void;
  onOccupiedCellClick: (room: Room, reservation: Reservation) => void;
  onRoomHeaderClick: (room: Room) => void;
}

function FragmentFloorGroup({
  floorLabel,
  roomCount,
  colSpan,
  rooms,
  days,
  dayIsoList,
  todayIso,
  occupancyMap,
  canWriteReservations,
  onFreeCellClick,
  onOccupiedCellClick,
  onRoomHeaderClick,
}: FragmentFloorGroupProps) {
  return (
    <>
      <tr>
        <td
          colSpan={colSpan}
          className="border-b border-[#E6E0D4] bg-[#F4F0E8]/80 px-3.5 py-1.5 text-[11px] font-bold tracking-wider text-[#7D5E29] uppercase"
        >
          {floorLabel}{' '}
          <span className="ml-1 font-normal text-[#535C6E] normal-case tabular-nums">
            ({roomCount} chambre{roomCount > 1 ? 's' : ''})
          </span>
        </td>
      </tr>
      {rooms.map((room) => (
        <tr key={room.id} className="group hover:bg-[#FAF8F4]/50">
          <th
            scope="row"
            className="sticky left-0 z-10 border-r border-b border-[#E6E0D4] bg-white px-3 py-2 align-middle group-hover:bg-[#FAF8F4]"
          >
            <button
              type="button"
              onClick={() => onRoomHeaderClick(room)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-[#C29B59]"
              aria-label={`Ouvrir la fiche de la chambre ${room.numero}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'size-2 shrink-0 rounded-full',
                      ROOM_DOT[room.statut],
                    )}
                  />
                  <span className="font-semibold text-[#141C2F] tabular-nums">
                    Ch. {room.numero}
                  </span>
                </div>
                <p className="truncate text-[11px] font-normal text-[#535C6E]">
                  {room.roomType?.nom}
                </p>
              </div>
            </button>
          </th>

          {days.map((day, idx) => {
            const iso = dayIsoList[idx];
            const isToday = iso === todayIso;
            const reservation = occupancyMap.get(`${room.id}:${iso}`);

            if (reservation) {
              const isInStay = reservation.statut === 'TRANSFORMEE_EN_SEJOUR';
              const guestName = `${reservation.guest.prenom} ${reservation.guest.nom}`;
              const isArrival = toDateOnly(reservation.dateArrivee) === iso;

              return (
                <td
                  key={iso}
                  className={cn(
                    'border-r border-b border-[#E6E0D4] p-1 align-middle last:border-r-0',
                    isToday && 'bg-[#F7EFE0]/30',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onOccupiedCellClick(room, reservation)}
                    aria-label={`Chambre ${room.numero} le ${formatDayLabel(day)} — ${guestName} (${RESA_STATUT_LABEL[reservation.statut]})`}
                    title={`${guestName} · ${RESA_STATUT_LABEL[reservation.statut]}`}
                    className={cn(
                      'flex h-10 w-full cursor-pointer flex-col justify-center rounded-lg px-2 text-left transition-all hover:brightness-95 focus-visible:outline-2 focus-visible:outline-[#C29B59]',
                      isInStay
                        ? 'bg-[#1E2D6B] text-white shadow-2xs'
                        : 'border border-[#B7D8F2] bg-[#E9F3FC] text-[#144369]',
                    )}
                  >
                    <span className="truncate text-[11px] font-semibold leading-tight">
                      {guestName}
                    </span>
                    <span
                      className={cn(
                        'truncate text-[10px] leading-tight',
                        isInStay ? 'text-[#E6D2A8]' : 'text-[#144369]/75',
                      )}
                    >
                      {isArrival
                        ? 'Arrivée'
                        : isInStay
                          ? 'En séjour'
                          : 'Confirmée'}
                    </span>
                  </button>
                </td>
              );
            }

            return (
              <td
                key={iso}
                className={cn(
                  'border-r border-b border-[#E6E0D4] p-1 align-middle last:border-r-0',
                  isToday && 'bg-[#F7EFE0]/30',
                )}
              >
                <button
                  type="button"
                  onClick={() => onFreeCellClick(room, day)}
                  aria-label={`Chambre ${room.numero} libre le ${formatDayLabel(day)}${canWriteReservations ? ' — cliquer pour réserver' : ''}`}
                  className="group/cell flex h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-transparent text-[#535C6E]/0 transition-all hover:border-[#C29B59]/70 hover:bg-[#FAF8F4] hover:text-[#7D5E29] focus-visible:border-[#C29B59] focus-visible:text-[#7D5E29] focus-visible:outline-none"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                    <CalendarPlus className="size-3.5" />
                    <span className="hidden sm:inline">Réserver</span>
                  </span>
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
