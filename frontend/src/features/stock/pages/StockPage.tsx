import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Package,
  PackageMinus,
  PackagePlus,
  PackageX,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toastManager } from '@/components/ui/toast';
import { listRooms } from '../../reservations/api';
import type { Room } from '../../reservations/types';
import {
  listMovements,
  listStockItems,
  manualStockOut,
  replenishStock,
} from '../api';
import type { StockItem, StockMovement } from '../types';

function isToday(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function stockFillPercent(quantite: number, seuil: number) {
  if (quantite <= 0) return 0;
  const reference = Math.max(seuil * 2, quantite, 1);
  return Math.min(100, Math.round((quantite / reference) * 100));
}

type StockTab = 'inventory' | 'movements';
type MovementTypeFilter = 'ALL' | 'ENTREE' | 'SORTIE';

const MOVEMENTS_PAGE_SIZE = 20;

// Inventaire (docs/modules/stock.md ; Direction 1 — Makarim Palace) :
// page à 2 onglets Palace (« Inventaire & Alertes » | « Journal des mouvements »)
// avec en-tête, KPI, recherche & filtre alertes, jauges visuelles et pagination.
// Le décompte automatique du kit d'accueil au ménage validé (BR-STK-001)
// se produit côté backend.
export function StockPage() {
  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StockTab>('inventory');
  const [search, setSearch] = useState('');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [movementFilter, setMovementFilter] =
    useState<MovementTypeFilter>('ALL');
  const [movementsPage, setMovementsPage] = useState(1);
  const [replenishingItem, setReplenishingItem] = useState<StockItem | null>(
    null,
  );
  const [sortingOutItem, setSortingOutItem] = useState<StockItem | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);

  const kpi = useMemo(() => {
    const sousSeuil = items.filter((i) => i.sousSeuilAlerte).length;
    const ruptures = items.filter((i) => i.quantiteDisponible <= 0).length;
    const entreesAujourdhui = movements
      .filter((m) => m.typeMouvement === 'ENTREE' && isToday(m.createdAt))
      .reduce((sum, m) => sum + m.quantite, 0);
    const sortiesAujourdhui = movements
      .filter((m) => m.typeMouvement === 'SORTIE' && isToday(m.createdAt))
      .reduce((sum, m) => sum + m.quantite, 0);
    return {
      total: items.length,
      sousSeuil,
      ruptures,
      mouvementsRecents: movements.length,
      entreesAujourdhui,
      sortiesAujourdhui,
    };
  }, [items, movements]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (alertsOnly && !item.sousSeuilAlerte && item.quantiteDisponible > 0) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.code,
        item.libelle,
        item.uniteMesure,
        item.kitAccueil ? 'kit accueil' : '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, search, alertsOnly]);

  const hasActiveFilters = search.trim().length > 0 || alertsOnly;

  const filteredMovements = useMemo(() => {
    if (movementFilter === 'ALL') return movements;
    return movements.filter((m) => m.typeMouvement === movementFilter);
  }, [movements, movementFilter]);

  const movementsTotalPages = Math.max(
    1,
    Math.ceil(filteredMovements.length / MOVEMENTS_PAGE_SIZE),
  );
  const safeMovementsPage = Math.min(movementsPage, movementsTotalPages);
  const paginatedMovements = useMemo(() => {
    const start = (safeMovementsPage - 1) * MOVEMENTS_PAGE_SIZE;
    return filteredMovements.slice(start, start + MOVEMENTS_PAGE_SIZE);
  }, [filteredMovements, safeMovementsPage]);

  const movRangeStart =
    filteredMovements.length === 0
      ? 0
      : (safeMovementsPage - 1) * MOVEMENTS_PAGE_SIZE + 1;
  const movRangeEnd = Math.min(
    safeMovementsPage * MOVEMENTS_PAGE_SIZE,
    filteredMovements.length,
  );

  function resetFilters() {
    setSearch('');
    setAlertsOnly(false);
  }

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [itemsData, movementsData, roomsData] = await Promise.all([
        listStockItems(),
        listMovements(),
        listRooms(),
      ]);
      setItems(itemsData);
      setMovements(movementsData);
      setRooms(roomsData);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-[#FAF8F4] p-6 pb-10 text-[#141C2F]">
      {/* En-tête Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
            Économat · Magasin central
          </span>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#1E2D6B]">
            Stock &amp; Inventaire
          </h1>
          <p className="text-sm text-[#535C6E]">
            Suivi des niveaux de stock, seuils d&apos;alerte et journal des
            entrées/sorties.
          </p>
        </div>
        {!loading && kpi.sousSeuil > 0 && (
          <Badge variant="destructive" className="h-7 gap-1.5 px-3 text-xs">
            <AlertTriangle className="size-3.5" />
            <span className="tabular-nums">
              {kpi.sousSeuil} article{kpi.sousSeuil > 1 ? 's' : ''} sous seuil
            </span>
          </Badge>
        )}
      </header>

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-[#F6C8C5] bg-[#FDECEB] px-4 py-2.5 text-sm font-medium text-[#8F241D]"
        >
          {loadError}
        </p>
      )}

      {loading ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <KpiCardSkeleton key={i} />
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
            <div className="border-b border-[#E6E0D4] px-5 py-4">
              <Skeleton className="h-4 w-40" />
            </div>
            {['70%', '55%', '85%', '60%', '75%', '50%'].map((w, i) => (
              <div
                key={i}
                className="grid min-w-[820px] grid-cols-[110px_minmax(180px,2fr)_180px_80px_90px_110px_220px] items-center gap-3 border-t border-[#E6E0D4]/70 px-5 py-3"
              >
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-3.5" style={{ width: w }} />
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3.5 w-10" />
                <Skeleton className="h-3.5 w-10" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="ml-auto h-7 w-40 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Bandeau KPI Palace */}
          <section
            aria-label="Indicateurs de stock"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <KpiCard
              label="Articles suivis"
              value={kpi.total}
              icon={Package}
              tone="primary"
              hint="Références actives en économat"
            />
            <KpiCard
              label="Alertes seuil bas"
              value={kpi.sousSeuil}
              icon={AlertTriangle}
              tone={kpi.sousSeuil > 0 ? 'danger' : 'success'}
              hint={
                kpi.sousSeuil > 0
                  ? 'Cliquer pour filtrer les alertes'
                  : 'Tous les niveaux sont conformes'
              }
              onClick={() => {
                setActiveTab('inventory');
                setAlertsOnly((prev) => !prev);
              }}
            />
            <KpiCard
              label="Ruptures de stock"
              value={kpi.ruptures}
              icon={PackageX}
              tone={kpi.ruptures > 0 ? 'danger' : 'neutral'}
              hint={
                kpi.ruptures > 0
                  ? 'Réapprovisionnement urgent requis'
                  : 'Aucune rupture constatée'
              }
            />
            <KpiCard
              label="Mouvements récents"
              value={kpi.mouvementsRecents}
              icon={ArrowLeftRight}
              tone="neutral"
              hint={`Aujourd'hui : +${kpi.entreesAujourdhui} / −${kpi.sortiesAujourdhui}`}
              onClick={() => setActiveTab('movements')}
            />
          </section>

          {/* Onglets segmentés Palace */}
          <div
            role="tablist"
            aria-label="Vues de l'économat"
            className="inline-flex w-fit flex-wrap items-center gap-1 rounded-xl border border-[#E6E0D4] bg-white p-1 shadow-[var(--shadow-card)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inventory'}
              onClick={() => setActiveTab('inventory')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 ${
                activeTab === 'inventory'
                  ? 'bg-[#1E2D6B] text-[#FAF8F4] shadow-xs'
                  : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
              }`}
            >
              <Package className="size-3.5" />
              <span>Inventaire &amp; Alertes</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  activeTab === 'inventory'
                    ? 'bg-white/20 text-[#FAF8F4]'
                    : 'bg-[#FAF8F4] text-[#1E2D6B] ring-1 ring-[#E6E0D4]'
                }`}
              >
                {items.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'movements'}
              onClick={() => setActiveTab('movements')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 ${
                activeTab === 'movements'
                  ? 'bg-[#1E2D6B] text-[#FAF8F4] shadow-xs'
                  : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
              }`}
            >
              <ArrowLeftRight className="size-3.5" />
              <span>Journal des mouvements</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  activeTab === 'movements'
                    ? 'bg-white/20 text-[#FAF8F4]'
                    : 'bg-[#FAF8F4] text-[#1E2D6B] ring-1 ring-[#E6E0D4]'
                }`}
              >
                {movements.length}
              </span>
            </button>
          </div>

          {activeTab === 'inventory' && (
            <div
              role="tabpanel"
              aria-label="Inventaire & Alertes"
              className="flex flex-col gap-5"
            >
              {/* Barre de recherche & filtres */}
              <section
                aria-label="Recherche et filtres d'inventaire"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-white px-4 py-3 shadow-[var(--shadow-card)]"
              >
                <div className="relative min-w-[240px] flex-1 sm:max-w-md">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#535C6E]"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="Rechercher un article"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher par libellé, code, unité ou kit accueil…"
                    className="border-[#E6E0D4] bg-[#FAF8F4]/60 pl-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={alertsOnly ? 'destructive' : 'outline'}
                    size="sm"
                    aria-pressed={alertsOnly}
                    onClick={() => setAlertsOnly((prev) => !prev)}
                  >
                    <AlertTriangle className="size-3.5" />
                    Alertes uniquement
                    <span className="ml-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
                      {kpi.sousSeuil}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetFilters}
                    disabled={!hasActiveFilters}
                    disabledReason="Aucun filtre actif à réinitialiser"
                  >
                    <RotateCcw className="size-3.5" />
                    Réinitialiser
                  </Button>
                </div>
              </section>

              {/* Tableau des articles en stock */}
              <section className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-base font-semibold text-[#1E2D6B]">
                      Articles en stock
                    </h2>
                    <Badge variant="secondary" className="tabular-nums">
                      {filteredItems.length} / {items.length}
                    </Badge>
                  </div>
                  {alertsOnly && (
                    <span className="text-xs font-medium text-[#8F241D]">
                      Filtre actif : articles sous seuil ou en rupture
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <div className="grid min-w-[880px] grid-cols-[110px_minmax(170px,1.8fr)_190px_80px_90px_115px_245px] gap-3 bg-[#FAF8F4] px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                    <span>Code</span>
                    <span>Article</span>
                    <span>Niveau / Seuil</span>
                    <span>Unité</span>
                    <span>Kit accueil</span>
                    <span>Statut</span>
                    <span className="text-right">Actions</span>
                  </div>

                  {items.length === 0 ? (
                    <EmptyState
                      className="rounded-none border-0 border-t border-[#E6E0D4]"
                      icon={<Package className="size-6" strokeWidth={1.7} />}
                      title="Aucun article dans le magasin économat"
                      description="Le stock ne contient encore aucune référence."
                    />
                  ) : filteredItems.length === 0 ? (
                    <EmptyState
                      className="rounded-none border-0 border-t border-[#E6E0D4]"
                      icon={<Search className="size-6" strokeWidth={1.7} />}
                      title="Aucun article ne correspond aux filtres"
                      description="Modifiez votre recherche ou réinitialisez les filtres actifs."
                    />
                  ) : (
                    filteredItems.map((item) => {
                      const isOutOfStock = item.quantiteDisponible <= 0;
                      const isLow = item.sousSeuilAlerte || isOutOfStock;
                      const fillPct = stockFillPercent(
                        item.quantiteDisponible,
                        item.seuilAlerte,
                      );

                      return (
                        <div
                          key={item.id}
                          data-low-stock={isLow ? 'true' : 'false'}
                          className={`grid min-w-[880px] grid-cols-[110px_minmax(170px,1.8fr)_190px_80px_90px_115px_245px] items-center gap-3 border-t border-[#E6E0D4]/80 px-5 py-3 text-sm transition-colors ${
                            isOutOfStock
                              ? 'border-l-2 border-l-[#B42318] bg-[#FDECEB]/45'
                              : isLow
                                ? 'border-l-2 border-l-[#D97706] bg-[#FEF6E7]/50'
                                : 'hover:bg-[#FAF8F4]/70'
                          }`}
                        >
                          <span className="truncate font-mono text-xs text-[#535C6E] tabular-nums">
                            {item.code}
                          </span>

                          <span className="truncate font-medium text-[#141C2F]">
                            {item.libelle}
                          </span>

                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-baseline justify-between text-xs tabular-nums">
                              <span
                                className={`font-semibold ${
                                  isOutOfStock
                                    ? 'text-[#B42318]'
                                    : isLow
                                      ? 'text-[#B45309]'
                                      : 'text-[#141C2F]'
                                }`}
                              >
                                {item.quantiteDisponible}
                              </span>
                              <span className="text-[#535C6E]">
                                Seuil : {item.seuilAlerte}
                              </span>
                            </div>
                            <div
                              className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6E0D4]/80"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isOutOfStock
                                    ? 'bg-[#B42318]'
                                    : isLow
                                      ? 'bg-[#D97706]'
                                      : 'bg-[#1E2D6B]'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                          </div>

                          <span className="text-xs text-[#535C6E]">
                            {item.uniteMesure}
                          </span>

                          <span className="text-xs text-[#535C6E]">
                            {item.kitAccueil ? (
                              <Badge variant="brand">Oui</Badge>
                            ) : (
                              'Non'
                            )}
                          </span>

                          <Badge
                            variant={
                              isOutOfStock
                                ? 'destructive'
                                : item.sousSeuilAlerte
                                  ? 'warning'
                                  : 'success'
                            }
                            className="w-fit"
                          >
                            {isOutOfStock
                              ? 'Rupture'
                              : item.sousSeuilAlerte
                                ? 'Sous seuil'
                                : 'OK'}
                          </Badge>

                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="default"
                              size="xs"
                              onClick={() => setReplenishingItem(item)}
                            >
                              <PackagePlus className="size-3.5" />
                              Réapprovisionner
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={isOutOfStock}
                              disabledReason="Stock épuisé — réapprovisionnez avant une sortie"
                              onClick={() => setSortingOutItem(item)}
                            >
                              <PackageMinus className="size-3.5" />
                              Sortie manuelle
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {items.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3 text-xs text-[#535C6E]">
                    <span className="tabular-nums">
                      Affichage de {filteredItems.length} sur {items.length}{' '}
                      article{items.length > 1 ? 's' : ''} suivis
                    </span>
                    <span className="tabular-nums">
                      {kpi.sousSeuil} alerte{kpi.sousSeuil > 1 ? 's' : ''} ·{' '}
                      {kpi.ruptures} rupture{kpi.ruptures > 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'movements' && (
            <section
              role="tabpanel"
              aria-label="Journal des mouvements"
              className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-base font-semibold text-[#1E2D6B]">
                    Journal des mouvements
                  </h2>
                  <Badge variant="secondary" className="tabular-nums">
                    {filteredMovements.length}
                  </Badge>
                </div>

                <div
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E0D4] bg-white p-0.5"
                  role="group"
                  aria-label="Filtrer par type de mouvement"
                >
                  {(
                    [
                      { id: 'ALL', label: 'Tous' },
                      { id: 'ENTREE', label: 'Entrées' },
                      { id: 'SORTIE', label: 'Sorties' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={movementFilter === opt.id}
                      onClick={() => {
                        setMovementFilter(opt.id);
                        setMovementsPage(1);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        movementFilter === opt.id
                          ? 'bg-[#1E2D6B] text-[#FAF8F4]'
                          : 'text-[#535C6E] hover:text-[#141C2F]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="grid min-w-[760px] grid-cols-[155px_105px_minmax(0,1fr)_95px_minmax(0,1.2fr)] gap-3 bg-[#FAF8F4] px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                  <span>Date &amp; heure</span>
                  <span>Type</span>
                  <span>Article</span>
                  <span className="text-right">Quantité</span>
                  <span>Motif</span>
                </div>

                {filteredMovements.length === 0 ? (
                  <EmptyState
                    className="rounded-none border-0 border-t border-[#E6E0D4]"
                    icon={
                      <ArrowLeftRight className="size-6" strokeWidth={1.7} />
                    }
                    title="Aucun mouvement enregistré"
                    description={
                      movementFilter !== 'ALL'
                        ? 'Aucun mouvement ne correspond à ce filtre.'
                        : 'Les réassorts, sorties manuelles et décomptes kit accueil apparaîtront ici.'
                    }
                  />
                ) : (
                  paginatedMovements.map((m) => {
                    const isEntry = m.typeMouvement === 'ENTREE';
                    return (
                      <div
                        key={m.id}
                        className="grid min-w-[760px] grid-cols-[155px_105px_minmax(0,1fr)_95px_minmax(0,1.2fr)] items-center gap-3 border-t border-[#E6E0D4]/80 px-5 py-3 text-sm hover:bg-[#FAF8F4]/70"
                      >
                        <span className="text-xs whitespace-nowrap text-[#535C6E] tabular-nums">
                          {new Date(m.createdAt).toLocaleString('fr-FR')}
                        </span>

                        <Badge
                          variant={isEntry ? 'success' : 'warning'}
                          className="w-fit gap-1"
                        >
                          {isEntry ? (
                            <ArrowDownLeft className="size-3" />
                          ) : (
                            <ArrowUpRight className="size-3" />
                          )}
                          {isEntry ? 'ENTREE' : 'SORTIE'}
                        </Badge>

                        <span className="truncate font-medium text-[#141C2F]">
                          {m.stockItem?.libelle ?? `Article #${m.stockItemId}`}
                        </span>

                        <span
                          className={`text-right font-mono font-semibold tabular-nums ${
                            isEntry ? 'text-success' : 'text-[#141C2F]'
                          }`}
                        >
                          {isEntry ? '+' : '−'}
                          {m.quantite}
                        </span>

                        <span className="truncate text-xs text-[#535C6E]">
                          {m.motif}
                          {m.room ? ` — Chambre ${m.room.numero}` : ''}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {filteredMovements.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3">
                  <span className="text-xs text-[#535C6E] tabular-nums">
                    Affichage {movRangeStart}–{movRangeEnd} sur{' '}
                    {filteredMovements.length} mouvement
                    {filteredMovements.length > 1 ? 's' : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() =>
                        setMovementsPage((p) => Math.max(1, p - 1))
                      }
                      disabled={safeMovementsPage <= 1}
                      disabledReason="Vous êtes déjà sur la première page"
                    >
                      <ChevronLeft className="size-3.5" />
                      Précédent
                    </Button>
                    <span className="text-xs font-medium text-[#1E2D6B] tabular-nums">
                      Page {safeMovementsPage} / {movementsTotalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() =>
                        setMovementsPage((p) =>
                          Math.min(movementsTotalPages, p + 1),
                        )
                      }
                      disabled={safeMovementsPage >= movementsTotalPages}
                      disabledReason="Vous êtes déjà sur la dernière page"
                    >
                      Suivant
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {replenishingItem && (
        <ReplenishForm
          item={replenishingItem}
          onClose={() => setReplenishingItem(null)}
          onDone={async () => {
            setReplenishingItem(null);
            await refetch();
          }}
        />
      )}

      {sortingOutItem && (
        <ManualStockOutForm
          item={sortingOutItem}
          rooms={rooms}
          onClose={() => setSortingOutItem(null)}
          onDone={async () => {
            setSortingOutItem(null);
            await refetch();
          }}
        />
      )}
    </div>
  );
}

interface ReplenishFormProps {
  item: StockItem;
  onClose: () => void;
  onDone: () => void;
}

function ReplenishForm({ item, onClose, onDone }: ReplenishFormProps) {
  const [quantite, setQuantite] = useState('');
  const [referenceFournisseur, setReferenceFournisseur] = useState('');
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = Boolean(quantite && Number(quantite) > 0 && motif.trim());
  const submitDisabledReason =
    !quantite || Number(quantite) <= 0
      ? 'Saisissez une quantité strictement positive'
      : !motif.trim()
        ? 'Saisissez un motif de réassort'
        : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await replenishStock({
        stockItemId: item.id,
        quantite: Number(quantite),
        motif,
        referenceFournisseur: referenceFournisseur || undefined,
      });
      toastManager.add({
        title: 'Réassort enregistré',
        description: `+${quantite} ${item.uniteMesure} — ${item.libelle}`,
        type: 'success',
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title={`Réapprovisionner — ${item.libelle}`}
      description={`Stock actuel : ${item.quantiteDisponible} ${item.uniteMesure} (seuil d'alerte : ${item.seuilAlerte})`}
      onSubmit={handleSubmit}
      submitLabel="Enregistrer le réassort"
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="quantite">Quantité reçue ({item.uniteMesure})</Label>
        <Input
          id="quantite"
          type="number"
          min="1"
          value={quantite}
          onChange={(e) => setQuantite(e.target.value)}
          className="tabular-nums"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="referenceFournisseur">
          Référence fournisseur (bon de livraison)
        </Label>
        <Input
          id="referenceFournisseur"
          value={referenceFournisseur}
          onChange={(e) => setReferenceFournisseur(e.target.value)}
          placeholder="Ex. BL-2026-0412"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="motif">Motif</Label>
        <Input
          id="motif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Livraison hebdomadaire fournisseur habituel"
          required
        />
      </div>
    </FormModal>
  );
}

interface ManualStockOutFormProps {
  item: StockItem;
  rooms: Room[];
  onClose: () => void;
  onDone: () => void;
}

// CH-039/CH-052 — sortie manuelle : réfection de chambre (roomId choisi),
// consommation minibar, ou constat de perte/casse/péremption (roomId laissé
// sur « Aucune »). Motif toujours obligatoire ≥ 10 caractères (BR-STK-003).
function ManualStockOutForm({
  item,
  rooms,
  onClose,
  onDone,
}: ManualStockOutFormProps) {
  const [quantite, setQuantite] = useState('');
  const [roomId, setRoomId] = useState<string>('NONE');
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qtyNumber = Number(quantite);
  const exceedsStock = qtyNumber > item.quantiteDisponible;
  const canSubmit = Boolean(
    quantite && qtyNumber > 0 && !exceedsStock && motif.trim().length >= 10,
  );
  const submitDisabledReason =
    !quantite || qtyNumber <= 0
      ? 'Saisissez une quantité strictement positive'
      : exceedsStock
        ? `La quantité dépasse le disponible (${item.quantiteDisponible} ${item.uniteMesure})`
        : motif.trim().length < 10
          ? 'Saisissez un motif d’au moins 10 caractères'
          : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await manualStockOut({
        stockItemId: item.id,
        quantite: qtyNumber,
        motif,
        roomId: roomId === 'NONE' ? undefined : Number(roomId),
      });
      toastManager.add({
        title: 'Sortie enregistrée',
        description: `−${quantite} ${item.uniteMesure} — ${item.libelle}`,
        type: 'success',
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title={`Sortie manuelle — ${item.libelle}`}
      description={`Disponible : ${item.quantiteDisponible} ${item.uniteMesure}`}
      onSubmit={handleSubmit}
      submitLabel="Enregistrer la sortie"
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sortieQuantite">
          Quantité sortie ({item.uniteMesure})
        </Label>
        <Input
          id="sortieQuantite"
          type="number"
          min="1"
          max={item.quantiteDisponible}
          value={quantite}
          onChange={(e) => setQuantite(e.target.value)}
          className="tabular-nums"
          required
        />
        <span className="text-xs text-[#535C6E] tabular-nums">
          Disponible : {item.quantiteDisponible} {item.uniteMesure}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sortieChambre">
          Chambre concernée (optionnel — laisser vide pour une perte/casse)
        </Label>
        <Select value={roomId} onValueChange={(v) => v && setRoomId(v)}>
          <SelectTrigger id="sortieChambre">
            <SelectValue placeholder="Aucune (perte/casse/péremption)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="NONE">
              Aucune (perte/casse/péremption)
            </SelectItem>
            {rooms.map((room) => (
              <SelectItem key={room.id} value={String(room.id)}>
                Chambre {room.numero}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sortieMotif">Motif (≥ 10 caractères)</Label>
        <Input
          id="sortieMotif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Réfection chambre — linge envoyé en buanderie"
          required
        />
      </div>
    </FormModal>
  );
}
