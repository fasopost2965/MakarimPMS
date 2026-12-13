import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BedDouble,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Globe,
  IdCard,
  Mail,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createGuest,
  getGuest,
  getGuestFactures,
  getGuestHistorique,
  searchGuests,
  updateGuest,
  updateGuestCategorie,
} from '../api';
import type {
  CategorieClient,
  CreateGuestInput,
  Guest,
  GuestInvoice,
  GuestStayHistorique,
} from '../types';
import { useDuplicateWarning } from '../useDuplicateWarning';

type CategoryFilter = 'ALL' | CategorieClient;

const GUESTS_PAGE_SIZE = 25;

const CATEGORIES: CategorieClient[] = [
  'STANDARD',
  'VIP',
  'ENTREPRISE',
  'AGENCE',
  'BLACKLIST',
];

const CATEGORIE_LABEL: Record<CategorieClient, string> = {
  STANDARD: 'Standard',
  VIP: 'VIP',
  ENTREPRISE: 'Entreprise',
  AGENCE: 'Agence',
  BLACKLIST: 'Liste noire',
};

const CATEGORIE_BADGE_VARIANT: Record<
  CategorieClient,
  'outline' | 'warning' | 'brand' | 'info' | 'destructive'
> = {
  STANDARD: 'outline',
  VIP: 'warning',
  ENTREPRISE: 'brand',
  AGENCE: 'info',
  BLACKLIST: 'destructive',
};

function getGuestInitials(nom: string, prenom: string) {
  const first = prenom.trim().charAt(0);
  const last = nom.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || '?';
}

function formatClientDepuis(createdAt: string) {
  return new Date(createdAt).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });
}

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('fr-FR');
}

function dateOnlyTimestamp(value: string) {
  const timestamp = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function countStayNights(stay: GuestStayHistorique) {
  const start = dateOnlyTimestamp(stay.dateCheckin);
  const end = dateOnlyTimestamp(
    stay.dateCheckoutReelle ?? stay.dateCheckoutPrevue,
  );
  if (start === null || end === null || end < start) return 0;
  return Math.round((end - start) / 86_400_000);
}

function countNights(stays: GuestStayHistorique[]) {
  return stays.reduce((total, stay) => total + countStayNights(stay), 0);
}

function getLastStayDate(stays: GuestStayHistorique[]) {
  const timestamps = stays
    .map((stay) => ({
      timestamp: dateOnlyTimestamp(stay.dateCheckin),
      value: stay.dateCheckin,
    }))
    .filter(
      (entry): entry is { timestamp: number; value: string } =>
        entry.timestamp !== null,
    );
  if (timestamps.length === 0) return null;
  return timestamps.reduce((latest, current) =>
    current.timestamp > latest.timestamp ? current : latest,
  ).value;
}

function getTotalFacture(invoices: GuestInvoice[]) {
  return invoices.reduce((total, invoice) => {
    if (invoice.statut !== 'EMISE') return total;
    const amount = Number(invoice.montantTotal);
    return Number.isFinite(amount) ? total + amount : total;
  }, 0);
}

function formatAmount(value: number) {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export interface GuestNavigationIntent {
  entityType?: string;
  entityId?: number;
  nonce?: number;
}

interface GuestsPageProps {
  navigationIntent?: GuestNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}

// Écran CRM Clients 360° (Direction 1 — Makarim Palace) : recherche, filtres
// par catégorie, fiche 360° (monogramme, coordonnées, indicateurs factuels,
// préférences, frise d'historique des séjours, factures) et changement de
// catégorie tracé dans GuestCategoryLog côté backend.
export function GuestsPage({
  navigationIntent,
  onClearNavigationIntent,
}: GuestsPageProps = {}) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [page, setPage] = useState(1);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Guest | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const refetch = useCallback(async (q: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      setGuests(await searchGuests(q || undefined));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refetch(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, refetch]);

  useEffect(() => {
    if (
      !navigationIntent ||
      navigationIntent.entityType !== 'guest' ||
      typeof navigationIntent.entityId !== 'number'
    ) {
      return;
    }

    const targetId = navigationIntent.entityId;
    const existing = guests.find((g) => g.id === targetId);
    if (existing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCategoryFilter('ALL');
      setSelected(existing);
      onClearNavigationIntent?.();
      return;
    }

    if (loading) return;

    let cancelled = false;
    void getGuest(targetId)
      .then((loaded) => {
        if (cancelled) return;
        setGuests((prev) =>
          prev.some((g) => g.id === loaded.id) ? prev : [loaded, ...prev],
        );
        setCategoryFilter('ALL');
        setSelected(loaded);
        onClearNavigationIntent?.();
      })
      .catch(() => {
        if (!cancelled) {
          onClearNavigationIntent?.();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigationIntent, guests, loading, onClearNavigationIntent]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategorieClient, number> = {
      STANDARD: 0,
      VIP: 0,
      ENTREPRISE: 0,
      AGENCE: 0,
      BLACKLIST: 0,
    };
    for (const g of guests) {
      counts[g.categorie] += 1;
    }
    return counts;
  }, [guests]);

  const regularCount =
    categoryCounts.STANDARD + categoryCounts.ENTREPRISE + categoryCounts.AGENCE;

  const filteredGuests = useMemo(() => {
    if (categoryFilter === 'ALL') return guests;
    return guests.filter((g) => g.categorie === categoryFilter);
  }, [guests, categoryFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredGuests.length / GUESTS_PAGE_SIZE),
  );
  const currentPage = Math.min(page, totalPages);

  const paginatedGuests = useMemo(() => {
    const start = (currentPage - 1) * GUESTS_PAGE_SIZE;
    return filteredGuests.slice(start, start + GUESTS_PAGE_SIZE);
  }, [filteredGuests, currentPage]);

  const rangeStart =
    filteredGuests.length === 0 ? 0 : (currentPage - 1) * GUESTS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(
    currentPage * GUESTS_PAGE_SIZE,
    filteredGuests.length,
  );

  const hasActiveFilters = query.trim().length > 0 || categoryFilter !== 'ALL';

  function handleResetFilters() {
    setQuery('');
    setCategoryFilter('ALL');
    setPage(1);
  }

  async function handleCreate(input: CreateGuestInput) {
    setCreateError(null);
    setCreating(true);
    try {
      await createGuest(input);
      setCreateOpen(false);
      await refetch(query);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setCreating(false);
    }
  }

  function handleGuestUpdated(updated: Guest) {
    setSelected(updated);
    setGuests((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto p-4 sm:p-6">
      {/* En-tête Palace */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
            Répertoire Clients · Relation &amp; Fidélité
          </span>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
            Clients 360° · CRM
          </h1>
          <p className="text-xs text-[#535C6E]">
            Fiches clients unifiées, historique des séjours, préférences et
            catégorisation CRM auditée.
          </p>
        </div>

        <Button
          size="sm"
          className="w-full sm:w-auto"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-4" />+ Nouveau client
        </Button>
      </div>

      {/* Bandeau KPI Palace */}
      <div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Synthèse CRM clients"
      >
        {loading && guests.length === 0 ? (
          Array.from({ length: 4 }, (_, index) => (
            <KpiCardSkeleton
              key={index}
              className="border-[#E6E0D4] bg-white"
            />
          ))
        ) : (
          <>
            <KpiCard
              label="Total clients"
              value={guests.length}
              hint="Fiches dans la sélection"
              icon={Users}
              tone="primary"
              onClick={() => {
                setCategoryFilter('ALL');
                setPage(1);
              }}
              className={`border-[#E6E0D4] bg-white ${
                categoryFilter === 'ALL'
                  ? 'border-[#1E2D6B] ring-1 ring-[#1E2D6B]/15'
                  : ''
              }`}
            />
            <KpiCard
              label="Clients VIP"
              value={categoryCounts.VIP}
              hint="Accueil & attentions Palace"
              icon={Crown}
              tone="warning"
              onClick={() => {
                setCategoryFilter((prev) => (prev === 'VIP' ? 'ALL' : 'VIP'));
                setPage(1);
              }}
              className={`border-[#C29B59]/50 bg-white [&>div>p]:text-[#9A7738] [&>div>span]:bg-[#C29B59]/15 [&>div>span]:text-[#C29B59] ${
                categoryFilter === 'VIP'
                  ? 'border-[#C29B59] ring-1 ring-[#C29B59]/30'
                  : ''
              }`}
            />
            <KpiCard
              label="Clients réguliers"
              value={regularCount}
              hint="Standard, Entreprise & Agence"
              icon={UserCheck}
              tone="neutral"
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="Liste noire"
              value={categoryCounts.BLACKLIST}
              hint={
                categoryCounts.BLACKLIST > 0
                  ? 'Blocage actif au check-in'
                  : 'Aucun blocage actif'
              }
              icon={ShieldAlert}
              tone={categoryCounts.BLACKLIST > 0 ? 'danger' : 'neutral'}
              onClick={() => {
                setCategoryFilter((prev) =>
                  prev === 'BLACKLIST' ? 'ALL' : 'BLACKLIST',
                );
                setPage(1);
              }}
              className={`border-[#E6E0D4] bg-white ${
                categoryFilter === 'BLACKLIST'
                  ? 'border-destructive ring-destructive/20 ring-1'
                  : ''
              }`}
            />
          </>
        )}
      </div>

      {/* Barre de recherche & filtres par catégorie */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full max-w-lg">
            <Label htmlFor="guest-search" className="sr-only">
              Rechercher un client
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[#535C6E]" />
              <Input
                id="guest-search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Rechercher un client (nom, téléphone, pièce d'identité…)"
                className="border-[#E6E0D4] bg-[#FAF8F4]/50 pr-9 pl-9 focus-visible:bg-white"
              />
              {query && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                  }}
                  aria-label="Vider le champ de recherche"
                >
                  <X />
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <p
              className="text-xs text-[#535C6E] tabular-nums"
              aria-live="polite"
            >
              {loading
                ? 'Recherche en cours…'
                : `${filteredGuests.length} client${filteredGuests.length > 1 ? 's' : ''} affiché${filteredGuests.length > 1 ? 's' : ''}`}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              disabledReason="Aucun filtre ni recherche actif"
            >
              <RotateCcw className="size-3.5" />
              Réinitialiser
            </Button>
          </div>
        </div>

        {/* Pastilles de filtre par catégorie */}
        <div
          className="flex flex-wrap items-center gap-1.5 border-t border-[#E6E0D4]/70 pt-3"
          role="group"
          aria-label="Filtrer par catégorie CRM"
        >
          <CategoryFilterPill
            label="Tous"
            count={guests.length}
            active={categoryFilter === 'ALL'}
            onClick={() => {
              setCategoryFilter('ALL');
              setPage(1);
            }}
          />
          {CATEGORIES.map((cat) => (
            <CategoryFilterPill
              key={cat}
              label={CATEGORIE_LABEL[cat]}
              count={categoryCounts[cat]}
              active={categoryFilter === cat}
              accent={
                cat === 'VIP' ? 'gold' : cat === 'BLACKLIST' ? 'danger' : 'navy'
              }
              onClick={() => {
                setCategoryFilter(cat);
                setPage(1);
              }}
            />
          ))}
        </div>
      </div>

      {loadError && (
        <ErrorState
          title="Impossible de charger les clients"
          description={loadError}
          onRetry={() => void refetch(query)}
        />
      )}

      {/* Disposition maître-détail à scroll indépendant sur desktop (empilée avant xl) */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:h-[calc(100vh-290px)] lg:min-h-[520px] lg:overflow-hidden xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Colonne gauche : liste clients avec scroll interne & pagination */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4]/95 px-3.5 py-2.5 backdrop-blur-xs">
            <span className="text-xs font-medium text-[#535C6E] tabular-nums">
              {loading
                ? 'Chargement…'
                : filteredGuests.length === 0
                  ? 'Aucun client à afficher'
                  : `Affichage ${rangeStart}–${rangeEnd} sur ${filteredGuests.length} client${filteredGuests.length > 1 ? 's' : ''}`}
            </span>
            {!loading && filteredGuests.length > 0 && (
              <span className="text-[11px] font-semibold text-[#1E2D6B] tabular-nums">
                Page {currentPage} / {totalPages}
              </span>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 lg:overflow-y-auto">
            {loading ? (
              Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-[72px] w-full rounded-xl" />
              ))
            ) : filteredGuests.length === 0 ? (
              <EmptyState
                icon={<UserRound />}
                title={
                  query || categoryFilter !== 'ALL'
                    ? 'Aucun client trouvé'
                    : 'Aucun client enregistré'
                }
                description={
                  query
                    ? 'Modifiez ou effacez les termes de votre recherche.'
                    : categoryFilter !== 'ALL'
                      ? 'Aucun client ne correspond à cette catégorie CRM.'
                      : 'Créez une première fiche client pour commencer.'
                }
                action={
                  query
                    ? {
                        label: 'Effacer la recherche',
                        onClick: () => {
                          setQuery('');
                          setPage(1);
                        },
                      }
                    : categoryFilter !== 'ALL'
                      ? {
                          label: 'Réinitialiser',
                          onClick: () => {
                            setCategoryFilter('ALL');
                            setPage(1);
                          },
                        }
                      : {
                          label: 'Nouveau client',
                          onClick: () => setCreateOpen(true),
                        }
                }
                className="rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/40 py-8"
              />
            ) : (
              paginatedGuests.map((guest) => {
                const isSelected = selected?.id === guest.id;
                const isVip = guest.categorie === 'VIP';
                return (
                  <button
                    key={guest.id}
                    type="button"
                    onClick={() => setSelected(guest)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 ${
                      isSelected
                        ? 'border-[#1E2D6B] bg-[#FAF8F4] shadow-[0_6px_18px_-10px_rgba(30,45,107,0.28)] ring-1 ring-[#1E2D6B]/15'
                        : 'border-[#E6E0D4] bg-white hover:border-[#C29B59]/70 hover:bg-[#FAF8F4]/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex size-9 shrink-0 items-center justify-center rounded-full border font-serif text-xs font-semibold ${
                          isVip
                            ? 'border-[#C29B59] bg-[#C29B59]/15 text-[#9A7738]'
                            : isSelected
                              ? 'border-[#C29B59] bg-[#1E2D6B] text-[#FAF8F4]'
                              : 'border-[#E6E0D4] bg-[#FAF8F4] text-[#1E2D6B]'
                        }`}
                      >
                        {getGuestInitials(guest.nom, guest.prenom)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#141C2F]">
                          {guest.nom} {guest.prenom}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#535C6E] tabular-nums">
                          {guest.telephone ?? 'Aucun téléphone renseigné'}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={CATEGORIE_BADGE_VARIANT[guest.categorie]}
                      className="shrink-0"
                    >
                      {CATEGORIE_LABEL[guest.categorie]}
                    </Badge>
                  </button>
                );
              })
            )}
          </div>

          {!loading && filteredGuests.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4]/80 px-3 py-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                disabledReason="Vous êtes déjà sur la première page"
              >
                <ChevronLeft className="size-3.5" />
                Précédent
              </Button>
              <span className="text-[11px] text-[#535C6E] tabular-nums">
                {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                disabledReason="Vous êtes déjà sur la dernière page"
              >
                Suivant
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}
        </div>

        {/* Colonne droite : Fiche 360° avec scroll interne indépendant */}
        <div className="min-h-0 lg:overflow-y-auto lg:pr-1">
          {selected ? (
            <GuestDetail
              key={selected.id}
              guest={selected}
              onCategorieChanged={handleGuestUpdated}
            />
          ) : (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#E6E0D4] bg-white/80 p-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-[#E6E0D4] bg-[#FAF8F4] text-[#1E2D6B]">
                <UserRound className="size-5" />
              </span>
              <p className="font-serif text-base font-semibold text-[#141C2F]">
                Vue 360° Fiche Client
              </p>
              <p className="max-w-xs text-xs text-[#535C6E]">
                Sélectionnez un client dans la liste pour voir sa fiche.
              </p>
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <CreateGuestForm
          onClose={() => setCreateOpen(false)}
          onConfirm={handleCreate}
          submitting={creating}
          error={createError}
        />
      )}
    </div>
  );
}

function CategoryFilterPill({
  label,
  count,
  active,
  accent = 'navy',
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  accent?: 'navy' | 'gold' | 'danger';
  onClick: () => void;
}) {
  const activeStyle =
    accent === 'gold'
      ? 'border-[#C29B59] bg-[#C29B59] text-white'
      : accent === 'danger'
        ? 'border-destructive bg-destructive text-white'
        : 'border-[#1E2D6B] bg-[#1E2D6B] text-[#FAF8F4]';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        active
          ? activeStyle
          : 'border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] hover:border-[#C29B59]/70 hover:text-[#141C2F]'
      }`}
    >
      <span>{label}</span>
      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
          active
            ? 'bg-white/20 text-current'
            : 'bg-white text-[#141C2F] ring-1 ring-[#E6E0D4]'
        }`}
      >
        {count}
      </span>
    </button>
  );
}

interface GuestDetailProps {
  guest: Guest;
  onCategorieChanged: (guest: Guest) => void;
}

function GuestDetail({ guest, onCategorieChanged }: GuestDetailProps) {
  const [historique, setHistorique] = useState<GuestStayHistorique[]>([]);
  const [factures, setFactures] = useState<GuestInvoice[]>([]);
  const [historiqueLoading, setHistoriqueLoading] = useState(true);
  const [historiqueError, setHistoriqueError] = useState<string | null>(null);
  const [facturesLoading, setFacturesLoading] = useState(true);
  const [facturesError, setFacturesError] = useState<string | null>(null);
  const [categorie, setCategorie] = useState<CategorieClient>(guest.categorie);
  const [motif, setMotif] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editingPreferences, setEditingPreferences] = useState(false);
  const [preferencesDraft, setPreferencesDraft] = useState(
    guest.preferences ?? '',
  );
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);

  const fetchHistorique = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const data = await getGuestHistorique(guest.id);
        if (signal?.aborted) return;
        setHistorique(data);
        setHistoriqueError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setHistoriqueError(
          err instanceof Error
            ? err.message
            : "Erreur de chargement de l'historique",
        );
      } finally {
        if (!signal?.aborted) {
          setHistoriqueLoading(false);
        }
      }
    },
    [guest.id],
  );

  const fetchFactures = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const data = await getGuestFactures(guest.id);
        if (signal?.aborted) return;
        setFactures(data);
        setFacturesError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setFacturesError(
          err instanceof Error
            ? err.message
            : 'Erreur de chargement des factures',
        );
      } finally {
        if (!signal?.aborted) {
          setFacturesLoading(false);
        }
      }
    },
    [guest.id],
  );

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchHistorique(controller.signal);
        void fetchFactures(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchFactures, fetchHistorique]);

  const retryHistorique = useCallback(() => {
    setHistoriqueLoading(true);
    setHistoriqueError(null);
    void fetchHistorique();
  }, [fetchHistorique]);

  const retryFactures = useCallback(() => {
    setFacturesLoading(true);
    setFacturesError(null);
    void fetchFactures();
  }, [fetchFactures]);

  const totalNights = countNights(historique);
  const lastStayDate = getLastStayDate(historique);
  const totalFacture = getTotalFacture(factures);
  const isVip = guest.categorie === 'VIP';

  async function handleSaveCategorie(e: FormEvent) {
    e.preventDefault();
    if (!motif.trim()) return;
    setSaveError(null);
    setSaving(true);
    try {
      const updated = await updateGuestCategorie(guest.id, {
        categorie,
        motif: motif.trim(),
      });
      onCategorieChanged(updated);
      setMotif('');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    setPreferencesError(null);
    setSavingPreferences(true);
    try {
      const updated = await updateGuest(guest.id, {
        preferences: preferencesDraft.trim() || undefined,
      });
      onCategorieChanged(updated);
      setEditingPreferences(false);
    } catch (err) {
      setPreferencesError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSavingPreferences(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_12px_32px_-12px_rgba(30,45,107,0.12)]">
      {/* Double filet signature Palace Makarim */}
      <div className="h-1 w-full bg-[#1E2D6B]" aria-hidden="true" />
      <div className="h-0.5 w-full bg-[#C29B59]" aria-hidden="true" />

      {/* En-tête Vue 360° */}
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className={`flex size-14 items-center justify-center rounded-2xl border-2 font-serif text-lg font-semibold shadow-sm ${
                  isVip
                    ? 'border-[#C29B59] bg-gradient-to-br from-[#1E2D6B] to-[#2B3F8F] text-[#FAF8F4]'
                    : 'border-[#C29B59]/70 bg-[#1E2D6B] text-[#FAF8F4]'
                }`}
              >
                {getGuestInitials(guest.nom, guest.prenom)}
              </div>
              {isVip && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-[#C29B59] text-white shadow-xs"
                >
                  <Crown className="size-3" />
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-semibold tracking-tight text-[#141C2F]">
                  {guest.nom} {guest.prenom}
                </h2>
                <Badge variant={CATEGORIE_BADGE_VARIANT[guest.categorie]}>
                  {CATEGORIE_LABEL[guest.categorie]}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[#535C6E] tabular-nums">
                Client depuis {formatClientDepuis(guest.createdAt)}
              </p>
            </div>
          </div>
        </div>

        {/* Bandeau coordonnées & identité */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <IdentityPill
            icon={Phone}
            label="Téléphone"
            value={guest.telephone}
            tabular
          />
          <IdentityPill icon={Mail} label="Email" value={guest.email} />
          <IdentityPill
            icon={IdCard}
            label="Pièce d'identité"
            value={guest.pieceIdentite}
            tabular
          />
          <IdentityPill
            icon={Globe}
            label="Nationalité"
            value={guest.nationalite}
          />
        </div>
      </div>

      {/* Corps de la fiche 360° */}
      <div className="flex flex-col gap-5 p-5">
        {/* Indicateurs séjours & fidélité */}
        <div
          className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
          aria-label="Indicateurs factuels du client"
        >
          <ClientMetric
            label="Séjours"
            value={historiqueError ? 'Indisponible' : String(historique.length)}
            loading={historiqueLoading}
          />
          <ClientMetric
            label="Nuitées"
            value={historiqueError ? 'Indisponible' : String(totalNights)}
            loading={historiqueLoading}
          />
          <ClientMetric
            label="Dernier séjour"
            value={
              historiqueError
                ? 'Indisponible'
                : (formatDate(lastStayDate) ?? 'Aucun séjour')
            }
            loading={historiqueLoading}
          />
          <ClientMetric
            label="Total facturé"
            value={
              facturesError
                ? 'Indisponible'
                : `${formatAmount(totalFacture)} MAD`
            }
            loading={facturesLoading}
            accent
          />
        </div>

        {/* Préférences client */}
        <div className="flex flex-col gap-2.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#535C6E] uppercase">
              <Sparkles className="size-3.5 text-[#C29B59]" />
              Préférences &amp; attentions
            </span>
            {!editingPreferences && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  setPreferencesDraft(guest.preferences ?? '');
                  setPreferencesError(null);
                  setEditingPreferences(true);
                }}
              >
                Modifier
              </Button>
            )}
          </div>
          {editingPreferences ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => void handleSavePreferences(e)}
            >
              <Input
                value={preferencesDraft}
                onChange={(e) => setPreferencesDraft(e.target.value)}
                placeholder="Ex. étage élevé, oreiller ferme, régime sans gluten…"
                className="border-[#E6E0D4] bg-white"
              />
              {preferencesError && (
                <p className="text-destructive text-xs">{preferencesError}</p>
              )}
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={savingPreferences}>
                  {savingPreferences ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingPreferences(false)}
                  disabled={savingPreferences}
                >
                  Annuler
                </Button>
              </div>
            </form>
          ) : guest.preferences ? (
            <div className="flex flex-wrap gap-1.5">
              {guest.preferences
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p, i) => (
                  <Badge
                    key={i}
                    variant="outline"
                    className="border-[#C29B59]/50 bg-white text-[#141C2F]"
                  >
                    {p}
                  </Badge>
                ))}
            </div>
          ) : (
            <p className="text-xs text-[#535C6E]">
              Aucune préférence renseignée.
            </p>
          )}
        </div>

        {/* Changement de catégorie CRM */}
        <form
          className="flex flex-col gap-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-4"
          onSubmit={(e) => void handleSaveCategorie(e)}
        >
          <span className="text-[11px] font-bold tracking-wider text-[#535C6E] uppercase">
            Changer la catégorie CRM
          </span>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const active = categorie === c;
              const activeCls =
                c === 'BLACKLIST'
                  ? 'border-destructive bg-destructive text-white'
                  : c === 'VIP'
                    ? 'border-[#C29B59] bg-[#C29B59] text-white'
                    : 'border-[#1E2D6B] bg-[#1E2D6B] text-[#FAF8F4]';
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategorie(c)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? activeCls
                      : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/70 hover:text-[#141C2F]'
                  }`}
                >
                  {CATEGORIE_LABEL[c]}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <Label
                htmlFor="motif"
                className="text-xs font-medium text-[#141C2F]"
              >
                Motif (obligatoire, tracé dans l'audit)
              </Label>
              <Input
                id="motif"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex. Séjours répétés, incident réglé…"
                className="border-[#E6E0D4] bg-white"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              variant={categorie === 'BLACKLIST' ? 'destructive' : 'default'}
              disabled={
                saving || !motif.trim() || categorie === guest.categorie
              }
              disabledReason={
                saving
                  ? undefined
                  : categorie === guest.categorie
                    ? 'Sélectionnez une nouvelle catégorie CRM'
                    : !motif.trim()
                      ? 'Saisissez un motif de changement de catégorie'
                      : undefined
              }
            >
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
          <p className="text-[11px] text-[#535C6E]">
            Basculer vers/depuis <strong>Liste noire</strong> requiert le rôle
            Administrateur — consigné automatiquement dans le journal d'audit.
          </p>
        </form>
        {saveError && (
          <p
            role="alert"
            className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-xs font-medium text-[#8F241D]"
          >
            {saveError}
          </p>
        )}

        {/* Frise chronologique — Historique des séjours */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#535C6E] uppercase">
              <Calendar className="size-3.5 text-[#C29B59]" />
              Historique des séjours
            </span>
            {!historiqueLoading && !historiqueError && (
              <span className="text-xs text-[#535C6E] tabular-nums">
                {historique.length} séjour{historique.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
          {historiqueLoading ? (
            <Skeleton className="h-28 w-full rounded-xl" />
          ) : historiqueError ? (
            <ErrorState
              title="Historique indisponible"
              description={historiqueError}
              onRetry={() => void retryHistorique()}
            />
          ) : historique.length === 0 ? (
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50 px-4 py-4 text-xs text-[#535C6E]">
              Aucun séjour.
            </div>
          ) : (
            <div className="relative flex flex-col gap-2.5 pl-5 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-px before:bg-[#E6E0D4]">
              {historique.map((stay) => {
                const nights = countStayNights(stay);
                const isActive = stay.statut === 'EN_COURS';
                return (
                  <div
                    key={stay.id}
                    className="relative flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D4] bg-white px-4 py-3 transition-colors hover:border-[#C29B59]/60"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-1/2 -left-[18px] size-2.5 -translate-y-1/2 rounded-full ring-4 ring-white ${
                        isActive ? 'bg-emerald-600' : 'bg-[#C29B59]'
                      }`}
                    />
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#1E2D6B] tabular-nums">
                        <BedDouble className="size-3.5 text-[#C29B59]" />
                        <span>{stay.room.numero}</span>
                      </span>
                      <div className="flex flex-col">
                        <span className="text-xs font-medium text-[#141C2F] tabular-nums">
                          {formatDate(stay.dateCheckin) ?? 'Date inconnue'} →{' '}
                          {formatDate(
                            stay.dateCheckoutReelle ?? stay.dateCheckoutPrevue,
                          ) ?? 'Date inconnue'}
                        </span>
                        <span className="text-[11px] text-[#535C6E] tabular-nums">
                          {stay.room.roomType?.nom
                            ? `${stay.room.roomType.nom} · `
                            : ''}
                          {nights} nuit{nights > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>
                    <Badge
                      variant={isActive ? 'success' : 'outline'}
                      className="w-fit"
                    >
                      {isActive ? 'En cours' : 'Terminé'}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Factures */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#535C6E] uppercase">
              <FileText className="size-3.5 text-[#C29B59]" />
              Factures
            </span>
            {!facturesLoading && !facturesError && (
              <span className="text-xs text-[#535C6E] tabular-nums">
                {factures.length} document{factures.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
          {facturesLoading ? (
            <Skeleton className="h-28 w-full rounded-xl" />
          ) : facturesError ? (
            <ErrorState
              title="Factures indisponibles"
              description={facturesError}
              onRetry={() => void retryFactures()}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
              <div className="grid min-w-[420px] grid-cols-[1fr_140px_110px] gap-2 bg-[#FAF8F4] px-4 py-2.5 text-[11px] font-bold tracking-wide text-[#535C6E] uppercase">
                <span>Numéro</span>
                <span className="text-right">Montant</span>
                <span className="text-right">Statut</span>
              </div>
              {factures.length === 0 ? (
                <p className="border-t border-[#E6E0D4] px-4 py-3 text-xs text-[#535C6E]">
                  Aucune facture.
                </p>
              ) : (
                factures.map((invoice) => (
                  <div
                    key={invoice.id}
                    className="grid min-w-[420px] grid-cols-[1fr_140px_110px] items-center gap-2 border-t border-[#E6E0D4] px-4 py-2.5 text-xs"
                  >
                    <span className="font-medium text-[#141C2F] tabular-nums">
                      {invoice.numero}
                    </span>
                    <span className="text-right font-semibold text-[#141C2F] tabular-nums">
                      {invoice.montantTotal} MAD
                    </span>
                    <div className="flex justify-end">
                      <Badge
                        variant={
                          invoice.statut === 'EMISE' ? 'success' : 'destructive'
                        }
                        className="w-fit"
                      >
                        {invoice.statut === 'EMISE' ? 'Émise' : 'Avoir émis'}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function IdentityPill({
  icon: Icon,
  label,
  value,
  tabular = false,
}: {
  icon: typeof Phone;
  label: string;
  value: string | null | undefined;
  tabular?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[#E6E0D4] bg-white px-3 py-2">
      <Icon className="size-3.5 shrink-0 text-[#C29B59]" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[10px] font-semibold tracking-wide text-[#535C6E] uppercase">
          {label}
        </p>
        <p
          className={`truncate text-xs font-medium ${
            value ? 'text-[#141C2F]' : 'text-[#535C6E]/70 italic'
          } ${tabular ? 'tabular-nums' : ''}`}
          title={value ?? undefined}
        >
          {value || 'Non renseigné'}
        </p>
      </div>
    </div>
  );
}

function ClientMetric({
  label,
  value,
  loading,
  accent = false,
}: {
  label: string;
  value: string;
  loading: boolean;
  accent?: boolean;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border p-3.5 ${
        accent
          ? 'border-[#C29B59]/50 bg-[#FAF8F4]'
          : 'border-[#E6E0D4] bg-[#FAF8F4]/60'
      }`}
    >
      <p className="text-[11px] font-bold tracking-wide text-[#535C6E] uppercase">
        {label}
      </p>
      {loading ? (
        <Skeleton className="mt-2 h-5 w-20 max-w-full" />
      ) : (
        <p
          className={`mt-1 truncate text-base font-semibold tabular-nums ${
            accent ? 'text-[#1E2D6B]' : 'text-[#141C2F]'
          }`}
          title={value}
        >
          {value}
        </p>
      )}
    </div>
  );
}

interface CreateGuestFormProps {
  onClose: () => void;
  onConfirm: (input: CreateGuestInput) => void;
  submitting: boolean;
  error: string | null;
}

function CreateGuestForm({
  onClose,
  onConfirm,
  submitting,
  error,
}: CreateGuestFormProps) {
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [pieceIdentite, setPieceIdentite] = useState('');
  const [nationalite, setNationalite] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [preferences, setPreferences] = useState('');
  const duplicates = useDuplicateWarning(email, telephone);

  const submitDisabled = !nom || !prenom;
  const submitDisabledReason =
    !nom && !prenom
      ? 'Renseignez le nom et le prénom du client'
      : !nom
        ? 'Renseignez le nom du client'
        : !prenom
          ? 'Renseignez le prénom du client'
          : undefined;

  return (
    <FormModal
      open
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title="Nouveau client"
      size="lg"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nom || !prenom) return;
        onConfirm({
          nom,
          prenom,
          pieceIdentite: pieceIdentite || undefined,
          nationalite: nationalite || undefined,
          telephone: telephone || undefined,
          email: email || undefined,
          preferences: preferences || undefined,
        });
      }}
      submitLabel="Créer le client"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={submitDisabled}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nom">Nom</Label>
          <Input
            id="nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prenom">Prénom</Label>
          <Input
            id="prenom"
            value={prenom}
            onChange={(e) => setPrenom(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pieceIdentite">Pièce d'identité</Label>
          <Input
            id="pieceIdentite"
            value={pieceIdentite}
            onChange={(e) => setPieceIdentite(e.target.value)}
            placeholder="CNIE ou Passeport"
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nationalite">Nationalité</Label>
          <Input
            id="nationalite"
            value={nationalite}
            onChange={(e) => setNationalite(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="telephone">Téléphone</Label>
          <Input
            id="telephone"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="preferences">Préférences</Label>
        <Input
          id="preferences"
          value={preferences}
          onChange={(e) => setPreferences(e.target.value)}
          placeholder="Ex. étage élevé, oreiller ferme…"
        />
      </div>

      {duplicates.length > 0 && (
        <div className="border-warning/50 bg-warning/10 text-warning rounded-md border p-2 text-xs">
          <p className="font-medium">
            Client(s) potentiellement déjà en base (email/téléphone similaire) :
          </p>
          <ul className="mt-1 list-inside list-disc">
            {duplicates.map((d) => (
              <li key={d.id}>
                {d.nom} {d.prenom}
                {d.telephone ? ` — ${d.telephone}` : ''}
                {d.email ? ` — ${d.email}` : ''}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-1">
            Vérification informative — la création reste possible.
          </p>
        </div>
      )}

      <p className="text-xs text-[#535C6E]">
        Nationalité obligatoire (fiche de police) — la pièce d'identité (CNIE ou
        Passeport) reste requise avant tout check-in, même si absente ici.
      </p>
    </FormModal>
  );
}
