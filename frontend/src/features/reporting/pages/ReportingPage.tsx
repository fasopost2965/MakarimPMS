import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  Calendar,
  CalendarDays,
  Download,
  Landmark,
  Percent,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard, type KpiTone } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  exportGrandLivre,
  exportPoliceRegister,
  exportPoliceReport,
  getFinancialSummary,
  getPoliceRegister,
  getTaxesReport,
  getYieldForecast,
} from '../api';
import { DailyDirectorReportView } from '../components/DailyDirectorReportView';
import { DirectorAgentActivityTab } from '../components/DirectorAgentActivityTab';
import { OperationalReportsSection } from '../components/OperationalReportsSection';
import { ReportingChartsSection } from '../components/ReportingChartsSection';
import { YieldForecastTable } from '../components/YieldForecastTable';
import type {
  FinancialSummary,
  PoliceRegisterEntry,
  TaxesReport,
  YieldForecast,
} from '../types';

type SummaryKey = keyof Omit<FinancialSummary, 'periode'>;
type DirectorTabId =
  | 'daily'
  | 'analytics'
  | 'operations'
  | 'fiscal'
  | 'agents';
type PeriodPresetId = '7d' | '30d' | 'month' | 'year';

const DIRECTOR_TABS: Array<{
  id: DirectorTabId;
  label: string;
  shortHint: string;
  icon: LucideIcon;
}> = [
  {
    id: 'daily',
    label: 'Rapport Journalier (Date X)',
    shortHint: 'Synthèse 1 page du jour',
    icon: CalendarDays,
  },
  {
    id: 'analytics',
    label: 'Pilotage Analytique & Graphiques',
    shortHint: 'KPI, courbes & Yield',
    icon: BarChart3,
  },
  {
    id: 'operations',
    label: 'Exploitation & Contrôle Caisse',
    shortHint: 'Main courante, Z-Caisse & cuisine',
    icon: Wallet,
  },
  {
    id: 'fiscal',
    label: 'Fiscalité & Registre de Police',
    shortHint: 'Taxes DGI & fiches police',
    icon: ShieldCheck,
  },
  {
    id: 'agents',
    label: 'Performance par Agent',
    shortHint: 'Recettes & activité équipe',
    icon: UserCheck,
  },
];

const LIGNE_META: Record<
  SummaryKey,
  { label: string; icon: LucideIcon; tone: KpiTone }
> = {
  caNetHtHebergement: {
    label: 'CA net HT hébergement',
    icon: BedDouble,
    tone: 'neutral',
  },
  caNetHtExtras: {
    label: 'CA net HT extras',
    icon: Sparkles,
    tone: 'neutral',
  },
  tvaHebergementCollectee: {
    label: 'TVA hébergement collectée',
    icon: Receipt,
    tone: 'neutral',
  },
  tvaExtrasCollectee: {
    label: 'TVA extras collectée',
    icon: Percent,
    tone: 'neutral',
  },
  taxeSejourCollectee: {
    label: 'Taxe de séjour collectée',
    icon: Landmark,
    tone: 'success',
  },
  soldeBrutEncaisse: {
    label: 'Solde brut encaissé',
    icon: Wallet,
    tone: 'primary',
  },
};

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset: PeriodPresetId): {
  debut: string;
  fin: string;
} {
  const now = new Date();
  const fin = toIsoDate(now);
  if (preset === '7d') {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
    );
    return { debut: toIsoDate(start), fin };
  }
  if (preset === '30d') {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 29,
    );
    return { debut: toIsoDate(start), fin };
  }
  if (preset === 'year') {
    const start = new Date(now.getFullYear(), 0, 1);
    return { debut: toIsoDate(start), fin };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return { debut: toIsoDate(start), fin };
}

const PERIOD_PRESETS: Array<{ id: PeriodPresetId; label: string }> = [
  { id: '7d', label: '7 derniers jours' },
  { id: '30d', label: '30 derniers jours' },
  { id: 'month', label: 'Mois en cours' },
  { id: 'year', label: 'Année en cours' },
];

// Module reporting (docs/modules/reporting.md, strictement lecture seule
// côté backend, INV-REP-001) : parcours Directeur en 4 onglets orientés tâche
// (Rapport Journalier Date X, Pilotage Analytique & Yield, Exploitation &
// Contrôle Caisse, Fiscalité & Registre de Police).
export function ReportingPage() {
  const [activeTab, setActiveTab] = useState<DirectorTabId>('daily');
  const initialRange = useMemo(() => getPresetRange('month'), []);
  const [dateDebut, setDateDebut] = useState(initialRange.debut);
  const [dateFin, setDateFin] = useState(initialRange.fin);
  const [activePreset, setActivePreset] = useState<PeriodPresetId | null>(
    'month',
  );
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [taxes, setTaxes] = useState<TaxesReport | null>(null);
  const [police, setPolice] = useState<PoliceRegisterEntry[] | null>(null);
  const [yieldForecast, setYieldForecast] = useState<YieldForecast | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [exportingGrandLivre, setExportingGrandLivre] = useState(false);
  const [exportingPoliceRegistre, setExportingPoliceRegistre] = useState(false);
  const [policeDateJour, setPoliceDateJour] = useState('');
  const [exportingPoliceJour, setExportingPoliceJour] = useState(false);
  const [policeJourError, setPoliceJourError] = useState<string | null>(null);
  const [roomTypeFilter, setRoomTypeFilter] = useState('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  const canQuery = Boolean(dateDebut && dateFin);

  async function handleRefresh(overrideDebut?: string, overrideFin?: string) {
    const start = overrideDebut ?? dateDebut;
    const end = overrideFin ?? dateFin;
    setRefreshTick((t) => t + 1);
    if (!start || !end) return;
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      getFinancialSummary(start, end),
      getTaxesReport(start, end),
      getPoliceRegister(start, end),
      getYieldForecast(start, end),
    ]);
    const [summaryRes, taxesRes, policeRes, yieldRes] = results;
    if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value);
    if (taxesRes.status === 'fulfilled') setTaxes(taxesRes.value);
    if (policeRes.status === 'fulfilled') setPolice(policeRes.value);
    if (yieldRes.status === 'fulfilled') setYieldForecast(yieldRes.value);
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      setError(
        `${failed.length} rapport(s) n'ont pas pu être chargés — réessayez.`,
      );
    }
    setLoading(false);
  }

  function handleSelectPreset(preset: PeriodPresetId) {
    const range = getPresetRange(preset);
    setDateDebut(range.debut);
    setDateFin(range.fin);
    setActivePreset(preset);
    void handleRefresh(range.debut, range.fin);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void handleRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleExportGrandLivre() {
    if (!canQuery) return;
    setExportingGrandLivre(true);
    try {
      await exportGrandLivre(dateDebut, dateFin);
    } finally {
      setExportingGrandLivre(false);
    }
  }

  async function handleExportPoliceRegistre() {
    if (!canQuery) return;
    setExportingPoliceRegistre(true);
    try {
      await exportPoliceRegister(dateDebut, dateFin);
    } finally {
      setExportingPoliceRegistre(false);
    }
  }

  async function handleExportPoliceJour() {
    if (!policeDateJour) return;
    setExportingPoliceJour(true);
    setPoliceJourError(null);
    try {
      await exportPoliceReport(policeDateJour);
    } catch (err) {
      setPoliceJourError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setExportingPoliceJour(false);
    }
  }

  const roomTypeOptions = useMemo(
    () => yieldForecast?.typesChambre.map((tc) => tc.nom) ?? [],
    [yieldForecast],
  );
  const filteredTypesChambre = useMemo(
    () =>
      (yieldForecast?.typesChambre ?? []).filter(
        (tc) => roomTypeFilter === 'ALL' || tc.nom === roomTypeFilter,
      ),
    [yieldForecast, roomTypeFilter],
  );

  const periodSelectorBar = (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)] print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Raccourcis de période"
        >
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#535C6E]">
            <Calendar className="h-3.5 w-3.5 text-[#C29B59]" />
            Période :
          </span>
          {PERIOD_PRESETS.map((preset) => {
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
              htmlFor="dateDebut"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Du
            </Label>
            <Input
              id="dateDebut"
              type="date"
              value={dateDebut}
              onChange={(e) => {
                setDateDebut(e.target.value);
                setActivePreset(null);
              }}
              className="h-8 border-[#E6E0D4] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="dateFin"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Au
            </Label>
            <Input
              id="dateFin"
              type="date"
              value={dateFin}
              onChange={(e) => {
                setDateFin(e.target.value);
                setActivePreset(null);
              }}
              className="h-8 border-[#E6E0D4] tabular-nums"
            />
          </div>
        </div>
      </div>

      <p className="border-t border-[#E6E0D4]/70 pt-2 text-[11px] text-[#535C6E]">
        Module strictement en lecture — aucune donnée d&apos;exploitation
        n&apos;est modifiée depuis cet écran.
      </p>
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto bg-[#FAF8F4]/50 p-6">
      {/* En-tête Makarim Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4 print:border-b-2 print:border-[#1E2D6B]">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className="h-0.5 w-6 rounded-full bg-[#C29B59]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold tracking-widest text-[#7B5E2A] uppercase">
              Direction financière &amp; exploitation
            </span>
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
            Reporting &amp; Pilotage Financier
          </h1>
          <p className="text-xs text-[#535C6E]">
            Rapport journalier de Direction, analytique &amp; Yield, contrôle
            caisse et états réglementaires en lecture seule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Imprimer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="default"
            disabled={!canQuery || loading}
            disabledReason={
              !canQuery
                ? 'Renseignez les dates Du et Au pour actualiser.'
                : 'Actualisation en cours…'
            }
            onClick={() => void handleRefresh()}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            {loading ? 'Actualisation…' : 'Actualiser'}
          </Button>
        </div>
      </header>

      {/* Navigation 5 onglets Directeur — Makarim Palace */}
      <nav
        role="tablist"
        aria-label="Vues Reporting Directeur"
        className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E6E0D4] bg-white p-2 shadow-[var(--shadow-card)] sm:grid-cols-2 lg:grid-cols-5 print:hidden"
      >
        {DIRECTOR_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(item.id)}
              className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all ${
                isActive
                  ? 'bg-[#1E2D6B] text-white shadow-sm'
                  : 'bg-transparent text-[#141C2F] hover:bg-[#FAF8F4]'
              }`}
            >
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  isActive
                    ? 'bg-white/15 text-[#C29B59]'
                    : 'bg-[#FAF8F4] text-[#1E2D6B] ring-1 ring-[#E6E0D4] group-hover:bg-white'
                }`}
                aria-hidden="true"
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">
                  {item.label}
                </span>
                <span
                  className={`block truncate text-[11px] ${
                    isActive ? 'text-white/75' : 'text-[#535C6E]'
                  }`}
                >
                  {item.shortHint}
                </span>
              </span>
              {isActive && (
                <span
                  className="absolute right-3 bottom-0 left-3 h-0.5 rounded-full bg-[#C29B59]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>

      {error && <p className="text-destructive text-sm">{error}</p>}

      {/* TAB 1 — Rapport Journalier (Date X) */}
      {activeTab === 'daily' && (
        <div role="tabpanel" aria-label="Rapport Journalier (Date X)">
          <DailyDirectorReportView refreshTick={refreshTick} />
        </div>
      )}

      {/* TAB 2 — Pilotage Analytique & Graphiques */}
      {activeTab === 'analytics' && (
        <div
          role="tabpanel"
          aria-label="Pilotage Analytique & Graphiques"
          className="flex flex-col gap-6"
        >
          {periodSelectorBar}

          {/* Résumé financier — KpiCard Palace (hover animations préservées) */}
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-1 rounded-full bg-[#C29B59]"
                  aria-hidden="true"
                />
                <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
                  Résumé financier{' '}
                  <span className="font-sans text-xs font-medium text-[#535C6E] tabular-nums">
                    ({dateDebut} au {dateFin})
                  </span>
                </h2>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
                disabled={!canQuery || exportingGrandLivre}
                disabledReason={
                  !canQuery
                    ? 'Sélectionnez une période valide pour exporter le grand livre.'
                    : 'Export du grand livre en cours…'
                }
                onClick={() => void handleExportGrandLivre()}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                {exportingGrandLivre
                  ? 'Export…'
                  : 'Exporter le grand livre (CSV)'}
              </Button>
            </div>

            {summary && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(LIGNE_META) as SummaryKey[]).map((key) => {
                  const meta = LIGNE_META[key];
                  const isPrimary = key === 'soldeBrutEncaisse';
                  return (
                    <KpiCard
                      key={key}
                      label={meta.label}
                      value={`${summary[key]} MAD`}
                      icon={meta.icon}
                      tone={meta.tone}
                      className={
                        isPrimary
                          ? 'border-[#1E2D6B]/30 bg-[#1E2D6B]/[0.03] transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]'
                          : 'border-[#E6E0D4] bg-white transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-border-hover)]'
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>

          {/* Graphiques analytiques Recharts */}
          <ReportingChartsSection
            summary={summary}
            taxes={taxes}
            typesChambre={filteredTypesChambre}
          />

          {/* Tableau Yield redesigné avec barres d'occupation, RevPAR, CA prévisionnel & totaux */}
          <YieldForecastTable
            typesChambre={filteredTypesChambre}
            roomTypeOptions={roomTypeOptions}
            roomTypeFilter={roomTypeFilter}
            onRoomTypeFilterChange={setRoomTypeFilter}
          />
        </div>
      )}

      {/* TAB 3 — Exploitation & Contrôle Caisse */}
      {activeTab === 'operations' && (
        <div
          role="tabpanel"
          aria-label="Exploitation & Contrôle Caisse"
          className="flex flex-col gap-5"
        >
          {periodSelectorBar}
          <OperationalReportsSection
            dateDebut={dateDebut}
            dateFin={dateFin}
            refreshTick={refreshTick}
          />
        </div>
      )}

      {/* TAB 4 — Fiscalité & Registre de Police */}
      {activeTab === 'fiscal' && (
        <div
          role="tabpanel"
          aria-label="Fiscalité & Registre de Police"
          className="flex flex-col gap-6"
        >
          {periodSelectorBar}

          {/* Taxes collectées — pleine largeur responsive */}
          <section className="flex w-full flex-col gap-3">
            <div className="flex items-center gap-2">
              <span
                className="h-4 w-1 rounded-full bg-[#C29B59]"
                aria-hidden="true"
              />
              <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
                Taxes collectées
              </h2>
            </div>

            <div className="grid w-full grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <div className="w-full overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
                <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4.5 py-3 text-sm font-semibold text-[#141C2F]">
                  Part reversée au Trésor
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                      <tr>
                        <th className="px-4.5 py-2.5">Type</th>
                        <th className="px-4.5 py-2.5 text-right">Montant</th>
                        <th className="w-24 px-4.5 py-2.5 text-right">
                          Lignes
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                      {!taxes || taxes.tresor.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-4.5 py-4 text-sm text-[#535C6E]"
                          >
                            Aucune taxe reversée au Trésor sur cette période.
                          </td>
                        </tr>
                      ) : (
                        taxes.tresor.map((t) => (
                          <tr
                            key={t.taxeId}
                            className="transition-colors hover:bg-[#FAF8F4]/60"
                          >
                            <td className="px-4.5 py-2.5 font-medium">
                              {t.type}
                            </td>
                            <td className="px-4.5 py-2.5 text-right font-semibold text-[#166E4D] tabular-nums">
                              {t.montantCollecte} MAD
                            </td>
                            <td className="px-4.5 py-2.5 text-right text-[#535C6E] tabular-nums">
                              {t.nbLignes}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="w-full overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
                <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4.5 py-3 text-sm font-semibold text-[#141C2F]">
                  Détail complet
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                      <tr>
                        <th className="px-4.5 py-2.5">Type</th>
                        <th className="w-24 px-4.5 py-2.5">Trésor</th>
                        <th className="px-4.5 py-2.5 text-right">Montant</th>
                        <th className="w-24 px-4.5 py-2.5 text-right">
                          Lignes
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                      {!taxes || taxes.detail.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4.5 py-4 text-sm text-[#535C6E]"
                          >
                            Aucune taxe collectée sur cette période.
                          </td>
                        </tr>
                      ) : (
                        taxes.detail.map((t) => (
                          <tr
                            key={t.taxeId}
                            className="transition-colors hover:bg-[#FAF8F4]/60"
                          >
                            <td className="px-4.5 py-2.5 font-medium">
                              {t.type}
                            </td>
                            <td className="px-4.5 py-2.5 text-xs text-[#535C6E]">
                              {t.collectePourTresor ? 'Oui' : 'Non'}
                            </td>
                            <td className="px-4.5 py-2.5 text-right font-semibold tabular-nums">
                              {t.montantCollecte} MAD
                            </td>
                            <td className="px-4.5 py-2.5 text-right text-[#535C6E] tabular-nums">
                              {t.nbLignes}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Registre de police — pleine largeur w-full, zéro espace perdu à droite */}
          <section className="flex w-full flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-1 rounded-full bg-[#C29B59]"
                  aria-hidden="true"
                />
                <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
                  Registre de police — déclarations nuitées
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={policeDateJour}
                  onChange={(e) => setPoliceDateJour(e.target.value)}
                  className="h-8 w-36 border-[#E6E0D4] bg-white tabular-nums"
                  title="Export des arrivées d'un seul jour"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
                  disabled={!policeDateJour || exportingPoliceJour}
                  disabledReason={
                    !policeDateJour
                      ? "Choisissez une date d'arrivée pour exporter le rapport journalier."
                      : 'Export des arrivées en cours…'
                  }
                  onClick={() => void handleExportPoliceJour()}
                >
                  {exportingPoliceJour ? 'Export…' : 'Arrivées du jour (CSV)'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
                  disabled={!canQuery || exportingPoliceRegistre}
                  disabledReason={
                    !canQuery
                      ? 'Sélectionnez une période (Du / Au) pour exporter le registre.'
                      : 'Export du registre en cours…'
                  }
                  onClick={() => void handleExportPoliceRegistre()}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  {exportingPoliceRegistre
                    ? 'Export…'
                    : 'Exporter le registre (CSV)'}
                </Button>
              </div>
            </div>
            {policeJourError && (
              <p className="text-destructive text-sm">{policeJourError}</p>
            )}
            <div className="w-full overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
              <div className="w-full overflow-x-auto">
                <table
                  className="w-full min-w-[760px] border-collapse text-left text-sm"
                  data-testid="police-register-table"
                >
                  <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
                    <tr>
                      <th className="w-[22%] px-4.5 py-3">Client</th>
                      <th className="w-[10%] px-3 py-3">Chambre</th>
                      <th className="w-[12%] px-3 py-3">Pièce</th>
                      <th className="w-[14%] px-3 py-3">Nationalité</th>
                      <th className="w-[13%] px-3 py-3">Arrivée</th>
                      <th className="w-[13%] px-3 py-3">Départ</th>
                      <th className="w-[16%] px-4.5 py-3">Provenance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                    {!police || police.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4.5 py-5 text-sm text-[#535C6E]"
                        >
                          Aucune fiche de police sur cette période.
                        </td>
                      </tr>
                    ) : (
                      police.map((e) => (
                        <tr
                          key={e.id}
                          className="transition-colors hover:bg-[#FAF8F4]/60"
                        >
                          <td className="px-4.5 py-2.5 font-medium">
                            {e.guest.prenom} {e.guest.nom}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#1E2D6B] tabular-nums">
                            {e.stay.room.numero}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#535C6E]">
                            {e.typePiece}
                          </td>
                          <td className="px-3 py-2.5">{e.nationalite}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                            {e.dateArrivee.slice(0, 10)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                            {e.dateDepart ? e.dateDepart.slice(0, 10) : '—'}
                          </td>
                          <td className="px-4.5 py-2.5 text-xs text-[#535C6E]">
                            {e.villeProvenance ?? e.paysProvenance ?? '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[11px] text-[#535C6E]">
              Données personnelles sensibles — export réservé aux besoins
              réglementaires (Sûreté nationale, ministère du Tourisme),
              consultation soumise au même RBAC que l&apos;écran.
            </p>
          </section>
        </div>
      )}

      {/* TAB 5 — Performance par Agent */}
      {activeTab === 'agents' && (
        <div
          role="tabpanel"
          aria-label="Performance par Agent"
          className="flex flex-col gap-5"
        >
          {periodSelectorBar}
          <DirectorAgentActivityTab
            dateDebut={dateDebut}
            dateFin={dateFin}
            refreshTick={refreshTick}
          />
        </div>
      )}
    </div>
  );
}
