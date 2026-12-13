import { Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MoneyDisplay } from '@/components/ui/money-display';
import { toDateOnly } from '../date-utils';
import { CANAL_LABEL } from '../reservation-presentation';
import type { Reservation, StatutReservation } from '../types';

const STATUS_BADGE: Record<
  StatutReservation,
  { label: string; variant: 'success' | 'destructive' | 'warning' | 'info' }
> = {
  CONFIRMEE: { label: 'Confirmée', variant: 'success' },
  ANNULEE: { label: 'Annulée', variant: 'destructive' },
  NO_SHOW: { label: 'No-show', variant: 'warning' },
  TRANSFORMEE_EN_SEJOUR: { label: 'En séjour', variant: 'info' },
};

const CANAL_DOT: Record<Reservation['canal'], string> = {
  DIRECT: 'bg-[#1E2D6B]',
  WALK_IN: 'bg-[#1B6B63]',
  BOOKING_COM: 'bg-[#1C6EA4]',
  EXPEDIA: 'bg-[#C29B59]',
  AIRBNB: 'bg-[#B83227]',
};

function nights(dateArrivee: string, dateDepart: string) {
  return Math.round(
    (new Date(dateDepart).getTime() - new Date(dateArrivee).getTime()) /
      86_400_000,
  );
}

interface Props {
  reservations: Reservation[];
  today: string;
  hasActiveSearch: boolean;
  onSelect: (reservation: Reservation) => void;
}

export function ReservationsListView({
  reservations,
  today,
  hasActiveSearch,
  onSelect,
}: Props) {
  if (reservations.length === 0) {
    return (
      <EmptyState
        icon={<Search />}
        title="Aucun résultat"
        description={
          hasActiveSearch
            ? 'Modifiez la recherche ou les filtres pour retrouver une réservation.'
            : 'Aucune réservation sur la période couverte par cet écran.'
        }
      />
    );
  }

  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <CardHeader className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 py-3.5">
        <CardTitle className="font-serif text-base font-semibold text-[#141C2F] tabular-nums">
          {reservations.length} réservation{reservations.length > 1 ? 's' : ''}
        </CardTitle>
      </CardHeader>
      <div className="max-h-[62vh] overflow-auto">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[#FAF8F4]">
            <tr className="border-b border-[#E6E0D4] text-left text-[11px] font-bold tracking-wider text-[#535C6E] uppercase">
              <th className="px-4 py-2.5">Client</th>
              <th className="px-4 py-2.5">Arrivée → Départ</th>
              <th className="px-4 py-2.5">Nuits</th>
              <th className="px-4 py-2.5">Chambre</th>
              <th className="px-4 py-2.5">Statut</th>
              <th className="px-4 py-2.5">Canal</th>
              <th className="px-4 py-2.5 text-right">Montant</th>
            </tr>
          </thead>
          <tbody>
            {reservations.map((r) => {
              const isToday = toDateOnly(r.dateArrivee) === today;
              const isPending =
                r.statut === 'CONFIRMEE' && toDateOnly(r.dateArrivee) <= today;
              return (
                <tr
                  key={r.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`Ouvrir la réservation de ${r.guest.nom} ${r.guest.prenom}`}
                  onClick={() => onSelect(r)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(r);
                    }
                  }}
                  className="cursor-pointer border-b border-[#E6E0D4]/70 transition-colors duration-[var(--duration-fast)] last:border-b-0 hover:bg-[#FAF8F4] focus-visible:bg-[#FAF8F4] focus-visible:outline-none"
                >
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#141C2F]">
                      {r.guest.nom} {r.guest.prenom}
                    </p>
                    <p className="text-xs text-[#535C6E] tabular-nums">
                      Réf #{r.id}
                      {r.guest.telephone ? ` · ${r.guest.telephone}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">
                    <span
                      className={
                        isToday
                          ? 'font-semibold text-[#1E2D6B]'
                          : 'text-[#141C2F]'
                      }
                    >
                      {toDateOnly(r.dateArrivee)}
                    </span>{' '}
                    → {toDateOnly(r.dateDepart)}
                    {isToday && (
                      <Badge variant="brand" className="ml-2">
                        Aujourd&apos;hui
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#141C2F] tabular-nums">
                    {nights(r.dateArrivee, r.dateDepart)}
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#141C2F] tabular-nums">
                      Ch. {r.room.numero}
                    </p>
                    <p className="text-xs text-[#535C6E]">
                      {r.room.roomType.nom}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={STATUS_BADGE[r.statut].variant}>
                        {STATUS_BADGE[r.statut].label}
                      </Badge>
                      {isPending && <Badge variant="warning">En attente</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141C2F]">
                      <span
                        className={`size-2 rounded-full ${CANAL_DOT[r.canal]}`}
                      />
                      {CANAL_LABEL[r.canal]}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <MoneyDisplay
                      value={r.prixTotalFinal}
                      className="font-mono font-semibold text-[#141C2F] tabular-nums"
                    />
                    {r.ajustementManuel && (
                      <p className="text-[10px] text-[#7D5E29]">ajusté</p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
