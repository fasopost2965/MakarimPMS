import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/components/ui/tabs';
import {
  createTemplate,
  listLogs,
  listTemplates,
  updateTemplate,
} from '../api';
import type {
  CanalNotification,
  CreateNotificationTemplateInput,
  EvenementNotification,
  NotificationLog,
  NotificationTemplate,
  StatutNotification,
} from '../types';

const EVENEMENT_LABEL: Record<EvenementNotification, string> = {
  RESERVATION_CONFIRMEE: 'Réservation confirmée',
  RAPPEL_J_MOINS_1: 'Rappel J-1',
  POST_SEJOUR: 'Post-séjour',
  SELF_CHECKIN_LIEN: 'Lien self check-in',
  FACTURE_EMISE: 'Facture émise',
};

const CANAL_LABEL: Record<CanalNotification, string> = {
  EMAIL: 'Email',
  SMS: 'SMS',
  WHATSAPP: 'WhatsApp',
};

const STATUT_BADGE: Record<
  StatutNotification,
  { label: string; variant: 'success' | 'destructive' | 'outline' | 'warning' }
> = {
  ENVOYE: { label: 'Envoyé', variant: 'success' },
  ECHEC: { label: 'Échec', variant: 'destructive' },
  IGNORE: { label: 'Ignoré', variant: 'outline' },
  EN_ATTENTE: { label: 'En attente', variant: 'warning' },
};

const TEXTAREA_CLASS =
  'w-full rounded-lg border border-[#E6E0D4] bg-white px-3 py-2 text-sm text-[#141C2F] outline-none transition-colors focus-visible:border-[#1E2D6B] focus-visible:ring-3 focus-visible:ring-[#1E2D6B]/15';

function isToday(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function NotificationsPage() {
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [t, l] = await Promise.all([listTemplates(), listLogs()]);
      setTemplates(t);
      setLogs(l);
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

  const kpi = useMemo(() => {
    const logsToday = logs.filter((l) => isToday(l.createdAt));
    return {
      actifs: templates.filter((t) => t.actif).length,
      total: templates.length,
      envoyes: logsToday.filter((l) => l.statut === 'ENVOYE').length,
      echecs: logsToday.filter((l) => l.statut === 'ECHEC').length,
      ignores: logsToday.filter((l) => l.statut === 'IGNORE').length,
    };
  }, [templates, logs]);

  async function handleCreate(input: CreateNotificationTemplateInput) {
    setFormError(null);
    setSubmitting(true);
    try {
      await createTemplate(input);
      setDialogOpen(false);
      await refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-5 overflow-auto p-5 sm:p-7">
      {/* En-tête Palace Playfair Display */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6E0D4] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-6 rounded-full bg-[#C29B59]" />
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#7B5E2A] uppercase">
              Relation Client &amp; Messagerie
            </p>
          </div>
          <h1 className="font-serif mt-1 text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-3xl">
            Notifications &amp; Modèles
          </h1>
          <p className="mt-1 text-xs text-[#535C6E]">
            Configurez vos modèles d&apos;envoi automatique (Email, SMS,
            WhatsApp) et suivez le journal des expéditions.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setFormError(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-1.5 size-4" />
          Nouveau modèle
        </Button>
      </header>

      {/* 4 KPI Cards Palace */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Modèles actifs"
              value={
                <span className="tabular-nums">
                  {kpi.actifs} / {kpi.total}
                </span>
              }
              hint="Un modèle par couple événement × canal"
              icon={Bell}
              tone="primary"
              className="border-[#E6E0D4]"
            />
            <KpiCard
              label="Envoyés aujourd'hui"
              value={<span className="tabular-nums">{kpi.envoyes}</span>}
              hint="Messages transmis avec succès"
              icon={CheckCircle2}
              tone="success"
              className="border-[#E6E0D4]"
            />
            <KpiCard
              label="Échecs aujourd'hui"
              value={<span className="tabular-nums">{kpi.echecs}</span>}
              hint={
                kpi.echecs > 0
                  ? 'Vérifiez les coordonnées ou le fournisseur'
                  : 'Aucune erreur détectée'
              }
              icon={AlertTriangle}
              tone={kpi.echecs > 0 ? 'danger' : 'neutral'}
              className="border-[#E6E0D4]"
            />
            <KpiCard
              label="Ignorés aujourd'hui"
              value={<span className="tabular-nums">{kpi.ignores}</span>}
              hint="Opt-out client, modèle inactif ou contact manquant"
              icon={Ban}
              tone="neutral"
              className="border-[#E6E0D4]"
            />
          </div>

          <Tabs defaultValue="modeles" className="flex flex-col gap-4">
            <TabsList className="border border-[#E6E0D4] bg-[#F4F0E8]">
              <TabsTrigger value="modeles">
                <Mail className="size-3.5" />
                Modèles de messages
                <Badge
                  variant="outline"
                  className="ml-1 border-[#E6E0D4] bg-white px-1.5 py-0 text-[10px] tabular-nums"
                >
                  {templates.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="journal">
                <Send className="size-3.5" />
                Journal des envois
                <Badge
                  variant="outline"
                  className="ml-1 border-[#E6E0D4] bg-white px-1.5 py-0 text-[10px] tabular-nums"
                >
                  {logs.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsPanel value="modeles">
              <TemplatesSection templates={templates} onRefetch={refetch} />
            </TabsPanel>

            <TabsPanel value="journal">
              <JournalSection logs={logs} />
            </TabsPanel>
          </Tabs>
        </>
      )}

      {dialogOpen && (
        <CreateTemplateForm
          open
          onClose={() => setDialogOpen(false)}
          onConfirm={handleCreate}
          submitting={submitting}
          error={formError}
        />
      )}
    </div>
  );
}

interface Draft {
  sujet: string;
  corps: string;
  actif: boolean;
}

interface TemplatesSectionProps {
  templates: NotificationTemplate[];
  onRefetch: () => Promise<void>;
}

function TemplatesSection({ templates, onRefetch }: TemplatesSectionProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [motif, setMotif] = useState('');
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const editingTemplate = templates.find((t) => t.id === editingId) ?? null;

  function startEditing(t: NotificationTemplate) {
    if (editingId === t.id) {
      setEditingId(null);
      setDraft(null);
      setMotif('');
      setRowError(null);
      return;
    }
    setEditingId(t.id);
    setDraft({ sujet: t.sujet ?? '', corps: t.corps, actif: t.actif });
    setMotif('');
    setRowError(null);
  }

  async function handleSave() {
    if (!editingTemplate || !draft || !draft.corps.trim()) return;
    setSaving(true);
    setRowError(null);
    try {
      await updateTemplate(editingTemplate.id, {
        sujet:
          editingTemplate.canal === 'EMAIL'
            ? draft.sujet || undefined
            : undefined,
        corps: draft.corps,
        actif: draft.actif,
        motif: motif.trim() || undefined,
      });
      setEditingId(null);
      setDraft(null);
      setMotif('');
      await onRefetch();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/60 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Modèles de messages
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            Un modèle unique par couple événement × canal. Les variables
            <code className="mx-1 rounded bg-[#F4F0E8] px-1 py-0.5 text-[11px] text-[#1E2D6B]">
              {'{{variable}}'}
            </code>
            sont substituées à l&apos;envoi.
          </p>
        </div>
        <Badge
          variant="outline"
          className="border-[#E6E0D4] bg-white font-mono text-xs tabular-nums"
        >
          {templates.length} modèle{templates.length > 1 ? 's' : ''}
        </Badge>
      </div>

      <div className="max-h-[480px] overflow-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-bold tracking-wide text-[#535C6E] uppercase">
              <th className="w-52 px-5 py-2.5">Événement</th>
              <th className="w-28 px-3 py-2.5">Canal</th>
              <th className="px-3 py-2.5">Sujet</th>
              <th className="w-24 px-3 py-2.5">Statut</th>
              <th className="w-32 px-5 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEAE0]">
            {templates.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-10 text-center text-sm text-[#535C6E]"
                >
                  Aucun modèle configuré pour le moment.
                </td>
              </tr>
            ) : (
              templates.map((t) => {
                const isEditing = editingId === t.id;
                return (
                  <tr
                    key={t.id}
                    className={isEditing ? 'bg-[#EAEFF9]/40' : undefined}
                  >
                    <td className="px-5 py-3 font-medium text-[#141C2F]">
                      {EVENEMENT_LABEL[t.evenement]}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-medium text-[#3B4252]">
                        {t.canal === 'EMAIL' ? (
                          <Mail className="size-3 text-[#1E2D6B]" />
                        ) : (
                          <MessageSquare className="size-3 text-[#9A7432]" />
                        )}
                        {CANAL_LABEL[t.canal]}
                      </span>
                    </td>
                    <td className="max-w-md truncate px-3 py-3 text-xs text-[#535C6E]">
                      {t.sujet || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        variant={t.actif ? 'success' : 'outline'}
                        className="w-fit"
                      >
                        {t.actif ? 'Actif' : 'Inactif'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant={isEditing ? 'secondary' : 'outline'}
                        onClick={() => startEditing(t)}
                      >
                        <Pencil className="mr-1.5 size-3" />
                        {isEditing ? 'Fermer' : 'Modifier'}
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editingTemplate && draft && (
        <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4] p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wide text-[#8C7242] uppercase">
              Édition — {EVENEMENT_LABEL[editingTemplate.evenement]} (
              {CANAL_LABEL[editingTemplate.canal]})
            </span>
          </div>

          {editingTemplate.canal === 'EMAIL' && (
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="editSujet"
                className="text-xs font-medium text-[#535C6E]"
              >
                Sujet
              </Label>
              <Input
                id="editSujet"
                value={draft.sujet}
                onChange={(e) => setDraft({ ...draft, sujet: e.target.value })}
                className="bg-white"
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor="editCorps"
              className="text-xs font-medium text-[#535C6E]"
            >
              Corps du message
            </Label>
            <textarea
              id="editCorps"
              value={draft.corps}
              onChange={(e) => setDraft({ ...draft, corps: e.target.value })}
              rows={4}
              className={TEXTAREA_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[auto_1fr_auto]">
            <label className="flex items-center gap-2 pb-2 text-sm font-medium text-[#141C2F]">
              <input
                type="checkbox"
                checked={draft.actif}
                onChange={(e) =>
                  setDraft({ ...draft, actif: e.target.checked })
                }
                className="size-4 accent-[#1E2D6B]"
              />
              Modèle actif
            </label>
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="editMotif"
                className="text-xs font-medium text-[#535C6E]"
              >
                Note d&apos;audit (facultatif)
              </Label>
              <Input
                id="editMotif"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex. Ajout du lien direct pour réduire les appels réception"
                className="bg-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setEditingId(null);
                  setDraft(null);
                  setMotif('');
                }}
              >
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving || !draft.corps.trim()}
                disabledReason={
                  !saving && !draft.corps.trim()
                    ? 'Renseignez le corps du message'
                    : undefined
                }
                onClick={() => void handleSave()}
              >
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </div>
          </div>
          {rowError && (
            <p className="text-sm text-destructive" role="alert">
              {rowError}
            </p>
          )}
          <p className="text-[11px] text-[#535C6E]">
            L&apos;événement et le canal restent immuables une fois le modèle
            créé. Toute modification est enregistrée automatiquement dans le
            journal d&apos;audit.
          </p>
        </div>
      )}
    </div>
  );
}

interface CreateTemplateFormProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (input: CreateNotificationTemplateInput) => void;
  submitting: boolean;
  error: string | null;
}

function CreateTemplateForm({
  open,
  onClose,
  onConfirm,
  submitting,
  error,
}: CreateTemplateFormProps) {
  const [evenement, setEvenement] = useState<EvenementNotification>(
    'RESERVATION_CONFIRMEE',
  );
  const [canal, setCanal] = useState<CanalNotification>('EMAIL');
  const [sujet, setSujet] = useState('');
  const [corps, setCorps] = useState('');
  const [motif, setMotif] = useState('');

  const canSubmit = corps.trim().length > 0;
  const submitDisabledReason = !corps.trim()
    ? 'Renseignez le corps du message'
    : undefined;

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Nouveau modèle de notification"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSubmit) return;
        onConfirm({
          evenement,
          canal,
          sujet: canal === 'EMAIL' ? sujet || undefined : undefined,
          corps,
          motif: motif.trim() || undefined,
        });
      }}
      cancelLabel="Annuler"
      submitLabel="Créer le modèle"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={!canSubmit}
      submitDisabledReason={submitDisabledReason}
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="evenement">Événement déclencheur</Label>
        <Select
          value={evenement}
          onValueChange={(v) => v && setEvenement(v as EvenementNotification)}
          items={Object.entries(EVENEMENT_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
        >
          <SelectTrigger id="evenement" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(EVENEMENT_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="canal">Canal d&apos;envoi</Label>
        <Select
          value={canal}
          onValueChange={(v) => v && setCanal(v as CanalNotification)}
          items={Object.entries(CANAL_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
        >
          <SelectTrigger id="canal" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(CANAL_LABEL).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {canal === 'EMAIL' && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sujet">Sujet</Label>
          <Input
            id="sujet"
            value={sujet}
            onChange={(e) => setSujet(e.target.value)}
            placeholder="Ex. Confirmation de votre réservation"
          />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="corps">Corps du message</Label>
        <textarea
          id="corps"
          value={corps}
          onChange={(e) => setCorps(e.target.value)}
          rows={4}
          required
          placeholder="Ex. Bonjour {{prenom}}, votre réservation est confirmée…"
          className={TEXTAREA_CLASS}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="motif">Note d&apos;audit (facultatif)</Label>
        <Input
          id="motif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Activation du canal SMS pour les rappels J-1"
        />
      </div>
    </FormModal>
  );
}

const JOURNAL_PAGE_SIZE = 25;

function JournalSection({ logs }: { logs: NotificationLog[] }) {
  const [statutFilter, setStatutFilter] = useState<'ALL' | StatutNotification>(
    'ALL',
  );
  const [page, setPage] = useState(1);

  const filteredLogs = useMemo(
    () =>
      statutFilter === 'ALL'
        ? logs
        : logs.filter((l) => l.statut === statutFilter),
    [logs, statutFilter],
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredLogs.length / JOURNAL_PAGE_SIZE),
  );
  const currentPage = Math.min(page, totalPages);
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * JOURNAL_PAGE_SIZE;
    return filteredLogs.slice(start, start + JOURNAL_PAGE_SIZE);
  }, [filteredLogs, currentPage]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/60 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Journal des envois
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            Registre en ajout seul des notifications envoyées, en échec ou
            ignorées.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statutFilter}
            onValueChange={(v) => {
              if (!v) return;
              setStatutFilter(v as 'ALL' | StatutNotification);
              setPage(1);
            }}
            items={[
              { value: 'ALL', label: 'Tous les statuts' },
              { value: 'ENVOYE', label: 'Envoyé' },
              { value: 'ECHEC', label: 'Échec' },
              { value: 'IGNORE', label: 'Ignoré' },
              { value: 'EN_ATTENTE', label: 'En attente' },
            ]}
          >
            <SelectTrigger
              aria-label="Filtrer par statut"
              className="h-8 w-40 bg-white text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tous les statuts</SelectItem>
              <SelectItem value="ENVOYE">Envoyé</SelectItem>
              <SelectItem value="ECHEC">Échec</SelectItem>
              <SelectItem value="IGNORE">Ignoré</SelectItem>
              <SelectItem value="EN_ATTENTE">En attente</SelectItem>
            </SelectContent>
          </Select>
          <Badge
            variant="outline"
            className="border-[#E6E0D4] bg-white font-mono text-xs tabular-nums"
          >
            {filteredLogs.length} envoi{filteredLogs.length > 1 ? 's' : ''}
          </Badge>
        </div>
      </div>

      <div className="max-h-[540px] overflow-auto">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-bold tracking-wide text-[#535C6E] uppercase">
              <th className="w-40 px-5 py-2.5">Horodatage</th>
              <th className="w-48 px-3 py-2.5">Événement</th>
              <th className="w-28 px-3 py-2.5">Canal</th>
              <th className="px-3 py-2.5">Destinataire</th>
              <th className="w-28 px-5 py-2.5 text-right">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEAE0]">
            {paginatedLogs.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-10 text-center text-sm text-[#535C6E]"
                >
                  Aucun envoi enregistré pour ces critères.
                </td>
              </tr>
            ) : (
              paginatedLogs.map((log) => {
                const badge = STATUT_BADGE[log.statut];
                return (
                  <tr key={log.id} className="hover:bg-[#FAF8F4]/60">
                    <td className="px-5 py-3 font-mono text-xs whitespace-nowrap text-[#535C6E] tabular-nums">
                      {new Date(log.createdAt).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-3 py-3 font-medium text-[#141C2F]">
                      {EVENEMENT_LABEL[log.evenement]}
                    </td>
                    <td className="px-3 py-3 text-xs text-[#535C6E]">
                      {CANAL_LABEL[log.canal]}
                    </td>
                    <td className="max-w-md truncate px-3 py-3 text-xs text-[#3B4252]">
                      {log.destinataire || '—'}
                      {log.erreur && (
                        <p className="mt-0.5 truncate text-[11px] text-[#7B8394]">
                          {log.erreur}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Badge variant={badge.variant} className="w-fit">
                        {badge.label}
                      </Badge>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[#E6E0D4] bg-white px-5 py-2.5 text-xs text-[#535C6E]">
          <span className="tabular-nums">
            Page {currentPage} / {totalPages} · {filteredLogs.length} envoi(s)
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
      <p className="border-t border-[#EFEAE0] bg-[#FAF8F4] px-5 py-3 text-[11px] text-[#535C6E]">
        « Ignoré » couvre le consentement refusé, le modèle inactif ou
        l&apos;absence de destinataire — journal inaltérable, jamais modifié
        après coup.
      </p>
    </div>
  );
}
