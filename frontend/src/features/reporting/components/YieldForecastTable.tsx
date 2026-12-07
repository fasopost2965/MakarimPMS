import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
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

function parseAmount(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMad(value: number): string {
  return `${value.toFixed(2)} MAD`;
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
  const rows = useMemo(() => {
    return typesChambre.flatMap((tc) =>
      tc.previsions.map((p) => {
        const adr = parseAmount(p.prixActuel);
        const revpar = (adr * p.tauxOccupation) / 100;
        const caPrevisionnel = p.chambresOccupees * adr;
        return {
          key: `${tc.roomTypeId}-${p.date}`,
          date: p.date,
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

  const totals = useMemo(() => {
    if (rows.length === 0) {
      return {
        avgOccupation: 0,
        totalOccupied: 0,
        totalRooms: 0,
        avgAdr: 0,
        avgRevpar: 0,
        totalCaPrevisionnel: 0,
      };
    }
    const totalOccupied = rows.reduce((s, r) => s + r.chambresOccupees, 0);
    const totalRooms = rows.reduce((s, r) => s + r.totalChambres, 0);
    const avgOccupation =
      totalRooms > 0
        ? Math.round((totalOccupied / totalRooms) * 1000) / 10
        : Math.round(
            (rows.reduce((s, r) => s + r.tauxOccupation, 0) / rows.length) * 10,
          ) / 10;
    const avgAdr = rows.reduce((s, r) => s + r.adr, 0) / rows.length;
    const avgRevpar = rows.reduce((s, r) => s + r.revpar, 0) / rows.length;
    const totalCaPrevisionnel = rows.reduce((s, r) => s + r.caPrevisionnel, 0);
    return {
      avgOccupation,
      totalOccupied,
      totalRooms,
      avgAdr,
      avgRevpar,
      totalCaPrevisionnel,
    };
  }, [rows]);

  return (
    <section
      className="flex flex-col gap-3"
      data-testid="yield-forecast-table-section"
    >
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

      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold text-[#535C6E] uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-3 py-3">Type</th>
                <th className="w-44 px-3 py-3">Occupation</th>
                <th className="px-3 py-3 text-right">Chambres</th>
                <th className="px-3 py-3 text-right">ADR</th>
                <th className="px-3 py-3 text-right">RevPAR</th>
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
              ) : (
                rows.map((r) => {
                  const occClamped = Math.min(100, Math.max(0, r.tauxOccupation));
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
            {rows.length > 0 && (
              <tfoot className="border-t-2 border-[#E6E0D4] bg-[#FAF8F4] font-semibold text-[#141C2F]">
                <tr>
                  <td
                    colSpan={2}
                    className="px-4 py-3 text-[11px] tracking-wide text-[#1E2D6B] uppercase"
                  >
                    Synthèse période ({rows.length} ligne
                    {rows.length > 1 ? 's' : ''})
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
      </div>

      <p className="text-[11px] text-[#535C6E]">
        Recommandation purement indicative (seuils fixes : ≥80% hausse, &lt;40%
        baisse) — aucune écriture automatique sur la grille tarifaire ; toute
        application reste un acte humain dans Paramètres.
      </p>
    </section>
  );
}
