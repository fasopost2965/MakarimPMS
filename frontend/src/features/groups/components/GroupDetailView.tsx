import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  LogIn,
  LogOut,
  Phone,
  Save,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { toastManager } from '@/components/ui/toast';
import {
  checkInGroup,
  checkOutGroup,
  downloadGroupNominativePdf,
  generateGroupNominativeInvoice,
  getGroup,
  updateGroupRoomingList,
} from '../api';
import type {
  FormuleHebergement,
  GroupDetail,
  StatutGroupe,
  UpdateRoomingListRow,
} from '../types';

const STATUT_BADGE: Record<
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

const FORMULE_LABEL: Record<FormuleHebergement, string> = {
  ROOM_ONLY: 'Chambre seule',
  BED_AND_BREAKFAST: 'Petit-déjeuner inclus',
  HALF_BOARD: 'Demi-pension',
  FULL_BOARD: 'Pension complète',
};

const FOLIO_STATUS_LABEL: Record<'OUVERT' | 'SOLDE' | 'EN_COMPTE', string> = {
  OUVERT: 'Ouvert',
  SOLDE: 'Soldé',
  EN_COMPTE: 'En compte société',
};

interface EditableRow {
  id: number;
  guestNom: string;
  guestPrenom: string;
  guestCin: string;
  guestTelephone: string;
  roomId: string;
  nbAdultes: number;
  nbEnfants: number;
  tarifNuit: string;
  exclu: boolean;
}

interface Props {
  group: GroupDetail;
  onBack?: () => void;
  onUpdated: (group: GroupDetail) => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export function parseExcelRoomingText(text: string): Array<{
  nom: string;
  prenom: string;
  cin: string;
  telephone: string;
}> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.includes('\t')
        ? line.split('\t')
        : line.includes(';')
          ? line.split(';')
          : line.split(',');
      return {
        nom: (parts[0] ?? '').trim(),
        prenom: (parts[1] ?? '').trim(),
        cin: (parts[2] ?? '').trim(),
        telephone: (parts[3] ?? '').trim(),
      };
    })
    .filter((r) => r.nom || r.prenom || r.cin);
}

function formatMad(value: number): string {
  return `${value.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} MAD`;
}

export function GroupDetailView({ group, onBack, onUpdated }: Props) {
  const [activeTab, setActiveTab] = useState<'rooming' | 'billing'>('rooming');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [dirty, setDirty] = useState(false);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const [saving, setSaving] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(
      group.allocations.map((a) => ({
        id: a.id,
        guestNom: a.guestNom ?? a.stay?.guest?.nom ?? '',
        guestPrenom: a.guestPrenom ?? a.stay?.guest?.prenom ?? '',
        guestCin:
          a.guestCin ??
          a.stay?.policeRecords?.[0]?.numeroPiece ??
          a.stay?.guest?.pieceIdentite ??
          '',
        guestTelephone: a.guestTelephone ?? '',
        roomId: a.roomId ? String(a.roomId) : '',
        nbAdultes: a.nbAdultes,
        nbEnfants: a.nbEnfants,
        tarifNuit: String(Number(a.tarifNuit)),
        exclu: a.exclu,
      })),
    );
    setSelectedIds(new Set());
    setDirty(false);
    setActionError(null);
  }, [group]);

  const allocById = useMemo(
    () => new Map(group.allocations.map((a) => [a.id, a])),
    [group.allocations],
  );

  const nextAction = useMemo(() => {
    if (group.statut === 'CLOTURE') {
      return group.consolidatedInvoice
        ? `Dossier clôturé — Facture nominative ${group.consolidatedInvoice.numero} émise.`
        : 'Tous les séjours sont clôturés. Vous pouvez émettre la facture consolidée et télécharger le PDF nominatif avec CIN.';
    }
    if (group.kpi.checkedIn === 0) {
      const unnamed = rows.filter(
        (r) => !r.exclu && !r.guestNom.trim() && !r.guestPrenom.trim(),
      ).length;
      if (unnamed > 0) {
        return `${unnamed} chambre(s) sans nom de bénéficiaire — saisissez la rooming list ou collez-la depuis Excel, enregistrez, puis lancez le Check-in groupé.`;
      }
      return 'Rooming list prête — sélectionnez les chambres (ou toutes) et cliquez sur « Check-in groupé ».';
    }
    const inStay = group.kpi.checkedIn - group.kpi.checkedOut;
    if (inStay > 0) {
      return `${inStay} chambre(s) actuellement en séjour. Au départ, sélectionnez les chambres à clôturer puis lancez le Check-out groupé${group.company ? ' (en compte société)' : ''}.`;
    }
    return 'Prêt pour la facturation consolidée Master Folio et le téléchargement de la Facture Nominative avec CIN.';
  }, [group, rows]);

  function updateRow(id: number, patch: Partial<EditableRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setDirty(true);
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    const activeIds = rows.filter((r) => !r.exclu).map((r) => r.id);
    if (selectedIds.size === activeIds.length && activeIds.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(activeIds));
    }
  }

  function handleApplyPaste() {
    const parsed = parseExcelRoomingText(pasteText);
    if (parsed.length === 0) {
      setActionError(
        'Aucune ligne reconnue. Format attendu : Nom [Tab/;/,] Prénom [Tab/;/,] CIN [Tab/;/,] Téléphone.',
      );
      return;
    }
    let idx = 0;
    setRows((prev) =>
      prev.map((row) => {
        const alloc = allocById.get(row.id);
        if (row.exclu || alloc?.stayId) return row;
        if (idx >= parsed.length) return row;
        const p = parsed[idx++];
        return {
          ...row,
          guestNom: p.nom || row.guestNom,
          guestPrenom: p.prenom || row.guestPrenom,
          guestCin: p.cin || row.guestCin,
          guestTelephone: p.telephone || row.guestTelephone,
        };
      }),
    );
    setDirty(true);
    setPasteOpen(false);
    setPasteText('');
    toastManager.add({
      title: `${Math.min(idx, parsed.length)} ligne(s) importée(s)`,
      description: 'Pensez à cliquer sur « Enregistrer la rooming list ».',
      type: 'success',
    });
  }

  async function handleSaveRoomingList() {
    setSaving(true);
    setActionError(null);
    try {
      const payload: UpdateRoomingListRow[] = rows.map((r) => ({
        id: r.id,
        guestNom: r.guestNom,
        guestPrenom: r.guestPrenom,
        guestCin: r.guestCin,
        guestTelephone: r.guestTelephone,
        roomId: r.roomId ? Number(r.roomId) : null,
        nbAdultes: r.nbAdultes,
        nbEnfants: r.nbEnfants,
        tarifNuit: Number(r.tarifNuit) || 0,
        exclu: r.exclu,
      }));
      const updated = await updateGroupRoomingList(group.id, payload);
      onUpdated(updated);
      toastManager.add({
        title: 'Rooming list enregistrée',
        type: 'success',
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckIn() {
    if (dirty) {
      await handleSaveRoomingList();
    }
    setCheckingIn(true);
    setActionError(null);
    try {
      const ids = selectedIds.size > 0 ? [...selectedIds] : undefined;
      const res = await checkInGroup(group.id, ids);
      onUpdated(res.group);
      toastManager.add({
        title: `Check-in groupé : ${res.checkedInCount} chambre(s)`,
        description:
          res.errors.length > 0
            ? `${res.errors.length} erreur(s) : ${res.errors[0].message}`
            : 'Fiches de police pré-remplies pour les bénéficiaires avec CIN.',
        type: res.errors.length > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur au check-in groupé.',
      );
    } finally {
      setCheckingIn(false);
    }
  }

  async function handleCheckOut(miseEnCompte: boolean) {
    setCheckingOut(true);
    setActionError(null);
    try {
      const ids = selectedIds.size > 0 ? [...selectedIds] : undefined;
      const res = await checkOutGroup(group.id, {
        allocationIds: ids,
        miseEnCompte,
      });
      onUpdated(res.group);
      toastManager.add({
        title: `Check-out groupé : ${res.checkedOutCount} chambre(s)`,
        description:
          res.errors.length > 0
            ? `${res.errors.length} chambre(s) bloquée(s) : ${res.errors[0].message}`
            : miseEnCompte
              ? 'Folios transférés sur le compte société.'
              : 'Séjours clôturés.',
        type: res.errors.length > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur au check-out groupé.',
      );
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleEmitConsolidatedInvoice(
    typeFacture: 'DETAILLEE' | 'SYNTHETIQUE' = 'DETAILLEE',
  ) {
    setInvoicing(true);
    setActionError(null);
    try {
      const inv = await generateGroupNominativeInvoice(group.id, typeFacture);
      toastManager.add({
        title: `Facture consolidée ${inv.numero} émise`,
        description: `Total TTC : ${formatMad(Number(inv.montantTotal))}`,
        type: 'success',
      });
      const refreshed = await getGroup(group.id);
      onUpdated(refreshed);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la génération de la facture consolidée.',
      );
    } finally {
      setInvoicing(false);
    }
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    setActionError(null);
    try {
      await downloadGroupNominativePdf(group.id, group.code);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Erreur lors du téléchargement du PDF.',
      );
    } finally {
      setDownloadingPdf(false);
    }
  }

  const badge = STATUT_BADGE[group.statut];
  const pendingCheckinCount = group.allocations.filter(
    (a) => !a.exclu && !a.stayId,
  ).length;
  const activeStayCount = group.allocations.filter(
    (a) => a.stay?.statut === 'EN_COURS',
  ).length;

  return (
    <div className="space-y-5">
      {/* En-tête fiche groupe Palace 5* */}
      <div className="rounded-2xl border border-[#E6E0D4] bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            {onBack && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2 h-7 text-xs text-muted-foreground lg:hidden"
                onClick={onBack}
              >
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                Retour à la liste
              </Button>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#1E2D6B]">
                {group.nom}
              </h2>
              <Badge
                variant="outline"
                className="border-[#E6E0D4] bg-[#FAF8F4] font-mono text-xs text-[#1E2D6B]"
              >
                {group.code}
              </Badge>
              <Badge variant={badge.variant} className={badge.className}>
                {badge.label}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#C29B59]" />
                Du{' '}
                <strong className="text-foreground">
                  {new Date(group.dateArrivee).toLocaleDateString('fr-FR')}
                </strong>{' '}
                au{' '}
                <strong className="text-foreground">
                  {new Date(group.dateDepart).toLocaleDateString('fr-FR')}
                </strong>{' '}
                ({group.nuits} nuit{group.nuits > 1 ? 's' : ''})
              </span>

              {group.company && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#C29B59]" />
                  <strong className="text-foreground">
                    {group.company.raisonSociale}
                  </strong>
                  {group.company.ice && (
                    <span className="font-mono">(ICE {group.company.ice})</span>
                  )}
                </span>
              )}

              <span>
                Formule :{' '}
                <strong className="text-foreground">
                  {FORMULE_LABEL[group.formule] ?? group.formule}
                </strong>
              </span>

              <span>
                Extras :{' '}
                <strong className="text-foreground">
                  {group.modeExtras === 'GLOBAL'
                    ? 'Compte global groupe'
                    : 'Par chambre'}
                </strong>
              </span>

              {(group.contactNom || group.contactTel) && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#C29B59]" />
                  <span>
                    {[group.contactNom, group.contactTel]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-[#C29B59]/60 text-[#1E2D6B] hover:bg-[#FAF8F4]"
              onClick={() => void handleDownloadPdf()}
              disabled={downloadingPdf}
            >
              <Download className="mr-1.5 h-4 w-4 text-[#C29B59]" />
              {downloadingPdf
                ? 'Génération PDF…'
                : 'Facture Nominative CIN (PDF)'}
            </Button>

            {pendingCheckinCount > 0 && (
              <Button
                type="button"
                size="sm"
                className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
                onClick={() => void handleCheckIn()}
                disabled={checkingIn}
              >
                <LogIn className="mr-1.5 h-4 w-4" />
                {checkingIn
                  ? 'Check-in…'
                  : selectedIds.size > 0
                    ? `Check-in (${selectedIds.size})`
                    : `Check-in groupé (${pendingCheckinCount})`}
              </Button>
            )}

            {activeStayCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void handleCheckOut(Boolean(group.companyId))}
                disabled={checkingOut}
              >
                <LogOut className="mr-1.5 h-4 w-4" />
                {checkingOut
                  ? 'Check-out…'
                  : group.companyId
                    ? `Check-out En compte (${selectedIds.size || activeStayCount})`
                    : `Check-out (${selectedIds.size || activeStayCount})`}
              </Button>
            )}
          </div>
        </div>

        {/* Bandeau "Prochaine action" Palace */}
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#C29B59]/35 bg-[#FAF8F4] px-4 py-3 text-sm text-[#1E2D6B]">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#C29B59]" />
          <div>
            <span className="font-semibold">Prochaine étape : </span>
            <span className="text-foreground/85">{nextAction}</span>
          </div>
        </div>
      </div>

      {/* 4 KPI cards du dossier */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          className="border-[#E6E0D4]"
          label="Chambres actives"
          value={`${group.kpi.actives} / ${group.kpi.totalChambres}`}
          hint={`${group.kpi.assignees} chambre(s) assignée(s)`}
          icon={BedDouble}
          tone="primary"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="Enregistrées"
          value={group.kpi.checkedIn}
          hint="Check-in effectués"
          icon={UserCheck}
          tone="success"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="Clôturées"
          value={group.kpi.checkedOut}
          hint="Check-out validés"
          icon={CheckCircle2}
          tone="neutral"
        />
        <KpiCard
          className="border-[#E6E0D4]"
          label="Montant TTC"
          value={formatMad(Number(group.kpi.totalMontant))}
          hint={`Reste dû : ${formatMad(Number(group.kpi.soldeRestant))}`}
          icon={Wallet}
          tone={Number(group.kpi.soldeRestant) > 0 ? 'warning' : 'success'}
        />
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          <span>{actionError}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setActionError(null)}
          >
            Fermer
          </Button>
        </div>
      )}

      {/* Onglets Rooming List / Facturation */}
      <div className="rounded-2xl border border-[#E6E0D4] bg-card p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2 border-b border-[#E6E0D4]">
          <button
            type="button"
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'rooming'
                ? 'border-[#1E2D6B] text-[#1E2D6B]'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('rooming')}
          >
            <Users className="h-4 w-4" />
            Rooming List & Allocations ({rows.length})
          </button>
          <button
            type="button"
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'billing'
                ? 'border-[#1E2D6B] text-[#1E2D6B]'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('billing')}
          >
            <FileText className="h-4 w-4" />
            Facturation & PDF Palace
          </button>
        </div>

        {activeTab === 'rooming' && (
          <div className="space-y-3">
            {/* Barre d'actions rooming list */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-[#E6E0D4]"
                  onClick={() => setPasteOpen((v) => !v)}
                >
                  <ClipboardPaste className="mr-1.5 h-4 w-4 text-[#C29B59]" />
                  Coller depuis Excel
                </Button>
                {dirty && (
                  <Badge
                    variant="outline"
                    className="border-[#C29B59] bg-[#FAF8F4] text-[#8A692C]"
                  >
                    Modifications non enregistrées
                  </Badge>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
                onClick={() => void handleSaveRoomingList()}
                disabled={saving || !dirty}
              >
                <Save className="mr-1.5 h-4 w-4" />
                {saving ? 'Sauvegarde…' : 'Enregistrer la rooming list'}
              </Button>
            </div>

            {pasteOpen && (
              <div className="space-y-2 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-3.5">
                <p className="text-xs font-medium text-[#1E2D6B]">
                  Collez vos lignes Excel/CSV (une ligne par chambre :{' '}
                  <code className="rounded bg-white px-1.5 py-0.5 border border-[#E6E0D4]">
                    Nom ; Prénom ; CIN ; Téléphone
                  </code>
                  )
                </p>
                <textarea
                  rows={4}
                  className="w-full rounded-lg border border-[#E6E0D4] bg-background p-2.5 font-mono text-xs"
                  placeholder={
                    'Benali\tYoussef\tL445566\t0612345678\nIdrissi\tSalma\tL778899\t0698765432'
                  }
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setPasteOpen(false)}
                  >
                    Annuler
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
                    onClick={handleApplyPaste}
                  >
                    Appliquer au tableau
                  </Button>
                </div>
              </div>
            )}

            {/* Tableau Rooming List borné (zéro scroll infini) */}
            <div className="max-h-[420px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-[#E6E0D4] bg-[#FAF8F4] text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Tout sélectionner"
                        checked={
                          rows.filter((r) => !r.exclu).length > 0 &&
                          selectedIds.size ===
                            rows.filter((r) => !r.exclu).length
                        }
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="px-3 py-2.5">Catégorie</th>
                    <th className="px-3 py-2.5">Chambre</th>
                    <th className="px-3 py-2.5">Nom</th>
                    <th className="px-3 py-2.5">Prénom</th>
                    <th className="px-3 py-2.5">N° CIN / Passeport</th>
                    <th className="px-3 py-2.5 text-right">Tarif/nuit</th>
                    <th className="px-3 py-2.5">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4]/60">
                  {rows.map((row) => {
                    const alloc = allocById.get(row.id)!;
                    const locked = Boolean(alloc.stayId);
                    const compatibleRooms = group.availableRooms.filter(
                      (rm) => rm.roomTypeId === alloc.roomTypeId,
                    );

                    return (
                      <tr
                        key={row.id}
                        className={
                          row.exclu
                            ? 'bg-muted/30 opacity-60'
                            : 'hover:bg-[#FAF8F4]/60'
                        }
                      >
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Sélectionner ligne ${row.id}`}
                            disabled={row.exclu}
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleSelect(row.id)}
                          />
                        </td>
                        <td className="px-3 py-2 text-xs font-medium text-[#1E2D6B]">
                          {alloc.roomType.nom}
                        </td>
                        <td className="px-3 py-2">
                          {locked ? (
                            <span className="font-mono text-xs font-semibold text-[#1E2D6B]">
                              Ch.{' '}
                              {alloc.stay?.room?.numero ?? alloc.room?.numero}
                            </span>
                          ) : (
                            <select
                              aria-label={`Chambre pour ligne ${row.id}`}
                              className="h-8 rounded-md border border-[#E6E0D4] bg-background px-2 text-xs"
                              value={row.roomId}
                              disabled={row.exclu}
                              onChange={(e) =>
                                updateRow(row.id, { roomId: e.target.value })
                              }
                            >
                              <option value="">Auto</option>
                              {alloc.room &&
                                !compatibleRooms.some(
                                  (c) => c.id === alloc.room!.id,
                                ) && (
                                  <option value={String(alloc.room.id)}>
                                    Ch. {alloc.room.numero}
                                  </option>
                                )}
                              {compatibleRooms.map((rm) => (
                                <option key={rm.id} value={String(rm.id)}>
                                  Ch. {rm.numero}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            className="h-8 border-[#E6E0D4] text-xs"
                            placeholder="Nom"
                            value={row.guestNom}
                            disabled={locked || row.exclu}
                            onChange={(e) =>
                              updateRow(row.id, { guestNom: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            className="h-8 border-[#E6E0D4] text-xs"
                            placeholder="Prénom"
                            value={row.guestPrenom}
                            disabled={locked || row.exclu}
                            onChange={(e) =>
                              updateRow(row.id, { guestPrenom: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            className="h-8 border-[#E6E0D4] font-mono text-xs"
                            placeholder="Ex. L445566"
                            value={row.guestCin}
                            disabled={row.exclu}
                            onChange={(e) =>
                              updateRow(row.id, { guestCin: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                          {Number(row.tarifNuit).toFixed(2)} MAD
                        </td>
                        <td className="px-3 py-2">
                          {alloc.stay?.statut === 'CHECKOUT' ? (
                            <Badge variant="secondary" className="text-xs">
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Check-out
                            </Badge>
                          ) : alloc.stay?.statut === 'EN_COURS' ? (
                            <Badge className="bg-emerald-700 text-xs text-white">
                              En séjour
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              onClick={() =>
                                updateRow(row.id, { exclu: !row.exclu })
                              }
                            >
                              {row.exclu ? 'Réinclure' : 'Exclure'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'billing' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-4">
              <div>
                <h3 className="font-serif text-base font-semibold text-[#1E2D6B]">
                  Facturation Consolidée & Documents PDF Palace 5*
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {group.consolidatedInvoice
                    ? `Facture consolidée définitive ${group.consolidatedInvoice.numero} émise (${formatMad(Number(group.consolidatedInvoice.montantTotal))} TTC).`
                    : group.company
                      ? `Prêt à consolider les folios principaux sur le compte « ${group.company.raisonSociale} » (ICE ${group.company.ice ?? '—'}).`
                      : 'Aucune société rattachée : téléchargez la Facture Nominative Pro-forma avec CIN ou rattachez une société.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!group.consolidatedInvoice &&
                  group.companyId &&
                  group.kpi.checkedIn > 0 && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
                        onClick={() =>
                          void handleEmitConsolidatedInvoice('DETAILLEE')
                        }
                        disabled={invoicing}
                      >
                        <FileText className="mr-1.5 h-4 w-4" />
                        {invoicing ? 'Émission…' : 'Émettre Facture Nominative'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-[#1E2D6B]/30 text-[#1E2D6B]"
                        onClick={() =>
                          void handleEmitConsolidatedInvoice('SYNTHETIQUE')
                        }
                        disabled={invoicing}
                      >
                        <FileText className="mr-1.5 h-4 w-4" />
                        Facture Globale
                      </Button>
                    </>
                  )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-[#C29B59] bg-white text-[#1E2D6B] hover:bg-[#FAF8F4]"
                  onClick={() => void handleDownloadPdf()}
                  disabled={downloadingPdf}
                >
                  <Download className="mr-1.5 h-4 w-4 text-[#C29B59]" />
                  {downloadingPdf
                    ? 'Téléchargement…'
                    : 'Télécharger PDF Nominatif avec CIN'}
                </Button>
              </div>
            </div>

            <div className="max-h-[420px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-[#E6E0D4] bg-[#FAF8F4] text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Chambre</th>
                    <th className="px-3 py-2.5">Bénéficiaire</th>
                    <th className="px-3 py-2.5">N° CIN</th>
                    <th className="px-3 py-2.5">Statut Folio</th>
                    <th className="px-3 py-2.5 text-right">Montant TTC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4]/60">
                  {group.allocations
                    .filter((a) => !a.exclu)
                    .map((a, idx) => {
                      const folio = a.stay?.folios?.[0];
                      const total = folio
                        ? folio.lignes
                            .filter((l) => !l.annulee && l.type !== 'PAIEMENT')
                            .reduce(
                              (acc, l) =>
                                l.type === 'AJUSTEMENT_BAISSE'
                                  ? acc - Number(l.montant)
                                  : acc + Number(l.montant),
                              0,
                            )
                        : Number(a.tarifNuit) * group.nuits;

                      return (
                        <tr key={a.id} className="hover:bg-[#FAF8F4]/60">
                          <td className="px-3 py-2.5 font-mono text-xs font-medium text-[#1E2D6B]">
                            {a.stay?.room?.numero ?? a.room?.numero ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 font-medium">
                            {a.stay?.guest
                              ? `${a.stay.guest.prenom} ${a.stay.guest.nom}`
                              : `${a.guestPrenom ?? ''} ${a.guestNom ?? ''}`.trim() ||
                                `Bénéficiaire ${idx + 1}`}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs">
                            {a.guestCin ||
                              a.stay?.policeRecords?.[0]?.numeroPiece ||
                              a.stay?.guest?.pieceIdentite ||
                              '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            {folio ? (
                              <Badge
                                variant="outline"
                                className="border-[#E6E0D4] text-xs"
                              >
                                {FOLIO_STATUS_LABEL[folio.statutFolio] ??
                                  folio.statutFolio}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Non enregistré
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatMad(total)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
