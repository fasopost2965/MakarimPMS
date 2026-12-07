import { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  Download,
  Landmark,
  Percent,
  Printer,
  Receipt,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard, type KpiTone } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  exportGrandLivre,
  exportPoliceReport,
  exportPoliceRegister,
  getFinancialSummary,
  getPoliceRegister,
  getTaxesReport,
  getYieldForecast,
} from '../api';
import { OperationalReportsSection } from '../components/OperationalReportsSection';
import { ReportingChartsSection } from '../components/ReportingChartsSection';
import type {
  FinancialSummary,
  PoliceRegisterEntry,
  RecommandationTarifaire,
  TaxesReport,
  YieldForecast,
} from '../types';

type SummaryKey = keyof Omit<FinancialSummary, 'periode'>;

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

const RECOMMANDATION_LABEL: Record<RecommandationTarifaire, string> = {
  HAUSSE: 'Hausse',
  BAISSE: 'Baisse',
  MAINTIEN: 'Maintien',
};

const RECOMMANDATION_VARIANT: Record<
  RecommandationTarifaire,
  'success' | 'destructive' | 'outline'
> = {
  HAUSSE: 'success',
  BAISSE: 'destructive',
  MAINTIEN: 'outline',
};

type PeriodPresetId = '7d' | '30d' | 'month' | 'year';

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
// côté backend, INV-REP-001) : synthèse fiscale, analytique graphique,
// export du grand livre (BR-REP-001), détail des taxes/déclaration DGI,
// registre légal police et prévision de revenu (Yield Management).
export function ReportingPage() {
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
    if (!start || !end) return;
    setLoading(true);
    setError(null);
    setRefreshTick((t) => t + 1);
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

  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-[#FAF8F4]/50 p-6">
      {/* En-tête Makarim Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className="h-0.5 w-6 rounded-full bg-[#C29B59]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold tracking-widest text-[#C29B59] uppercase">
              Direction financière &amp; exploitation
            </span>
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
            Reporting &amp; Pilotage Financier
          </h1>
          <p className="text-xs text-[#535C6E]">
            Synthèse fiscale DGI, ventilation analytique, prévisions Yield et
            états réglementaires en lecture seule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Barre de période + Raccourcis rapides */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)]">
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

      {error && <p className="text-destructive text-sm">{error}</p>}

      {/* Résumé financier — KpiCard Palace */}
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
            {exportingGrandLivre ? 'Export…' : 'Exporter le grand livre (CSV)'}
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
                      ? 'border-[#1E2D6B]/30 bg-[#1E2D6B]/[0.03]'
                      : 'border-[#E6E0D4] bg-white'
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

      {/* États d'exploitation & DGI */}
      <OperationalReportsSection
        dateDebut={dateDebut}
        dateFin={dateFin}
        refreshTick={refreshTick}
      />

      {/* Taxes collectées */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span
            className="h-4 w-1 rounded-full bg-[#C29B59]"
            aria-hidden="true"
          />
          <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
            Taxes collectées
          </h2>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
            <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4.5 py-3 text-sm font-semibold text-[#141C2F]">
              Part reversée au Trésor
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[280px] grid-cols-[1fr_110px_60px] gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4.5 py-2 text-[11px] font-semibold text-[#535C6E] uppercase">
                <span>Type</span>
                <span className="text-right">Montant</span>
                <span className="text-right">Lignes</span>
              </div>
              {!taxes || taxes.tresor.length === 0 ? (
                <p className="px-4.5 py-4 text-sm text-[#535C6E]">
                  Aucune taxe reversée au Trésor sur cette période.
                </p>
              ) : (
                taxes.tresor.map((t) => (
                  <div
                    key={t.taxeId}
                    className="grid min-w-[280px] grid-cols-[1fr_110px_60px] items-center gap-2 border-t border-[#E6E0D4]/70 px-4.5 py-2.5 text-sm text-[#141C2F]"
                  >
                    <span className="font-medium">{t.type}</span>
                    <span className="text-right font-semibold text-[#166E4D] tabular-nums">
                      {t.montantCollecte} MAD
                    </span>
                    <span className="text-right text-[#535C6E] tabular-nums">
                      {t.nbLignes}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
            <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4.5 py-3 text-sm font-semibold text-[#141C2F]">
              Détail complet
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[340px] grid-cols-[1fr_70px_110px_60px] gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4.5 py-2 text-[11px] font-semibold text-[#535C6E] uppercase">
                <span>Type</span>
                <span>Trésor</span>
                <span className="text-right">Montant</span>
                <span className="text-right">Lignes</span>
              </div>
              {!taxes || taxes.detail.length === 0 ? (
                <p className="px-4.5 py-4 text-sm text-[#535C6E]">
                  Aucune taxe collectée sur cette période.
                </p>
              ) : (
                taxes.detail.map((t) => (
                  <div
                    key={t.taxeId}
                    className="grid min-w-[340px] grid-cols-[1fr_70px_110px_60px] items-center gap-2 border-t border-[#E6E0D4]/70 px-4.5 py-2.5 text-sm text-[#141C2F]"
                  >
                    <span className="font-medium">{t.type}</span>
                    <span className="text-xs text-[#535C6E]">
                      {t.collectePourTresor ? 'Oui' : 'Non'}
                    </span>
                    <span className="text-right font-semibold tabular-nums">
                      {t.montantCollecte} MAD
                    </span>
                    <span className="text-right text-[#535C6E] tabular-nums">
                      {t.nbLignes}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Prévision d'occupation & recommandation tarifaire (Yield) */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-4 w-1 rounded-full bg-[#C29B59]"
              aria-hidden="true"
            />
            <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
              Prévision d&apos;occupation &amp; recommandation tarifaire (Yield)
            </h2>
          </div>
          {roomTypeOptions.length > 0 && (
            <Select
              value={roomTypeFilter}
              onValueChange={(v) => v && setRoomTypeFilter(v)}
              items={[
                { value: 'ALL', label: 'Tous les types de chambre' },
                ...roomTypeOptions.map((nom) => ({ value: nom, label: nom })),
              ]}
            >
              <SelectTrigger className="w-56 border-[#E6E0D4] bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tous les types de chambre</SelectItem>
                {roomTypeOptions.map((nom) => (
                  <SelectItem key={nom} value={nom}>
                    {nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <div className="grid min-w-[760px] grid-cols-[110px_1fr_110px_110px_120px_100px_110px] gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4.5 py-2.5 text-[11px] font-semibold text-[#535C6E] uppercase">
              <span>Date</span>
              <span>Type de chambre</span>
              <span>Occupation</span>
              <span className="text-right">Prix actuel</span>
              <span>Recommandation</span>
              <span className="text-right">Ajustement</span>
              <span className="text-right">Prix suggéré</span>
            </div>
            {filteredTypesChambre.length === 0 ? (
              <p className="px-4.5 py-4 text-sm text-[#535C6E]">
                Aucune prévision disponible.
              </p>
            ) : (
              filteredTypesChambre.flatMap((tc) =>
                tc.previsions.map((p) => (
                  <div
                    key={`${tc.roomTypeId}-${p.date}`}
                    className="grid min-w-[760px] grid-cols-[110px_1fr_110px_110px_120px_100px_110px] items-center gap-2 border-t border-[#E6E0D4]/70 px-4.5 py-2.5 text-sm text-[#141C2F] transition-colors hover:bg-[#FAF8F4]/60"
                  >
                    <span className="whitespace-nowrap tabular-nums">
                      {p.date}
                    </span>
                    <span className="font-medium">{tc.nom}</span>
                    <span className="font-semibold text-[#1E2D6B] tabular-nums">
                      {p.tauxOccupation}%
                    </span>
                    <span className="text-right tabular-nums">
                      {p.prixActuel} MAD
                    </span>
                    <Badge
                      variant={RECOMMANDATION_VARIANT[p.recommandation]}
                      className="w-fit"
                    >
                      {RECOMMANDATION_LABEL[p.recommandation]}
                    </Badge>
                    <span className="text-right tabular-nums">
                      {p.recommandation === 'MAINTIEN'
                        ? '—'
                        : `${p.ajustementSuggerePct > 0 ? '+' : ''}${p.ajustementSuggerePct}%`}
                    </span>
                    <span className="text-right font-semibold text-[#141C2F] tabular-nums">
                      {p.prixSuggere} MAD
                    </span>
                  </div>
                )),
              )
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#535C6E]">
          Recommandation purement indicative (seuils fixes : ≥80% hausse,
          &lt;40% baisse) — aucune écriture automatique sur la grille tarifaire
          ; toute application reste un acte humain dans Paramètres.
        </p>
      </section>

      {/* Registre de police */}
      <section className="flex flex-col gap-3">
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
        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <div className="grid min-w-[750px] grid-cols-[150px_90px_80px_110px_100px_100px_110px] gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4.5 py-2.5 text-[11px] font-semibold text-[#535C6E] uppercase">
              <span>Client</span>
              <span>Chambre</span>
              <span>Pièce</span>
              <span>Nationalité</span>
              <span>Arrivée</span>
              <span>Départ</span>
              <span>Provenance</span>
            </div>
            {!police || police.length === 0 ? (
              <p className="px-4.5 py-4 text-sm text-[#535C6E]">
                Aucune fiche de police sur cette période.
              </p>
            ) : (
              police.map((e) => (
                <div
                  key={e.id}
                  className="grid min-w-[750px] grid-cols-[150px_90px_80px_110px_100px_100px_110px] items-center gap-2 border-t border-[#E6E0D4]/70 px-4.5 py-2.5 text-sm text-[#141C2F] transition-colors hover:bg-[#FAF8F4]/60"
                >
                  <span className="truncate font-medium">
                    {e.guest.prenom} {e.guest.nom}
                  </span>
                  <span className="font-semibold text-[#1E2D6B] tabular-nums">
                    {e.stay.room.numero}
                  </span>
                  <span className="text-xs text-[#535C6E]">{e.typePiece}</span>
                  <span>{e.nationalite}</span>
                  <span className="whitespace-nowrap tabular-nums">
                    {e.dateArrivee.slice(0, 10)}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {e.dateDepart ? e.dateDepart.slice(0, 10) : '—'}
                  </span>
                  <span className="truncate text-xs text-[#535C6E]">
                    {e.villeProvenance ?? e.paysProvenance ?? '—'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#535C6E]">
          Données personnelles sensibles — export réservé aux besoins
          réglementaires (Sûreté nationale, ministère du Tourisme), consultation
          soumise au même RBAC que l&apos;écran.
        </p>
      </section>
    </div>
  );
}
