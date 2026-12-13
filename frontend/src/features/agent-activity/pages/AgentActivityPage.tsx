import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Calendar,
  CalendarCheck2,
  KeyRound,
  RefreshCw,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { getMyAgentActivity } from '../api';
import {
  formatAuditAction,
  formatAuditEntity,
  formatDateTimeFr,
  formatMad,
  formatPaymentMode,
  formatReservationStatus,
} from '../labels';
import type { AgentActivityReport } from '../types';

type PeriodPreset = 'today' | '7d' | 'month';

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPresetDates(preset: PeriodPreset): { from: string; to: string } {
  const now = new Date();
  const to = toIsoDate(now);
  if (preset === 'today') {
    return { from: to, to };
  }
  if (preset === '7d') {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
    );
    return { from: toIsoDate(start), to };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: toIsoDate(start), to };
}

const PRESETS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'today', label: "Aujourd'hui" },
  { id: '7d', label: '7 jours' },
  { id: 'month', label: 'Ce mois' },
];

const RESERVATIONS_PER_PAGE = 10;

export function AgentActivityPage({
  userName,
  userRole,
}: {
  userName?: string | null;
  userRole?: string | null;
}) {
  const initialRange = useMemo(() => getPresetDates('month'), []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [activePreset, setActivePreset] = useState<PeriodPreset | null>(
    'month',
  );
  const [report, setReport] = useState<AgentActivityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resPage, setResPage] = useState(1);

  async function loadActivity(overrideFrom?: string, overrideTo?: string) {
    const start = overrideFrom ?? from;
    const end = overrideTo ?? to;
    if (!start || !end) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getMyAgentActivity(start, end);
      setReport(data);
      setResPage(1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger votre activité pour le moment.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSelectPreset(preset: PeriodPreset) {
    const range = getPresetDates(preset);
    setFrom(range.from);
    setTo(range.to);
    setActivePreset(preset);
    void loadActivity(range.from, range.to);
  }

  const displayName = report?.agent.nom ?? userName ?? 'Agent connecté';
  const displayRole = report?.agent.role ?? userRole ?? 'Équipe Makarim';

  const reservations = report?.reservationsRecentes ?? [];
  const totalResPages = Math.max(
    1,
    Math.ceil(reservations.length / RESERVATIONS_PER_PAGE),
  );
  const paginatedReservations = reservations.slice(
    (resPage - 1) * RESERVATIONS_PER_PAGE,
    resPage * RESERVATIONS_PER_PAGE,
  );

  const totalEncaisse = report?.kpis.totalEncaisse ?? 0;

  return (
    <div
      className="flex h-full flex-col gap-5 overflow-auto bg-[#FAF8F4]/50 p-6"
      data-testid="agent-activity-page"
    >
      {/* En-tête Makarim Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className="h-0.5 w-6 rounded-full bg-[#C29B59]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold tracking-widest text-[#7B5E2A] uppercase">
              Espace personnel &amp; suivi opérationnel
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
              Mon Activité &amp; Performance
            </h1>
            <Badge
              variant="outline"
              className="border-[#C29B59]/40 bg-[#FAF8F4] text-[#1E2D6B]"
            >
              <BadgeCheck className="mr-1 h-3.5 w-3.5 text-[#C29B59]" />
              {displayName} · {displayRole}
            </Badge>
          </div>
          <p className="text-xs text-[#535C6E]">
            Synthèse de vos encaissements, réservations, arrivées et actions
            enregistrées sur la période sélectionnée.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="default"
          disabled={!from || !to || loading}
          onClick={() => void loadActivity()}
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          {loading ? 'Actualisation…' : 'Actualiser'}
        </Button>
      </header>

      {/* Sélecteur de période */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)]">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Raccourcis de période"
        >
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#535C6E]">
            <Calendar className="h-3.5 w-3.5 text-[#C29B59]" />
            Période :
          </span>
          {PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                size="sm"
                variant={isActive ? 'default' : 'outline'}
                className={
                  isActive
                    ? 'bg-[#1E2D6B] text-white hover:bg-[#1E2D6B]/90'
                    : 'border-[#E6E0D4] bg-[#FAF8F4]/70 text-[#141C2F] hover:bg-[#FAF8F4]'
                }
                onClick={() => handleSelectPreset(preset.id)}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="agent-from"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Du
            </Label>
            <Input
              id="agent-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setActivePreset(null);
              }}
              className="h-8 border-[#E6E0D4] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="agent-to"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Au
            </Label>
            <Input
              id="agent-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setActivePreset(null);
              }}
              className="h-8 border-[#E6E0D4] tabular-nums"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Indicateurs de performance"
      >
        <KpiCard
          label="CA encaissé"
          value={formatMad(report?.kpis.totalEncaisse ?? 0)}
          hint={`${report?.kpis.nombreEncaissements ?? 0} encaissement(s)`}
          icon={Wallet}
          tone="primary"
          className="border-[#1E2D6B]/30 bg-[#1E2D6B]/[0.03]"
        />
        <KpiCard
          label="Réservations créées"
          value={String(report?.kpis.reservationsCreees ?? 0)}
          hint={`CA estimé : ${formatMad(report?.kpis.caReservationsEstime ?? 0)}`}
          icon={CalendarCheck2}
          tone="success"
          className="border-[#E6E0D4] bg-white"
        />
        <KpiCard
          label="Check-ins effectués"
          value={String(report?.kpis.checkinsEffectues ?? 0)}
          hint="Arrivées & formalités DGSN"
          icon={KeyRound}
          tone="neutral"
          className="border-[#E6E0D4] bg-white"
        />
        <KpiCard
          label="Notes restaurant / Actions"
          value={`${report?.kpis.notesRestaurant ?? 0} / ${report?.kpis.totalActions ?? 0}`}
          hint={
            (report?.kpis.montantRestaurant ?? 0) > 0
              ? `Restauration : ${formatMad(report?.kpis.montantRestaurant ?? 0)}`
              : 'Notes restaurant & journal global'
          }
          icon={UtensilsCrossed}
          tone="neutral"
          className="border-[#E6E0D4] bg-white"
        />
      </section>

      {/* Ventilation des encaissements par mode */}
      <section className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="mb-4 flex items-center gap-2">
          <span
            className="h-4 w-1 rounded-full bg-[#C29B59]"
            aria-hidden="true"
          />
          <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
            Ventilation de mes encaissements par mode
          </h2>
        </div>

        {!report || report.ventilationPaiements.length === 0 ? (
          <p className="text-sm text-[#535C6E]">
            Aucun encaissement enregistré sur cette période.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.ventilationPaiements.map((item) => {
              const pct =
                totalEncaisse > 0
                  ? Math.min(
                      100,
                      Math.round((item.total / totalEncaisse) * 100),
                    )
                  : 0;
              return (
                <div
                  key={item.mode}
                  className="flex flex-col gap-1.5 rounded-xl border border-[#E6E0D4]/80 bg-[#FAF8F4]/60 p-3.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#141C2F]">
                      {formatPaymentMode(item.mode)}
                    </span>
                    <span className="font-semibold text-[#1E2D6B] tabular-nums">
                      {formatMad(item.total)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6E0D4]/70">
                    <div
                      className="h-full rounded-full bg-[#1E2D6B]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#535C6E] tabular-nums">
                    <span>{item.count} règlement(s)</span>
                    <span>{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Grille 2 colonnes bornée : Mes réservations créées + Historique d'actions récentes */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Mes réservations créées */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span
                className="h-4 w-1 rounded-full bg-[#C29B59]"
                aria-hidden="true"
              />
              <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                Mes réservations créées
              </h2>
            </div>
            <span className="text-xs font-medium text-[#535C6E] tabular-nums">
              {reservations.length} dossier(s)
            </span>
          </div>

          <div className="max-h-[380px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                <tr>
                  <th className="px-4 py-2.5">Référence</th>
                  <th className="px-3 py-2.5">Client</th>
                  <th className="px-3 py-2.5">Séjour</th>
                  <th className="px-3 py-2.5">Statut</th>
                  <th className="px-4 py-2.5 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                {paginatedReservations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-sm text-[#535C6E]"
                    >
                      Aucune réservation enregistrée sur cette période.
                    </td>
                  </tr>
                ) : (
                  paginatedReservations.map((r) => (
                    <tr
                      key={r.id}
                      className="transition-colors hover:bg-[#FAF8F4]/60"
                    >
                      <td className="px-4 py-2.5 font-semibold text-[#1E2D6B] tabular-nums">
                        {r.reference}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        {r.guestName}
                        {r.roomNumber && (
                          <span className="ml-1.5 text-[11px] text-[#535C6E]">
                            (Ch. {r.roomNumber})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#535C6E] tabular-nums">
                        {r.dateArrivee} → {r.dateDepart}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline" className="text-[10px]">
                          {formatReservationStatus(r.statut)}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {formatMad(r.montantTotal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalResPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#E6E0D4] bg-[#FAF8F4]/50 px-4 py-2.5 text-xs text-[#535C6E]">
              <span className="tabular-nums">
                Page {resPage} sur {totalResPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={resPage <= 1}
                  onClick={() => setResPage((p) => Math.max(1, p - 1))}
                >
                  Précédent
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={resPage >= totalResPages}
                  onClick={() =>
                    setResPage((p) => Math.min(totalResPages, p + 1))
                  }
                >
                  Suivant
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Mon historique d'actions récentes */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#C29B59]" aria-hidden="true" />
              <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                Mon historique d&apos;actions récentes
              </h2>
            </div>
            <span className="text-xs font-medium text-[#535C6E] tabular-nums">
              {report?.activiteRecente.length ?? 0} dernière(s) action(s)
            </span>
          </div>

          <div className="max-h-[380px] overflow-auto divide-y divide-[#E6E0D4]/70">
            {!report || report.activiteRecente.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-[#535C6E]">
                Aucune action enregistrée sur cette période.
              </p>
            ) : (
              report.activiteRecente.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-5 py-3 transition-colors hover:bg-[#FAF8F4]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#141C2F]">
                        {formatAuditAction(item.action)}
                      </span>
                      <Badge
                        variant="outline"
                        className="border-[#E6E0D4] bg-[#FAF8F4] text-[10px] text-[#1E2D6B]"
                      >
                        {formatAuditEntity(item.targetEntity)} #{item.targetId}
                      </Badge>
                    </div>
                    {item.motif && (
                      <p className="mt-1 truncate text-xs text-[#535C6E]">
                        {item.motif}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[#535C6E] tabular-nums">
                    {formatDateTimeFr(item.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
