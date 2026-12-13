import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  Clock,
  Coffee,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/components/ui/tabs';
import { toastManager } from '@/components/ui/toast';
import {
  addRestaurantCharge,
  getDailyReport,
  listStaysInHouse,
  updateRestaurantCharge,
} from '../api';
import type {
  RestaurantDailyReportRoom,
  RestaurantStayInHouse,
} from '../types';

type RestaurantView = 'sejours' | 'rapport';

type CatalogCategoryId = 'boissons' | 'repas' | 'snack';
type CatalogFilterId = 'toutes' | CatalogCategoryId | 'extra';

interface RestaurantCatalogItem {
  id: string;
  category: CatalogCategoryId;
  label: string;
  defaultPrice: number;
}

interface SelectedCatalogEntry {
  quantity: number;
  unitPrice: string;
}

interface PendingChargeLine {
  key: string;
  label: string;
  chargeLabel: string;
  quantity: number;
  unitPrice: number;
  total: number;
  source: 'catalog' | 'extra';
  catalogId?: string;
}

const CATALOG_CATEGORIES: readonly {
  id: CatalogCategoryId;
  label: string;
}[] = [
  { id: 'boissons', label: 'Boissons' },
  { id: 'repas', label: 'Repas' },
  { id: 'snack', label: 'Snack & Fast-Food' },
];

const CATALOG_FILTERS: readonly {
  id: CatalogFilterId;
  label: string;
}[] = [
  { id: 'toutes', label: 'Toutes' },
  { id: 'boissons', label: 'Boissons' },
  { id: 'repas', label: 'Repas' },
  { id: 'snack', label: 'Snack & Fast-Food' },
  { id: 'extra', label: 'Extra libre' },
];

// Catalogue 100 % Halal (Charte Hôtel Makarim Tétouan)
const RESTAURANT_CATALOG: readonly RestaurantCatalogItem[] = [
  // Boissons
  {
    id: 'cafe-expresso',
    category: 'boissons',
    label: 'Café expresso / Cappuccino',
    defaultPrice: 25,
  },
  {
    id: 'the-menthe',
    category: 'boissons',
    label: 'Thé à la menthe',
    defaultPrice: 25,
  },
  {
    id: 'eau-minerale',
    category: 'boissons',
    label: 'Eau minérale (0.5L / 1.5L)',
    defaultPrice: 15,
  },
  {
    id: 'jus-orange',
    category: 'boissons',
    label: "Jus d'orange frais",
    defaultPrice: 35,
  },
  {
    id: 'soda-boisson',
    category: 'boissons',
    label: 'Soda / Boisson fraîche',
    defaultPrice: 25,
  },

  // Repas
  {
    id: 'petit-dejeuner',
    category: 'repas',
    label: 'Petit-déjeuner',
    defaultPrice: 90,
  },
  {
    id: 'dejeuner',
    category: 'repas',
    label: 'Déjeuner',
    defaultPrice: 180,
  },
  {
    id: 'diner',
    category: 'repas',
    label: 'Dîner',
    defaultPrice: 240,
  },
  {
    id: 'plat-du-jour',
    category: 'repas',
    label: 'Plat du jour',
    defaultPrice: 140,
  },
  {
    id: 'tajine-marocain',
    category: 'repas',
    label: 'Tajine marocain',
    defaultPrice: 160,
  },

  // Snack & Fast-Food
  {
    id: 'sandwich-panini',
    category: 'snack',
    label: 'Sandwich / Panini',
    defaultPrice: 65,
  },
  {
    id: 'burger-halal',
    category: 'snack',
    label: 'Burger Halal',
    defaultPrice: 95,
  },
  {
    id: 'pizza',
    category: 'snack',
    label: 'Pizza',
    defaultPrice: 110,
  },
  {
    id: 'salade-fraiche',
    category: 'snack',
    label: 'Salade fraîche',
    defaultPrice: 75,
  },
  {
    id: 'patisserie-dessert',
    category: 'snack',
    label: 'Pâtisserie / Dessert',
    defaultPrice: 55,
  },
];

const madNumberFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatMad(value: number | string): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '0,00 MAD';
  return `${madNumberFormatter.format(num)} MAD`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateFr(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('fr-FR');
}

function computeReportSummary(rooms: RestaurantDailyReportRoom[]) {
  let activeChargesCount = 0;
  let cancelledChargesCount = 0;
  let totalAmount = 0;
  let billedRoomsCount = 0;
  const byStayId = new Map<number, { count: number; total: number }>();

  for (const room of rooms) {
    let roomActiveCount = 0;
    let roomSubtotal = 0;
    for (const charge of room.charges) {
      if (charge.annulee) {
        cancelledChargesCount += 1;
      } else {
        const amount = Number(charge.montant);
        const safeAmount = Number.isFinite(amount) ? amount : 0;
        activeChargesCount += 1;
        roomActiveCount += 1;
        totalAmount += safeAmount;
        roomSubtotal += safeAmount;
      }
    }
    if (roomActiveCount > 0) {
      billedRoomsCount += 1;
      byStayId.set(room.stayId, {
        count: roomActiveCount,
        total: roomSubtotal,
      });
    }
  }

  return {
    activeChargesCount,
    cancelledChargesCount,
    totalAmount,
    billedRoomsCount,
    byStayId,
  };
}

// F11 (docs/modules/restaurant.md, RD-025) — intercepte le flux papier
// « le restaurant envoie un ticket à la réception » : le compte
// RESTAURATEUR saisit directement la note restaurant sur le séjour
// concerné, sans validation réception intermédiaire (RD-F11-01). Deux vues
// (même convention que StockPage) : séjours en cours pour ajouter une note,
// rapport du jour pour la double vérification a posteriori (jamais
// bloquante, RestaurantService.getDailyReport).
export function RestaurantPage() {
  const [stays, setStays] = useState<RestaurantStayInHouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<RestaurantView>('sejours');
  const [search, setSearch] = useState('');
  const [chargingStay, setChargingStay] =
    useState<RestaurantStayInHouse | null>(null);

  const [todayReport, setTodayReport] = useState<RestaurantDailyReportRoom[]>(
    [],
  );
  const [reportDate, setReportDate] = useState(todayIso());
  const [report, setReport] = useState<RestaurantDailyReportRoom[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [correctingCharge, setCorrectingCharge] = useState<{
    stayId: number;
    charge: RestaurantDailyReportRoom['charges'][number];
  } | null>(null);

  const refetchStays = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await listStaysInHouse();
      setStays(Array.isArray(data) ? data : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  const refetchTodayReport = useCallback(async () => {
    try {
      const data = await getDailyReport(todayIso());
      setTodayReport(Array.isArray(data) ? data : []);
    } catch {
      // Les KPIs du jour restent non bloquants si le rapport n'est pas encore disponible.
    }
  }, []);

  const refetchReport = useCallback(async (date: string) => {
    setReportLoading(true);
    setReportError(null);
    try {
      const data = await getDailyReport(date);
      const safeData = Array.isArray(data) ? data : [];
      setReport(safeData);
      if (date === todayIso()) {
        setTodayReport(safeData);
      }
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Erreur de chargement',
      );
    } finally {
      setReportLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchStays();
    void refetchTodayReport();
  }, [refetchStays, refetchTodayReport]);

  useEffect(() => {
    if (view !== 'rapport') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchReport(reportDate);
  }, [view, reportDate, refetchReport]);

  const handleRefresh = useCallback(async () => {
    await Promise.all([
      refetchStays(),
      view === 'rapport' ? refetchReport(reportDate) : refetchTodayReport(),
    ]);
  }, [refetchStays, refetchReport, refetchTodayReport, reportDate, view]);

  const todaySummary = useMemo(
    () => computeReportSummary(todayReport),
    [todayReport],
  );

  const reportSummary = useMemo(() => computeReportSummary(report), [report]);

  const filteredStays = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return stays;
    return stays.filter(
      (stay) =>
        stay.roomNumber.toLowerCase().includes(query) ||
        stay.guestName.toLowerCase().includes(query),
    );
  }, [stays, search]);

  const isToday = reportDate === todayIso();
  const isRefreshing = loading || reportLoading;

  return (
    <div className="flex h-full flex-col gap-5 bg-[#FAF8F4] p-6 text-[#141C2F]">
      {/* En-tête Palace */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E0D4] pb-4 print:hidden">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#1E2D6B] text-[#FAF8F4] shadow-xs ring-1 ring-[#C29B59]/40"
          >
            <UtensilsCrossed className="size-5" />
          </span>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
              Restaurant &amp; Mini-POS
            </h1>
            <p className="text-xs text-[#535C6E]">
              Imputation directe des notes sur les séjours en maison et contrôle
              journalier.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={isRefreshing}
          disabledReason="Actualisation des données en cours"
          className="border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]"
        >
          <RefreshCw
            className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Actualiser
        </Button>
      </header>

      {/* Bandeau KPI */}
      <section
        aria-label="Indicateurs restaurant du jour"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden"
      >
        <KpiCard
          label="Séjours en maison"
          value={stays.length}
          hint="Chambres facturables au POS"
          icon={BedDouble}
          tone="primary"
          className="border-[#E6E0D4] bg-white"
        />
        <KpiCard
          label="Notes du jour"
          value={todaySummary.activeChargesCount}
          hint={
            todaySummary.cancelledChargesCount > 0
              ? `dont ${todaySummary.cancelledChargesCount} annulée${todaySummary.cancelledChargesCount > 1 ? 's' : ''}`
              : "Notes actives enregistrées aujourd'hui"
          }
          icon={ReceiptText}
          tone="neutral"
          className="border-[#E6E0D4] bg-white"
        />
        <KpiCard
          label="Chiffre d'affaires du jour (MAD)"
          value={formatMad(todaySummary.totalAmount)}
          hint="Total net hors notes annulées"
          icon={Wallet}
          tone="success"
          className="border-[#E6E0D4] bg-white"
        />
        <KpiCard
          label="Chambres facturées aujourd'hui"
          value={todaySummary.billedRoomsCount}
          hint={
            stays.length > 0
              ? `sur ${stays.length} séjour${stays.length > 1 ? 's' : ''} en maison`
              : 'Aucun séjour en maison'
          }
          icon={UtensilsCrossed}
          tone="warning"
          className="border-[#E6E0D4] bg-white"
        />
      </section>

      {loadError && (
        <p
          role="alert"
          className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-sm text-[#8F241D]"
        >
          {loadError}
        </p>
      )}

      <Tabs
        value={view}
        onValueChange={(v) => v && setView(v as RestaurantView)}
        className="flex flex-1 flex-col gap-4"
      >
        <TabsList className="w-fit border border-[#E6E0D4] bg-white print:hidden">
          <TabsTrigger value="sejours">Séjours en cours</TabsTrigger>
          <TabsTrigger value="rapport">Rapport du jour</TabsTrigger>
        </TabsList>

        <TabsPanel value="sejours" className="flex flex-col gap-4">
          {/* Barre de recherche instantanée + compteur */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D4] bg-white p-3 shadow-xs">
            <div className="relative flex-1 sm:max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#535C6E]"
                aria-hidden="true"
              />
              <Input
                id="staySearch"
                type="search"
                aria-label="Rechercher par chambre ou client"
                placeholder="Rechercher par n° de chambre ou nom du client…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-[#E6E0D4] bg-[#FAF8F4]/60 pr-9 pl-9 text-sm text-[#141C2F] placeholder:text-[#535C6E]/70"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#535C6E] hover:bg-[#E6E0D4]/50 hover:text-[#141C2F]"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <Badge
              variant="secondary"
              className="border border-[#C29B59]/40 bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#141C2F] tabular-nums"
            >
              {search.trim()
                ? `${filteredStays.length} / ${stays.length} chambre${stays.length > 1 ? 's' : ''}`
                : `${stays.length} chambre${stays.length > 1 ? 's' : ''} en maison`}
            </Badge>
          </div>

          {loading ? (
            <p className="text-sm text-[#535C6E]">Chargement…</p>
          ) : stays.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E6E0D4] bg-white p-8 text-center">
              <p className="text-sm text-[#535C6E]">
                Aucun séjour en cours actuellement.
              </p>
            </div>
          ) : filteredStays.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#E6E0D4] bg-white p-8 text-center">
              <p className="text-sm text-[#535C6E]">
                Aucun séjour ne correspond à « {search.trim()} ».
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearch('')}
              >
                Réinitialiser la recherche
              </Button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStays.map((stay) => {
                const todayStats = todaySummary.byStayId.get(stay.stayId);
                return (
                  <article
                    key={stay.stayId}
                    className="group flex flex-col justify-between gap-3.5 rounded-xl border border-[#E6E0D4] bg-white p-4 shadow-xs transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-[#C29B59]/80 hover:shadow-md"
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-lg bg-[#1E2D6B] px-2.5 py-1 text-xs font-semibold tracking-wide text-white tabular-nums">
                          Chambre {stay.roomNumber}
                        </span>
                        {todayStats && (
                          <span className="inline-flex items-center rounded-full border border-[#C29B59]/45 bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#141C2F] tabular-nums">
                            {todayStats.count} note
                            {todayStats.count > 1 ? 's' : ''} ·{' '}
                            {formatMad(todayStats.total)}
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="font-serif text-base font-semibold text-[#141C2F]">
                          {stay.guestName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#535C6E] tabular-nums">
                          <Calendar
                            className="size-3.5 shrink-0 text-[#C29B59]"
                            aria-hidden="true"
                          />
                          <span>
                            Départ prévu :{' '}
                            {new Date(stay.checkoutDate).toLocaleDateString(
                              'fr-FR',
                            )}
                          </span>
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      className="w-full bg-[#1E2D6B] text-white hover:bg-[#1E2D6B]/90"
                      onClick={() => setChargingStay(stay)}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Ajouter une note
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </TabsPanel>

        <TabsPanel value="rapport" className="flex flex-col gap-4">
          {/* Barre de date + actions */}
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#E6E0D4] bg-white p-3.5 shadow-xs print:hidden">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex flex-col gap-1.5 sm:w-52">
                <Label htmlFor="reportDate" className="text-xs text-[#535C6E]">
                  Date
                </Label>
                <Input
                  id="reportDate"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="border-[#E6E0D4] bg-[#FAF8F4]/60 tabular-nums"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReportDate(todayIso())}
                disabled={isToday}
                disabledReason="Vous consultez déjà le rapport du jour"
                className="border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]"
              >
                Aujourd&apos;hui
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Imprimer
            </Button>
          </div>

          {/* Bandeau grand total journalier */}
          <div className="relative overflow-hidden rounded-xl border border-[#1E2D6B]/20 bg-[#1E2D6B] px-5 py-4 text-[#FAF8F4] shadow-xs">
            <div
              className="absolute inset-x-0 top-0 h-0.5 bg-[#C29B59]"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#7B5E2A] uppercase">
                  Rapport journalier · {formatDateFr(reportDate)}
                </p>
                <p className="mt-1 text-xs text-[#FAF8F4]/80 tabular-nums">
                  {reportSummary.activeChargesCount} note
                  {reportSummary.activeChargesCount > 1 ? 's' : ''} active
                  {reportSummary.activeChargesCount > 1 ? 's' : ''} ·{' '}
                  {reportSummary.billedRoomsCount} chambre
                  {reportSummary.billedRoomsCount > 1 ? 's' : ''} facturée
                  {reportSummary.billedRoomsCount > 1 ? 's' : ''}
                  {reportSummary.cancelledChargesCount > 0
                    ? ` · ${reportSummary.cancelledChargesCount} annulée${reportSummary.cancelledChargesCount > 1 ? 's' : ''}`
                    : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#FAF8F4]/75">
                  Total du jour (net)
                </p>
                <p
                  data-testid="daily-grand-total"
                  className="font-serif text-2xl font-semibold tracking-tight text-white tabular-nums"
                >
                  {formatMad(reportSummary.totalAmount)}
                </p>
              </div>
            </div>
          </div>

          {reportError && (
            <p
              role="alert"
              className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-sm text-[#8F241D]"
            >
              {reportError}
            </p>
          )}

          {reportLoading ? (
            <p className="text-sm text-[#535C6E]">Chargement…</p>
          ) : report.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E6E0D4] bg-white p-8 text-center">
              <p className="text-sm text-[#535C6E]">
                Aucune note restaurant enregistrée ce jour-là.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {report.map((room) => {
                const roomActiveCharges = room.charges.filter(
                  (c) => !c.annulee,
                );
                const roomSubtotal = roomActiveCharges.reduce((sum, c) => {
                  const val = Number(c.montant);
                  return sum + (Number.isFinite(val) ? val : 0);
                }, 0);

                return (
                  <section
                    key={room.stayId}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs"
                  >
                    <header className="flex items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center rounded-lg bg-[#1E2D6B] px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
                          Chambre {room.roomNumber}
                        </span>
                        <span className="text-xs text-[#535C6E] tabular-nums">
                          {roomActiveCharges.length} note
                          {roomActiveCharges.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[10px] tracking-wide text-[#535C6E] uppercase">
                          Sous-total
                        </span>
                        <span className="font-serif text-sm font-semibold text-[#141C2F] tabular-nums">
                          {formatMad(roomSubtotal)}
                        </span>
                      </div>
                    </header>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E6E0D4]/70 text-[11px] font-medium text-[#535C6E]">
                            <th className="px-4 py-2 font-medium">Heure</th>
                            <th className="px-2 py-2 font-medium">Libellé</th>
                            <th className="px-2 py-2 text-right font-medium">
                              Montant
                            </th>
                            <th className="px-4 py-2 text-right font-medium print:hidden">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4]/60">
                          {room.charges.map((charge) => (
                            <tr
                              key={charge.id}
                              className={
                                charge.annulee
                                  ? 'bg-[#FAF8F4]/50 text-[#535C6E]'
                                  : 'hover:bg-[#FAF8F4]/40'
                              }
                            >
                              <td className="px-4 py-2.5 whitespace-nowrap text-[#535C6E] tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Clock
                                    className="size-3 text-[#C29B59]"
                                    aria-hidden="true"
                                  />
                                  {formatTime(charge.createdAt)}
                                </span>
                              </td>
                              <td
                                className={`px-2 py-2.5 font-medium ${
                                  charge.annulee
                                    ? 'text-[#535C6E] line-through'
                                    : 'text-[#141C2F]'
                                }`}
                              >
                                {charge.libelle}
                              </td>
                              <td
                                className={`px-2 py-2.5 text-right font-medium whitespace-nowrap tabular-nums ${
                                  charge.annulee
                                    ? 'text-[#535C6E] line-through'
                                    : 'text-[#141C2F]'
                                }`}
                              >
                                {formatMad(charge.montant)}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap print:hidden">
                                {charge.annulee ? (
                                  <Badge variant="secondary">Annulée</Badge>
                                ) : (
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="outline"
                                    className="border-[#E6E0D4] text-[#1E2D6B] hover:border-[#C29B59]"
                                    onClick={() =>
                                      setCorrectingCharge({
                                        stayId: room.stayId,
                                        charge,
                                      })
                                    }
                                  >
                                    Corriger
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </TabsPanel>
      </Tabs>

      {chargingStay && (
        <AddChargeForm
          open
          stay={chargingStay}
          onClose={() => setChargingStay(null)}
          onDone={async () => {
            setChargingStay(null);
            await Promise.all([
              refetchStays(),
              refetchTodayReport(),
              view === 'rapport'
                ? refetchReport(reportDate)
                : Promise.resolve(),
            ]);
          }}
        />
      )}

      {correctingCharge && (
        <CorrectChargeForm
          open
          charge={correctingCharge.charge}
          onClose={() => setCorrectingCharge(null)}
          onDone={async () => {
            setCorrectingCharge(null);
            await Promise.all([
              refetchReport(reportDate),
              reportDate !== todayIso()
                ? refetchTodayReport()
                : Promise.resolve(),
            ]);
          }}
        />
      )}
    </div>
  );
}

interface AddChargeFormProps {
  open: boolean;
  stay: RestaurantStayInHouse;
  onClose: () => void;
  onDone: () => void;
}

function AddChargeForm({ open, stay, onClose, onDone }: AddChargeFormProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<CatalogFilterId>('toutes');
  const [selectedItems, setSelectedItems] = useState<
    Record<string, SelectedCatalogEntry>
  >({});
  const [extraLibelle, setExtraLibelle] = useState('');
  const [extraUnitPrice, setExtraUnitPrice] = useState('');
  const [extraQuantity, setExtraQuantity] = useState(1);
  const [commentaire, setCommentaire] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleCatalogItem = useCallback((item: RestaurantCatalogItem) => {
    setSelectedItems((prev) => {
      if (prev[item.id]) {
        const next = { ...prev };
        delete next[item.id];
        return next;
      }
      return {
        ...prev,
        [item.id]: {
          quantity: 1,
          unitPrice: String(item.defaultPrice),
        },
      };
    });
  }, []);

  const quickSelectCatalogItem = useCallback((itemId: string) => {
    if (!itemId) return;
    const item = RESTAURANT_CATALOG.find((entry) => entry.id === itemId);
    if (!item) return;
    setSelectedItems((prev) => {
      const existing = prev[item.id];
      if (existing) {
        return {
          ...prev,
          [item.id]: {
            ...existing,
            quantity: existing.quantity + 1,
          },
        };
      }
      return {
        ...prev,
        [item.id]: {
          quantity: 1,
          unitPrice: String(item.defaultPrice),
        },
      };
    });
  }, []);

  const updateItemQuantity = useCallback((itemId: string, delta: number) => {
    setSelectedItems((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      const nextQty = Math.max(1, existing.quantity + delta);
      return {
        ...prev,
        [itemId]: { ...existing, quantity: nextQty },
      };
    });
  }, []);

  const updateItemUnitPrice = useCallback((itemId: string, price: string) => {
    setSelectedItems((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: { ...existing, unitPrice: price },
      };
    });
  }, []);

  const removeCatalogItem = useCallback((itemId: string) => {
    setSelectedItems((prev) => {
      if (!prev[itemId]) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const clearExtra = useCallback(() => {
    setExtraLibelle('');
    setExtraUnitPrice('');
    setExtraQuantity(1);
  }, []);

  const {
    pendingLines,
    grandTotal,
    hasInvalidCatalogPrice,
    isExtraIncomplete,
    extraErrorHint,
    selectedCountByCategory,
    hasValidExtra,
  } = useMemo(() => {
    const lines: PendingChargeLine[] = [];
    let invalidCatalog = false;
    const countsByCat: Record<CatalogCategoryId, number> = {
      boissons: 0,
      repas: 0,
      snack: 0,
    };

    for (const item of RESTAURANT_CATALOG) {
      const entry = selectedItems[item.id];
      if (!entry) continue;
      countsByCat[item.category] += 1;
      const unit = Number(entry.unitPrice);
      const validPrice = Number.isFinite(unit) && unit > 0;
      if (!validPrice) {
        invalidCatalog = true;
        continue;
      }
      const total = entry.quantity * unit;
      lines.push({
        key: `catalog:${item.id}`,
        label: item.label,
        chargeLabel:
          entry.quantity > 1 ? `${entry.quantity} × ${item.label}` : item.label,
        quantity: entry.quantity,
        unitPrice: unit,
        total,
        source: 'catalog',
        catalogId: item.id,
      });
    }

    const trimmedExtra = extraLibelle.trim();
    const trimmedPrice = extraUnitPrice.trim();
    const hasExtraInput = Boolean(trimmedExtra || trimmedPrice);
    const extraUnitNum = Number(extraUnitPrice);
    const extraPriceValid = Number.isFinite(extraUnitNum) && extraUnitNum > 0;
    const validExtra = Boolean(
      trimmedExtra && extraPriceValid && extraQuantity >= 1,
    );
    const extraIncomplete = hasExtraInput && !validExtra;

    let hint: string | undefined;
    if (extraIncomplete) {
      hint = !trimmedExtra
        ? "Renseignez le libellé de l'extra libre"
        : "Saisissez un montant unitaire strictement positif pour l'extra libre";
    }

    if (validExtra) {
      const extraTotal = extraQuantity * extraUnitNum;
      lines.push({
        key: 'extra:custom',
        label: trimmedExtra,
        chargeLabel:
          extraQuantity > 1
            ? `${extraQuantity} × ${trimmedExtra}`
            : trimmedExtra,
        quantity: extraQuantity,
        unitPrice: extraUnitNum,
        total: extraTotal,
        source: 'extra',
      });
    }

    const totalAmount = lines.reduce((sum, line) => sum + line.total, 0);

    return {
      pendingLines: lines,
      grandTotal: totalAmount,
      hasInvalidCatalogPrice: invalidCatalog,
      isExtraIncomplete: extraIncomplete,
      extraErrorHint: hint,
      selectedCountByCategory: countsByCat,
      hasValidExtra: validExtra,
    };
  }, [selectedItems, extraLibelle, extraUnitPrice, extraQuantity]);

  const canSubmit =
    pendingLines.length > 0 && !hasInvalidCatalogPrice && !isExtraIncomplete;

  const submitDisabledReason = hasInvalidCatalogPrice
    ? 'Vérifiez le prix unitaire des articles cochés (montant strictement positif)'
    : isExtraIncomplete
      ? extraErrorHint
      : pendingLines.length === 0
        ? 'Cochez au moins un article ou saisissez un extra libre'
        : undefined;

  const visibleCategories = useMemo(() => {
    if (selectedCategory === 'extra') return [];
    if (selectedCategory === 'toutes') return CATALOG_CATEGORIES;
    return CATALOG_CATEGORIES.filter((cat) => cat.id === selectedCategory);
  }, [selectedCategory]);

  const showExtraSection =
    selectedCategory === 'toutes' || selectedCategory === 'extra';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const trimmedComment = commentaire.trim() || undefined;
      for (const line of pendingLines) {
        await addRestaurantCharge({
          stayId: stay.stayId,
          libelle: line.chargeLabel,
          montant: line.total.toFixed(2),
          commentaire: trimmedComment,
        });
      }

      if (pendingLines.length === 1) {
        const only = pendingLines[0];
        toastManager.add({
          title: 'Note restaurant ajoutée',
          description: `Chambre ${stay.roomNumber} — ${only.chargeLabel}, ${formatMad(only.total)}`,
          type: 'success',
        });
      } else {
        toastManager.add({
          title: `${pendingLines.length} notes restaurant ajoutées`,
          description: `Chambre ${stay.roomNumber} (${stay.guestName}) — Total ${formatMad(grandTotal)}`,
          type: 'success',
        });
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Note restaurant & Extras — Chambre ${stay.roomNumber} (${stay.guestName})`}
      description="Cochez un ou plusieurs articles du catalogue 100 % Halal ou saisissez un extra libre."
      size="2xl"
      className="max-h-[90dvh]"
      onSubmit={handleSubmit}
      cancelLabel="Annuler"
      submitLabel="Ajouter au folio"
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      {/* Filtres par catégorie (puces + liste déroulante) & sélection rapide */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3">
        <div
          role="group"
          aria-label="Filtrer par catégorie"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATALOG_FILTERS.map((filter) => {
            const isActive = selectedCategory === filter.id;
            const badgeCount =
              filter.id === 'toutes'
                ? pendingLines.length
                : filter.id === 'extra'
                  ? hasValidExtra
                    ? 1
                    : 0
                  : selectedCountByCategory[filter.id];

            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelectedCategory(filter.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white shadow-xs'
                    : 'border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]'
                }`}
              >
                <span>{filter.label}</span>
                {badgeCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#C29B59] text-[#141C2F]'
                        : 'bg-[#1E2D6B]/10 text-[#1E2D6B]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor="categoryFilter"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Catégorie
            </Label>
            <select
              id="categoryFilter"
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as CatalogFilterId)
              }
              className="h-9 rounded-lg border border-[#E6E0D4] bg-white px-2.5 text-xs font-medium text-[#141C2F] focus:border-[#1E2D6B] focus:outline-none"
            >
              {CATALOG_FILTERS.map((filter) => (
                <option key={filter.id} value={filter.id}>
                  {filter.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor="quickAddArticle"
              className="text-[11px] font-medium text-[#535C6E]"
            >
              Sélection rapide d&apos;un article
            </Label>
            <select
              id="quickAddArticle"
              value=""
              onChange={(e) => quickSelectCatalogItem(e.target.value)}
              className="h-9 rounded-lg border border-[#E6E0D4] bg-white px-2.5 text-xs text-[#141C2F] focus:border-[#1E2D6B] focus:outline-none"
            >
              <option value="">+ Ajouter un article depuis la liste…</option>
              {CATALOG_CATEGORIES.map((category) => (
                <optgroup key={category.id} label={category.label}>
                  {RESTAURANT_CATALOG.filter(
                    (item) => item.category === category.id,
                  ).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label} — {item.defaultPrice} MAD
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Catalogue par catégories avec cases à cocher, quantité +/- et prix unitaire modifiable */}
      {visibleCategories.length > 0 && (
        <div className="flex flex-col gap-3">
          {visibleCategories.map((category) => {
            const items = RESTAURANT_CATALOG.filter(
              (item) => item.category === category.id,
            );
            return (
              <fieldset
                key={category.id}
                className="flex flex-col gap-2 rounded-xl border border-[#E6E0D4] bg-white p-3"
              >
                <legend className="flex items-center gap-1.5 px-1.5 text-xs font-semibold tracking-wide text-[#1E2D6B] uppercase">
                  <Coffee
                    className="size-3.5 text-[#C29B59]"
                    aria-hidden="true"
                  />
                  <span>{category.label}</span>
                </legend>

                <div className="flex flex-col divide-y divide-[#E6E0D4]/60">
                  {items.map((item) => {
                    const entry = selectedItems[item.id];
                    const isChecked = Boolean(entry);
                    const numericUnit = entry ? Number(entry.unitPrice) : 0;
                    const isPriceValid =
                      Number.isFinite(numericUnit) && numericUnit > 0;
                    const lineSubtotal =
                      isChecked && isPriceValid
                        ? entry.quantity * numericUnit
                        : 0;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-2.5 py-2 first:pt-1 last:pb-1 transition-colors ${
                          isChecked ? 'rounded-lg bg-[#FAF8F4] px-2 -mx-1' : ''
                        }`}
                      >
                        <label
                          htmlFor={`catalog-${item.id}`}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-[#141C2F]"
                        >
                          <input
                            id={`catalog-${item.id}`}
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCatalogItem(item)}
                            className="size-4 shrink-0 rounded border-[#C29B59] accent-[#1E2D6B]"
                          />
                          <span
                            className={`truncate ${
                              isChecked ? 'font-semibold text-[#1E2D6B]' : ''
                            }`}
                          >
                            {item.label}
                          </span>
                        </label>

                        {isChecked && entry ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Contrôle quantité +/- */}
                            <div className="inline-flex items-center rounded-lg border border-[#E6E0D4] bg-white">
                              <button
                                type="button"
                                aria-label={`Diminuer la quantité de ${item.label}`}
                                onClick={() => updateItemQuantity(item.id, -1)}
                                disabled={entry.quantity <= 1}
                                className="flex size-7 items-center justify-center text-[#141C2F] hover:bg-[#FAF8F4] disabled:opacity-40"
                              >
                                <Minus className="size-3" aria-hidden="true" />
                              </button>
                              <span
                                data-testid={`qty-${item.id}`}
                                className="min-w-7 px-1 text-center text-xs font-semibold text-[#141C2F] tabular-nums"
                              >
                                {entry.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Augmenter la quantité de ${item.label}`}
                                onClick={() => updateItemQuantity(item.id, 1)}
                                className="flex size-7 items-center justify-center text-[#141C2F] hover:bg-[#FAF8F4]"
                              >
                                <Plus className="size-3" aria-hidden="true" />
                              </button>
                            </div>

                            {/* Prix unitaire modifiable */}
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min="0.01"
                                step="0.01"
                                aria-label={`Prix unitaire (MAD) — ${item.label}`}
                                value={entry.unitPrice}
                                onChange={(e) =>
                                  updateItemUnitPrice(item.id, e.target.value)
                                }
                                className={`h-7 w-20 px-2 text-right text-xs tabular-nums ${
                                  !isPriceValid
                                    ? 'border-[#C94A4A] bg-[#FDECEB]/40'
                                    : 'border-[#E6E0D4] bg-white'
                                }`}
                              />
                              <span className="text-[11px] text-[#535C6E]">
                                MAD
                              </span>
                            </div>

                            {/* Sous-total ligne */}
                            <span className="min-w-20 text-right text-xs font-semibold text-[#1E2D6B] tabular-nums">
                              {isPriceValid ? formatMad(lineSubtotal) : '—'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-[#535C6E] tabular-nums">
                            {item.defaultPrice} MAD
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      )}

      {/* Section Autre / Extra libre */}
      {showExtraSection && (
        <fieldset className="flex flex-col gap-3 rounded-xl border border-[#C29B59]/50 bg-[#FAF8F4]/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <legend className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#1E2D6B] uppercase">
              <Sparkles
                className="size-3.5 text-[#C29B59]"
                aria-hidden="true"
              />
              <span>Autre / Extra libre</span>
            </legend>
            {(extraLibelle.trim() || extraUnitPrice.trim()) && (
              <button
                type="button"
                onClick={clearExtra}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#535C6E] hover:text-[#8F241D]"
              >
                <Trash2 className="size-3" aria-hidden="true" />
                Effacer
              </button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-12">
            <div className="flex flex-col gap-1 sm:col-span-6">
              <Label htmlFor="extraLibelle" className="text-xs text-[#535C6E]">
                Libellé de l&apos;extra
              </Label>
              <Input
                id="extraLibelle"
                value={extraLibelle}
                onChange={(e) => setExtraLibelle(e.target.value)}
                placeholder="Ex. Room Service plateau marocain, Gâteau…"
                className="bg-white text-sm"
              />
            </div>

            <div className="flex flex-col gap-1 sm:col-span-3">
              <Label htmlFor="extraMontant" className="text-xs text-[#535C6E]">
                Prix unitaire (MAD)
              </Label>
              <Input
                id="extraMontant"
                type="number"
                min="0.01"
                step="0.01"
                value={extraUnitPrice}
                onChange={(e) => setExtraUnitPrice(e.target.value)}
                placeholder="0.00"
                className="bg-white text-sm tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1 sm:col-span-3">
              <Label htmlFor="extraQuantite" className="text-xs text-[#535C6E]">
                Quantité
              </Label>
              <div className="inline-flex h-9 items-center justify-between rounded-lg border border-[#E6E0D4] bg-white px-1">
                <button
                  type="button"
                  aria-label="Diminuer la quantité de l'extra libre"
                  onClick={() => setExtraQuantity((q) => Math.max(1, q - 1))}
                  disabled={extraQuantity <= 1}
                  className="flex size-7 items-center justify-center rounded text-[#141C2F] hover:bg-[#FAF8F4] disabled:opacity-40"
                >
                  <Minus className="size-3.5" aria-hidden="true" />
                </button>
                <input
                  id="extraQuantite"
                  type="number"
                  min={1}
                  step={1}
                  value={extraQuantity}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    setExtraQuantity(
                      Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
                    );
                  }}
                  className="w-10 bg-transparent text-center text-xs font-semibold text-[#141C2F] tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Augmenter la quantité de l'extra libre"
                  onClick={() => setExtraQuantity((q) => q + 1)}
                  className="flex size-7 items-center justify-center rounded text-[#141C2F] hover:bg-[#FAF8F4]"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {isExtraIncomplete && extraErrorHint && (
            <p className="text-xs font-medium text-[#8F241D]">
              {extraErrorHint}
            </p>
          )}
        </fieldset>
      )}

      {/* Commentaire optionnel */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="commentaire" className="text-xs text-[#535C6E]">
          Commentaire (optionnel)
        </Label>
        <Input
          id="commentaire"
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          placeholder="Ex. Table terrasse, sans sucre, allergie noix…"
        />
      </div>

      {/* Récapitulatif clair de la note */}
      <div
        data-testid="charge-amount-preview"
        className="flex flex-col gap-2.5 rounded-xl border border-[#1E2D6B]/25 bg-[#FAF8F4] px-4 py-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] pb-2">
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              Récapitulatif de la note
            </span>
            <span className="text-xs font-medium text-[#141C2F]">
              Chambre{' '}
              <span className="font-semibold tabular-nums">
                {stay.roomNumber}
              </span>{' '}
              · {stay.guestName}
            </span>
          </div>
          <Badge
            variant="secondary"
            className="border border-[#C29B59]/40 bg-white text-[11px] font-medium text-[#1E2D6B] tabular-nums"
          >
            {pendingLines.length} article{pendingLines.length > 1 ? 's' : ''}
          </Badge>
        </div>

        {pendingLines.length === 0 ? (
          <p className="text-xs text-[#535C6E]">
            Aucun article sélectionné. Cochez un ou plusieurs articles ci-dessus
            ou renseignez un extra libre.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-xs">
            {pendingLines.map((line) => (
              <li
                key={line.key}
                className="flex items-center justify-between gap-2 text-[#141C2F]"
              >
                <span className="min-w-0 flex-1 truncate font-medium">
                  {line.chargeLabel}
                  <span className="ml-1.5 text-[11px] font-normal text-[#535C6E] tabular-nums">
                    ({formatMad(line.unitPrice)} / u)
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#1E2D6B] tabular-nums">
                    {formatMad(line.total)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Retirer ${line.label}`}
                    onClick={() =>
                      line.source === 'catalog' && line.catalogId
                        ? removeCatalogItem(line.catalogId)
                        : clearExtra()
                    }
                    className="rounded p-0.5 text-[#535C6E] hover:bg-[#E6E0D4]/60 hover:text-[#8F241D]"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between border-t border-[#E6E0D4] pt-2">
          <span className="text-xs font-semibold text-[#141C2F]">
            Total TTC à imputer
          </span>
          <span
            className={`font-serif text-lg font-semibold tabular-nums ${
              grandTotal > 0 ? 'text-[#1E2D6B]' : 'text-[#535C6E]'
            }`}
          >
            {formatMad(grandTotal)}
          </span>
        </div>
      </div>
    </FormModal>
  );
}

interface CorrectChargeFormProps {
  open: boolean;
  charge: RestaurantDailyReportRoom['charges'][number];
  onClose: () => void;
  onDone: () => void;
}

// RD-F11-02 — jamais de mutation directe : le motif justifie l'écart avec
// la note initiale (annulation soft + recréation côté backend), même
// discipline que la correction de ligne de folio EXTRA (BillingTabContent).
function CorrectChargeForm({
  open,
  charge,
  onClose,
  onDone,
}: CorrectChargeFormProps) {
  const [libelle, setLibelle] = useState(charge.libelle);
  const [montant, setMontant] = useState(charge.montant);
  const [commentaire, setCommentaire] = useState('');
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numericAmount = Number(montant);
  const hasValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const canSubmit = Boolean(
    libelle.trim() && hasValidAmount && motif.length >= 10,
  );
  const submitDisabledReason = !libelle.trim()
    ? 'Renseignez le libellé de la note'
    : !hasValidAmount
      ? 'Saisissez un montant strictement positif'
      : motif.length < 10
        ? "Saisissez un motif d'au moins 10 caractères"
        : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await updateRestaurantCharge(charge.id, {
        libelle,
        montant,
        commentaire: commentaire || undefined,
        motif,
      });
      toastManager.add({
        title: 'Note restaurant corrigée',
        description: `${libelle} — ${formatMad(montant)}`,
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
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Corriger la note — ${charge.libelle}`}
      description="La note initiale sera annulée et remplacée avec traçabilité du motif."
      onSubmit={handleSubmit}
      cancelLabel="Annuler"
      submitLabel="Corriger"
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="correctLibelle">Libellé</Label>
        <Input
          id="correctLibelle"
          value={libelle}
          onChange={(e) => setLibelle(e.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="correctMontant">Montant (MAD)</Label>
        <Input
          id="correctMontant"
          type="number"
          min="0.01"
          step="0.01"
          value={montant}
          onChange={(e) => setMontant(e.target.value)}
          className="tabular-nums"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="correctCommentaire">Commentaire (optionnel)</Label>
        <Input
          id="correctCommentaire"
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="correctMotif">
          Motif de la correction (≥ 10 caractères)
        </Label>
        <Input
          id="correctMotif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Erreur de saisie sur le montant initial"
          required
        />
      </div>
    </FormModal>
  );
}
