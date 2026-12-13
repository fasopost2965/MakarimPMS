import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { createCompany, getReceivables } from '../api';
import type {
  CreateCompanyInput,
  ReceivablesResponse,
  ReceivablesRow,
} from '../types';
import { CompanyFormDialog } from '../components/CompanyFormDialog';
import { CompanyLedgerView } from '../components/CompanyLedgerView';

type FilterCard = 'ALL' | 'OVERDUE' | 'OVER_LIMIT' | 'UNBILLED';

const PAGE_SIZE = 25;

export interface CompaniesNavigationIntent {
  entityType?: string;
  entityId?: number;
  nonce?: number;
}

interface CompaniesPageProps {
  navigationIntent?: CompaniesNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}

function formatMoney(v: string | number) {
  const n = Number(v);
  if (Math.abs(n) < 0.005) return '—';
  return `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;
}

function formatMoneyAlways(v: string | number) {
  const n = Number(v);
  return `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;
}

function exportAgingCsv(rows: ReceivablesRow[]) {
  const header = [
    'Entreprise',
    'ICE',
    'Délai (j)',
    'Non échu (MAD)',
    '1-30j (MAD)',
    '31-60j (MAD)',
    '61-90j (MAD)',
    '>90j (MAD)',
    'Solde total (MAD)',
    'Plafond crédit (MAD)',
  ];
  const lines = rows.map((r) =>
    [
      `"${r.company.raisonSociale.replace(/"/g, '""')}"`,
      r.company.ice ?? '',
      r.company.delaiPaiementJours ?? 30,
      r.nonEchu,
      r.retard1a30,
      r.retard31a60,
      r.retard61a90,
      r.retardPlus90,
      r.soldeTotal,
      r.company.plafondCredit ?? '',
    ].join(';'),
  );
  const blob = new Blob(['\uFEFF' + [header.join(';'), ...lines].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `balance-agee-b2b-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// City Ledger / B2B / ICE :
// 5 cartes KPI filtrantes en tête + Balance Âgée (Non échu / 1-30 / 31-60 /
// 61-90 / >90j) + Export CSV + vue Grand Livre / Facturation mensuelle consolidée.
export function CompaniesPage({
  navigationIntent,
  onClearNavigationIntent,
}: CompaniesPageProps = {}) {
  const [query, setQuery] = useState('');
  const [filterCard, setFilterCard] = useState<FilterCard>('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReceivablesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (
      !navigationIntent ||
      navigationIntent.entityType !== 'company' ||
      typeof navigationIntent.entityId !== 'number'
    ) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedCompanyId(navigationIntent.entityId);
    onClearNavigationIntent?.();
  }, [navigationIntent, onClearNavigationIntent]);

  const refetch = useCallback(async (q: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      setData(await getReceivables(q || undefined));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refetch(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, refetch]);

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? [];
    if (filterCard === 'OVERDUE') {
      return rows.filter((r) => Number(r.totalEnRetard) > 0);
    }
    if (filterCard === 'OVER_LIMIT') {
      return rows.filter((r) => r.plafondDepasse);
    }
    if (filterCard === 'UNBILLED') {
      return rows.filter((r) => Number(r.enCoursNonFacture) > 0);
    }
    return rows;
  }, [data, filterCard]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  async function handleCreate(input: CreateCompanyInput) {
    setCreateError(null);
    setCreating(true);
    try {
      await createCompany(input);
      setCreateOpen(false);
      await refetch(query);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setCreating(false);
    }
  }

  if (selectedCompanyId !== null) {
    return (
      <CompanyLedgerView
        companyId={selectedCompanyId}
        onBack={() => setSelectedCompanyId(null)}
        onUpdated={() => void refetch(query)}
      />
    );
  }

  const kpis = data?.kpis;

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-5 overflow-auto p-5 sm:p-7">
      {/* En-tête Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-6 rounded-full bg-[#C29B59]" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#7B5E2A] uppercase">
              City Ledger · Comptes débiteurs B2B
            </span>
          </div>
          <h1 className="font-serif mt-0.5 text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-3xl">
            Entreprises &amp; Balance Âgée
          </h1>
          <p className="text-xs text-[#535C6E] tabular-nums">
            Comptes facturés en crédit ·{' '}
            {formatMoneyAlways(kpis?.encaisseCeMois ?? 0)} encaissés ce mois ·{' '}
            {formatMoneyAlways(kpis?.enCoursNonFacture ?? 0)} en cours non
            facturés
          </p>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          Nouveau compte
        </Button>
      </header>

      {/* 5 cartes KPI filtrantes Palace */}
      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            label={`Tous les comptes · ${kpis?.totalComptes ?? 0}`}
            value={
              <span className="text-xl leading-7 text-[#141C2F]">
                {formatMoneyAlways(kpis?.totalEncours ?? 0)}
              </span>
            }
            icon={Building2}
            tone="primary"
            onClick={() => {
              setFilterCard('ALL');
              setPage(1);
            }}
            className={
              filterCard === 'ALL'
                ? 'border-[#1E2D6B] bg-[#FAF8F4] ring-1 ring-[#1E2D6B]/15'
                : 'border-[#E6E0D4] hover:border-[#C29B59]/70'
            }
          />

          <KpiCard
            label={`En retard · ${kpis?.comptesEnRetard ?? 0}`}
            value={
              <span className="text-destructive text-xl leading-7">
                {formatMoneyAlways(kpis?.totalEnRetard ?? 0)}
              </span>
            }
            icon={AlertTriangle}
            tone="danger"
            onClick={() => {
              setFilterCard('OVERDUE');
              setPage(1);
            }}
            className={
              filterCard === 'OVERDUE'
                ? 'border-destructive bg-destructive/5 ring-destructive/20 ring-1'
                : 'border-[#E6E0D4] hover:border-destructive/50'
            }
          />

          <KpiCard
            label={`Plafond dépassé · ${kpis?.comptesPlafondDepasse ?? 0}`}
            value={
              <span className="text-xl leading-7 text-[#141C2F]">
                {kpis?.comptesPlafondDepasse ?? 0} compte(s)
              </span>
            }
            icon={ShieldAlert}
            tone="warning"
            onClick={() => {
              setFilterCard('OVER_LIMIT');
              setPage(1);
            }}
            className={
              filterCard === 'OVER_LIMIT'
                ? 'border-[#C29B59] bg-[#C29B59]/10 ring-1 ring-[#C29B59]/30'
                : 'border-[#E6E0D4] hover:border-[#C29B59]/70'
            }
          />

          <KpiCard
            label="En cours non facturé"
            value={
              <span className="text-xl leading-7 text-[#1E2D6B]">
                {formatMoneyAlways(kpis?.enCoursNonFacture ?? 0)}
              </span>
            }
            icon={Clock}
            tone="primary"
            onClick={() => {
              setFilterCard('UNBILLED');
              setPage(1);
            }}
            className={
              filterCard === 'UNBILLED'
                ? 'border-[#1E2D6B] bg-[#FAF8F4] ring-1 ring-[#1E2D6B]/15'
                : 'border-[#E6E0D4] hover:border-[#C29B59]/70'
            }
          />

          <KpiCard
            label="Encaissé ce mois"
            value={
              <span className="text-xl leading-7 text-emerald-700">
                {formatMoneyAlways(kpis?.encaisseCeMois ?? 0)}
              </span>
            }
            icon={CheckCircle2}
            tone="success"
            className="border-[#E6E0D4]"
          />
        </div>
      )}

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-[#F6C8C5] bg-[#FDECEB] px-4 py-2.5 text-sm font-medium text-[#8F241D]"
        >
          {loadError}
        </p>
      )}

      {/* Conteneur Balance Âgée */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[#535C6E]" />
            <Input
              aria-label="Rechercher une entreprise"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher entreprise ou ICE…"
              className="border-[#E6E0D4] bg-[#FAF8F4]/50 pl-9 focus-visible:bg-white"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#535C6E] tabular-nums">
              {filteredRows.length} compte(s)
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={filteredRows.length === 0}
              disabledReason="Aucun compte affiché à exporter"
              onClick={() => exportAgingCsv(filteredRows)}
            >
              <Download className="size-3.5" />
              Exporter CSV
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-[#535C6E]">
            Chargement de la Balance Âgée…
          </p>
        ) : filteredRows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#535C6E]">
            Aucun compte entreprise ne correspond au filtre sélectionné.
          </p>
        ) : (
          <>
            <div className="max-h-[540px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#FAF8F4]">
                  <TableRow className="border-[#E6E0D4]">
                    <TableHead>Entreprise</TableHead>
                    <TableHead>Délai</TableHead>
                    <TableHead className="text-right">Non échu</TableHead>
                    <TableHead className="text-right">1 à 30 j</TableHead>
                    <TableHead className="text-right">31 à 60 j</TableHead>
                    <TableHead className="text-right">61 à 90 j</TableHead>
                    <TableHead className="text-right">&gt; 90 j</TableHead>
                    <TableHead className="text-right">Solde dû</TableHead>
                    <TableHead className="text-right">
                      Dernier règlement
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRows.map((row) => (
                    <TableRow
                      key={row.company.id}
                      onClick={() => setSelectedCompanyId(row.company.id)}
                      className="cursor-pointer border-[#E6E0D4] hover:bg-[#FAF8F4]/70"
                    >
                      <TableCell>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#141C2F]">
                              {row.company.raisonSociale}
                            </span>
                            {row.plafondDepasse && (
                              <Badge
                                variant="destructive"
                                className="text-[10px]"
                              >
                                Plafond
                              </Badge>
                            )}
                            {row.nbFoliosNonFactures > 0 && (
                              <Badge variant="warning" className="text-[10px]">
                                {row.nbFoliosNonFactures} à facturer
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-[#535C6E] tabular-nums">
                            {row.company.ice
                              ? `ICE ${row.company.ice}`
                              : 'ICE non renseigné'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[#535C6E] tabular-nums">
                        {row.company.delaiPaiementJours ?? 30} j
                      </TableCell>
                      <TableCell className="text-right text-xs text-[#141C2F] tabular-nums">
                        {formatMoney(row.nonEchu)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs tabular-nums ${
                          Number(row.retard1a30) > 0
                            ? 'text-destructive font-medium'
                            : 'text-[#535C6E]'
                        }`}
                      >
                        {formatMoney(row.retard1a30)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs tabular-nums ${
                          Number(row.retard31a60) > 0
                            ? 'text-destructive font-medium'
                            : 'text-[#535C6E]'
                        }`}
                      >
                        {formatMoney(row.retard31a60)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs tabular-nums ${
                          Number(row.retard61a90) > 0
                            ? 'text-destructive font-semibold'
                            : 'text-[#535C6E]'
                        }`}
                      >
                        {formatMoney(row.retard61a90)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-xs tabular-nums ${
                          Number(row.retardPlus90) > 0
                            ? 'text-destructive font-bold'
                            : 'text-[#535C6E]'
                        }`}
                      >
                        {formatMoney(row.retardPlus90)}
                      </TableCell>
                      <TableCell className="text-right font-bold text-[#141C2F] tabular-nums">
                        {formatMoneyAlways(row.soldeTotal)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {row.dernierPaiement ? (
                          <div className="flex flex-col items-end">
                            <span className="font-medium text-[#141C2F] tabular-nums">
                              {formatMoneyAlways(row.dernierPaiement.montant)}
                            </span>
                            <span className="text-[11px] text-[#535C6E] tabular-nums">
                              {new Date(
                                row.dernierPaiement.date,
                              ).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#535C6E]">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#E6E0D4] pt-3 text-xs text-[#535C6E]">
                <span className="tabular-nums">
                  Page {currentPage} / {totalPages} · {filteredRows.length}{' '}
                  compte(s)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                    Précédent
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Suivant
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <CompanyFormDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onConfirm={handleCreate}
        submitting={creating}
        error={createError}
      />
    </div>
  );
}
