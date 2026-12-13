import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  CreditCard,
  FileCheck2,
  FileText,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { MoneyDisplay } from '@/components/ui/money-display';
import { cn } from '@/lib/utils';
import { getBillingKpis } from '../api';
import type { BillingKpis } from '../types';
import { InvoicesView } from '../components/InvoicesView';
import { BillableStaysView } from '../components/BillableStaysView';
import { PaymentsView } from '../components/PaymentsView';
import { InvoiceContextPanel } from '../components/InvoiceContextPanel';

export type BillingView = 'factures' | 'a-facturer' | 'paiements';

export interface BillingNavigationIntent {
  entityType?: string;
  entityId?: number;
  query?: string;
  nonce?: number;
}

interface Props {
  permissions: string[] | null;
  navigationIntent?: BillingNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}

const BILLING_TABS: {
  key: BillingView;
  label: string;
  subtitle: string;
  icon: typeof FileText;
}[] = [
  {
    key: 'factures',
    label: 'Factures',
    subtitle:
      'Factures émises & Avoirs · Registre DGI, duplicatas PDF et envoi client',
    icon: FileText,
  },
  {
    key: 'a-facturer',
    label: 'À facturer',
    subtitle:
      'Facturation séjours & Multi-folios · Séjours clôturés prêts à émettre',
    icon: FileCheck2,
  },
  {
    key: 'paiements',
    label: 'Paiements',
    subtitle:
      'Encaissements & City Ledger · Règlements espèces, carte, virement et comptes entreprises',
    icon: CreditCard,
  },
];

// DESIGN-010 (Billing Center) — module de production `/billing` (registre
// global des factures, dossiers à facturer, paiements, KPI, panneau facture,
// PDF/impression/envoi/avoir) habillé selon la charte Palace 5* Makarim.
export function BillingPage({
  permissions,
  navigationIntent,
  onClearNavigationIntent,
}: Props) {
  const canWrite = permissions?.includes('billing:write') ?? false;
  const canCreditNote = permissions?.includes('billing:credit-note') ?? false;
  const canSend = permissions?.includes('billing:send') ?? false;

  const [view, setView] = useState<BillingView>('factures');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [kpis, setKpis] = useState<BillingKpis | null>(null);
  const [kpisLoading, setKpisLoading] = useState(true);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(
    null,
  );

  const loadKpis = useCallback(() => {
    setKpisLoading(true);
    getBillingKpis(from || undefined, to || undefined)
      .then(setKpis)
      .catch(() => setKpis(null))
      .finally(() => setKpisLoading(false));
  }, [from, to]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadKpis();
  }, [loadKpis, refreshKey]);

  useEffect(() => {
    if (
      !navigationIntent ||
      navigationIntent.entityType !== 'invoice' ||
      typeof navigationIntent.entityId !== 'number'
    ) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView('factures');
    if (navigationIntent.query) {
      setSearch(navigationIntent.query);
    }
    setSelectedInvoiceId(navigationIntent.entityId);
    onClearNavigationIntent?.();
  }, [navigationIntent, onClearNavigationIntent]);

  function handleRefresh() {
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 400);
  }

  function handleGenerated() {
    setRefreshKey((k) => k + 1);
  }

  function handleResetFilters() {
    setSearch('');
    setFrom('');
    setTo('');
  }

  const hasActiveFilters = Boolean(search.trim() || from || to);
  const activeTabMeta =
    BILLING_TABS.find((t) => t.key === view) ?? BILLING_TABS[0];

  return (
    <div className="min-h-full w-full bg-[#FAF8F4]">
      <div className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-5 p-4 sm:p-6">
        {/* En-tête Palace 5* */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
              <span className="h-0.5 w-5 rounded-full bg-[#C29B59]" />
              Finance &amp; Trésorerie · Makarim Palace
            </span>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[30px]">
              Facturation &amp; Folios
            </h1>
            <p className="text-xs text-[#535C6E]">
              Registre des factures émises, facturation multi-folios des
              séjours, encaissements, City Ledger &amp; avoirs.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 gap-2 rounded-xl border-[#E6E0D4] bg-white text-[#1E2D6B] hover:border-[#C29B59] hover:bg-[#FAF8F4]"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
            Actualiser
          </Button>
        </header>

        {/* Bandeau de 4 KPI Palace 5* */}
        <section
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          aria-label="Indicateurs Facturation"
        >
          {kpisLoading || !kpis ? (
            Array.from({ length: 4 }, (_, index) => (
              <KpiCardSkeleton
                key={index}
                className="border-[#E6E0D4] bg-white"
              />
            ))
          ) : (
            <>
              <KpiCard
                label="Total facturé"
                value={<MoneyDisplay value={kpis.caFacture} />}
                hint="Chiffre d'affaires facturé TTC (hors avoirs)"
                icon={Receipt}
                tone="primary"
                className="border-[#E6E0D4] bg-white"
              />
              <KpiCard
                label="Factures émises"
                value={String(kpis.facturesAujourdhui)}
                hint="Factures émises aujourd'hui"
                icon={FileText}
                tone="success"
                onClick={() => setView('factures')}
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  view === 'factures' &&
                    'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15',
                )}
              />
              <KpiCard
                label="Séjours facturables"
                value={String(kpis.aFacturer)}
                hint="Séjours clôturés sans facture active"
                icon={Clock}
                tone={kpis.aFacturer > 0 ? 'warning' : 'neutral'}
                onClick={() => setView('a-facturer')}
                className={cn(
                  'border-[#C29B59]/50 bg-white',
                  view === 'a-facturer' &&
                    'border-[#C29B59] ring-1 ring-[#C29B59]/30',
                )}
              />
              <KpiCard
                label="Solde restant"
                value={<MoneyDisplay value={kpis.aEncaisser} />}
                hint="Montant restant à encaisser (30 derniers jours)"
                icon={Wallet}
                tone={Number(kpis.aEncaisser) > 0 ? 'warning' : 'neutral'}
                onClick={() => setView('paiements')}
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  view === 'paiements' &&
                    'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15',
                )}
              />
            </>
          )}
        </section>

        {/* Barre d'onglets métiers & filtres */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label="Vue Facturation"
              className="flex w-fit shrink-0 flex-wrap gap-1 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1"
            >
              {BILLING_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = view === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setView(tab.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#1E2D6B] text-[#FAF8F4] shadow-xs'
                        : 'text-[#535C6E] hover:bg-white hover:text-[#141C2F]',
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        'size-3.5',
                        active ? 'text-[#E6D2A8]' : 'text-[#7D5E29]',
                      )}
                    />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#535C6E]" />
                <Input
                  aria-label="Recherche"
                  placeholder="Numéro, client, chambre…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 w-56 border-[#E6E0D4] bg-[#FAF8F4]/50 pr-8 pl-8 focus-visible:bg-white"
                />
                {search && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-1/2 right-1 -translate-y-1/2"
                    onClick={() => setSearch('')}
                    aria-label="Vider la recherche"
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <Label
                  htmlFor="billing-from"
                  className="text-[10px] font-medium text-[#535C6E]"
                >
                  Du
                </Label>
                <Input
                  id="billing-from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="h-9 w-36 border-[#E6E0D4] bg-[#FAF8F4]/50 focus-visible:bg-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <Label
                  htmlFor="billing-to"
                  className="text-[10px] font-medium text-[#535C6E]"
                >
                  Au
                </Label>
                <Input
                  id="billing-to"
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="h-9 w-36 border-[#E6E0D4] bg-[#FAF8F4]/50 focus-visible:bg-white"
                />
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 border-[#E6E0D4] text-[#535C6E] hover:border-[#C29B59] hover:text-[#141C2F]"
                  onClick={handleResetFilters}
                >
                  <RotateCcw className="size-3.5" />
                  Réinitialiser
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-[#E6E0D4]/70 pt-2.5 text-xs text-[#535C6E]">
            <span className="size-1.5 shrink-0 rounded-full bg-[#C29B59]" />
            <span>{activeTabMeta.subtitle}</span>
          </div>
        </section>

        {/* Contenu métier borné & paginé */}
        <section className="min-w-0 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)] sm:p-5">
          <div className="max-h-[calc(100vh-360px)] min-h-[280px] overflow-y-auto pr-0.5">
            {view === 'factures' && (
              <InvoicesView
                from={from}
                to={to}
                search={search}
                refreshKey={refreshKey}
                onSelectInvoice={setSelectedInvoiceId}
                canSend={canSend}
              />
            )}
            {view === 'a-facturer' && (
              <BillableStaysView
                from={from}
                to={to}
                search={search}
                refreshKey={refreshKey}
                canWrite={canWrite}
                onGenerated={handleGenerated}
              />
            )}
            {view === 'paiements' && (
              <PaymentsView
                from={from}
                to={to}
                search={search}
                refreshKey={refreshKey}
              />
            )}
          </div>
        </section>

        <InvoiceContextPanel
          invoiceId={selectedInvoiceId}
          onClose={() => setSelectedInvoiceId(null)}
          canWrite={canCreditNote}
          canSend={canSend}
          onChanged={() => setRefreshKey((k) => k + 1)}
        />
      </div>
    </div>
  );
}
