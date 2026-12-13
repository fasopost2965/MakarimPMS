import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarCheck,
  KeyRound,
  RefreshCw,
  UserCheck,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { KpiCard } from '@/components/ui/kpi-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  formatAuditAction,
  formatAuditEntity,
  formatDateTimeFr,
  formatMad,
  formatPaymentMode,
  formatReservationStatus,
} from '@/features/agent-activity/labels';
import type { DirectorAgentActivityResponse } from '@/features/agent-activity/types';
import { getDirectorAgentActivity } from '../api';

interface DirectorAgentActivityTabProps {
  dateDebut: string;
  dateFin: string;
  refreshTick: number;
}

export function DirectorAgentActivityTab({
  dateDebut,
  dateFin,
  refreshTick,
}: DirectorAgentActivityTabProps) {
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>(
    undefined,
  );
  const [data, setData] = useState<DirectorAgentActivityResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!dateDebut || !dateFin) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getDirectorAgentActivity(
          selectedUserId,
          dateDebut,
          dateFin,
        );
        if (cancelled) return;
        setData(res);
        if (selectedUserId === undefined && res.report?.agent.id) {
          setSelectedUserId(res.report.agent.id);
        }
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger le rapport d'activité par agent.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedUserId, dateDebut, dateFin, refreshTick]);

  const agents = data?.agents ?? [];
  const report = data?.report ?? null;

  const activeUserValue = useMemo(() => {
    if (selectedUserId !== undefined) return String(selectedUserId);
    if (report?.agent.id) return String(report.agent.id);
    if (agents[0]?.id) return String(agents[0].id);
    return '';
  }, [selectedUserId, report, agents]);

  const totalVentilation = useMemo(() => {
    if (!report) return 0;
    return report.ventilationPaiements.reduce(
      (sum, item) => sum + item.total,
      0,
    );
  }, [report]);

  return (
    <section
      className="flex flex-col gap-5"
      data-testid="director-agent-activity-tab"
    >
      {/* Sélecteur d'agent Palace */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF8F4] text-[#1E2D6B] ring-1 ring-[#E6E0D4]">
            <UserCheck className="size-4" />
          </span>
          <div>
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Performance &amp; Traçabilité par Collaborateur
            </h2>
            <p className="text-xs text-[#535C6E]">
              Recettes encaissées, réservations créées, check-ins et journal
              d&apos;actions sur la période ({dateDebut} au {dateFin}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {agents.length > 0 && (
            <Select
              value={activeUserValue}
              onValueChange={(v) => {
                const parsed = Number.parseInt(v ?? '', 10);
                if (Number.isFinite(parsed)) setSelectedUserId(parsed);
              }}
              items={agents.map((a) => ({
                value: String(a.id),
                label: `${a.nom} — ${a.role}`,
              }))}
            >
              <SelectTrigger
                className="w-72 border-[#E6E0D4] bg-white"
                aria-label="Sélectionner un collaborateur"
              >
                <SelectValue placeholder="Choisir un agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.nom} — {a.role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
            disabled={loading}
            onClick={() => {
              if (activeUserValue) {
                setSelectedUserId(Number.parseInt(activeUserValue, 10));
              }
            }}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            {loading ? 'Chargement…' : 'Actualiser'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !report && !error && (
        <div className="rounded-2xl border border-[#E6E0D4] bg-white p-8 text-center text-sm text-[#535C6E]">
          Aucun collaborateur actif trouvé pour cette période.
        </div>
      )}

      {report && (
        <>
          {/* Identité agent sélectionné */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#141C2F]">
                {report.agent.nom}
              </span>
              <Badge
                variant="outline"
                className="border-[#C29B59]/50 bg-white text-[11px] text-[#1E2D6B]"
              >
                {report.agent.role}
              </Badge>
              <span className="text-[#535C6E]">{report.agent.email}</span>
            </div>
            <span className="font-medium text-[#535C6E] tabular-nums">
              {report.kpis.totalActions} action
              {report.kpis.totalActions > 1 ? 's' : ''} tracée
              {report.kpis.totalActions > 1 ? 's' : ''}
            </span>
          </div>

          {/* 4 KPIs principaux */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="CA encaissé par l'agent"
              value={formatMad(report.kpis.totalEncaisse)}
              hint={`${report.kpis.nombreEncaissements} encaissement${report.kpis.nombreEncaissements > 1 ? 's' : ''}`}
              icon={Wallet}
              tone="primary"
              className="border-[#1E2D6B]/30 bg-[#1E2D6B]/[0.03]"
            />
            <KpiCard
              label="Réservations créées"
              value={String(report.kpis.reservationsCreees)}
              hint={`CA estimé : ${formatMad(report.kpis.caReservationsEstime)}`}
              icon={CalendarCheck}
              tone="success"
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="Check-ins effectués"
              value={String(report.kpis.checkinsEffectues)}
              hint="Arrivées traitées"
              icon={KeyRound}
              tone="neutral"
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="Notes restaurant"
              value={String(report.kpis.notesRestaurant)}
              hint={`Montant : ${formatMad(report.kpis.montantRestaurant)}`}
              icon={UtensilsCrossed}
              tone="neutral"
              className="border-[#E6E0D4] bg-white"
            />
          </div>

          {/* Ventilation paiements + Réservations créées */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="flex flex-col rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)] lg:col-span-5">
              <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-3">
                <h3 className="font-serif text-sm font-semibold text-[#141C2F]">
                  Ventilation des encaissements
                </h3>
              </div>
              <div className="flex flex-col gap-3 p-4">
                {report.ventilationPaiements.length === 0 ? (
                  <p className="text-xs text-[#535C6E]">
                    Aucun encaissement enregistré sur cette période.
                  </p>
                ) : (
                  report.ventilationPaiements.map((p) => {
                    const pct =
                      totalVentilation > 0
                        ? Math.round((p.total / totalVentilation) * 100)
                        : 0;
                    return (
                      <div key={p.mode} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#141C2F]">
                            {formatPaymentMode(p.mode)}{' '}
                            <span className="text-[#535C6E]">({p.count})</span>
                          </span>
                          <span className="font-semibold text-[#1E2D6B] tabular-nums">
                            {formatMad(p.total)}{' '}
                            <span className="font-normal text-[#535C6E]">
                              ({pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[#E6E0D4]/70">
                          <div
                            className="h-full rounded-full bg-[#1E2D6B]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)] lg:col-span-7">
              <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-3">
                <h3 className="font-serif text-sm font-semibold text-[#141C2F]">
                  Réservations créées ({report.reservationsRecentes.length})
                </h3>
              </div>
              <div className="max-h-[320px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Réf.</th>
                      <th className="px-3 py-2.5">Client</th>
                      <th className="px-3 py-2.5">Séjour</th>
                      <th className="px-3 py-2.5">Statut</th>
                      <th className="px-4 py-2.5 text-right">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                    {report.reservationsRecentes.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-5 text-center text-xs text-[#535C6E]"
                        >
                          Aucune réservation créée sur cette période.
                        </td>
                      </tr>
                    ) : (
                      report.reservationsRecentes.map((r) => (
                        <tr
                          key={r.id}
                          className="transition-colors hover:bg-[#FAF8F4]/60"
                        >
                          <td className="px-4 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                            {r.reference}
                          </td>
                          <td className="px-3 py-2 font-medium">
                            {r.guestName}
                            {r.roomNumber && (
                              <span className="ml-1 text-[11px] text-[#535C6E]">
                                · Ch. {r.roomNumber}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-[#535C6E] tabular-nums">
                            {r.dateArrivee} → {r.dateDepart}
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant="outline" className="text-[10px]">
                              {formatReservationStatus(r.statut)}
                            </Badge>
                          </td>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums">
                            {formatMad(r.montantTotal)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Journal chronologique 100 % français */}
          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-3">
              <Activity className="size-4 text-[#C29B59]" />
              <h3 className="font-serif text-sm font-semibold text-[#141C2F]">
                Journal chronologique des actions (
                {report.activiteRecente.length})
              </h3>
            </div>
            <div className="max-h-[340px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Date &amp; heure</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Module</th>
                    <th className="px-4 py-2.5">Motif / Détail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                  {report.activiteRecente.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-5 text-center text-xs text-[#535C6E]"
                      >
                        Aucune action enregistrée dans le journal d&apos;audit
                        sur cette période.
                      </td>
                    </tr>
                  ) : (
                    report.activiteRecente.map((a) => (
                      <tr
                        key={a.id}
                        className="transition-colors hover:bg-[#FAF8F4]/60"
                      >
                        <td className="px-4 py-2 whitespace-nowrap text-[#535C6E] tabular-nums">
                          {formatDateTimeFr(a.createdAt)}
                        </td>
                        <td className="px-3 py-2 font-medium text-[#141C2F]">
                          {formatAuditAction(a.action)}
                        </td>
                        <td className="px-3 py-2 text-[#535C6E]">
                          {formatAuditEntity(a.targetEntity)} #{a.targetId}
                        </td>
                        <td className="px-4 py-2 text-[#535C6E]">
                          {a.motif || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
