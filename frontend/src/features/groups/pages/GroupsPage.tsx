import { useCallback, useEffect, useState } from 'react';
import { Building2, Calendar, Plus, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

const STATUT_LABEL: Record<StatutGroupe, string> = {
  OPTION: 'Option',
  CONFIRME: 'Confirmé',
  EN_SEJOUR: 'En séjour',
  CLOTURE: 'Clôturé',
  ANNULE: 'Annulé',
};

export function GroupsPage() {
  const [groups, setGroups] = useState<GroupListItem[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupDetail | null>(null);
  const [statutFilter, setStatutFilter] = useState<StatutGroupe | 'ALL'>('ALL');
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
    void load();
  }, [load]);

  async function handleOpenGroup(id: number) {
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
    }
  }

  if (selectedGroup) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <GroupDetailView
          group={selectedGroup}
          onBack={() => {
            setSelectedGroup(null);
            void load();
          }}
          onUpdated={(updated) => setSelectedGroup(updated)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dossiers Groupes & Contingents
          </h1>
          <p className="text-sm text-muted-foreground">
            Bloquez des contingents de chambres, gérez vos rooming lists (import
            Excel) et émettez des factures nominatives avec CIN.
          </p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Nouveau dossier groupe
        </Button>
      </div>

      {/* Filtres statut */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUT_FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            size="sm"
            variant={statutFilter === f.value ? 'default' : 'outline'}
            className="h-8 text-xs"
            onClick={() => setStatutFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <p className="mt-2 text-sm font-medium">
            Aucun dossier groupe pour ce filtre
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Créez un dossier groupe pour bloquer des chambres, coller une
            rooming list Excel et facturer un organisme ou une agence.
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-4"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Créer un dossier groupe
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => void handleOpenGroup(g.id)}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {g.code}
                    </span>
                    <Badge
                      variant={
                        g.statut === 'EN_SEJOUR' ? 'default' : 'secondary'
                      }
                      className="text-xs"
                    >
                      {STATUT_LABEL[g.statut]}
                    </Badge>
                  </div>
                  <h2 className="mt-1 text-base font-semibold">{g.nom}</h2>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-semibold tabular-nums">
                    {Number(g.kpi.totalEstime).toFixed(2)} MAD
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {g.nuits} nuit{g.nuits > 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {new Date(g.dateArrivee).toLocaleDateString('fr-FR')} →{' '}
                  {new Date(g.dateDepart).toLocaleDateString('fr-FR')}
                </span>
                {g.company && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" />
                    {g.company.raisonSociale}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between border-t pt-2.5 text-xs">
                <span>
                  <strong>{g.kpi.actives}</strong> ch. actives
                </span>
                <span>
                  Check-in :{' '}
                  <strong className="text-emerald-700">
                    {g.kpi.checkedIn}/{g.kpi.actives}
                  </strong>
                </span>
                <span>
                  Check-out : <strong>{g.kpi.checkedOut}</strong>
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <CreateGroupDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setSelectedGroup(created);
          void load();
        }}
      />
    </div>
  );
}
