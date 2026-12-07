import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { SectionHeader } from '@/components/ui/section-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { checkinFromReservation } from '@/features/checkin/api';
import { ReservationCheckinDialog } from '@/features/checkin/components/ReservationCheckinDialog';
import {
  cancelReservation,
  createReservation,
  listReservations,
  listRooms,
  markNoShow,
  updateReservation,
} from '../api';
import { addDays, startOfDay, toDateOnly, toISODate } from '../date-utils';
import { CANAL_LABEL } from '../reservation-presentation';
import type { Reservation, Room, RoomType } from '../types';
import {
  CreateReservationDialog,
  type CreateReservationConfirmInput,
  type CreateReservationSelection,
} from '../components/CreateReservationDialog';
import { ReservationCard } from '../components/ReservationCard';
import { ReservationDetailsDialog } from '../components/ReservationDetailsDialog';
import { ReservationContextPanel } from '../components/ReservationContextPanel';
import { ReservationsKpiStrip } from '../components/ReservationsKpiStrip';
import {
  ReservationsToolbar,
  type ReservationStatusChip,
  type ReservationsView,
} from '../components/ReservationsToolbar';
import { ReservationsListView } from '../components/ReservationsListView';
import {
  ReservationsPlanningView,
  type PlanningWindowDays,
} from '../components/ReservationsPlanningView';
import { CancelDialog } from '../components/CancelDialog';
import { NoShowDialog } from '../components/NoShowDialog';

const OPERATIONS_LOOKBACK_DAYS = 30;
const OPERATIONS_LOOKAHEAD_DAYS = 180;

function todayISO() {
  return toISODate(startOfDay(new Date()));
}

export interface ReservationNavigationIntent {
  entityType?: string;
  entityId?: number;
  nonce?: number;
}

export function ReservationsCalendarPage({
  permissions,
  navigationIntent,
  onClearNavigationIntent,
}: {
  permissions: string[];
  navigationIntent?: ReservationNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}) {
  const canWrite = permissions.includes('reservations:write');
  const canDelete = permissions.includes('reservations:delete');

  const [view, setView] = useState<ReservationsView>('liste');
  const [windowStart, setWindowStart] = useState(() => startOfDay(new Date()));
  const [windowDays, setWindowDays] = useState<PlanningWindowDays>(7);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<ReservationStatusChip>('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('ALL');
  const [canalFilter, setCanalFilter] = useState<'ALL' | Reservation['canal']>(
    'ALL',
  );

  const [pendingSelection, setPendingSelection] =
    useState<CreateReservationSelection | null>(null);
  const [manualCreateOpen, setManualCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedReservation, setSelectedReservation] =
    useState<Reservation | null>(null);

  const [editingReservation, setEditingReservation] =
    useState<Reservation | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [cancellingReservation, setCancellingReservation] =
    useState<Reservation | null>(null);
  const [cancelMotif, setCancelMotif] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [checkingInReservation, setCheckingInReservation] =
    useState<Reservation | null>(null);
  const [checkinSubmitting, setCheckinSubmitting] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const [noShowReservation, setNoShowReservation] =
    useState<Reservation | null>(null);
  const [noShowMotif, setNoShowMotif] = useState('');
  const [noShowSubmitting, setNoShowSubmitting] = useState(false);
  const [noShowError, setNoShowError] = useState<string | null>(null);

  const today = todayISO();

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const now = startOfDay(new Date());
      const [roomData, reservationData] = await Promise.all([
        listRooms(),
        listReservations({
          du: toISODate(addDays(now, -OPERATIONS_LOOKBACK_DAYS)),
          au: toISODate(addDays(now, OPERATIONS_LOOKAHEAD_DAYS)),
        }),
      ]);
      setRooms(roomData);
      setReservations(reservationData);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Erreur de chargement',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (
      !navigationIntent ||
      navigationIntent.entityType !== 'reservation' ||
      typeof navigationIntent.entityId !== 'number'
    ) {
      return;
    }

    const target = reservations.find(
      (r) => r.id === navigationIntent.entityId,
    );
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedReservation(target);
      onClearNavigationIntent?.();
      return;
    }

    if (!loading) {
      onClearNavigationIntent?.();
    }
  }, [navigationIntent, reservations, loading, onClearNavigationIntent]);

  const roomTypes = useMemo<RoomType[]>(() => {
    const map = new Map<number, RoomType>();
    for (const r of rooms) {
      if (r.roomType && !map.has(r.roomType.id)) {
        map.set(r.roomType.id, r.roomType);
      }
    }
    return [...map.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }, [rooms]);

  // 4 KPI dynamiques dérivés des réservations et chambres chargées
  const arrivalsTodayCount = useMemo(
    () =>
      reservations.filter(
        (r) => toDateOnly(r.dateArrivee) === today && r.statut === 'CONFIRMEE',
      ).length,
    [reservations, today],
  );
  const inStayCount = useMemo(
    () =>
      reservations.filter((r) => r.statut === 'TRANSFORMEE_EN_SEJOUR').length,
    [reservations],
  );
  const toHandleCount = useMemo(
    () =>
      reservations.filter(
        (r) => r.statut === 'CONFIRMEE' && toDateOnly(r.dateArrivee) <= today,
      ).length,
    [reservations, today],
  );
  const upcomingCount = useMemo(
    () =>
      reservations.filter(
        (r) => r.statut === 'CONFIRMEE' && toDateOnly(r.dateArrivee) > today,
      ).length,
    [reservations, today],
  );
  const confirmedCount = useMemo(
    () => reservations.filter((r) => r.statut === 'CONFIRMEE').length,
    [reservations],
  );
  const noShowCount = useMemo(
    () => reservations.filter((r) => r.statut === 'NO_SHOW').length,
    [reservations],
  );
  const cancelledCount = useMemo(
    () => reservations.filter((r) => r.statut === 'ANNULEE').length,
    [reservations],
  );

  const occupancyRate = useMemo(() => {
    const totalRoomNights = rooms.length * windowDays;
    if (totalRoomNights <= 0) return 0;
    const windowEnd = addDays(windowStart, windowDays);
    let occupiedNights = 0;
    for (const r of reservations) {
      if (r.statut !== 'CONFIRMEE' && r.statut !== 'TRANSFORMEE_EN_SEJOUR') {
        continue;
      }
      const resStart = startOfDay(new Date(r.dateArrivee));
      const resEnd = startOfDay(new Date(r.dateDepart));
      const overlapStart = resStart > windowStart ? resStart : windowStart;
      const overlapEnd = resEnd < windowEnd ? resEnd : windowEnd;
      if (overlapEnd > overlapStart) {
        occupiedNights += Math.round(
          (overlapEnd.getTime() - overlapStart.getTime()) / 86_400_000,
        );
      }
    }
    return Math.min(100, Math.round((occupiedNights / totalRoomNights) * 100));
  }, [reservations, rooms.length, windowDays, windowStart]);

  const statusCounts = useMemo(
    () => ({
      all: reservations.length,
      confirmed: confirmedCount,
      inStay: inStayCount,
      pending: toHandleCount,
      cancelled: cancelledCount,
      noShow: noShowCount,
    }),
    [
      reservations.length,
      confirmedCount,
      inStayCount,
      toHandleCount,
      cancelledCount,
      noShowCount,
    ],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('fr');
    return reservations
      .filter((r) => {
        const searchable =
          `${r.guest.nom} ${r.guest.prenom} ${r.room.numero} ${r.room.roomType.nom} #${r.id} ${r.id} ${CANAL_LABEL[r.canal]}`.toLocaleLowerCase(
            'fr',
          );
        const matchesQuery = !needle || searchable.includes(needle);
        const matchesStatus =
          statusFilter === 'ALL'
            ? true
            : statusFilter === 'PENDING'
              ? r.statut === 'CONFIRMEE' && toDateOnly(r.dateArrivee) <= today
              : r.statut === statusFilter;
        const matchesRoomType =
          roomTypeFilter === 'ALL' ||
          String(r.room.roomTypeId) === roomTypeFilter;
        const matchesCanal = canalFilter === 'ALL' || r.canal === canalFilter;
        return (
          matchesQuery && matchesStatus && matchesRoomType && matchesCanal
        );
      })
      .sort((a, b) => a.dateArrivee.localeCompare(b.dateArrivee));
  }, [reservations, query, statusFilter, roomTypeFilter, canalFilter, today]);

  const filteredRooms = useMemo(
    () =>
      roomTypeFilter === 'ALL'
        ? rooms
        : rooms.filter((r) => String(r.roomTypeId) === roomTypeFilter),
    [rooms, roomTypeFilter],
  );

  const agendaReservations = useMemo(
    () => filtered.filter((r) => r.statut !== 'ANNULEE'),
    [filtered],
  );
  const planningReservations = useMemo(
    () =>
      statusFilter === 'ANNULEE'
        ? filtered
        : filtered.filter((r) => r.statut !== 'ANNULEE'),
    [filtered, statusFilter],
  );

  async function handleConfirmCreate(input: CreateReservationConfirmInput) {
    const { prixTotalFinal, motifAjustement, ...createInput } = input;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await createReservation(createInput);
      if (prixTotalFinal !== undefined && motifAjustement !== undefined) {
        try {
          await updateReservation(created.id, {
            prixTotalFinal,
            motifAjustement,
          });
        } catch (error) {
          setPendingSelection(null);
          setManualCreateOpen(false);
          await refetch();
          setSubmitError(
            `Réservation créée mais ajustement du prix échoué : ${error instanceof Error ? error.message : 'Erreur'}`,
          );
          return;
        }
      }
      setPendingSelection(null);
      setManualCreateOpen(false);
      await refetch();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Erreur de création',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDrop(
    reservationId: number,
    roomId: number,
    dateArrivee: string,
  ) {
    const reservation = reservations.find((item) => item.id === reservationId);
    if (!reservation) return;
    const nights = Math.round(
      (new Date(reservation.dateDepart).getTime() -
        new Date(reservation.dateArrivee).getTime()) /
        86_400_000,
    );
    setActionError(null);
    try {
      await updateReservation(reservationId, {
        roomId,
        dateArrivee,
        dateDepart: toISODate(addDays(new Date(dateArrivee), nights)),
      });
      await refetch();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Erreur de déplacement',
      );
    }
  }

  async function handleCancel() {
    if (!cancellingReservation || cancelMotif.trim().length < 10) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelReservation(cancellingReservation.id, cancelMotif.trim());
      setCancellingReservation(null);
      setCancelMotif('');
      await refetch();
    } catch (error) {
      setCancelError(
        error instanceof Error ? error.message : 'Erreur d’annulation',
      );
    } finally {
      setCancelling(false);
    }
  }

  async function handleSaveDetails(input: {
    prixTotalFinal?: number;
    motifAjustement?: string;
  }) {
    if (!editingReservation) return;
    if (input.prixTotalFinal === undefined) {
      setEditingReservation(null);
      return;
    }
    setSavingDetails(true);
    setDetailsError(null);
    try {
      await updateReservation(editingReservation.id, input);
      setEditingReservation(null);
      await refetch();
    } catch (error) {
      setDetailsError(
        error instanceof Error
          ? error.message
          : 'Erreur de mise à jour du prix',
      );
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleCheckin(nombreOccupants: number) {
    if (!checkingInReservation) return;
    setCheckinSubmitting(true);
    setCheckinError(null);
    try {
      await checkinFromReservation(checkingInReservation.id, nombreOccupants);
      setCheckingInReservation(null);
      await refetch();
    } catch (error) {
      setCheckinError(
        error instanceof Error ? error.message : 'Erreur de check-in',
      );
    } finally {
      setCheckinSubmitting(false);
    }
  }

  async function handleNoShow() {
    if (!noShowReservation || noShowMotif.trim().length < 10) return;
    setNoShowSubmitting(true);
    setNoShowError(null);
    try {
      await markNoShow(noShowReservation.id, noShowMotif.trim());
      setNoShowReservation(null);
      setNoShowMotif('');
      await refetch();
    } catch (error) {
      setNoShowError(
        error instanceof Error ? error.message : 'Erreur de no-show',
      );
    } finally {
      setNoShowSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[1440px] min-w-0 flex-col gap-4 p-4 sm:p-6">
      {/* En-tête Palace 5* Playfair Display */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-[#7D5E29] uppercase">
            <span className="size-1.5 rounded-full bg-[#C29B59]" />
            Exploitation hôtel
          </p>
          <h1 className="font-serif mt-0.5 text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[30px]">
            Réservations &amp; Planning
          </h1>
          <p className="mt-0.5 text-xs text-[#535C6E] capitalize">
            {new Date().toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>

        {canWrite && (
          <Button
            type="button"
            className="h-10 shrink-0 gap-2 rounded-xl bg-[#1E2D6B] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#162254]"
            onClick={() => setManualCreateOpen(true)}
          >
            <Plus className="size-4 text-[#E6D2A8]" />
            Nouvelle réservation
          </Button>
        )}
      </header>

      <ReservationsKpiStrip
        arrivalsTodayCount={arrivalsTodayCount}
        inStayCount={inStayCount}
        confirmedCount={confirmedCount}
        toHandleCount={toHandleCount}
        upcomingCount={upcomingCount}
        occupancyRate={occupancyRate}
        windowDays={windowDays}
        totalRooms={rooms.length}
        loading={loading && reservations.length === 0}
      />

      <ReservationsToolbar
        view={view}
        onViewChange={setView}
        query={query}
        onQueryChange={setQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        roomTypeFilter={roomTypeFilter}
        onRoomTypeFilterChange={setRoomTypeFilter}
        roomTypes={roomTypes}
        canalFilter={canalFilter}
        onCanalFilterChange={setCanalFilter}
        counts={statusCounts}
      />

      {actionError && (
        <Alert
          tone="destructive"
          title="Déplacement impossible"
          description={actionError}
        />
      )}

      {loadError ? (
        <ErrorState
          title="Les réservations n’ont pas pu être chargées"
          description={loadError}
          onRetry={() => void refetch()}
        />
      ) : loading ? (
        <OperationsSkeleton />
      ) : (
        <>
          <div className="hidden min-h-0 min-w-0 flex-1 flex-col gap-3 xl:flex">
            {view === 'liste' ? (
              <ReservationsListView
                reservations={filtered}
                today={today}
                hasActiveSearch={
                  query.trim() !== '' ||
                  statusFilter !== 'ALL' ||
                  roomTypeFilter !== 'ALL' ||
                  canalFilter !== 'ALL'
                }
                onSelect={setSelectedReservation}
              />
            ) : (
              <ReservationsPlanningView
                rooms={filteredRooms}
                reservations={planningReservations}
                canWrite={canWrite}
                canDelete={canDelete}
                windowStart={windowStart}
                windowDays={windowDays}
                onWindowStartChange={setWindowStart}
                onWindowDaysChange={setWindowDays}
                onView={setSelectedReservation}
                onCancel={(reservation) => {
                  setCancellingReservation(reservation);
                  setCancelMotif('');
                  setCancelError(null);
                }}
                onDrop={handleDrop}
                onCreateSelection={setPendingSelection}
              />
            )}
          </div>
          <MobileAgenda
            reservations={agendaReservations}
            onOpen={setSelectedReservation}
            canWrite={canWrite}
            onCreate={() => setManualCreateOpen(true)}
          />
        </>
      )}

      <CreateReservationDialog
        open={pendingSelection !== null || manualCreateOpen}
        selection={pendingSelection}
        rooms={rooms}
        onClose={() => {
          setPendingSelection(null);
          setManualCreateOpen(false);
          setSubmitError(null);
        }}
        onConfirm={handleConfirmCreate}
        submitting={submitting}
        error={submitError}
      />

      <ReservationContextPanel
        reservation={selectedReservation}
        today={today}
        permissions={permissions}
        onClose={() => setSelectedReservation(null)}
        onEdit={(reservation) => {
          setSelectedReservation(null);
          setEditingReservation(reservation);
          setDetailsError(null);
        }}
        onCancel={(reservation) => {
          setSelectedReservation(null);
          setCancellingReservation(reservation);
          setCancelMotif('');
          setCancelError(null);
        }}
        onCheckin={(reservation) => {
          setSelectedReservation(null);
          setCheckingInReservation(reservation);
          setCheckinError(null);
        }}
        onNoShow={(reservation) => {
          setSelectedReservation(null);
          setNoShowReservation(reservation);
          setNoShowMotif('');
          setNoShowError(null);
        }}
      />

      <ReservationDetailsDialog
        reservation={editingReservation}
        onClose={() => {
          setEditingReservation(null);
          setDetailsError(null);
        }}
        onSave={handleSaveDetails}
        saving={savingDetails}
        error={detailsError}
        canWrite={canWrite}
      />

      <CancelDialog
        reservation={cancellingReservation}
        motif={cancelMotif}
        setMotif={setCancelMotif}
        cancelling={cancelling}
        error={cancelError}
        onClose={() => {
          setCancellingReservation(null);
          setCancelMotif('');
          setCancelError(null);
        }}
        onConfirm={() => void handleCancel()}
      />

      <ReservationCheckinDialog
        reservation={checkingInReservation}
        roomStatus={checkingInReservation?.room.statut ?? null}
        permissions={permissions}
        onClose={() => {
          setCheckingInReservation(null);
          setCheckinError(null);
        }}
        onConfirm={(nombreOccupants) => void handleCheckin(nombreOccupants)}
        submitting={checkinSubmitting}
        error={checkinError}
      />

      <NoShowDialog
        reservation={noShowReservation}
        motif={noShowMotif}
        setMotif={setNoShowMotif}
        submitting={noShowSubmitting}
        error={noShowError}
        onClose={() => {
          setNoShowReservation(null);
          setNoShowMotif('');
          setNoShowError(null);
        }}
        onConfirm={() => void handleNoShow()}
      />
    </div>
  );
}

function MobileAgenda({
  reservations,
  onOpen,
  canWrite,
  onCreate,
}: {
  reservations: Reservation[];
  onOpen: (reservation: Reservation) => void;
  canWrite: boolean;
  onCreate: () => void;
}) {
  const groups = reservations.reduce<Record<string, Reservation[]>>(
    (result, reservation) => {
      const key = reservation.dateArrivee.slice(0, 10);
      (result[key] ??= []).push(reservation);
      return result;
    },
    {},
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 xl:hidden">
      <SectionHeader
        title="Agenda des réservations"
        description="Réservations classées par date d’arrivée"
      />
      {Object.keys(groups).length === 0 ? (
        <EmptyState
          icon={<CalendarDays />}
          title="Aucune réservation"
          description="Aucune réservation sur cette période."
          action={
            canWrite
              ? { label: 'Nouvelle réservation', onClick: onCreate }
              : undefined
          }
        />
      ) : (
        Object.entries(groups)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, items]) => (
            <section
              key={date}
              aria-labelledby={`agenda-${date}`}
              className="space-y-2"
            >
              <div className="bg-background/95 sticky top-0 z-10 py-1 backdrop-blur">
                <h2
                  id={`agenda-${date}`}
                  className="text-sm font-bold capitalize"
                >
                  {new Date(date).toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'long',
                    timeZone: 'UTC',
                  })}
                </h2>
                <p className="text-muted-foreground text-xs">
                  {items.length} arrivée{items.length > 1 ? 's' : ''}
                </p>
              </div>
              {items.map((reservation) => (
                <ReservationCard
                  key={reservation.id}
                  reservation={reservation}
                  onOpen={() => onOpen(reservation)}
                />
              ))}
            </section>
          ))
      )}
    </div>
  );
}

function OperationsSkeleton() {
  return (
    <Card className="min-h-72 flex-1 rounded-2xl border-[#E6E0D4]">
      <CardContent className="gap-3">
        <Skeleton className="h-10 w-full" />
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}
