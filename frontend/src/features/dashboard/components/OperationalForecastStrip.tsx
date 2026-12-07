import { useCallback, useEffect, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getYieldForecast } from '@/features/reporting/api';
import type { YieldForecast } from '@/features/reporting/types';
import { cn } from '@/lib/utils';
import { agregerParJour } from '../utils/occupancy-forecast';

const JOURS = 7;

function isoDay(offset: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export function OperationalForecastStrip() {
  const [forecast, setForecast] = useState<YieldForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const dateDebut = isoDay(0);
  const dateFin = isoDay(JOURS - 1);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setForecast(await getYieldForecast(dateDebut, dateFin));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [dateDebut, dateFin]);

  useEffect(() => {
    void Promise.resolve().then(() => refetch());
  }, [refetch]);

  const jours = forecast ? agregerParJour(forecast) : [];
  const first = jours[0]?.tauxOccupation;
  const last = jours[jours.length - 1]?.tauxOccupation;
  const trendUp = first !== undefined && last !== undefined && last >= first;
  const delta = first !== undefined && last !== undefined ? last - first : null;
  const moyenne =
    jours.length > 0
      ? Math.round(
          jours.reduce((acc, j) => acc + j.tauxOccupation, 0) / jours.length,
        )
      : null;

  return (
    <section
      aria-labelledby="dashboard-forecast"
      className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      {/* En-tête Palace 5* avec filet doré */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E0D4] pb-4">
        <div>
          <div className="mb-1.5 h-0.5 w-8 rounded-full bg-[#C29B59]" />
          <h2
            id="dashboard-forecast"
            className="font-serif text-lg font-semibold text-[#141C2F]"
          >
            Occupation — 7 prochains jours
          </h2>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            Taux net prévisionnel, hors chambres en maintenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {moyenne !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-[#141C2F] tabular-nums">
              Moy. 7j :{' '}
              <strong className="font-mono font-semibold text-[#1E2D6B]">
                {moyenne}%
              </strong>
            </span>
          )}
          {delta !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums',
                trendUp
                  ? 'border-[#CBE8DA] bg-[#E8F5EE] text-[#154A34]'
                  : 'border-[#F5D79E] bg-[#FEF4E1] text-[#7D4508]',
              )}
            >
              {trendUp ? (
                <TrendingUp className="size-3.5" />
              ) : (
                <TrendingDown className="size-3.5" />
              )}
              {trendUp ? '+' : ''}
              {delta} pt sur la période
            </span>
          )}
        </div>
      </div>

      {/* Contenu graphique */}
      <div className="pt-5">
        {loading && (
          <div className="grid grid-cols-7 gap-3">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-[148px] w-full rounded-xl" />
            ))}
          </div>
        )}

        {error && !loading && (
          <ErrorState
            title="Impossible de charger la prévision d'occupation"
            description={error}
            onRetry={() => void refetch()}
          />
        )}

        {!loading && !error && jours.length === 0 && (
          <EmptyState
            title="Aucune prévision disponible"
            description="Aucun type de chambre exploitable sur les 7 prochains jours."
          />
        )}

        {!loading && !error && jours.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-7 gap-2.5 sm:gap-3.5">
              {jours.map((jour, idx) => {
                const forte = jour.tauxOccupation >= 90;
                const isToday = idx === 0;
                const clampedHeight = Math.max(
                  6,
                  Math.min(100, jour.tauxOccupation),
                );
                return (
                  <div
                    key={jour.date}
                    className={cn(
                      'flex flex-col items-center justify-between gap-2.5 rounded-xl border px-2 py-3 transition-colors sm:px-3',
                      forte
                        ? 'border-[#F5D79E] bg-[#FFFDF8]'
                        : isToday
                          ? 'border-[#C29B59]/50 bg-[#FAF8F4]'
                          : 'border-[#E6E0D4]/90 bg-[#FAF8F4]/40',
                    )}
                  >
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className={cn(
                          'font-mono text-sm font-bold tabular-nums sm:text-base',
                          forte ? 'text-[#8A5008]' : 'text-[#141C2F]',
                        )}
                      >
                        {jour.tauxOccupation}%
                      </span>
                      {forte ? (
                        <span className="rounded-full bg-[#FEF4E1] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#8A5008] uppercase">
                          Forte
                        </span>
                      ) : (
                        <span className="h-[18px]" aria-hidden="true" />
                      )}
                    </div>

                    {/* Barre verticale proportionnelle */}
                    <div
                      role="img"
                      aria-label={`${jour.label} : ${jour.tauxOccupation}% d'occupation`}
                      className="flex h-24 w-full max-w-[34px] items-end overflow-hidden rounded-lg bg-[#EFEAE0] p-0.5"
                    >
                      <div
                        className={cn(
                          'w-full rounded-md transition-all duration-300',
                          forte
                            ? 'bg-gradient-to-t from-[#B87D14] to-[#E0A944]'
                            : 'bg-gradient-to-t from-[#1E2D6B] to-[#3B52A0]',
                        )}
                        style={{ height: `${clampedHeight}%` }}
                      />
                    </div>

                    <div className="flex flex-col items-center">
                      <span
                        className={cn(
                          'text-[11px] font-semibold capitalize',
                          isToday ? 'text-[#1E2D6B]' : 'text-[#535C6E]',
                        )}
                      >
                        {jour.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Légende claire */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4]/70 pt-3 text-[11px] text-[#535C6E]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-[#1E2D6B]" />
                  Occupation standard (&lt; 90%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-[#D49A2A]" />
                  Forte demande (≥ 90%)
                </span>
              </div>
              <span className="text-[#7D5E29]">
                Aujourd&apos;hui mis en avant à gauche
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
