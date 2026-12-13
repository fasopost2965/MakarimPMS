import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Building2,
  Calendar,
  CalendarClock,
  Plus,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { getGroup, listGroups } from '../api';
import type { GroupDetail, GroupListItem, StatutGroupe } from '../types';
import { CreateGroupDialog } from '../components/CreateGroupDialog';
import { GroupDetailView } from '../components/GroupDetailView';

const STATUT_FILTERS: Array<{ value: StatutGroupe | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Tous' },
  { value: 'CONFIRME', label: 'Confirmés' },
  { value: 'EN_SEJOUR', label: 'En séjour' },
  { value: 'OPTION', label: 'Options' },
  { value: 'CLOTURE', label: 'Clôturés' },
];

const STATUT_META: Record<
  StatutGroupe,
  {
    label: string;
    variant: 'default' | 'secondary' | 'outline' | 'destructive';
    className?: string;
  }
> = {
  OPTION: {
    label: 'Option',
    variant: 'outline',
    className: 'border-[#C29B59]/50 bg-[#C29B59]/10 text-[#8A692C]',
  },
  CONFIRME: {
    label: 'Confirmé',
    variant: 'secondary',
    className: 'border-[#1E2D6B]/20 bg-[#1E2D6B]/10 text-[#1E2D6B]',
  },
  EN_SEJOUR: {
    label: 'En séjour',
    variant: 'default',
    className: 'bg-emerald-700 text-white',
  },
  CLOTURE: {
    label: 'Clôturé',
    variant: 'secondary',
    className: 'bg-slate-100 text-slate-700',
  },
  ANNULE: {
    label: 'Annulé',
    variant: 'destructive',
  },
};

function formatMad(value: number): string {
  return `${value.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} MAD`;
}

export function GroupsPage() {
  const [groups, setGroups] = useState<GroupListItem[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupDetail | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [statutFilter, setStatutFilter] = useState<StatutGroupe | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listGroups(
        statutFilter === 'ALL' ? undefined : statutFilter,
      );
      setGroups(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur de chargement des dossiers groupes.',
      );
    } finally {
      setLoading(false);
    }
  }, [statutFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.nom.toLowerCase().includes(q) ||
        g.code.toLowerCase().includes(q) ||
        (g.company?.raisonSociale.toLowerCase().includes(q) ?? false) ||
        (g.contactNom?.toLowerCase().includes(q) ?? false),
    );
  }, [groups, searchQuery]);

  const kpis = useMemo(() => {
    const actifs = groups.filter(
      (g) => g.statut !== 'ANNULE' && g.statut !== 'CLOTURE',
    );
    const totalChambres = groups.reduce((acc, g) => acc + g.kpi.actives, 0);
    const totalCheckedIn = groups.reduce((acc, g) => acc + g.kpi.checkedIn, 0);
    const caTotal = groups.reduce(
      (acc, g) => acc + (Number(g.kpi.totalEstime) || 0),
      0,
    );
    const enSejour = groups.filter((g) => g.statut === 'EN_SEJOUR').length;
    const aVenir = groups.filter(
      (g) => g.statut === 'CONFIRME' || g.statut === 'OPTION',
    ).length;

    return {
      actifsCount: actifs.length,
      totalCount: groups.length,
      totalChambres,
      totalCheckedIn,
      caTotal,
      enSejour,
      aVenir,
    };
  }, [groups]);

  async function handleOpenGroup(id: number) {
    setSelectedGroupId(id);
    setDetailLoading(true);
    setError(null);
    try {
      const detail = await getGroup(id);
      setSelectedGroup(detail);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ouvrir ce dossier groupe.',
      );
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-5 p-6">
      {/* En-tête Palace 5* */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B5E2A]">
            Hôtel Makarim · Contingents & Délégations
          </p>
          <h1 className="mt-0.5 font-serif text-3xl font-semibold tracking-tight text-[#1E2D6B]">
            Groupes & Séjours Collectifs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Bloquez des contingents de chambres, gérez vos rooming lists (import
            Excel) et émettez des factures nominatives ou globales Palace.
          </p>
        </div>
        <Button
          type="button"
          className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Nouveau groupe
        </Button>
      </div>

      {/* 4 KPI Cards Palace 5* */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          className="border-[#E6E0D4]"
          label="Groupes actifs"
          value={kpis.actifsCount}
          hint={`${kpis.totalCount} dossier(s) affiché(s)`}
          icon={Users}
          tone="primary"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="Chambres allouées"
          value={kpis.totalChambres}
          hint={`${kpis.totalCheckedIn} chambre(s) en check-in`}
          icon={BedDouble}
          tone="neutral"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="CA Groupes estimé"
          value={formatMad(kpis.caTotal)}
          hint="Montant cumulé des dossiers"
          icon={Wallet}
          tone="success"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="En cours / à venir"
          value={kpis.enSejour + kpis.aVenir}
          hint={`${kpis.enSejour} en séjour · ${kpis.aVenir} à venir`}
          icon={CalendarClock}
          tone="warning"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {/* Split-pane 2 colonnes à scrolls indépendants */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Colonne gauche : Recherche, filtres et liste des groupes */}
        <aside
          className={`flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs lg:col-span-4 lg:max-h-[calc(100vh-310px)] ${
            selectedGroup ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Rechercher un dossier groupe"
              placeholder="Rechercher par nom, code, organisme…"
              className="border-[#E6E0D4] pl-9 text-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUT_FILTERS.map((f) => {
              const active = statutFilter === f.value;
              return (
                <Button
                  key={f.value}
                  type="button"
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  className={
                    active
                      ? 'h-7 bg-[#1E2D6B] text-xs text-white hover:bg-[#172355]'
                      : 'h-7 border-[#E6E0D4] text-xs text-muted-foreground hover:text-foreground'
                  }
                  onClick={() => setStatutFilter(f.value)}
                >
                  {f.label}
                </Button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {loading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chargement des dossiers groupes…
              </p>
            ) : filteredGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 p-8 text-center">
                <Users className="mx-auto h-8 w-8 text-[#C29B59]/70" />
                <p className="mt-2 text-sm font-medium text-[#1E2D6B]">
                  Aucun dossier groupe pour ce filtre
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Créez un dossier groupe pour bloquer des chambres et importer
                  une rooming list Excel.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-4 bg-[#1E2D6B] text-white hover:bg-[#172355]"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Créer un dossier groupe
                </Button>
              </div>
            ) : (
              filteredGroups.map((g) => {
                const isSelected = selectedGroupId === g.id;
                const statut = STATUT_META[g.statut];
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => void handleOpenGroup(g.id)}
                    className={`flex w-full flex-col gap-2.5 rounded-xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-[#1E2D6B] border-l-4 border-l-[#C29B59] bg-[#FAF8F4] shadow-xs'
                        : 'border-[#E6E0D4] bg-background hover:border-[#C29B59]/70 hover:bg-[#FAF8F4]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {g.code}
                          </span>
                          <Badge
                            variant={statut.variant}
                            className={`text-[11px] ${statut.className ?? ''}`}
                          >
                            {statut.label}
                          </Badge>
                        </div>
                        <h2 className="mt-1 truncate text-sm font-semibold text-[#1E2D6B]">
                          {g.nom}
                        </h2>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-semibold text-[#1E2D6B] tabular-nums">
                          {Number(g.kpi.totalEstime).toFixed(2)} MAD
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {g.nuits} nuit{g.nuits > 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-[#C29B59]" />
                        {new Date(g.dateArrivee).toLocaleDateString(
                          'fr-FR',
                        )} →{' '}
                        {new Date(g.dateDepart).toLocaleDateString('fr-FR')}
                      </span>
                      {g.company && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <Building2 className="h-3 w-3 text-[#C29B59]" />
                          <span className="truncate">
                            {g.company.raisonSociale}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E6E0D4]/70 pt-2 text-[11px] text-muted-foreground">
                      <span className="tabular-nums">
                        <strong className="text-foreground">
                          {g.kpi.actives}
                        </strong>{' '}
                        ch. actives
                      </span>
                      <span className="tabular-nums">
                        Check-in :{' '}
                        <strong className="text-emerald-700">
                          {g.kpi.checkedIn}/{g.kpi.actives}
                        </strong>
                      </span>
                      <span className="tabular-nums">
                        Check-out :{' '}
                        <strong className="text-foreground">
                          {g.kpi.checkedOut}
                        </strong>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Colonne droite : Fiche détaillée du groupe sélectionné */}
        <section className="min-w-0 lg:col-span-8 lg:max-h-[calc(100vh-310px)] lg:overflow-y-auto lg:pr-1">
          {detailLoading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-[#E6E0D4] bg-card p-8 text-sm text-muted-foreground">
              Chargement du dossier groupe…
            </div>
          ) : selectedGroup ? (
            <GroupDetailView
              group={selectedGroup}
              onBack={() => {
                setSelectedGroup(null);
                setSelectedGroupId(null);
                void load();
              }}
              onUpdated={(updated) => {
                setSelectedGroup(updated);
                void load();
              }}
            />
          ) : (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/50 p-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C29B59]/40 bg-white text-[#1E2D6B] shadow-xs">
                <Users className="h-6 w-6 text-[#C29B59]" />
              </div>
              <h2 className="mt-4 font-serif text-xl font-semibold text-[#1E2D6B]">
                Sélectionnez un dossier groupe
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                Choisissez un groupe dans la colonne de gauche pour gérer ses
                allocations, importer la rooming list depuis Excel, effectuer le
                check-in groupé ou télécharger la facture PDF nominative.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-5 border-[#1E2D6B]/30 text-[#1E2D6B]"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Créer un nouveau groupe
              </Button>
            </div>
          )}
        </section>
      </div>

      <CreateGroupDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setSelectedGroup(created);
          setSelectedGroupId(created.id);
          void load();
        }}
      />
    </div>
  );
}
