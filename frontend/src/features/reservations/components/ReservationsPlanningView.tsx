import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  addDays,
  formatDayLabel,
  getDateRange,
  getVisibleReservationSpan,
  isSameDay,
  startOfDay,
  toISODate,
} from '../date-utils';
import { CANAL_LABEL } from '../reservation-presentation';
import type { Reservation, Room } from '../types';
import type { CreateReservationSelection } from './CreateReservationDialog';

export type PlanningWindowDays = 7 | 14 | 30;

const WINDOW_OPTIONS: PlanningWindowDays[] = [7, 14, 30];
const ROW_HEIGHT = 54;
const LABEL_COL_WIDTH = 164;

const CANAL_BAR_CLASS: Record<Reservation['canal'], string> = {
  DIRECT: 'border-[#1E2D6B]/40 bg-[#1E2D6B] text-white shadow-xs',
  WALK_IN: 'border-[#1B6B63]/40 bg-[#1B6B63] text-white shadow-xs',
  BOOKING_COM: 'border-[#1C6EA4]/40 bg-[#1C6EA4] text-white shadow-xs',
  EXPEDIA: 'border-[#C29B59]/60 bg-[#C29B59] text-[#141C2F] shadow-xs',
  AIRBNB: 'border-[#B83227]/40 bg-[#B83227] text-white shadow-xs',
};

const STATUS_DOT_CLASS: Record<Reservation['statut'], string> = {
  CONFIRMEE: 'bg-emerald-300',
  TRANSFORMEE_EN_SEJOUR: 'bg-[#E6D2A8]',
  ANNULEE: 'bg-rose-300',
  NO_SHOW: 'bg-amber-300',
};

const ROOM_MICRO_STATUT: Record<
  Room['statut'],
  { label: string; className: string }
> = {
  LIBRE_PROPRE: {
    label: 'PROPRE',
    className: 'bg-[#E8F5EE] text-[#154A34]',
  },
  OCCUPEE: {
    label: 'OCCUPÉE',
    className: 'bg-[#EAEFF9] text-[#1E2D6B]',
  },
  RESERVEE: {
    label: 'RÉSERVÉE',
    className: 'bg-[#E9F3FC] text-[#144369]',
  },
  DEPART_PREVU: {
    label: 'DÉPART',
    className: 'bg-[#ECEFFE] text-[#1E2D6B]',
  },
  A_NETTOYER: {
    label: 'SALE',
    className: 'bg-[#FEF4E1] text-[#7D4508]',
  },
  EN_NETTOYAGE: {
    label: 'MÉNAGE',
    className: 'bg-[#F1ECFE] text-[#4C2EA3]',
  },
  EN_MAINTENANCE: {
    label: 'PANNE',
    className: 'bg-[#FDECEB] text-[#8F241D]',
  },
};

interface Selecting {
  roomId: number;
  startIdx: number;
  endIdx: number;
}

interface Props {
  rooms: Room[];
  reservations: Reservation[];
  canWrite: boolean;
  canDelete: boolean;
  windowStart?: Date;
  windowDays?: PlanningWindowDays;
  onWindowStartChange?: (next: Date) => void;
  onWindowDaysChange?: (days: PlanningWindowDays) => void;
  onView: (reservation: Reservation) => void;
  onCancel: (reservation: Reservation) => void;
  onDrop: (
    reservationId: number,
    roomId: number,
    dateArrivee: string,
  ) => Promise<void>;
  onCreateSelection: (selection: CreateReservationSelection) => void;
}

export function ReservationsPlanningView({
  rooms,
  reservations,
  canWrite,
  canDelete,
  windowStart: controlledStart,
  windowDays: controlledDays,
  onWindowStartChange,
  onWindowDaysChange,
  onView,
  onCancel,
  onDrop,
  onCreateSelection,
}: Props) {
  const [internalStart, setInternalStart] = useState(() =>
    startOfDay(new Date()),
  );
  const [internalDays, setInternalDays] = useState<PlanningWindowDays>(7);
  const [selecting, setSelecting] = useState<Selecting | null>(null);
  const selectingRef = useRef<Selecting | null>(null);
  const roomsRef = useRef<Room[]>(rooms);
  const daysRef = useRef<Date[]>([]);

  const windowStart = controlledStart ?? internalStart;
  const windowDays = controlledDays ?? internalDays;

  const updateWindowStart = (next: Date) => {
    if (onWindowStartChange) {
      onWindowStartChange(next);
    } else {
      setInternalStart(next);
    }
  };

  const updateWindowDays = (next: PlanningWindowDays) => {
    if (onWindowDaysChange) {
      onWindowDaysChange(next);
    } else {
      setInternalDays(next);
    }
  };

  const days = getDateRange(windowStart, windowDays);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);
  useEffect(() => {
    daysRef.current = days;
  }, [days]);

  const windowEnd = addDays(windowStart, windowDays);
  const visibleReservations = reservations.filter(
    (reservation) =>
      new Date(reservation.dateArrivee) < windowEnd &&
      new Date(reservation.dateDepart) > windowStart,
  );
  const periodLabel = `${toISODate(windowStart)} → ${toISODate(addDays(windowStart, windowDays - 1))}`;

  const beginSelection = useCallback((roomId: number, dayIndex: number) => {
    const initial = { roomId, startIdx: dayIndex, endIdx: dayIndex };
    selectingRef.current = initial;
    setSelecting(initial);
    const onMouseUp = () => {
      const current = selectingRef.current;
      const room =
        current && roomsRef.current.find((item) => item.id === current.roomId);
      if (current && room) {
        const from = Math.min(current.startIdx, current.endIdx);
        const to = Math.max(current.startIdx, current.endIdx);
        onCreateSelection({
          room,
          dateArrivee: toISODate(daysRef.current[from]),
          dateDepart: toISODate(addDays(daysRef.current[to], 1)),
        });
      }
      selectingRef.current = null;
      setSelecting(null);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mouseup', onMouseUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <CardContent className="flex min-w-0 flex-col gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="border-[#E6E0D4] bg-white hover:bg-[#FAF8F4]"
              aria-label="Période précédente"
              onClick={() =>
                updateWindowStart(addDays(windowStart, -windowDays))
              }
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-[#E6E0D4] bg-white text-xs font-semibold text-[#1E2D6B] hover:bg-[#FAF8F4]"
              onClick={() => updateWindowStart(startOfDay(new Date()))}
            >
              Aujourd&apos;hui
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="border-[#E6E0D4] bg-white hover:bg-[#FAF8F4]"
              aria-label="Période suivante"
              onClick={() =>
                updateWindowStart(addDays(windowStart, windowDays))
              }
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div
            role="group"
            aria-label="Durée de la fenêtre du planning"
            className="flex items-center gap-1 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-0.5"
          >
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={windowDays === opt}
                onClick={() => updateWindowDays(opt)}
                className={cn(
                  'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                  windowDays === opt
                    ? 'bg-[#1E2D6B] text-white shadow-xs'
                    : 'text-[#535C6E] hover:text-[#141C2F]',
                )}
              >
                {opt} jours
              </button>
            ))}
          </div>

          <span className="font-mono text-xs font-semibold text-[#535C6E] tabular-nums">
            {periodLabel}
          </span>

          {canWrite && (
            <span className="ml-auto hidden text-xs text-[#535C6E] xl:inline">
              Glissez sur une zone vide pour créer · déplacez les réservations
              confirmées
            </span>
          )}
        </div>

        <div className="max-h-[60vh] min-h-0 w-full overflow-auto rounded-xl border border-[#E6E0D4] select-none">
          <PlanningGrid
            rooms={rooms}
            reservations={visibleReservations}
            days={days}
            canWrite={canWrite}
            canDelete={canDelete}
            selecting={selecting}
            selectingRef={selectingRef}
            onSelectionChange={setSelecting}
            beginSelection={beginSelection}
            onDrop={(reservationId, roomId, dayIndex) =>
              onDrop(reservationId, roomId, toISODate(days[dayIndex]))
            }
            onView={onView}
            onCancel={onCancel}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function PlanningGrid({
  rooms,
  reservations,
  days,
  canWrite,
  canDelete,
  selecting,
  selectingRef,
  onSelectionChange,
  beginSelection,
  onDrop,
  onView,
  onCancel,
}: {
  rooms: Room[];
  reservations: Reservation[];
  days: Date[];
  canWrite: boolean;
  canDelete: boolean;
  selecting: Selecting | null;
  selectingRef: React.MutableRefObject<Selecting | null>;
  onSelectionChange: (selection: Selecting) => void;
  beginSelection: (roomId: number, day: number) => void;
  onDrop: (reservationId: number, roomId: number, day: number) => void;
  onView: (reservation: Reservation) => void;
  onCancel: (reservation: Reservation) => void;
}) {
  const minCellWidth = days.length > 14 ? 64 : days.length > 7 ? 80 : 104;
  const columns = `${LABEL_COL_WIDTH}px repeat(${days.length}, minmax(${minCellWidth}px, 1fr))`;
  const minGridWidth = LABEL_COL_WIDTH + days.length * minCellWidth;

  return (
    <div
      className="grid"
      style={{ gridTemplateColumns: columns, minWidth: `${minGridWidth}px` }}
    >
      <div className="sticky top-0 left-0 z-30 flex items-center border-r border-b border-[#E6E0D4] bg-[#F6F2EA] px-3 text-xs font-bold tracking-wide text-[#1E2D6B] uppercase">
        Chambre
      </div>
      {days.map((day) => {
        const today = isSameDay(day, new Date());
        const weekend = [0, 6].includes(day.getUTCDay());
        return (
          <div
            key={toISODate(day)}
            className={cn(
              'sticky top-0 z-20 border-b border-l border-[#E6E0D4] px-1 py-2 text-center text-xs font-semibold capitalize',
              today
                ? 'bg-[#EAEFF9] text-[#1E2D6B]'
                : weekend
                  ? 'bg-[#F7EFE0]/80 text-[#7D5E29]'
                  : 'bg-[#FAF8F4] text-[#535C6E]',
            )}
          >
            {formatDayLabel(day)}
            {today && (
              <span className="mt-0.5 block text-[10px] font-bold tracking-wider uppercase">
                Aujourd&apos;hui
              </span>
            )}
          </div>
        );
      })}
      {rooms.map((room) => {
        const roomReservations = reservations.filter(
          (reservation) => reservation.roomId === room.id,
        );
        const spans = roomReservations
          .map((reservation) => ({
            reservation,
            placement: getVisibleReservationSpan(
              reservation.dateArrivee,
              reservation.dateDepart,
              days,
            ),
          }))
          .filter(
            (
              item,
            ): item is typeof item & {
              placement: { startIndex: number; span: number };
            } => item.placement !== null,
          );
        const micro = ROOM_MICRO_STATUT[room.statut];
        return (
          <div key={room.id} className="contents">
            <div
              className="sticky left-0 z-10 flex items-center justify-between gap-2 border-r border-b border-[#E6E0D4] bg-[#FAF8F4] px-3"
              style={{ height: ROW_HEIGHT }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-[#141C2F] tabular-nums">
                    {room.numero}
                  </p>
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide uppercase',
                      micro.className,
                    )}
                  >
                    {micro.label}
                  </span>
                </div>
                <p className="truncate text-xs text-[#535C6E]">
                  {room.roomType.nom}
                </p>
              </div>
            </div>
            {days.map((day, dayIndex) => {
              const reservationHere = roomReservations.find(
                (reservation) =>
                  day >= startOfDay(new Date(reservation.dateArrivee)) &&
                  day < startOfDay(new Date(reservation.dateDepart)),
              );
              const visible = spans.find(
                (item) => item.placement.startIndex === dayIndex,
              );
              const today = isSameDay(day, new Date());
              return (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                <div
                  key={toISODate(day)}
                  className={cn(
                    'relative border-b border-l border-[#E6E0D4]/80 bg-white transition-colors duration-[var(--duration-fast)]',
                    today && 'bg-[#EAEFF9]/30',
                    canWrite && !reservationHere && 'hover:bg-[#F7EFE0]/50',
                  )}
                  style={{ height: ROW_HEIGHT }}
                  onMouseDown={() =>
                    canWrite &&
                    !reservationHere &&
                    beginSelection(room.id, dayIndex)
                  }
                  onMouseEnter={() => {
                    const current = selectingRef.current;
                    if (current?.roomId === room.id) {
                      const next = { ...current, endIdx: dayIndex };
                      selectingRef.current = next;
                      onSelectionChange(next);
                    }
                  }}
                  onDragOver={(event) => {
                    if (canWrite) {
                      event.preventDefault();
                      event.currentTarget.classList.add('bg-[#EAEFF9]');
                    }
                  }}
                  onDragLeave={(event) =>
                    event.currentTarget.classList.remove('bg-[#EAEFF9]')
                  }
                  onDrop={(event) => {
                    event.currentTarget.classList.remove('bg-[#EAEFF9]');
                    if (!canWrite) return;
                    event.preventDefault();
                    const id = Number(event.dataTransfer.getData('text/plain'));
                    if (id) onDrop(id, room.id, dayIndex);
                  }}
                >
                  {selecting?.roomId === room.id &&
                    dayIndex >=
                      Math.min(selecting.startIdx, selecting.endIdx) &&
                    dayIndex <=
                      Math.max(selecting.startIdx, selecting.endIdx) && (
                      <div className="absolute inset-1 rounded-lg bg-[#1E2D6B]/15 ring-1 ring-[#1E2D6B]/40" />
                    )}
                  {visible && (
                    <ReservationBar
                      reservation={visible.reservation}
                      span={visible.placement.span}
                      canMove={
                        canWrite && visible.reservation.statut === 'CONFIRMEE'
                      }
                      canCancel={
                        canDelete && visible.reservation.statut === 'CONFIRMEE'
                      }
                      onView={() => onView(visible.reservation)}
                      onCancel={() => onCancel(visible.reservation)}
                      disablePointerEvents={selecting !== null}
                    />
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function ReservationBar({
  reservation,
  span,
  canMove,
  canCancel,
  onCancel,
  onView,
  disablePointerEvents,
}: {
  reservation: Reservation;
  span: number;
  canMove: boolean;
  canCancel: boolean;
  onCancel: () => void;
  onView: () => void;
  disablePointerEvents: boolean;
}) {
  return (
    <div
      draggable={canMove}
      role="button"
      tabIndex={0}
      aria-label={`${reservation.guest.nom} ${reservation.guest.prenom}`}
      onDragStart={(event) =>
        canMove &&
        event.dataTransfer.setData('text/plain', String(reservation.id))
      }
      onClick={onView}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onView();
        }
      }}
      className={cn(
        'absolute inset-y-1.5 left-1 z-10 flex min-w-0 items-center justify-between gap-1.5 overflow-hidden rounded-lg border px-2.5 text-xs font-semibold shadow-xs transition-[box-shadow,transform] duration-[var(--duration-fast)] focus-visible:ring-3 focus-visible:ring-[#C29B59]/60 focus-visible:outline-none hover:-translate-y-px hover:shadow-[var(--shadow-card-hover)]',
        CANAL_BAR_CLASS[reservation.canal],
        canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        disablePointerEvents && 'pointer-events-none',
      )}
      style={{ width: `calc(${span * 100}% - 6px)` }}
      title={`${reservation.guest.nom} ${reservation.guest.prenom} · Réf #${reservation.id} · ${CANAL_LABEL[reservation.canal]} · ${reservation.dateArrivee.slice(0, 10)} → ${reservation.dateDepart.slice(0, 10)}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            STATUS_DOT_CLASS[reservation.statut],
          )}
        />
        <span className="truncate">
          {reservation.guest.nom} {reservation.guest.prenom}
        </span>
      </span>
      {canCancel && (
        <button
          type="button"
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-current hover:bg-black/15"
          onClick={(event) => {
            event.stopPropagation();
            onCancel();
          }}
          aria-label="Annuler la réservation"
        >
          ×
        </button>
      )}
    </div>
  );
}
