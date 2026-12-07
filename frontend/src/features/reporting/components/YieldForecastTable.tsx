import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  RecommandationTarifaire,
  YieldForecastTypeChambre,
} from '../types';

const PAGE_SIZE = 25;
const AUTO_MONTHLY_THRESHOLD_DAYS = 31;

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

const FRENCH_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function parseAmount(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMad(value: number): string {
  return `${value.toFixed(2)} MAD`;
}

function formatMonthLabel(monthKey: string): string {
  const [year, monthStr] = monthKey.split('-');
  const monthIndex = Number.parseInt(monthStr ?? '', 10) - 1;
  if (monthIndex >= 0 && monthIndex < 12 && year) {
    return `${FRENCH_MONTHS[monthIndex]} ${year}`;
  }
  return monthKey;
}

function recommendationForOccupation(occ: number): RecommandationTarifaire {
  if (occ >= 80) return 'HAUSSE';
  if (occ < 40) return 'BAISSE';
  return 'MAINTIEN';
}

type YieldViewMode = 'monthly' | 'daily';

interface DailyYieldRow {
  key: string;
  date: string;
  monthKey: string;
  roomTypeName: string;
  chambresOccupees: number;
  totalChambres: number;
  tauxOccupation: number;
  prixActuel: string;
  adr: number;
  revpar: number;
  caPrevisionnel: number;
  recommandation: RecommandationTarifaire;
  ajustementSuggerePct: number;
  prixSuggere: string;
}

interface MonthlyYieldRow {
  key: string;
  monthKey: string;
  monthLabel: string;
  roomTypeName: string;
  daysCount: number;
  chambresOccupees: number;
  totalChambres: number;
  tauxOccupation: number;
  adr: number;
  revpar: number;
  caPrevisionnel: number;
  recommandation: RecommandationTarifaire;
  prixSuggereMoy: number;
}

interface YieldForecastTableProps {
  typesChambre: YieldForecastTypeChambre[];
  roomTypeOptions: string[];
  roomTypeFilter: string;
  onRoomTypeFilterChange: (value: string) => void;
}

export function YieldForecastTable({
  typesChambre,
  roomTypeOptions,
  roomTypeFilter,
  onRoomTypeFilterChange,
}: YieldForecastTableProps) {
  const rows = useMemo<DailyYieldRow[]>(() => {
    return typesChambre.flatMap((tc) =>
      tc.previsions.map((p) => {
        const adr = parseAmount(p.prixActuel);
        const revpar = (adr * p.tauxOccupation) / 100;
        const caPrevisionnel = p.chambresOccupees * adr;
        return {
          key: `${tc.roomTypeId}-${p.date}`,
          date: p.date,
          monthKey: p.date.slice(0, 7),
          roomTypeName: tc.nom,
          chambresOccupees: p.chambresOccupees,
          totalChambres: p.totalChambres,
          tauxOccupation: p.tauxOccupation,
          prixActuel: p.prixActuel,
          adr,
          revpar,
          caPrevisionnel,
          recommandation: p.recommandation,
          ajustementSuggerePct: p.ajustementSuggerePct,
          prixSuggere: p.prixSuggere,
        };
      }),
    );
  }, [typesChambre]);

  const uniqueDatesCount = useMemo(() => {
    const dates = new Set(rows.map((r) => r.date));
    return dates.size;
  }, [rows]);

  const datasetKey = useMemo(() => {
    if (rows.length === 0) return 'empty';
    return `${uniqueDatesCount}:${rows[0]?.date ?? ''}:${rows[rows.length - 1]?.date ?? ''}`;
  }, [rows, uniqueDatesCount]);

  const autoMode: YieldViewMode =
    uniqueDatesCount > AUTO_MONTHLY_THRESHOLD_DAYS ? 'monthly' : 'daily';

  const [manualOverride, setManualOverride] = useState<{
    datasetKey: string;
    mode: YieldViewMode;
  } | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [pageState, setPageState] = useState<{
    scopeKey: string;
    page: number;
  }>({ scopeKey: '', page: 1 });

  const viewMode: YieldViewMode =
    manualOverride && manualOverride.datasetKey === datasetKey
      ? manualOverride.mode
      : autoMode;

  const activeSelectedMonth = useMemo(() => {
    if (!selectedMonth) return null;
    return rows.some((r) => r.monthKey === selectedMonth)
      ? selectedMonth
      : null;
  }, [rows, selectedMonth]);

  const monthlyRows = useMemo<MonthlyYieldRow[]>(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        roomTypeName: string;
        daysCount: number;
        chambresOccupees: number;
        totalChambres: number;
        sumAdr: number;
        sumRevpar: number;
        sumCa: number;
        sumPrixSuggere: number;
      }
    >();

    for (const r of rows) {
      const k = `${r.monthKey}::${r.roomTypeName}`;
      const existing = map.get(k);
      const prixSuggereNum = parseAmount(r.prixSuggere);
      if (existing) {
        existing.daysCount += 1;
        existing.chambresOccupees += r.chambresOccupees;
        existing.totalChambres += r.totalChambres;
        existing.sumAdr += r.adr;
        existing.sumRevpar += r.revpar;
        existing.sumCa += r.caPrevisionnel;
        existing.sumPrixSuggere += prixSuggereNum;
      } else {
        map.set(k, {
          monthKey: r.monthKey,
          roomTypeName: r.roomTypeName,
          daysCount: 1,
          chambresOccupees: r.chambresOccupees,
          totalChambres: r.totalChambres,
          sumAdr: r.adr,
          sumRevpar: r.revpar,
          sumCa: r.caPrevisionnel,
          sumPrixSuggere: prixSuggereNum,
        });
      }
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, g]) => {
        const tauxOccupation =
          g.totalChambres > 0
            ? Math.round((g.chambresOccupees / g.totalChambres) * 1000) / 10
            : 0;
        return {
          key,
          monthKey: g.monthKey,
          monthLabel: formatMonthLabel(g.monthKey),
          roomTypeName: g.roomTypeName,
          daysCount: g.daysCount,
          chambresOccupees: g.chambresOccupees,
          totalChambres: g.totalChambres,
          tauxOccupation,
          adr: g.sumAdr / g.daysCount,
          revpar: g.sumRevpar / g.daysCount,
          caPrevisionnel: g.sumCa,
          recommandation: recommendationForOccupation(tauxOccupation),
          prixSuggereMoy: g.sumPrixSuggere / g.daysCount,
        };
      });
  }, [rows]);

  const filteredDailyRows = useMemo(() => {
    if (!activeSelectedMonth) return rows;
    return rows.filter((r) => r.monthKey === activeSelectedMonth);
  }, [rows, activeSelectedMonth]);

  const dailyScopeKey = `${datasetKey}:${roomTypeFilter}:${activeSelectedMonth ?? 'ALL'}`;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredDailyRows.length / PAGE_SIZE),
  );
  const currentPage =
    pageState.scopeKey === dailyScopeKey
      ? Math.min(pageState.page, totalPages)
      : 1;

  const paginatedDailyRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredDailyRows.slice(start, start + PAGE_SIZE);
  }, [filteredDailyRows, currentPage]);

  const totals = useMemo(() => {
    const base = viewMode === 'daily' ? filteredDailyRows : rows;
    if (base.length === 0) {
      return {
        avgOccupation: 0,
        totalOccupied: 0,
        totalRooms: 0,
        avgAdr: 0,
        avgRevpar: 0,
        totalCaPrevisionnel: 0,
        count: 0,
      };
    }
    const totalOccupied = base.reduce((s, r) => s + r.chambresOccupees, 0);
    const totalRooms = base.reduce((s, r) => s + r.totalChambres, 0);
    const avgOccupation =
      totalRooms > 0
        ? Math.round((totalOccupied / totalRooms) * 1000) / 10
        : Math.round(
            (base.reduce((s, r) => s + r.tauxOccupation, 0) / base.length) * 10,
          ) / 10;
    const avgAdr = base.reduce((s, r) => s + r.adr, 0) / base.length;
    const avgRevpar = base.reduce((s, r) => s + r.revpar, 0) / base.length;
    const totalCaPrevisionnel = base.reduce((s, r) => s + r.caPrevisionnel, 0);
    return {
      avgOccupation,
      totalOccupied,
      totalRooms,
      avgAdr,
      avgRevpar,
      totalCaPrevisionnel,
      count: base.length,
    };
  }, [viewMode, filteredDailyRows, rows]);

  function handleSelectViewMode(mode: YieldViewMode) {
    setManualOverride({ datasetKey, mode });
    if (mode === 'monthly') {
      setSelectedMonth(null);
    }
    setPageState({ scopeKey: dailyScopeKey, page: 1 });
  }

  function handleDrillDownMonth(monthKey: string) {
    setSelectedMonth(monthKey);
    setManualOverride({ datasetKey, mode: 'daily' });
    setPageState({
      scopeKey: `${datasetKey}:${roomTypeFilter}:${monthKey}`,
      page: 1,
    });
  }

  function handlePageChange(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPageState({ scopeKey: dailyScopeKey, page: clamped });
  }

  return (
    <section
      className="flex flex-col gap-3"
      data-testid="yield-forecast-table-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="h-4 w-1 rounded-full bg-[#C29B59]"
            aria-hidden="true"
          />
          <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
            Prévision d&apos;occupation &amp; recommandation tarifaire (Yield)
          </h2>
          {uniqueDatesCount > AUTO_MONTHLY_THRESHOLD_DAYS && (
            <Badge
              variant="outline"
              className="border-[#C29B59]/40 bg-[#FAF8F4] text-[10px] font-medium text-[#1E2D6B]"
            >
              Période étendue ({uniqueDatesCount} j)
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-[#E6E0D4] bg-white p-0.5"
            role="group"
            aria-label="Granularité de la prévision Yield"
          >
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'monthly' ? 'default' : 'ghost'}
              className={
                viewMode === 'monthly'
                  ? 'h-7 bg-[#1E2D6B] px-2.5 text-xs text-white hover:bg-[#1E2D6B]/90'
                  : 'h-7 px-2.5 text-xs text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
              }
              aria-pressed={viewMode === 'monthly'}
              onClick={() => handleSelectViewMode('monthly')}
            >
              <CalendarRange className="mr-1.5 h-3.5 w-3.5" />
              Par mois
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'daily' ? 'default' : 'ghost'}
              className={
                viewMode === 'daily'
                  ? 'h-7 bg-[#1E2D6B] px-2.5 text-xs text-white hover:bg-[#1E2D6B]/90'
                  : 'h-7 px-2.5 text-xs text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
              }
              aria-pressed={viewMode === 'daily'}
              onClick={() => handleSelectViewMode('daily')}
            >
              <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
              Par jour
            </Button>
          </div>

          {roomTypeOptions.length > 0 && (
            <Select
              value={roomTypeFilter}
              onValueChange={(v) => v && onRoomTypeFilterChange(v)}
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
      </div>

      {viewMode === 'daily' && activeSelectedMonth && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C29B59]/40 bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#141C2F]">
          <span>
            Détail journalier filtré sur{' '}
            <strong className="font-semibold text-[#1E2D6B]">
              {formatMonthLabel(activeSelectedMonth)}
            </strong>{' '}
            ({filteredDailyRows.length} ligne
            {filteredDailyRows.length > 1 ? 's' : ''})
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-[#E6E0D4] bg-white px-2.5 text-xs"
              onClick={() => setSelectedMonth(null)}
            >
              <X className="mr-1 h-3 w-3" />
              Tous les mois
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-[#E6E0D4] bg-white px-2.5 text-xs"
              onClick={() => handleSelectViewMode('monthly')}
            >
              Retour vue mensuelle
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="max-h-[540px] overflow-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
              <tr>
                <th className="px-4 py-3">
                  {viewMode === 'monthly' ? 'Mois' : 'Date'}
                </th>
                <th className="px-3 py-3">Type</th>
                <th className="w-44 px-3 py-3">Occupation</th>
                <th className="px-3 py-3 text-right">
                  {viewMode === 'monthly' ? 'Nuitées' : 'Chambres'}
                </th>
                <th className="px-3 py-3 text-right">
                  {viewMode === 'monthly' ? 'ADR moy.' : 'ADR'}
                </th>
                <th className="px-3 py-3 text-right">
                  {viewMode === 'monthly' ? 'RevPAR moy.' : 'RevPAR'}
                </th>
                <th className="px-3 py-3 text-right">CA prévisionnel</th>
                <th className="px-4 py-3 text-right">Recommandation Yield</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-sm text-[#535C6E]"
                  >
                    Aucune prévision disponible.
                  </td>
                </tr>
              ) : viewMode === 'monthly' ? (
                monthlyRows.map((m) => {
                  const occClamped = Math.min(
                    100,
                    Math.max(0, m.tauxOccupation),
                  );
                  const barColor =
                    occClamped >= 80
                      ? 'bg-[#C29B59]'
                      : occClamped >= 40
                        ? 'bg-[#1E2D6B]'
                        : 'bg-[#1E2D6B]/45';
                  return (
                    <tr
                      key={m.key}
                      onClick={() => handleDrillDownMonth(m.monthKey)}
                      className="cursor-pointer transition-colors hover:bg-[#FAF8F4]"
                      title={`Cliquer pour consulter le détail journalier de ${m.monthLabel}`}
                    >
                      <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-[#1E2D6B]">
                        <button
                          type="button"
                          className="text-left hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDrillDownMonth(m.monthKey);
                          }}
                        >
                          {m.monthLabel}
                        </button>
                        <span className="ml-1.5 text-[10px] font-normal text-[#535C6E]">
                          ({m.daysCount} j)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#141C2F]">
                        {m.roomTypeName}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6E0D4]/70"
                            aria-hidden="true"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${occClamped}%` }}
                            />
                          </div>
                          <span className="w-11 text-right font-semibold text-[#1E2D6B] tabular-nums">
                            {m.tauxOccupation}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#535C6E] tabular-nums">
                        <span className="font-semibold text-[#141C2F]">
                          {m.chambresOccupees}
                        </span>
                        /{m.totalChambres}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatMad(m.adr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-[#166E4D] tabular-nums">
                        {formatMad(m.revpar)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#141C2F] tabular-nums">
                        {formatMad(m.caPrevisionnel)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Badge
                            variant={RECOMMANDATION_VARIANT[m.recommandation]}
                            className="w-fit text-[10px]"
                          >
                            {RECOMMANDATION_LABEL[m.recommandation]}
                          </Badge>
                          <span className="font-semibold text-[#141C2F] tabular-nums">
                            {formatMad(m.prixSuggereMoy)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                paginatedDailyRows.map((r) => {
                  const occClamped = Math.min(
                    100,
                    Math.max(0, r.tauxOccupation),
                  );
                  const barColor =
                    occClamped >= 80
                      ? 'bg-[#C29B59]'
                      : occClamped >= 40
                        ? 'bg-[#1E2D6B]'
                        : 'bg-[#1E2D6B]/45';
                  return (
                    <tr
                      key={r.key}
                      className="transition-colors hover:bg-[#FAF8F4]/70"
                    >
                      <td className="px-4 py-2.5 font-medium whitespace-nowrap tabular-nums">
                        {r.date}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#141C2F]">
                        {r.roomTypeName}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6E0D4]/70"
                            aria-hidden="true"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${occClamped}%` }}
                            />
                          </div>
                          <span className="w-11 text-right font-semibold text-[#1E2D6B] tabular-nums">
                            {r.tauxOccupation}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#535C6E] tabular-nums">
                        <span className="font-semibold text-[#141C2F]">
                          {r.chambresOccupees}
                        </span>
                        /{r.totalChambres}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {r.prixActuel} MAD
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-[#166E4D] tabular-nums">
                        {formatMad(r.revpar)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#141C2F] tabular-nums">
                        {formatMad(r.caPrevisionnel)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Badge
                            variant={RECOMMANDATION_VARIANT[r.recommandation]}
                            className="w-fit text-[10px]"
                          >
                            {RECOMMANDATION_LABEL[r.recommandation]}
                          </Badge>
                          <span className="font-semibold text-[#141C2F] tabular-nums">
                            {r.prixSuggere} MAD
                          </span>
                          {r.recommandation !== 'MAINTIEN' && (
                            <span className="text-[11px] text-[#535C6E] tabular-nums">
                              ({r.ajustementSuggerePct > 0 ? '+' : ''}
                              {r.ajustementSuggerePct}%)
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {totals.count > 0 && (
              <tfoot className="border-t-2 border-[#E6E0D4] bg-[#FAF8F4] font-semibold text-[#141C2F]">
                <tr>
                  <td
                    colSpan={2}
                    className="px-4 py-3 text-[11px] tracking-wide text-[#1E2D6B] uppercase"
                  >
                    Synthèse période (
                    {viewMode === 'monthly'
                      ? `${monthlyRows.length} mois · ${totals.count} j`
                      : `${totals.count} ligne${totals.count > 1 ? 's' : ''}`}
                    )
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6E0D4]"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-[#1E2D6B]"
                          style={{
                            width: `${Math.min(100, Math.max(0, totals.avgOccupation))}%`,
                          }}
                        />
                      </div>
                      <span className="w-11 text-right text-[#1E2D6B] tabular-nums">
                        {totals.avgOccupation}%
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {totals.totalOccupied}/{totals.totalRooms}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatMad(totals.avgAdr)}
                  </td>
                  <td className="px-3 py-3 text-right text-[#166E4D] tabular-nums">
                    {formatMad(totals.avgRevpar)}
                  </td>
                  <td className="px-3 py-3 text-right text-[#1E2D6B] tabular-nums">
                    {formatMad(totals.totalCaPrevisionnel)}
                  </td>
                  <td className="px-4 py-3 text-right text-[11px] font-normal text-[#535C6E]">
                    Moy. ADR / RevPAR · Total CA
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {viewMode === 'daily' && filteredDailyRows.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-2.5 text-xs text-[#535C6E]">
            <span className="tabular-nums">
              Affichage {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredDailyRows.length)} sur{' '}
              {filteredDailyRows.length} lignes
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 border-[#E6E0D4] bg-white px-2.5 text-xs"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                Précédent
              </Button>
              <span className="font-medium text-[#141C2F] tabular-nums">
                Page {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 border-[#E6E0D4] bg-white px-2.5 text-xs"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
              >
                Suivant
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-[#535C6E]">
        {viewMode === 'monthly'
          ? 'Vue agrégée par mois (cliquez sur un mois pour afficher son détail journalier). '
          : ''}
        Recommandation purement indicative (seuils fixes : ≥80% hausse, &lt;40%
        baisse) — aucune écriture automatique sur la grille tarifaire ; toute
        application reste un acte humain dans Paramètres.
      </p>
    </section>
  );
}
