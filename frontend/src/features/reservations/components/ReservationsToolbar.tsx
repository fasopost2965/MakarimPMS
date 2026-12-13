import { CalendarRange, ListChecks, Search, X } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { CANAL_LABEL } from '../reservation-presentation';
import type { Reservation, RoomType, StatutReservation } from '../types';

export type ReservationsView = 'liste' | 'planning';

export type ReservationStatusChip =
  | 'ALL'
  | 'CONFIRMEE'
  | 'TRANSFORMEE_EN_SEJOUR'
  | 'PENDING'
  | 'ANNULEE'
  | 'NO_SHOW';

export interface StatusChipCounts {
  all: number;
  confirmed: number;
  inStay: number;
  pending: number;
  cancelled: number;
  noShow: number;
}

interface Props {
  view: ReservationsView;
  onViewChange: (view: ReservationsView) => void;
  query: string;
  onQueryChange: (value: string) => void;
  statusFilter: ReservationStatusChip;
  onStatusFilterChange: (value: ReservationStatusChip) => void;
  roomTypeFilter: string;
  onRoomTypeFilterChange: (value: string) => void;
  roomTypes: RoomType[];
  canalFilter: 'ALL' | Reservation['canal'];
  onCanalFilterChange: (value: 'ALL' | Reservation['canal']) => void;
  counts: StatusChipCounts;
}

const STATUS_CHIPS: Array<{
  key: ReservationStatusChip;
  label: string;
  countKey: keyof StatusChipCounts;
}> = [
  { key: 'ALL', label: 'Toutes', countKey: 'all' },
  { key: 'CONFIRMEE', label: 'Confirmées', countKey: 'confirmed' },
  { key: 'TRANSFORMEE_EN_SEJOUR', label: 'En séjour', countKey: 'inStay' },
  { key: 'PENDING', label: 'En attente', countKey: 'pending' },
  { key: 'ANNULEE', label: 'Annulées', countKey: 'cancelled' },
];

export type LegacyStatutFilter = 'ALL' | StatutReservation;

export function ReservationsToolbar({
  view,
  onViewChange,
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  roomTypeFilter,
  onRoomTypeFilterChange,
  roomTypes,
  canalFilter,
  onCanalFilterChange,
  counts,
}: Props) {
  const selectedRoomType = roomTypes.find(
    (rt) => String(rt.id) === roomTypeFilter,
  );

  return (
    <Card className="shrink-0 rounded-2xl border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <CardContent className="flex flex-col gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Mode d'affichage"
            className="flex shrink-0 gap-1 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === 'liste'}
              onClick={() => onViewChange('liste')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                view === 'liste'
                  ? 'bg-[#1E2D6B] text-white shadow-xs'
                  : 'text-[#535C6E] hover:text-[#141C2F]',
              )}
            >
              <ListChecks className="size-3.5" />
              Liste
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'planning'}
              onClick={() => onViewChange('planning')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                view === 'planning'
                  ? 'bg-[#1E2D6B] text-white shadow-xs'
                  : 'text-[#535C6E] hover:text-[#141C2F]',
              )}
            >
              <CalendarRange className="size-3.5" />
              Planning
            </button>
          </div>

          <div className="relative min-w-[190px] flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              aria-label="Rechercher une réservation"
              className="h-9 rounded-xl border-[#E6E0D4] bg-[#FAF8F4]/50 pr-8 pl-9 text-sm focus:bg-white"
              placeholder="Client, n° chambre, code #réf. ou canal…"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => onQueryChange('')}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-0.5"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={roomTypeFilter}
              onValueChange={(value) => value && onRoomTypeFilterChange(value)}
            >
              <SelectTrigger
                aria-label="Filtrer par type de chambre"
                className="h-9 w-auto min-w-[145px] rounded-xl border-[#E6E0D4]"
              >
                <SelectValue>
                  {() =>
                    roomTypeFilter === 'ALL'
                      ? 'Tous les types'
                      : (selectedRoomType?.nom ?? 'Type de chambre')
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tous les types</SelectItem>
                {roomTypes.map((rt) => (
                  <SelectItem key={rt.id} value={String(rt.id)}>
                    {rt.nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={canalFilter}
              onValueChange={(value) =>
                value && onCanalFilterChange(value as typeof canalFilter)
              }
            >
              <SelectTrigger
                aria-label="Filtrer par canal"
                className="h-9 w-auto min-w-[145px] rounded-xl border-[#E6E0D4]"
              >
                <SelectValue>
                  {() =>
                    canalFilter === 'ALL'
                      ? 'Tous les canaux'
                      : CANAL_LABEL[canalFilter]
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tous les canaux</SelectItem>
                {(Object.keys(CANAL_LABEL) as Reservation['canal'][]).map(
                  (c) => (
                    <SelectItem key={c} value={c}>
                      {CANAL_LABEL[c]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Puces de statut cliquables */}
        <div
          role="group"
          aria-label="Filtrer par statut"
          className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E0D4]/70 pt-2.5"
        >
          {STATUS_CHIPS.map((chip) => {
            const active = statusFilter === chip.key;
            const count = counts[chip.countKey];
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => onStatusFilterChange(chip.key)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  active
                    ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white shadow-xs'
                    : 'border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] hover:border-[#C29B59]/60 hover:text-[#141C2F]',
                )}
              >
                <span>{chip.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums',
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-[#1E2D6B]',
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {counts.noShow > 0 && (
            <button
              type="button"
              aria-pressed={statusFilter === 'NO_SHOW'}
              onClick={() => onStatusFilterChange('NO_SHOW')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                statusFilter === 'NO_SHOW'
                  ? 'border-[#8A5008] bg-[#8A5008] text-white'
                  : 'border-[#F5D79E] bg-[#FEF4E1] text-[#7D4508] hover:border-[#C29B59]',
              )}
            >
              <span>No-show</span>
              <span className="rounded-full bg-white/80 px-1.5 font-mono text-[10px] text-[#7D4508] tabular-nums">
                {counts.noShow}
              </span>
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
