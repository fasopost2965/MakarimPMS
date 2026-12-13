import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  FileEdit,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  Truck,
  XCircle,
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
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/components/ui/tabs';
import { toastManager } from '@/components/ui/toast';
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  createSupplier,
  listPurchaseOrders,
  listSuppliers,
  submitPurchaseOrder,
  validatePurchaseOrder,
} from '../api';
import type {
  PurchaseOrder,
  PurchaseOrderLineInput,
  StatutBonCommande,
  Supplier,
} from '../types';
import { PurchaseOrderPrintModal } from '../components/PurchaseOrderPrintModal';

type StatusFilter = 'ALL' | StatutBonCommande;

const STATUT_BADGE: Record<
  StatutBonCommande,
  {
    label: string;
    variant: 'secondary' | 'warning' | 'success' | 'destructive';
  }
> = {
  BROUILLON: { label: 'Brouillon', variant: 'secondary' },
  EN_ATTENTE_VALIDATION: { label: 'En attente', variant: 'warning' },
  VALIDEE: { label: 'Validé', variant: 'success' },
  ANNULEE: { label: 'Annulé', variant: 'destructive' },
};

const STATUS_PILLS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Tous' },
  { value: 'BROUILLON', label: 'Brouillon' },
  { value: 'EN_ATTENTE_VALIDATION', label: 'En attente' },
  { value: 'VALIDEE', label: 'Validé' },
  { value: 'ANNULEE', label: 'Annulé' },
];

const MAD_FORMATTER = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatAmount(value: number) {
  return MAD_FORMATTER.format(value);
}

function totalOf(po: PurchaseOrder) {
  return po.lignes.reduce((sum, l) => sum + Number(l.montant), 0);
}

// Module Économat (Direction 1 — Makarim Palace) :
// Deux onglets — Bons de commande (workflow BROUILLON → EN_ATTENTE_VALIDATION
// → VALIDEE/ANNULEE) et Fournisseurs. Le backend vérifie les permissions
// dédiées (ex. purchase-orders:valider) et renvoie une 403 si manquante.
export function PurchaseOrdersPage() {
  const [view, setView] = useState<'bons' | 'fournisseurs'>('bons');
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [creating, setCreating] = useState(false);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [printing, setPrinting] = useState<PurchaseOrder | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    po: PurchaseOrder;
    action: 'valider' | 'annuler';
  } | null>(null);

  const kpi = useMemo(() => {
    const brouillons = purchaseOrders.filter(
      (po) => po.statut === 'BROUILLON',
    ).length;
    const enAttente = purchaseOrders.filter(
      (po) => po.statut === 'EN_ATTENTE_VALIDATION',
    ).length;
    const validees = purchaseOrders.filter(
      (po) => po.statut === 'VALIDEE',
    ).length;
    const annulees = purchaseOrders.filter(
      (po) => po.statut === 'ANNULEE',
    ).length;
    const montantEngage = purchaseOrders
      .filter((po) => po.statut !== 'ANNULEE')
      .reduce((sum, po) => sum + totalOf(po), 0);

    return {
      total: purchaseOrders.length,
      brouillons,
      enAttente,
      validees,
      annulees,
      envoyees: enAttente + validees,
      montantEngage,
      fournisseursActifs: suppliers.length,
    };
  }, [purchaseOrders, suppliers]);

  const statusCounts: Record<StatusFilter, number> = useMemo(
    () => ({
      ALL: kpi.total,
      BROUILLON: kpi.brouillons,
      EN_ATTENTE_VALIDATION: kpi.enAttente,
      VALIDEE: kpi.validees,
      ANNULEE: kpi.annulees,
    }),
    [kpi],
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (statusFilter !== 'ALL' && po.statut !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [po.numero, po.supplier.nom, po.demandeur]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [purchaseOrders, search, statusFilter]);

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== 'ALL';

  function resetFilters() {
    setSearch('');
    setStatusFilter('ALL');
  }

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pos, sups] = await Promise.all([
        listPurchaseOrders(),
        listSuppliers(),
      ]);
      setPurchaseOrders(pos);
      setSuppliers(sups);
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

  async function handleSubmit(po: PurchaseOrder) {
    setSubmittingId(po.id);
    try {
      await submitPurchaseOrder(po.id);
      toastManager.add({
        title: 'Bon soumis pour validation',
        description: po.numero,
        type: 'success',
      });
      await refetch();
    } catch (err) {
      toastManager.add({
        title: 'Échec de la soumission',
        description: err instanceof Error ? err.message : 'Erreur',
        type: 'error',
      });
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-[#FAF8F4] p-6 text-[#141C2F]">
      {/* En-tête Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
            Achats &amp; Approvisionnement
          </span>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#1E2D6B]">
            Économat · Fournisseurs &amp; Bons de commande
          </h1>
          <p className="text-sm text-[#535C6E]">
            Gestion des engagements fournisseurs, circuit de validation et
            carnet d&apos;adresses économat.
          </p>
        </div>
        {view === 'bons' && (
          <Button
            type="button"
            variant="default"
            onClick={() => setCreating(true)}
            disabled={suppliers.length === 0}
            disabledReason="Créez d'abord un fournisseur dans l'onglet Fournisseurs"
          >
            <Plus className="size-4" />
            Nouveau bon
          </Button>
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

      {/* Bandeau KPI Palace */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <KpiCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <section
          aria-label="Indicateurs des bons de commande"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <KpiCard
            label="Bons en brouillon"
            value={kpi.brouillons}
            icon={FileEdit}
            tone="neutral"
            hint="À compléter et soumettre"
            onClick={() => {
              setView('bons');
              setStatusFilter((prev) =>
                prev === 'BROUILLON' ? 'ALL' : 'BROUILLON',
              );
            }}
          />
          <KpiCard
            label="Commandes envoyées"
            value={kpi.envoyees}
            icon={Send}
            tone="primary"
            hint={`${kpi.enAttente} en attente · ${kpi.validees} validée${kpi.validees > 1 ? 's' : ''}`}
          />
          <KpiCard
            label="Montant engagé (MAD)"
            value={`${formatAmount(kpi.montantEngage)} MAD`}
            icon={Banknote}
            tone="warning"
            hint="Hors bons annulés (Total HT)"
          />
          <KpiCard
            label="Fournisseurs actifs"
            value={kpi.fournisseursActifs}
            icon={Truck}
            tone="success"
            hint="Partenaires référencés"
            onClick={() => setView('fournisseurs')}
          />
        </section>
      )}

      <Tabs
        value={view}
        onValueChange={(v) => v && setView(v as 'bons' | 'fournisseurs')}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-fit border border-[#E6E0D4] bg-white">
            <TabsTrigger value="bons">
              Bons de commande
              <span className="ml-1.5 text-xs text-[#535C6E] tabular-nums">
                ({purchaseOrders.length})
              </span>
            </TabsTrigger>
            <TabsTrigger value="fournisseurs">
              Fournisseurs
              <span className="ml-1.5 text-xs text-[#535C6E] tabular-nums">
                ({suppliers.length})
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsPanel value="bons" className="flex flex-col gap-4">
          {/* Recherche & filtres par statut */}
          <section
            aria-label="Filtres des bons de commande"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-white px-4 py-3 shadow-[var(--shadow-card)]"
          >
            <div className="relative min-w-[230px] flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#535C6E]"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Rechercher un bon de commande"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Référence, fournisseur ou demandeur…"
                className="border-[#E6E0D4] bg-[#FAF8F4]/60 pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_PILLS.map((pill) => {
                const active = statusFilter === pill.value;
                return (
                  <button
                    key={pill.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(pill.value)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors tabular-nums ${
                      active
                        ? 'border-[#1E2D6B] bg-[#1E2D6B] text-[#FAF8F4]'
                        : 'border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] hover:border-[#C29B59] hover:text-[#141C2F]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.25 text-[11px] font-semibold ${
                        active
                          ? 'bg-white/15 text-[#FAF8F4]'
                          : 'bg-[#E6E0D4]/70 text-[#141C2F]'
                      }`}
                    >
                      {statusCounts[pill.value]}
                    </span>
                  </button>
                );
              })}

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

          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
              <div className="border-b border-[#E6E0D4] px-5 py-4">
                <Skeleton className="h-4 w-44" />
              </div>
              {Array.from({ length: 4 }, (_, i) => (
                <div
                  key={i}
                  className="grid min-w-[880px] grid-cols-[145px_minmax(150px,1.8fr)_120px_130px_100px_minmax(280px,1.6fr)] items-center gap-3 border-t border-[#E6E0D4]/70 px-5 py-3"
                >
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="ml-auto h-3.5 w-20" />
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="ml-auto h-7 w-44 rounded-md" />
                </div>
              ))}
            </div>
          ) : purchaseOrders.length === 0 ? (
            <EmptyState
              className="rounded-2xl border border-[#E6E0D4] bg-white"
              icon={<ShoppingCart className="size-6" strokeWidth={1.7} />}
              title="Aucun bon de commande"
              description="Créez un bon de commande pour un réassort fournisseur."
            />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              className="rounded-2xl border border-[#E6E0D4] bg-white"
              icon={<Search className="size-6" strokeWidth={1.7} />}
              title="Aucun bon ne correspond aux filtres"
              description="Modifiez votre recherche ou réinitialisez le filtre de statut."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-base font-semibold text-[#1E2D6B]">
                    Bons de commande
                  </h2>
                  <Badge variant="secondary" className="tabular-nums">
                    {filteredOrders.length} / {purchaseOrders.length}
                  </Badge>
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="grid min-w-[920px] grid-cols-[145px_minmax(150px,1.8fr)_120px_135px_100px_minmax(300px,1.8fr)] gap-3 bg-[#FAF8F4] px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                  <span>N° Bon</span>
                  <span>Fournisseur</span>
                  <span>Statut</span>
                  <span className="text-right">Total HT (MAD)</span>
                  <span>Date</span>
                  <span className="text-right">Actions</span>
                </div>
                {filteredOrders.map((po) => {
                  const badge = STATUT_BADGE[po.statut];
                  const isBusy = submittingId === po.id;
                  return (
                    <div
                      key={po.id}
                      className="grid min-w-[920px] grid-cols-[145px_minmax(150px,1.8fr)_120px_135px_100px_minmax(300px,1.8fr)] items-center gap-3 border-t border-[#E6E0D4]/80 px-5 py-3 text-sm transition-colors hover:bg-[#FAF8F4]/70"
                    >
                      <span className="font-mono text-xs font-semibold text-[#1E2D6B] tabular-nums">
                        {po.numero}
                      </span>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium text-[#141C2F]">
                          {po.supplier.nom}
                        </span>
                        <span className="truncate text-xs text-[#535C6E]">
                          {po.demandeur}
                        </span>
                      </div>
                      <Badge variant={badge.variant} className="w-fit">
                        {badge.label}
                      </Badge>
                      <span className="text-right font-mono font-semibold text-[#141C2F] tabular-nums">
                        {formatAmount(totalOf(po))}
                      </span>
                      <span className="text-xs text-[#535C6E] tabular-nums">
                        {new Date(po.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setPrinting(po)}
                        >
                          <Printer className="size-3" />
                          Voir / Imprimer
                        </Button>
                        {po.statut === 'BROUILLON' && (
                          <Button
                            type="button"
                            variant="default"
                            size="xs"
                            disabled={isBusy}
                            disabledReason="Soumission en cours…"
                            onClick={() => void handleSubmit(po)}
                          >
                            <Send className="size-3" />
                            Soumettre
                          </Button>
                        )}
                        {po.statut === 'EN_ATTENTE_VALIDATION' && (
                          <Button
                            type="button"
                            variant="default"
                            size="xs"
                            onClick={() =>
                              setActionTarget({ po, action: 'valider' })
                            }
                          >
                            <CheckCircle2 className="size-3" />
                            Valider
                          </Button>
                        )}
                        {(po.statut === 'BROUILLON' ||
                          po.statut === 'EN_ATTENTE_VALIDATION') && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="xs"
                            onClick={() =>
                              setActionTarget({ po, action: 'annuler' })
                            }
                          >
                            <XCircle className="size-3" />
                            Annuler
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </TabsPanel>

        <TabsPanel value="fournisseurs">
          <SuppliersSection
            suppliers={suppliers}
            loading={loading}
            onCreated={refetch}
          />
        </TabsPanel>
      </Tabs>

      {creating && (
        <CreatePurchaseOrderForm
          open
          suppliers={suppliers}
          onClose={() => setCreating(false)}
          onDone={async () => {
            setCreating(false);
            await refetch();
          }}
        />
      )}

      <PurchaseOrderPrintModal
        open={printing !== null}
        onClose={() => setPrinting(null)}
        purchaseOrder={printing}
      />

      {actionTarget && (
        <MotifActionForm
          open
          title={
            actionTarget.action === 'valider'
              ? `Valider ${actionTarget.po.numero}`
              : `Annuler ${actionTarget.po.numero}`
          }
          destructive={actionTarget.action === 'annuler'}
          onClose={() => setActionTarget(null)}
          onSubmit={async (motif) => {
            if (actionTarget.action === 'valider') {
              await validatePurchaseOrder(actionTarget.po.id, motif);
            } else {
              await cancelPurchaseOrder(actionTarget.po.id, motif);
            }
          }}
          onDone={async () => {
            setActionTarget(null);
            await refetch();
          }}
        />
      )}
    </div>
  );
}

interface CreatePurchaseOrderFormProps {
  open: boolean;
  suppliers: Supplier[];
  onClose: () => void;
  onDone: () => void;
}

function CreatePurchaseOrderForm({
  open,
  suppliers,
  onClose,
  onDone,
}: CreatePurchaseOrderFormProps) {
  const [supplierId, setSupplierId] = useState(String(suppliers[0]?.id ?? ''));
  const [demandeur, setDemandeur] = useState('');
  const [dateLivraison, setDateLivraison] = useState('');
  const [lignes, setLignes] = useState<PurchaseOrderLineInput[]>([
    { designation: '', quantite: 1, prixUnitaire: 0 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = lignes.reduce(
    (sum, l) => sum + (l.quantite || 0) * (l.prixUnitaire || 0),
    0,
  );
  const allLinesValid =
    lignes.length > 0 &&
    lignes.every(
      (l) => l.designation.trim() && l.quantite > 0 && l.prixUnitaire >= 0,
    );
  const canSubmit = Boolean(supplierId && demandeur.trim() && allLinesValid);
  const submitDisabledReason = !supplierId
    ? 'Sélectionnez un fournisseur'
    : !demandeur.trim()
      ? 'Renseignez le nom du demandeur'
      : !allLinesValid
        ? 'Complétez toutes les lignes (désignation, quantité > 0, prix ≥ 0)'
        : undefined;

  function updateLigne(index: number, patch: Partial<PurchaseOrderLineInput>) {
    setLignes((prev) =>
      prev.map((l, i) => (i === index ? { ...l, ...patch } : l)),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const po = await createPurchaseOrder({
        supplierId: Number(supplierId),
        demandeur,
        dateLivraisonSouhaitee: dateLivraison || undefined,
        lignes,
      });
      toastManager.add({
        title: 'Bon de commande créé',
        description: `${po.numero} — brouillon`,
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
      title="Nouveau bon de commande"
      description="Le bon est créé en brouillon avant soumission à la Direction."
      size="lg"
      onSubmit={handleSubmit}
      cancelLabel="Annuler"
      submitLabel="Créer le brouillon"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="poSupplier">Fournisseur</Label>
        <Select value={supplierId} onValueChange={(v) => v && setSupplierId(v)}>
          <SelectTrigger id="poSupplier">
            <SelectValue placeholder="Choisir un fournisseur" />
          </SelectTrigger>
          <SelectContent>
            {suppliers.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>
                {s.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="poDemandeur">Demandeur</Label>
        <Input
          id="poDemandeur"
          value={demandeur}
          onChange={(e) => setDemandeur(e.target.value)}
          placeholder="Ex. Karim L. (Économat)"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="poDateLivraison">
          Livraison souhaitée avant le (optionnel)
        </Label>
        <Input
          id="poDateLivraison"
          type="date"
          value={dateLivraison}
          onChange={(e) => setDateLivraison(e.target.value)}
          className="tabular-nums"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Lignes</Label>
        {lignes.map((ligne, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex flex-1 flex-col gap-1">
              {i === 0 && (
                <span className="text-[10px] font-semibold text-[#535C6E] uppercase">
                  Désignation
                </span>
              )}
              <Input
                value={ligne.designation}
                onChange={(e) =>
                  updateLigne(i, { designation: e.target.value })
                }
                placeholder="Ex. Draps housse 160×200"
                required
              />
            </div>
            <div className="flex w-20 flex-col gap-1">
              {i === 0 && (
                <span className="text-[10px] font-semibold text-[#535C6E] uppercase">
                  Qté
                </span>
              )}
              <Input
                type="number"
                min="1"
                value={ligne.quantite}
                onChange={(e) =>
                  updateLigne(i, { quantite: Number(e.target.value) })
                }
                className="tabular-nums"
                required
              />
            </div>
            <div className="flex w-24 flex-col gap-1">
              {i === 0 && (
                <span className="text-[10px] font-semibold text-[#535C6E] uppercase">
                  PU (MAD)
                </span>
              )}
              <Input
                type="number"
                min="0"
                step="0.01"
                value={ligne.prixUnitaire}
                onChange={(e) =>
                  updateLigne(i, { prixUnitaire: Number(e.target.value) })
                }
                className="tabular-nums"
                required
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Supprimer la ligne"
              disabled={lignes.length === 1}
              disabledReason="Au moins une ligne est requise"
              onClick={() =>
                setLignes((prev) => prev.filter((_, idx) => idx !== i))
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() =>
            setLignes((prev) => [
              ...prev,
              { designation: '', quantite: 1, prixUnitaire: 0 },
            ])
          }
        >
          <Plus className="size-4" />
          Ajouter une ligne
        </Button>
      </div>

      <div className="flex justify-end border-t border-[#E6E0D4] pt-2 text-sm font-semibold text-[#1E2D6B] tabular-nums">
        Total HT : {formatAmount(total)} MAD
      </div>
    </FormModal>
  );
}

interface MotifActionFormProps {
  open: boolean;
  title: string;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: (motif: string) => Promise<void>;
  onDone: () => void;
}

// Formulaire générique motif ≥ 10 caractères, réutilisé pour Valider et
// Annuler (ADR-005).
function MotifActionForm({
  open,
  title,
  destructive,
  onClose,
  onSubmit,
  onDone,
}: MotifActionFormProps) {
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = motif.trim().length >= 10;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(motif);
      toastManager.add({ title: `${title} — effectué`, type: 'success' });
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
      title={title}
      onSubmit={handleSubmit}
      cancelLabel="Fermer"
      submitLabel={destructive ? 'Confirmer l’annulation' : 'Confirmer'}
      submitVariant={destructive ? 'destructive' : 'default'}
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason="Saisissez un motif d'au moins 10 caractères"
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="motifAction">Motif (≥ 10 caractères)</Label>
        <Input
          id="motifAction"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Validation budget confirmée par la Direction"
          required
        />
      </div>
    </FormModal>
  );
}

interface SuppliersSectionProps {
  suppliers: Supplier[];
  loading: boolean;
  onCreated: () => Promise<void>;
}

function SuppliersSection({
  suppliers,
  loading,
  onCreated,
}: SuppliersSectionProps) {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [nom, setNom] = useState('');
  const [adresse, setAdresse] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) =>
      [s.nom, s.adresse ?? '', s.email ?? '', s.telephone ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [suppliers, search]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await createSupplier({
        nom,
        adresse: adresse || undefined,
        email: email || undefined,
        telephone: telephone || undefined,
      });
      toastManager.add({
        title: 'Fournisseur créé',
        description: nom,
        type: 'success',
      });
      setNom('');
      setAdresse('');
      setEmail('');
      setTelephone('');
      setShowModal(false);
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-white px-4 py-3 shadow-[var(--shadow-card)]">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#535C6E]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Rechercher un fournisseur"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, adresse, email ou téléphone…"
            className="border-[#E6E0D4] bg-[#FAF8F4]/60 pl-9"
          />
        </div>
        <Button
          type="button"
          variant="default"
          onClick={() => setShowModal(true)}
        >
          <Plus className="size-4" />
          Nouveau fournisseur
        </Button>
      </div>

      <FormModal
        open={showModal}
        onOpenChange={(next) => {
          if (!next && !submitting) setShowModal(false);
        }}
        title="Nouveau fournisseur"
        description="Référencez un prestataire pour l'émission de bons de commande."
        onSubmit={handleSubmit}
        cancelLabel="Annuler"
        submitLabel="Créer le fournisseur"
        submitting={submitting}
        submittingLabel="Création…"
        submitDisabled={!nom.trim()}
        submitDisabledReason="Renseignez le nom du fournisseur"
        error={error}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supNom">Nom</Label>
            <Input
              id="supNom"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex. Maison Atlas Linge"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supAdresse">Adresse</Label>
            <Input
              id="supAdresse"
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
              placeholder="Ex. Zone industrielle, Marrakech"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supEmail">Email</Label>
            <Input
              id="supEmail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="commandes@fournisseur.ma"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supTelephone">Téléphone</Label>
            <Input
              id="supTelephone"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
              placeholder="+212 5 24 00 00 00"
              className="tabular-nums"
            />
          </div>
        </div>
      </FormModal>

      {loading ? (
        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
          <Skeleton className="h-4 w-40" />
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          className="rounded-2xl border border-[#E6E0D4] bg-white"
          icon={<Truck className="size-6" strokeWidth={1.7} />}
          title="Aucun fournisseur"
          description="Ajoutez un fournisseur pour pouvoir créer un bon de commande."
        />
      ) : filteredSuppliers.length === 0 ? (
        <EmptyState
          className="rounded-2xl border border-[#E6E0D4] bg-white"
          icon={<Search className="size-6" strokeWidth={1.7} />}
          title="Aucun fournisseur trouvé"
          description="Ajustez votre recherche pour afficher les partenaires."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-base font-semibold text-[#1E2D6B]">
                Carnet fournisseurs
              </h2>
              <Badge variant="secondary" className="tabular-nums">
                {filteredSuppliers.length} / {suppliers.length}
              </Badge>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div className="grid min-w-[640px] grid-cols-[minmax(160px,2fr)_minmax(160px,2fr)_1.2fr] gap-3 bg-[#FAF8F4] px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              <span>Nom</span>
              <span>Adresse</span>
              <span>Contact</span>
            </div>
            {filteredSuppliers.map((s) => (
              <div
                key={s.id}
                className="grid min-w-[640px] grid-cols-[minmax(160px,2fr)_minmax(160px,2fr)_1.2fr] items-center gap-3 border-t border-[#E6E0D4]/80 px-5 py-3 text-sm transition-colors hover:bg-[#FAF8F4]/70"
              >
                <span className="truncate font-medium text-[#141C2F]">
                  {s.nom}
                </span>
                <span className="truncate text-[#535C6E]">
                  {s.adresse ?? '—'}
                </span>
                <span className="truncate text-xs text-[#535C6E] tabular-nums">
                  {[s.email, s.telephone].filter(Boolean).join(' · ') || '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
