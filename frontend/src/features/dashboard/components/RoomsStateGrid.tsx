import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CheckCircle2,
  LogOut,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Room, StatutChambre } from '../../reservations/types';

const STATUT_DOT: Record<StatutChambre, string> = {
  LIBRE_PROPRE: 'bg-emerald-500',
  RESERVEE: 'bg-sky-500',
  OCCUPEE: 'bg-[#1E2D6B]',
  DEPART_PREVU: 'bg-indigo-500',
  A_NETTOYER: 'bg-amber-500',
  EN_NETTOYAGE: 'bg-violet-500',
  EN_MAINTENANCE: 'bg-rose-500',
};

const STATUT_CARD_STYLE: Record<
  StatutChambre,
  {
    card: string;
    accent: string;
    badge: string;
    icon: typeof BedDouble;
  }
> = {
  LIBRE_PROPRE: {
    card: 'border-[#E6E0D4] bg-white hover:border-[#166E4D]/50 hover:bg-[#FAF8F4]/70',
    accent: 'bg-[#E8F5EE] text-[#154A34]',
    badge: 'border-[#CBE8DA] bg-[#E8F5EE] text-[#154A34]',
    icon: CheckCircle2,
  },
  RESERVEE: {
    card: 'border-[#E6E0D4] bg-white hover:border-sky-400/70 hover:bg-[#FAF8F4]/70',
    accent: 'bg-[#E9F3FC] text-[#144369]',
    badge: 'border-[#C9E2F6] bg-[#E9F3FC] text-[#144369]',
    icon: CalendarCheck,
  },
  OCCUPEE: {
    card: 'border-[#1E2D6B]/30 bg-[#FAFBFD] hover:border-[#1E2D6B] hover:bg-[#F3F6FC]',
    accent: 'bg-[#1E2D6B] text-[#E6D2A8]',
    badge: 'border-[#1E2D6B] bg-[#1E2D6B] text-white',
    icon: BedDouble,
  },
  DEPART_PREVU: {
    card: 'border-[#E6E0D4] bg-white hover:border-indigo-400/70 hover:bg-[#FAF8F4]/70',
    accent: 'bg-[#ECEFFE] text-[#1E2D6B]',
    badge: 'border-[#D2D6F5] bg-[#ECEFFE] text-[#1E2D6B]',
    icon: LogOut,
  },
  A_NETTOYER: {
    card: 'border-[#F5D79E] bg-[#FFFDF8] hover:border-amber-500 hover:bg-[#FEF4E1]/40',
    accent: 'bg-[#FEF4E1] text-[#7D4508]',
    badge: 'border-[#F5D79E] bg-[#FEF4E1] text-[#7D4508]',
    icon: Sparkles,
  },
  EN_NETTOYAGE: {
    card: 'border-[#E6E0D4] bg-white hover:border-violet-400/70 hover:bg-[#FAF8F4]/70',
    accent: 'bg-[#F1ECFE] text-[#4C2EA3]',
    badge: 'border-[#D9CEFA] bg-[#F1ECFE] text-[#4C2EA3]',
    icon: Sparkles,
  },
  EN_MAINTENANCE: {
    card: 'border-[#F6C8C5] bg-[#FFFBFB] hover:border-rose-400 hover:bg-[#FDECEB]/40',
    accent: 'bg-[#FDECEB] text-[#8F241D]',
    badge: 'border-[#F6C8C5] bg-[#FDECEB] text-[#8F241D]',
    icon: Wrench,
  },
};

const STATUT_LABEL: Record<StatutChambre, string> = {
  LIBRE_PROPRE: 'Propre',
  RESERVEE: 'Réservée',
  OCCUPEE: 'Occupée',
  DEPART_PREVU: 'Départ',
  A_NETTOYER: 'À nettoyer',
  EN_NETTOYAGE: 'Nettoyage',
  EN_MAINTENANCE: 'Maintenance',
};

const STATUT_ARIA_LABEL: Record<StatutChambre, string> = {
  LIBRE_PROPRE: 'Libre / propre',
  RESERVEE: 'Réservée',
  OCCUPEE: 'Occupée',
  DEPART_PREVU: 'Départ prévu',
  A_NETTOYER: 'À nettoyer',
  EN_NETTOYAGE: 'En nettoyage',
  EN_MAINTENANCE: 'Maintenance',
};

const LEGEND_ORDER: StatutChambre[] = [
  'LIBRE_PROPRE',
  'OCCUPEE',
  'RESERVEE',
  'DEPART_PREVU',
  'A_NETTOYER',
  'EN_NETTOYAGE',
  'EN_MAINTENANCE',
];

type FloorKey = number | 'UNASSIGNED';

function resolveFloor(room: Room): FloorKey {
  if (typeof room.etage === 'number' && Number.isFinite(room.etage)) {
    return room.etage;
  }
  // Fallback uniquement sur les préfixes 1xx–3xx si etage == null :
  // ne jamais inventer de 4e ou 5e étage.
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

export function RoomsStateGrid({
  rooms,
  onNavigate,
  onRoomClick,
}: {
  rooms: Room[] | null;
  onNavigate: () => void;
  onRoomClick?: (room: Room) => void;
}) {
  const [selectedFloor, setSelectedFloor] = useState<FloorKey | 'ALL'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatutChambre | 'ALL'>(
    'ALL',
  );

  const floorCounts = useMemo(() => {
    const map = new Map<FloorKey, number>();
    if (!rooms) return map;
    for (const r of rooms) {
      const fl = resolveFloor(r);
      map.set(fl, (map.get(fl) ?? 0) + 1);
    }
    return map;
  }, [rooms]);

  const floors = useMemo(() => {
    return [...floorCounts.keys()].sort(compareFloors);
  }, [floorCounts]);

  const statusCounts = useMemo(() => {
    const map = new Map<StatutChambre, number>();
    if (!rooms) return map;
    for (const r of rooms) {
      map.set(r.statut, (map.get(r.statut) ?? 0) + 1);
    }
    return map;
  }, [rooms]);

  const grouped = useMemo(() => {
    if (!rooms) return [];
    const filtered = rooms.filter((r) => {
      if (selectedFloor !== 'ALL' && resolveFloor(r) !== selectedFloor) {
        return false;
      }
      if (selectedStatus !== 'ALL' && r.statut !== selectedStatus) {
        return false;
      }
      return true;
    });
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
  }, [rooms, selectedFloor, selectedStatus]);

  if (rooms === null) return null;

  return (
    <Card className="flex flex-col rounded-2xl border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-[#E6E0D4] pb-4">
        <div>
          <div className="mb-1.5 h-0.5 w-8 rounded-full bg-[#C29B59]" />
          <CardTitle className="font-serif text-lg font-semibold text-[#141C2F] sm:text-xl">
            État des chambres
          </CardTitle>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Vue en temps réel par étage — cliquez sur une chambre pour ouvrir sa
            fiche et agir.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigate}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1E2D6B] transition-colors hover:border-[#C29B59] hover:bg-[#F7EFE0] focus-visible:outline-2 focus-visible:outline-[#C29B59]"
        >
          Voir le ménage →
        </button>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 pt-4">
        {/* Filtres par étage réel */}
        {floors.length > 1 && (
          <div
            role="group"
            aria-label="Filtrer par étage"
            className="flex flex-wrap items-center gap-1.5 border-b border-[#E6E0D4] pb-3"
          >
            <button
              type="button"
              onClick={() => setSelectedFloor('ALL')}
              className={cn(
                'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors',
                selectedFloor === 'ALL'
                  ? 'bg-[#1E2D6B] text-white'
                  : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]',
              )}
            >
              Tous ({rooms.length})
            </button>
            {floors.map((fl) => (
              <button
                key={String(fl)}
                type="button"
                onClick={() => setSelectedFloor(fl)}
                className={cn(
                  'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors',
                  selectedFloor === fl
                    ? 'bg-[#1E2D6B] text-white'
                    : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]',
                )}
              >
                {formatFloorLabel(fl, true)} ({floorCounts.get(fl) ?? 0})
              </button>
            ))}
          </div>
        )}

        {/* Filtres par statut */}
        <div
          role="group"
          aria-label="Filtrer par statut"
          className="flex flex-wrap items-center gap-1.5 pb-1"
        >
          <button
            type="button"
            onClick={() => setSelectedStatus('ALL')}
            className={cn(
              'cursor-pointer rounded-full border px-3 py-1 text-[11px] font-medium tabular-nums transition-colors',
              selectedStatus === 'ALL'
                ? 'border-[#C29B59] bg-[#F7EFE0] text-[#7D5E29]'
                : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:bg-[#FAF8F4]',
            )}
          >
            Tous statuts ({rooms.length})
          </button>
          {LEGEND_ORDER.map((statut) => {
            const count = statusCounts.get(statut) ?? 0;
            const active = selectedStatus === statut;
            return (
              <button
                key={statut}
                type="button"
                onClick={() => setSelectedStatus(active ? 'ALL' : statut)}
                aria-pressed={active}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium tabular-nums transition-colors',
                  active
                    ? 'border-[#1E2D6B] bg-[#EAEFF9] text-[#1E2D6B]'
                    : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:bg-[#FAF8F4]',
                )}
              >
                <span
                  className={cn('size-2 rounded-full', STATUT_DOT[statut])}
                />
                {STATUT_LABEL[statut]} ({count})
              </button>
            );
          })}
        </div>

        {grouped.length === 0 ? (
          <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-8 text-center text-xs text-[#535C6E]">
            Aucune chambre ne correspond à ce filtre.
          </div>
        ) : (
          <div className="space-y-5">
            {grouped.map(([fl, flRooms]) => (
              <div key={String(fl)} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/70 pb-1.5">
                  <p className="text-xs font-bold tracking-wider text-[#7D5E29] uppercase">
                    {formatFloorLabel(fl)}
                  </p>
                  <span className="text-xs text-[#535C6E] tabular-nums">
                    {flRooms.length} chambre{flRooms.length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Cartes horizontales spacieuses : max 3 colonnes (jamais de petits carrés) */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {flRooms.map((room) => {
                    const label = `Chambre ${room.numero} — ${STATUT_ARIA_LABEL[room.statut]}`;
                    const style = STATUT_CARD_STYLE[room.statut];
                    const Icon = style.icon;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        title={label}
                        aria-label={label}
                        onClick={() => onRoomClick?.(room)}
                        className={cn(
                          'group flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all duration-150 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C29B59]',
                          style.card,
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'flex size-10 shrink-0 items-center justify-center rounded-xl',
                              style.accent,
                            )}
                          >
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="font-serif text-lg font-semibold text-[#141C2F] tabular-nums">
                                {room.numero}
                              </span>
                              <span className="truncate text-xs font-medium text-[#535C6E]">
                                {room.roomType?.nom}
                              </span>
                            </div>
                            {room.roomType?.capacite ? (
                              <p className="text-[11px] text-[#535C6E]">
                                Capacité {room.roomType.capacite} pers.
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap',
                              style.badge,
                            )}
                          >
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                room.statut === 'OCCUPEE'
                                  ? 'bg-[#E6D2A8]'
                                  : STATUT_DOT[room.statut],
                              )}
                            />
                            {STATUT_ARIA_LABEL[room.statut]}
                          </span>
                          <ArrowRight className="size-4 text-[#535C6E] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1E2D6B]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
