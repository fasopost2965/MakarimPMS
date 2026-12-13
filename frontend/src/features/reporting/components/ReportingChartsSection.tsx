import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from 'lucide-react';
import type {
  FinancialSummary,
  TaxesReport,
  YieldForecastTypeChambre,
} from '../types';

const PALACE_COLORS = {
  blue: '#1E2D6B',
  gold: '#C29B59',
  emerald: '#166E4D',
  azure: '#1C6EA4',
  ink: '#141C2F',
  muted: '#535C6E',
  border: '#E6E0D4',
  ivory: '#FAF8F4',
} as const;

const PIE_PALETTE = [
  PALACE_COLORS.blue,
  PALACE_COLORS.gold,
  PALACE_COLORS.emerald,
  PALACE_COLORS.azure,
  PALACE_COLORS.muted,
];

const TAX_FRIENDLY_LABEL: Record<string, string> = {
  TAXE_SEJOUR: 'Taxe de séjour',
  TVA_HEBERGEMENT: 'TVA hébergement',
  TVA_EXTRAS: 'TVA extras',
  TVA_RESTAURATION: 'TVA restauration',
  TAXE_PROMOTION_TOURISTIQUE: 'Taxe promotion touristique',
};

function parseAmount(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMadCompact(value: number): string {
  return `${Math.round(value).toLocaleString('fr-FR')} MAD`;
}

function formatShortDate(isoDate: string): string {
  if (isoDate.length >= 10) {
    return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
  }
  return isoDate;
}

interface ReportingChartsSectionProps {
  summary: FinancialSummary | null;
  taxes: TaxesReport | null;
  typesChambre: YieldForecastTypeChambre[];
}

export function ReportingChartsSection({
  summary,
  taxes,
  typesChambre,
}: ReportingChartsSectionProps) {
  const revenueData = useMemo(() => {
    if (!summary) return [];
    const tvaTotale =
      parseAmount(summary.tvaHebergementCollectee) +
      parseAmount(summary.tvaExtrasCollectee);
    return [
      {
        label: 'Hébergement HT',
        montant: parseAmount(summary.caNetHtHebergement),
        color: PALACE_COLORS.blue,
      },
      {
        label: 'Extras HT',
        montant: parseAmount(summary.caNetHtExtras),
        color: PALACE_COLORS.gold,
      },
      {
        label: 'TVA collectée',
        montant: tvaTotale,
        color: PALACE_COLORS.azure,
      },
      {
        label: 'Taxe séjour',
        montant: parseAmount(summary.taxeSejourCollectee),
        color: PALACE_COLORS.emerald,
      },
      {
        label: 'Encaissé brut',
        montant: parseAmount(summary.soldeBrutEncaisse),
        color: PALACE_COLORS.ink,
      },
    ];
  }, [summary]);

  const taxPieData = useMemo(() => {
    if (!taxes || taxes.detail.length === 0) return [];
    return taxes.detail
      .map((t, index) => ({
        name:
          TAX_FRIENDLY_LABEL[t.type] ??
          t.type
            .toLowerCase()
            .replace(/_/g, ' ')
            .replace(/^\w/, (c) => c.toUpperCase()),
        value: parseAmount(t.montantCollecte),
        tresor: t.collectePourTresor,
        color: PIE_PALETTE[index % PIE_PALETTE.length],
      }))
      .filter((item) => item.value > 0);
  }, [taxes]);

  const totalTaxesCollected = useMemo(
    () => taxPieData.reduce((acc, item) => acc + item.value, 0),
    [taxPieData],
  );

  const yieldSeries = useMemo(() => {
    const byDate = new Map<
      string,
      {
        occupied: number;
        totalRooms: number;
        occSum: number;
        adrSum: number;
        count: number;
      }
    >();

    for (const tc of typesChambre) {
      for (const p of tc.previsions) {
        const entry = byDate.get(p.date) ?? {
          occupied: 0,
          totalRooms: 0,
          occSum: 0,
          adrSum: 0,
          count: 0,
        };
        entry.occupied += p.chambresOccupees;
        entry.totalRooms += p.totalChambres;
        entry.occSum += p.tauxOccupation;
        entry.adrSum += parseAmount(p.prixActuel);
        entry.count += 1;
        byDate.set(p.date, entry);
      }
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, agg]) => {
        const occupation =
          agg.totalRooms > 0
            ? Math.round((agg.occupied / agg.totalRooms) * 1000) / 10
            : agg.count > 0
              ? Math.round((agg.occSum / agg.count) * 10) / 10
              : 0;
        const adr = agg.count > 0 ? Math.round(agg.adrSum / agg.count) : 0;
        const revpar = Math.round((adr * occupation) / 100);
        return {
          date,
          label: formatShortDate(date),
          occupation,
          adr,
          revpar,
        };
      });
  }, [typesChambre]);

  const yieldSummary = useMemo(() => {
    if (yieldSeries.length === 0) {
      return { avgOcc: 0, avgAdr: 0, avgRevpar: 0 };
    }
    const len = yieldSeries.length;
    const avgOcc =
      Math.round(
        (yieldSeries.reduce((sum, d) => sum + d.occupation, 0) / len) * 10,
      ) / 10;
    const avgAdr = Math.round(
      yieldSeries.reduce((sum, d) => sum + d.adr, 0) / len,
    );
    const avgRevpar = Math.round(
      yieldSeries.reduce((sum, d) => sum + d.revpar, 0) / len,
    );
    return { avgOcc, avgAdr, avgRevpar };
  }, [yieldSeries]);

  return (
    <section
      aria-label="Analyses graphiques"
      className="flex flex-col gap-4"
      data-testid="reporting-charts-section"
    >
      <div className="flex items-center gap-2">
        <span
          className="h-4 w-1 rounded-full bg-[#C29B59]"
          aria-hidden="true"
        />
        <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
          Pilotage analytique &amp; graphiques
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Ventilation du Chiffre d'Affaires & Encaissements */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Ventilation financière (MAD)
              </h3>
              <p className="text-xs text-[#535C6E]">
                Comparatif CA HT hébergement, extras, fiscalité et encaissement
                brut
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#1E2D6B] ring-1 ring-[#E6E0D4]"
            >
              <BarChart3 className="size-4" />
            </span>
          </div>

          {revenueData.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 text-xs text-[#535C6E]">
              Aucune donnée financière disponible sur cette période.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer
                width="100%"
                height={240}
                minWidth={200}
                minHeight={200}
                initialDimension={{ width: 480, height: 240 }}
              >
                <BarChart
                  data={revenueData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={PALACE_COLORS.border}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: PALACE_COLORS.muted, fontSize: 11 }}
                    axisLine={{ stroke: PALACE_COLORS.border }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: PALACE_COLORS.muted, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    formatter={(val) => [
                      formatMadCompact(Number(val ?? 0)),
                      'Montant',
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: PALACE_COLORS.border,
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: PALACE_COLORS.ink,
                    }}
                  />
                  <Bar dataKey="montant" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {revenueData.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* 2. Répartition des taxes collectées */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Répartition fiscale &amp; Trésor
              </h3>
              <p className="text-xs text-[#535C6E]">
                Ventilation des taxes collectées sur la période sélectionnée
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#C29B59] ring-1 ring-[#E6E0D4]"
            >
              <PieChartIcon className="size-4" />
            </span>
          </div>

          {taxPieData.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 text-xs text-[#535C6E]">
              Aucune taxe collectée à visualiser sur cette période.
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_180px]">
              <div className="h-[220px] w-full">
                <ResponsiveContainer
                  width="100%"
                  height={220}
                  minWidth={180}
                  minHeight={180}
                  initialDimension={{ width: 260, height: 220 }}
                >
                  <PieChart>
                    <Pie
                      data={taxPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {taxPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [
                        formatMadCompact(Number(val ?? 0)),
                        'Collecté',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: PALACE_COLORS.border,
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: PALACE_COLORS.ink,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col gap-2">
                <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-2">
                  <span className="text-[11px] font-medium text-[#535C6E]">
                    Total taxes
                  </span>
                  <p className="text-base font-semibold text-[#141C2F] tabular-nums">
                    {formatMadCompact(totalTaxesCollected)}
                  </p>
                </div>
                <ul className="flex flex-col gap-1.5 text-xs">
                  {taxPieData.map((item) => {
                    const share =
                      totalTaxesCollected > 0
                        ? Math.round((item.value / totalTaxesCollected) * 100)
                        : 0;
                    return (
                      <li
                        key={item.name}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-1.5 truncate text-[#141C2F]">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="shrink-0 font-medium text-[#535C6E] tabular-nums">
                          {share}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Courbe Occupation, ADR & RevPAR prévisionnels */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-serif text-base font-semibold text-[#141C2F]">
              Courbe d&apos;occupation, ADR &amp; RevPAR prévisionnels
            </h3>
            <p className="text-xs text-[#535C6E]">
              Évolution quotidienne consolidée à partir des prévisions Yield
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-1.5">
              <span className="block text-[10px] font-semibold tracking-wide text-[#535C6E] uppercase">
                Occ. moy.
              </span>
              <span className="text-sm font-semibold text-[#1E2D6B] tabular-nums">
                {yieldSummary.avgOcc}%
              </span>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-1.5">
              <span className="block text-[10px] font-semibold tracking-wide text-[#535C6E] uppercase">
                ADR moy.
              </span>
              <span className="text-sm font-semibold text-[#7B5E2A] tabular-nums">
                {formatMadCompact(yieldSummary.avgAdr)}
              </span>
            </div>
            <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-1.5">
              <span className="block text-[10px] font-semibold tracking-wide text-[#535C6E] uppercase">
                RevPAR est.
              </span>
              <span className="text-sm font-semibold text-[#166E4D] tabular-nums">
                {formatMadCompact(yieldSummary.avgRevpar)}
              </span>
            </div>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#166E4D] ring-1 ring-[#E6E0D4]"
            >
              <TrendingUp className="size-4" />
            </span>
          </div>
        </div>

        {yieldSeries.length === 0 ? (
          <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 text-xs text-[#535C6E]">
            Aucune courbe de prévision disponible sur cette période.
          </div>
        ) : (
          <div className="h-[230px] w-full">
            <ResponsiveContainer
              width="100%"
              height={230}
              minWidth={240}
              minHeight={200}
              initialDimension={{ width: 640, height: 230 }}
            >
              <AreaChart
                data={yieldSeries}
                margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient
                    id="palaceOccGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={PALACE_COLORS.blue}
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor={PALACE_COLORS.blue}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={PALACE_COLORS.border}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: PALACE_COLORS.muted, fontSize: 11 }}
                  axisLine={{ stroke: PALACE_COLORS.border }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="occ"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: PALACE_COLORS.muted, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <YAxis
                  yAxisId="mad"
                  orientation="right"
                  tick={{ fill: PALACE_COLORS.muted, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(val, name) => {
                    const num = Number(val ?? 0);
                    if (name === 'occupation') return [`${num}%`, 'Occupation'];
                    if (name === 'revpar')
                      return [formatMadCompact(num), 'RevPAR'];
                    return [formatMadCompact(num), 'ADR'];
                  }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: PALACE_COLORS.border,
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: PALACE_COLORS.ink,
                  }}
                />
                <Area
                  yAxisId="occ"
                  type="monotone"
                  dataKey="occupation"
                  stroke={PALACE_COLORS.blue}
                  strokeWidth={2}
                  fill="url(#palaceOccGradient)"
                />
                <Area
                  yAxisId="mad"
                  type="monotone"
                  dataKey="revpar"
                  stroke={PALACE_COLORS.emerald}
                  strokeWidth={2}
                  fillOpacity={0}
                />
                <Area
                  yAxisId="mad"
                  type="monotone"
                  dataKey="adr"
                  stroke={PALACE_COLORS.gold}
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  fillOpacity={0}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
