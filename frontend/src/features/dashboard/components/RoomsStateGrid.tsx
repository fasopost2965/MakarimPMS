import { useMemo, useState } from 'react';
import { BedDouble, Sparkles, Wrench } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Room, StatutChambre } from '../../reservations/types';

// Passe Design System Kamra PMS — Room Board par étages avec cartes pastel
// haute lisibilité (inspiré de Kamra Today / Room Board), 100 % rétrocompatible
// avec RoomContextModal et les tests existants.
const STATUT_DOT: Record<StatutChambre, string> = {
  LIBRE_PROPRE: 'bg-emerald-500',
  RESERVEE: 'bg-sky-500',
  OCCUPEE: 'bg-emerald-900',
  DEPART_PREVU: 'bg-indigo-500',
  A_NETTOYER: 'bg-amber-500',
  EN_NETTOYAGE: 'bg-violet-500',
  EN_MAINTENANCE: 'bg-rose-500',
};

const STATUT_CARD_STYLE: Record<StatutChambre, string> = {
  LIBRE_PROPRE:
    'border-emerald-200 bg-emerald-50/75 text-emerald-950 hover:border-emerald-400',
  RESERVEE: 'border-sky-200 bg-sky-50/75 text-sky-950 hover:border-sky-400',
  OCCUPEE:
    'border-emerald-900 bg-emerald-900 text-white hover:bg-emerald-800',
  DEPART_PREVU:
    'border-indigo-200 bg-indigo-50/75 text-indigo-950 hover:border-indigo-400',
  A_NETTOYER:
    'border-amber-200 bg-amber-50/80 text-amber-950 hover:border-amber-400',
  EN_NETTOYAGE:
    'border-violet-200 bg-violet-50/75 text-violet-950 hover:border-violet-400',
  EN_MAINTENANCE:
    'border-rose-200 bg-rose-50/80 text-rose-950 hover:border-rose-400',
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

function inferFloor(room: Room): number {
  if (typeof room.etage === 'number') return room.etage;
  const n = parseInt(room.numero, 10);
  if (!Number.isNaN(n) && n >= 100) return Math.floor(n / 100);
  return 0;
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
  const [selectedFloor, setSelectedFloor] = useState<number | 'ALL'>('ALL');

  const floors = useMemo(() => {
    if (!rooms) return [];
    const set = new Set(rooms.map(inferFloor));
    return [...set].sort((a, b) => a - b);
  }, [rooms]);

  const grouped = useMemo(() => {
    if (!rooms) return [];
    const filtered =
      selectedFloor === 'ALL'
        ? rooms
        : rooms.filter((r) => inferFloor(r) === selectedFloor);
    const map = new Map<number, Room[]>();
    for (const r of filtered) {
      const fl = inferFloor(r);
      const list = map.get(fl) ?? [];
      list.push(r);
      map.set(fl, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [rooms, selectedFloor]);

  if (rooms === null) return null;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
        <div>
          <CardTitle className="text-base">État des chambres</CardTitle>
          <p className="text-muted-foreground text-xs">
            Cliquez sur une chambre pour ouvrir sa fiche ou changer son statut.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigate}
          className="text-primary focus-visible:ring-ring/50 min-h-11 rounded-md text-xs font-medium hover:underline focus-visible:ring-3 focus-visible:outline-none sm:min-h-0"
        >
          Voir le ménage →
        </button>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-1">
        {/* Filtres par étage façon Kamra Room Board */}
        {floors.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 border-b pb-2">
            <button
              type="button"
              onClick={() => setSelectedFloor('ALL')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedFloor === 'ALL'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              Tous ({rooms.length})
            </button>
            {floors.map((fl) => (
              <button
                key={fl}
                type="button"
                onClick={() => setSelectedFloor(fl)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedFloor === fl
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {fl === 0 ? 'RDC' : `Étage ${fl}`}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {grouped.map(([fl, flRooms]) => (
            <div key={fl} className="space-y-1.5">
              {selectedFloor === 'ALL' && floors.length > 1 && (
                <p className="text-muted-foreground text-[10px] font-bold tracking-wider uppercase">
                  {fl === 0 ? 'Rez-de-chaussée' : `Étage ${fl}`}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {flRooms.map((room) => {
                  const label = `Chambre ${room.numero} — ${STATUT_ARIA_LABEL[room.statut]}`;
                  const isDark = room.statut === 'OCCUPEE';
                  return (
                    <button
                      key={room.id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => onRoomClick?.(room)}
                      className={`focus-visible:ring-ring/50 flex min-w-0 cursor-pointer flex-col items-start justify-between gap-1 rounded-lg border px-2.5 py-2 text-left transition-all hover:shadow-xs focus-visible:ring-2 focus-visible:outline-none ${STATUT_CARD_STYLE[room.statut]}`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-sm font-bold tabular-nums">
                          {room.numero}
                        </span>
                        {room.statut === 'OCCUPEE' ? (
                          <BedDouble className="size-3.5 opacity-80" />
                        ) : room.statut === 'EN_MAINTENANCE' ? (
                          <Wrench className="size-3 opacity-75" />
                        ) : room.statut === 'A_NETTOYER' ||
                          room.statut === 'EN_NETTOYAGE' ? (
                          <Sparkles className="size-3 opacity-75" />
                        ) : null}
                      </div>
                      <span
                        className={`w-full truncate text-[10px] font-semibold tracking-wide uppercase ${
                          isDark ? 'text-emerald-100' : 'opacity-75'
                        }`}
                      >
                        {STATUT_LABEL[room.statut]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 border-t pt-2.5 text-[11px]">
          {LEGEND_ORDER.map((statut) => (
            <span
              key={statut}
              className="text-muted-foreground flex items-center gap-1.5"
            >
              <span className={`size-2 rounded-full ${STATUT_DOT[statut]}`} />{' '}
              {STATUT_LABEL[statut]}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
