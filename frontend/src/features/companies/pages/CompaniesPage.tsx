import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

// Lot B2 (B2B / ICE / City Ledger) — refonte inspirée de Kamra Receivables :
// 5 cartes KPI filtrantes en tête + Balance Âgée (Non échu / 1-30 / 31-60 /
// 61-90 / >90j) + Export CSV + vue Grand Livre / Facturation mensuelle consolidée.
export function CompaniesPage() {
  const [query, setQuery] = useState('');
  const [filterCard, setFilterCard] = useState<FilterCard>('ALL');
  const [data, setData] = useState<ReceivablesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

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
    <div className="flex h-full flex-col gap-5 overflow-auto p-6">
      {/* En-tête façon Kamra Receivables */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            City Ledger · Comptes débiteurs B2B
          </span>
          <h1 className="text-xl font-bold tracking-tight">
            Entreprises &amp; Balance Âgée
          </h1>
          <p className="text-muted-foreground text-xs tabular-nums">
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
      </div>

      {/* 5 cartes KPI filtrantes (Kamra Receivables pattern) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setFilterCard('ALL')}
          className={`bg-card flex flex-col gap-1 rounded-xl p-3.5 text-left transition-[box-shadow,background-color,transform] duration-150 ease-out active:scale-[0.98] ${
            filterCard === 'ALL'
              ? 'bg-primary/5 ring-primary shadow-[var(--shadow-border-hover)] ring-1.5'
              : 'shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]'
          }`}
        >
          <span className="text-muted-foreground text-xs font-medium">
            Tous les comptes · {kpis?.totalComptes ?? 0}
          </span>
          <span className="font-mono text-lg font-bold tabular-nums">
            {formatMoneyAlways(kpis?.totalEncours ?? 0)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFilterCard('OVERDUE')}
          className={`bg-card flex flex-col gap-1 rounded-xl p-3.5 text-left transition-[box-shadow,background-color,transform] duration-150 ease-out active:scale-[0.98] ${
            filterCard === 'OVERDUE'
              ? 'bg-destructive/5 ring-destructive shadow-[var(--shadow-border-hover)] ring-1.5'
              : 'shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]'
          }`}
        >
          <span className="text-destructive text-xs font-medium">
            En retard · {kpis?.comptesEnRetard ?? 0}
          </span>
          <span className="text-destructive font-mono text-lg font-bold tabular-nums">
            {formatMoneyAlways(kpis?.totalEnRetard ?? 0)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFilterCard('OVER_LIMIT')}
          className={`bg-card flex flex-col gap-1 rounded-xl p-3.5 text-left transition-[box-shadow,background-color,transform] duration-150 ease-out active:scale-[0.98] ${
            filterCard === 'OVER_LIMIT'
              ? 'bg-warning/10 ring-warning shadow-[var(--shadow-border-hover)] ring-1.5'
              : 'shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]'
          }`}
        >
          <span className="text-muted-foreground text-xs font-medium">
            Plafond dépassé · {kpis?.comptesPlafondDepasse ?? 0}
          </span>
          <span className="font-mono text-lg font-bold tabular-nums">
            {kpis?.comptesPlafondDepasse ?? 0} compte(s)
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFilterCard('UNBILLED')}
          className={`bg-card flex flex-col gap-1 rounded-xl p-3.5 text-left transition-[box-shadow,background-color,transform] duration-150 ease-out active:scale-[0.98] ${
            filterCard === 'UNBILLED'
              ? 'bg-primary/5 ring-primary shadow-[var(--shadow-border-hover)] ring-1.5'
              : 'shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]'
          }`}
        >
          <span className="text-muted-foreground text-xs font-medium">
            En cours non facturé
          </span>
          <span className="font-mono text-lg font-bold tabular-nums">
            {formatMoneyAlways(kpis?.enCoursNonFacture ?? 0)}
          </span>
        </button>

        <div className="bg-card flex flex-col gap-1 rounded-xl p-3.5 shadow-[var(--shadow-border)]">
          <span className="text-muted-foreground text-xs font-medium">
            Encaissé ce mois
          </span>
          <span className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
            {formatMoneyAlways(kpis?.encaisseCeMois ?? 0)}
          </span>
        </div>
      </div>

      {loadError && <p className="text-destructive text-sm">{loadError}</p>}

      {/* Conteneur Balance Âgée */}
      <div className="bg-card flex flex-col gap-3 rounded-xl p-4 shadow-[var(--shadow-border)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher entreprise ou ICE…"
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-xs tabular-nums">
              {filteredRows.length} compte(s)
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={filteredRows.length === 0}
              onClick={() => exportAgingCsv(filteredRows)}
            >
              <Download className="size-3.5" />
              Exporter CSV
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            Chargement de la Balance Âgée…
          </p>
        ) : filteredRows.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            Aucun compte entreprise ne correspond au filtre sélectionné.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entreprise</TableHead>
                  <TableHead>Délai</TableHead>
                  <TableHead className="text-right">Non échu</TableHead>
                  <TableHead className="text-right">1 à 30 j</TableHead>
                  <TableHead className="text-right">31 à 60 j</TableHead>
                  <TableHead className="text-right">61 à 90 j</TableHead>
                  <TableHead className="text-right">&gt; 90 j</TableHead>
                  <TableHead className="text-right">Solde dû</TableHead>
                  <TableHead className="text-right">Dernier règlement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow
                    key={row.company.id}
                    onClick={() => setSelectedCompanyId(row.company.id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">
                            {row.company.raisonSociale}
                          </span>
                          {row.plafondDepasse && (
                            <Badge variant="destructive" className="text-[10px]">
                              Plafond
                            </Badge>
                          )}
                          {row.nbFoliosNonFactures > 0 && (
                            <Badge variant="warning" className="text-[10px]">
                              {row.nbFoliosNonFactures} à facturer
                            </Badge>
                          )}
                        </div>
                        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                          {row.company.ice
                            ? `ICE ${row.company.ice}`
                            : 'ICE non renseigné'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs tabular-nums">
                      {row.company.delaiPaiementJours ?? 30} j
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatMoney(row.nonEchu)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-xs tabular-nums ${
                        Number(row.retard1a30) > 0
                          ? 'text-destructive font-medium'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatMoney(row.retard1a30)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-xs tabular-nums ${
                        Number(row.retard31a60) > 0
                          ? 'text-destructive font-medium'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatMoney(row.retard31a60)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-xs tabular-nums ${
                        Number(row.retard61a90) > 0
                          ? 'text-destructive font-semibold'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatMoney(row.retard61a90)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-xs tabular-nums ${
                        Number(row.retardPlus90) > 0
                          ? 'text-destructive font-bold'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatMoney(row.retardPlus90)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold tabular-nums">
                      {formatMoneyAlways(row.soldeTotal)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {row.dernierPaiement ? (
                        <div className="flex flex-col items-end">
                          <span className="font-mono font-medium">
                            {formatMoneyAlways(row.dernierPaiement.montant)}
                          </span>
                          <span className="text-muted-foreground text-[11px]">
                            {new Date(
                              row.dernierPaiement.date,
                            ).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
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
