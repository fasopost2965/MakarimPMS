import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  exportDgiJournal,
  getCashierControl,
  getFinancialSummary,
  getMainCourante,
  getRestaurantPrep,
} from '../api';
import type {
  CashierControlReport,
  FinancialSummary,
  MainCouranteReport,
  RestaurantPrepReport,
} from '../types';

type QuickDateId = 'today' | 'yesterday' | 'day-before';

const QUICK_DATES: Array<{ id: QuickDateId; label: string; offsetDays: number }> =
  [
    { id: 'today', label: "Aujourd'hui", offsetDays: 0 },
    { id: 'yesterday', label: 'Hier', offsetDays: -1 },
    { id: 'day-before', label: 'Avant-hier', offsetDays: -2 },
  ];

const MOYEN_LABEL: Record<string, string> = {
  ESPECES: 'Espèces',
  CARTE: 'Carte bancaire',
  VIREMENT: 'Virement',
  CHEQUE: 'Chèque',
  ACOMPTE: 'Acompte',
};

const FORMULE_COURT: Record<string, string> = {
  ROOM_ONLY: 'RO',
  BED_AND_BREAKFAST: 'BB',
  HALF_BOARD: 'DP',
  FULL_BOARD: 'PC',
};

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDateWithOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toIsoDate(d);
}

function parseAmount(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMad(value: number): string {
  return `${value.toFixed(2)} MAD`;
}

interface DailyDirectorReportViewProps {
  refreshTick?: number;
}

export function DailyDirectorReportView({
  refreshTick = 0,
}: DailyDirectorReportViewProps) {
  const [date, setDate] = useState<string>(() => getDateWithOffset(0));
  const [activeQuickDate, setActiveQuickDate] = useState<QuickDateId | null>(
    'today',
  );
  const [mainCourante, setMainCourante] = useState<MainCouranteReport | null>(
    null,
  );
  const [cashier, setCashier] = useState<CashierControlReport | null>(null);
  const [restoPrep, setRestoPrep] = useState<RestaurantPrepReport | null>(null);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingDgi, setExportingDgi] = useState(false);

  const loadDay = useCallback(async (targetDate: string) => {
    if (!targetDate) return;
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      getMainCourante(targetDate),
      getCashierControl(targetDate, targetDate),
      getRestaurantPrep(targetDate),
      getFinancialSummary(targetDate, targetDate),
    ]);
    const [mcRes, ccRes, rpRes, sumRes] = results;
    if (mcRes.status === 'fulfilled') setMainCourante(mcRes.value);
    if (ccRes.status === 'fulfilled') setCashier(ccRes.value);
    if (rpRes.status === 'fulfilled') setRestoPrep(rpRes.value);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);

    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      setError(
        `${failed.length} source(s) du rapport journalier n'ont pas pu être chargées.`,
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDay(date);
  }, [date, refreshTick, loadDay]);

  function handleSelectQuickDate(quick: (typeof QUICK_DATES)[number]) {
    setActiveQuickDate(quick.id);
    setDate(getDateWithOffset(quick.offsetDays));
  }

  async function handleExportDgi() {
    if (!date) return;
    setExportingDgi(true);
    try {
      await exportDgiJournal(date, date);
    } finally {
      setExportingDgi(false);
    }
  }

  const caDuJour = useMemo(() => {
    if (summary) {
      return (
        parseAmount(summary.caNetHtHebergement) +
        parseAmount(summary.caNetHtExtras)
      );
    }
    return mainCourante?.totaux.totalTtc ?? 0;
  }, [summary, mainCourante]);

  const topStays = useMemo(() => {
    if (!mainCourante) return [];
    return [...mainCourante.rows].sort((a, b) => b.totalTtc - a.totalTtc);
  }, [mainCourante]);

  const totalZ = cashier?.totalGeneral ?? 0;

  return (
    <div
      className="flex flex-col gap-5"
      data-testid="daily-director-report-view"
    >
      {/* Barre de sélection Date X + Actions exécutives */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)] print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label
                htmlFor="dailyReportDate"
                className="text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase"
              >
                Date du rapport
              </Label>
              <div className="flex items-center gap-2">
                <Calendar
                  className="h-4 w-4 text-[#C29B59]"
                  aria-hidden="true"
                />
                <Input
                  id="dailyReportDate"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setActiveQuickDate(null);
                  }}
                  className="h-9 w-44 border-[#E6E0D4] bg-[#FAF8F4]/50 font-medium text-[#141C2F] tabular-nums"
                />
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Raccourcis de date journalière"
            >
              {QUICK_DATES.map((q) => {
                const isActive = activeQuickDate === q.id;
                return (
                  <Button
                    key={q.id}
                    type="button"
                    size="sm"
                    variant={isActive ? 'default' : 'outline'}
                    className={
                      isActive
                        ? 'bg-[#1E2D6B] text-white hover:bg-[#1E2D6B]/90'
                        : 'border-[#E6E0D4] bg-[#FAF8F4]/70 text-[#141C2F] hover:bg-[#FAF8F4]'
                    }
                    onClick={() => handleSelectQuickDate(q)}
                  >
                    {q.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[#C29B59]/60 bg-[#FAF8F4] text-[#141C2F] hover:bg-[#C29B59]/10"
              onClick={() => window.print()}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5 text-[#1E2D6B]" />
              Imprimer le rapport du jour
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              className="bg-[#1E2D6B] text-white hover:bg-[#1E2D6B]/90"
              disabled={!date || exportingDgi}
              disabledReason={
                !date
                  ? 'Sélectionnez une date pour exporter le journal DGI.'
                  : 'Export DGI en cours…'
              }
              onClick={() => void handleExportDgi()}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {exportingDgi ? 'Export DGI…' : 'Export Comptable DGI (CSV)'}
            </Button>
          </div>
        </div>
      </div>

      {/* En-tête de synthèse (visible à l'écran et optimisé pour l'impression) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] pb-3">
        <div className="flex items-center gap-2.5">
          <span
            className="h-5 w-1 rounded-full bg-[#C29B59]"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
              Synthèse Direction — Journée du{' '}
              <span className="text-[#1E2D6B] tabular-nums">{date || '—'}</span>
            </h2>
            <p className="text-xs text-[#535C6E]">
              Vue consolidée 1 page : chiffre d&apos;affaires, Z-Caisse,
              occupation &amp; restauration.
            </p>
          </div>
        </div>
        {loading && (
          <span className="text-xs font-medium text-[#535C6E]">
            Chargement de la journée…
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {/* 4 KPI Cards exécutives avec hover animations préservées */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="CA du jour"
          value={formatMad(caDuJour)}
          hint={
            summary
              ? `Héb. ${summary.caNetHtHebergement} · Extras ${summary.caNetHtExtras} MAD HT`
              : 'Chiffre d’affaires net HT de la journée'
          }
          icon={TrendingUp}
          tone="neutral"
          className="border-[#E6E0D4] bg-white transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]"
        />
        <KpiCard
          label="Total encaissé Z-Caisse"
          value={formatMad(totalZ)}
          hint={`${cashier?.nbTransactions ?? 0} opération(s) encaissée(s)`}
          icon={Wallet}
          tone="primary"
          className="border-[#1E2D6B]/30 bg-[#1E2D6B]/[0.03] transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]"
        />
        <KpiCard
          label="Chambres occupées / Séjours"
          value={`${mainCourante?.totaux.chambres ?? 0}`}
          hint={`${mainCourante?.totaux.adultes ?? 0} adulte(s) · ${mainCourante?.totaux.enfants ?? 0} enfant(s)`}
          icon={BedDouble}
          tone="neutral"
          className="border-[#E6E0D4] bg-white transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]"
        />
        <KpiCard
          label="Repas & Cuisine"
          value={`${restoPrep?.totaux.couvertsTotal ?? 0} couverts`}
          hint={`${restoPrep?.totaux.petitDejeuner ?? 0} PD · ${restoPrep?.totaux.dejeuner ?? 0} Déj. · ${restoPrep?.totaux.diner ?? 0} Dîn.`}
          icon={UtensilsCrossed}
          tone="success"
          className="border-[#E6E0D4] bg-white transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]"
        />
      </div>

      {/* Grille 2 colonnes : Ventilation Z-Caisse + Top Séjours / Mouvements */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Ventilation Z-Caisse par moyen de paiement */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/80 pb-2.5">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Ventilation Z-Caisse par moyen
              </h3>
              <p className="text-xs text-[#535C6E]">
                Encaissements constatés le {date}
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-[#C29B59]/50 bg-[#FAF8F4] font-semibold text-[#1E2D6B] tabular-nums"
            >
              {formatMad(totalZ)}
            </Badge>
          </div>

          {!cashier || cashier.parMoyen.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 px-4 py-6 text-center text-xs text-[#535C6E]">
              Aucun encaissement enregistré pour cette journée.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {cashier.parMoyen.map((m) => {
                const share =
                  totalZ > 0 ? Math.round((m.total / totalZ) * 100) : 0;
                return (
                  <div
                    key={m.moyen}
                    className="flex flex-col gap-1.5 rounded-xl border border-[#E6E0D4]/80 bg-[#FAF8F4]/50 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#141C2F]">
                        {MOYEN_LABEL[m.moyen] ?? m.moyen}
                      </span>
                      <span className="font-semibold text-[#1E2D6B] tabular-nums">
                        {formatMad(m.total)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E6E0D4]/70">
                        <div
                          className="h-full rounded-full bg-[#1E2D6B]"
                          style={{ width: `${Math.min(100, share)}%` }}
                        />
                      </div>
                      <span className="w-20 text-right text-[11px] text-[#535C6E] tabular-nums">
                        {m.count} op. ({share}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {summary && (
            <div className="mt-auto grid grid-cols-2 gap-2 border-t border-[#E6E0D4]/80 pt-3 text-xs">
              <div className="rounded-lg bg-[#FAF8F4] px-3 py-2">
                <span className="block text-[10px] font-semibold text-[#535C6E] uppercase">
                  Taxe de séjour
                </span>
                <span className="font-semibold text-[#166E4D] tabular-nums">
                  {summary.taxeSejourCollectee} MAD
                </span>
              </div>
              <div className="rounded-lg bg-[#FAF8F4] px-3 py-2">
                <span className="block text-[10px] font-semibold text-[#535C6E] uppercase">
                  Solde brut encaissé
                </span>
                <span className="font-semibold text-[#1E2D6B] tabular-nums">
                  {summary.soldeBrutEncaisse} MAD
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Résumé des séjours / mouvements du jour */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/80 pb-2.5">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Principaux séjours &amp; mouvements du jour
              </h3>
              <p className="text-xs text-[#535C6E]">
                Synthèse Main Courante — triée par montant TTC
              </p>
            </div>
            {mainCourante && (
              <span className="text-xs font-medium text-[#535C6E] tabular-nums">
                Solde débiteur :{' '}
                <strong className="text-[#9A742E]">
                  {formatMad(mainCourante.totaux.soldeDu)}
                </strong>
              </span>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] uppercase">
                <tr>
                  <th className="px-3 py-2 font-semibold">Ch.</th>
                  <th className="px-3 py-2 font-semibold">Client / Société</th>
                  <th className="px-3 py-2 font-semibold">Formule</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Total TTC
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">Payé</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Solde dû
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                {topStays.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-[#535C6E]"
                    >
                      Aucun mouvement séjour enregistré à cette date.
                    </td>
                  </tr>
                ) : (
                  topStays.map((row) => (
                    <tr
                      key={row.stayId}
                      className="transition-colors hover:bg-[#FAF8F4]/70"
                    >
                      <td className="px-3 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                        {row.chambre}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[#141C2F]">
                          {row.client}
                        </div>
                        {row.societe && (
                          <div className="text-[11px] text-[#535C6E]">
                            {row.societe}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant="outline"
                          className="border-[#E6E0D4] bg-[#FAF8F4] text-[11px] text-[#141C2F]"
                        >
                          {FORMULE_COURT[row.formule] ?? row.formule}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {row.totalTtc.toFixed(2)} MAD
                      </td>
                      <td className="px-3 py-2 text-right text-[#166E4D] tabular-nums">
                        {row.paiements.toFixed(2)} MAD
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          row.soldeDu > 0 ? 'text-[#9A742E]' : 'text-[#166E4D]'
                        }`}
                      >
                        {row.soldeDu.toFixed(2)} MAD
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {mainCourante && topStays.length > 0 && (
                <tfoot className="border-t border-[#E6E0D4] bg-[#FAF8F4] font-semibold text-[#141C2F]">
                  <tr>
                    <td colSpan={3} className="px-3 py-2 text-xs uppercase">
                      Total ({mainCourante.totaux.chambres} ch.)
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {mainCourante.totaux.totalTtc.toFixed(2)} MAD
                    </td>
                    <td className="px-3 py-2 text-right text-[#166E4D] tabular-nums">
                      {mainCourante.totaux.paiements.toFixed(2)} MAD
                    </td>
                    <td className="px-3 py-2 text-right text-[#9A742E] tabular-nums">
                      {mainCourante.totaux.soldeDu.toFixed(2)} MAD
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
