import { BedDouble, CalendarClock, LogIn, TrendingUp } from 'lucide-react';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';

interface Props {
  arrivalsTodayCount: number;
  inStayCount: number;
  confirmedCount: number;
  toHandleCount: number;
  upcomingCount: number;
  occupancyRate: number;
  windowDays: number;
  totalRooms: number;
  loading: boolean;
}

export function ReservationsKpiStrip({
  arrivalsTodayCount,
  inStayCount,
  confirmedCount,
  toHandleCount,
  upcomingCount,
  occupancyRate,
  windowDays,
  totalRooms,
  loading,
}: Props) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCardSkeleton className="border-[#E6E0D4]" />
        <KpiCardSkeleton className="border-[#E6E0D4]" />
        <KpiCardSkeleton className="border-[#E6E0D4]" />
        <KpiCardSkeleton className="border-[#E6E0D4]" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label="Arrivées du jour"
        value={String(arrivalsTodayCount)}
        hint={
          arrivalsTodayCount > 0
            ? 'Check-in attendus aujourd’hui'
            : 'Aucune arrivée prévue ce jour'
        }
        icon={LogIn}
        tone={arrivalsTodayCount > 0 ? 'success' : 'neutral'}
        className="border-[#E6E0D4]"
      />
      <KpiCard
        label="En séjour"
        value={String(inStayCount)}
        hint="Réservations transformées en séjour"
        icon={BedDouble}
        tone="primary"
        className="border-[#E6E0D4]"
      />
      <KpiCard
        label="Confirmées / En attente"
        value={String(confirmedCount)}
        hint={`${toHandleCount} en attente · ${upcomingCount} à venir`}
        icon={CalendarClock}
        tone={toHandleCount > 0 ? 'warning' : 'neutral'}
        className="border-[#E6E0D4]"
      />
      <KpiCard
        label="Taux d'occupation"
        value={`${occupancyRate}%`}
        progress={occupancyRate}
        hint={`Fenêtre ${windowDays} j · ${totalRooms} chambre${totalRooms > 1 ? 's' : ''}`}
        icon={TrendingUp}
        tone="primary"
        className="border-[#E6E0D4]"
      />
    </div>
  );
}
