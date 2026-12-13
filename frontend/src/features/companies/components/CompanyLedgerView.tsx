import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Printer,
  Receipt,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toastManager } from '@/components/ui/toast';
import { downloadInvoicePdf, getInvoice } from '@/features/billing/api';
import type { InvoiceDetail } from '@/features/billing/types';
import { InvoicePrintModal } from '@/features/billing/components/InvoicePrintModal';
import { getHotelConfig } from '@/features/parameters/api';
import type { HotelConfig } from '@/features/parameters/types';
import type { MoyenPaiement } from '@/features/payments/types';
import {
  addCompanyContact,
  createConsolidatedInvoice,
  getCompanyLedger,
  recordCompanyPayment,
  removeCompanyContact,
  updateCompany,
} from '../api';
import type { CompanyLedgerResponse } from '../types';

const ICE_REGEX = /^\d{15}$/;

const MOYEN_B2B: Array<{ value: MoyenPaiement; label: string }> = [
  { value: 'VIREMENT', label: 'Virement bancaire' },
  { value: 'CHEQUE', label: 'Chèque' },
  { value: 'ESPECES', label: 'Espèces' },
  { value: 'CARTE', label: 'Carte bancaire' },
];

const MOYEN_LABELS: Record<string, string> = {
  VIREMENT: 'Virement bancaire',
  CHEQUE: 'Chèque',
  ESPECES: 'Espèces',
  CARTE: 'Carte bancaire',
  COMPTE_ENTREPRISE: 'Compte entreprise',
};

function getMoyenLabel(moyen: string): string {
  return MOYEN_LABELS[moyen] ?? moyen;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type LedgerTab = 'folios' | 'factures' | 'paiements' | 'fiche';

function formatMoney(v: string | number | null | undefined) {
  const n = Number(v ?? 0);
  return `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;
}

interface Props {
  companyId: number;
  onBack: () => void;
  onUpdated: () => void;
}

export function CompanyLedgerView({ companyId, onBack, onUpdated }: Props) {
  const [ledger, setLedger] = useState<CompanyLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<LedgerTab>('folios');

  // Consolidation multi-séjours
  const [selectedFolioIds, setSelectedFolioIds] = useState<number[]>([]);
  const [consolidating, setConsolidating] = useState(false);

  // Règlement B2B
  const [payOpen, setPayOpen] = useState(false);
  const [payFolioId, setPayFolioId] = useState<string>('');
  const [payMoyen, setPayMoyen] = useState<MoyenPaiement>('VIREMENT');
  const [payMontant, setPayMontant] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // Aperçu / Impression Facture CGI Art. 145 & PDF officiel + Relevé de compte
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceDetail | null>(
    null,
  );
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<
    number | null
  >(null);
  const [statementOpen, setStatementOpen] = useState(false);

  // Édition fiche & contacts
  const [ice, setIce] = useState('');
  const [adresse, setAdresse] = useState('');
  const [delai, setDelai] = useState('30');
  const [conditions, setConditions] = useState('');
  const [plafond, setPlafond] = useState('');
  const [savingFiche, setSavingFiche] = useState(false);
  const [ficheError, setFicheError] = useState<string | null>(null);

  const [contactNom, setContactNom] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactTel, setContactTel] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [addingContact, setAddingContact] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCompanyLedger(companyId);
      setLedger(data);
      setIce(data.company.ice ?? '');
      setAdresse(data.company.adresse ?? '');
      setDelai(String(data.company.delaiPaiementJours ?? 30));
      setConditions(data.company.conditionsPaiement ?? '');
      setPlafond(data.company.plafondCredit ?? '');
      setSelectedFolioIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const billableFolios = useMemo(
    () => (ledger?.folios ?? []).filter((f) => !f.factureActive),
    [ledger],
  );
  const unpaidFolios = useMemo(
    () => (ledger?.folios ?? []).filter((f) => Number(f.soldeDu) > 0),
    [ledger],
  );
  const unpaidFolioItems = useMemo(
    () =>
      unpaidFolios.map((f) => ({
        value: String(f.id),
        label: `Folio #${f.id} · Ch. ${f.stay.room.numero} (${f.stay.guest.nom}) — Solde ${formatMoney(f.soldeDu)}`,
      })),
    [unpaidFolios],
  );
  const selectedPayFolio = useMemo(
    () => unpaidFolios.find((f) => String(f.id) === payFolioId) ?? null,
    [unpaidFolios, payFolioId],
  );

  const selectedTotal = useMemo(() => {
    if (!ledger) return 0;
    const set = new Set(selectedFolioIds);
    return ledger.folios
      .filter((f) => set.has(f.id))
      .reduce((acc, f) => acc + Number(f.totalCharges), 0);
  }, [ledger, selectedFolioIds]);

  function toggleFolio(id: number) {
    setSelectedFolioIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleAllBillable() {
    if (selectedFolioIds.length === billableFolios.length) {
      setSelectedFolioIds([]);
    } else {
      setSelectedFolioIds(billableFolios.map((f) => f.id));
    }
  }

  async function handleConsolidate() {
    if (selectedFolioIds.length === 0) return;
    setConsolidating(true);
    try {
      const inv = await createConsolidatedInvoice(companyId, {
        folioIds: selectedFolioIds,
      });
      toastManager.add({
        title: 'Facture consolidée émise',
        description: `Facture ${inv.numero} (${selectedFolioIds.length} séjour(s)) générée.`,
        type: 'success',
      });
      await load();
      onUpdated();
      setTab('factures');
    } catch (err) {
      toastManager.add({
        title: 'Erreur de consolidation',
        description: err instanceof Error ? err.message : 'Erreur inconnue',
        type: 'error',
      });
    } finally {
      setConsolidating(false);
    }
  }

  function resetPaymentForm() {
    setPayFolioId('');
    setPayMontant('');
    setPayMoyen('VIREMENT');
    setPayRef('');
    setPayError(null);
    setPayIdempotencyKey(crypto.randomUUID());
  }

  function openPaymentModal(defaultFolioId?: number) {
    const target =
      unpaidFolios.find((f) => f.id === defaultFolioId) ?? unpaidFolios[0];
    setPayFolioId(target ? String(target.id) : '');
    setPayMontant(target ? target.soldeDu : '');
    setPayMoyen('VIREMENT');
    setPayRef('');
    setPayError(null);
    setPayIdempotencyKey(crypto.randomUUID());
    setPayOpen(true);
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    const montantNum = Number(payMontant);
    if (!payFolioId || !Number.isFinite(montantNum) || montantNum <= 0) return;
    if (
      selectedPayFolio &&
      montantNum > Number(selectedPayFolio.soldeDu) + 0.005
    ) {
      setPayError('Le montant ne peut pas dépasser le solde dû du folio.');
      return;
    }
    setPaying(true);
    setPayError(null);
    try {
      await recordCompanyPayment(companyId, {
        folioId: Number(payFolioId),
        montant: montantNum,
        moyen: payMoyen,
        idempotencyKey: payIdempotencyKey,
        reference: payRef.trim() || undefined,
      });
      toastManager.add({
        title: 'Règlement B2B enregistré',
        description: `${formatMoney(montantNum)} (${getMoyenLabel(payMoyen)}) imputé au compte.`,
        type: 'success',
      });
      setPayOpen(false);
      resetPaymentForm();
      await load();
      onUpdated();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Erreur de règlement');
    } finally {
      setPaying(false);
    }
  }

  async function handleOpenInvoice(invoiceId: number) {
    try {
      const detail = await getInvoice(invoiceId);
      setPrintingInvoice(detail);
    } catch (err) {
      toastManager.add({
        title: 'Impossible de charger la facture',
        description: err instanceof Error ? err.message : 'Erreur inconnue',
        type: 'error',
      });
    }
  }

  async function handleDownloadOfficialPdf(invoiceId: number) {
    setDownloadingInvoiceId(invoiceId);
    try {
      await downloadInvoicePdf(invoiceId);
    } catch (err) {
      toastManager.add({
        title: 'Erreur de téléchargement PDF',
        description: err instanceof Error ? err.message : 'Erreur inconnue',
        type: 'error',
      });
    } finally {
      setDownloadingInvoiceId(null);
    }
  }

  const trimmedIce = ice.trim();
  const ficheIceInvalid = trimmedIce.length > 0 && !ICE_REGEX.test(trimmedIce);

  async function handleSaveFiche(e: FormEvent) {
    e.preventDefault();
    if (ficheIceInvalid) {
      setFicheError("L'ICE doit contenir exactement 15 chiffres.");
      return;
    }
    setSavingFiche(true);
    setFicheError(null);
    try {
      await updateCompany(companyId, {
        ice: trimmedIce || undefined,
        adresse: adresse.trim() || undefined,
        delaiPaiementJours: Number(delai) || 30,
        conditionsPaiement: conditions.trim() || undefined,
        plafondCredit: plafond.trim() !== '' ? Number(plafond) : undefined,
      });
      toastManager.add({
        title: 'Fiche entreprise mise à jour',
        type: 'success',
      });
      await load();
      onUpdated();
    } catch (err) {
      setFicheError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSavingFiche(false);
    }
  }

  async function handleAddContact(e: FormEvent) {
    e.preventDefault();
    if (!contactNom.trim()) return;
    setAddingContact(true);
    try {
      await addCompanyContact(companyId, {
        nom: contactNom.trim(),
        role: contactRole.trim() || undefined,
        telephone: contactTel.trim() || undefined,
        email: contactEmail.trim() || undefined,
      });
      setContactNom('');
      setContactRole('');
      setContactTel('');
      setContactEmail('');
      await load();
    } finally {
      setAddingContact(false);
    }
  }

  async function handleRemoveContact(contactId: number) {
    await removeCompanyContact(companyId, contactId);
    await load();
  }

  if (loading) {
    return (
      <p className="p-6 text-sm text-[#535C6E]">Chargement du Grand Livre…</p>
    );
  }
  if (error || !ledger) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <Button variant="outline" size="sm" className="w-fit" onClick={onBack}>
          <ArrowLeft className="size-4" />
          Retour à la Balance Âgée
        </Button>
        <p className="text-destructive text-sm">
          {error ?? 'Entreprise introuvable.'}
        </p>
      </div>
    );
  }

  const { company, synthese, folios, factures, paiements } = ledger;
  const encoursNum = Number(synthese.encours);
  const plafondNum = synthese.plafondCredit
    ? Number(synthese.plafondCredit)
    : null;
  const ratioCredit =
    plafondNum && plafondNum > 0
      ? Math.min(100, (encoursNum / plafondNum) * 100)
      : 0;

  const payMontantNum = Number(payMontant);
  const selectedSoldeDu = selectedPayFolio
    ? Number(selectedPayFolio.soldeDu)
    : null;
  const payExceedsBalance =
    selectedSoldeDu !== null &&
    Number.isFinite(payMontantNum) &&
    payMontantNum > selectedSoldeDu + 0.005;
  const paySubmitDisabled =
    unpaidFolios.length === 0 ||
    !payFolioId ||
    !Number.isFinite(payMontantNum) ||
    payMontantNum <= 0 ||
    payExceedsBalance;
  const paySubmitDisabledReason =
    unpaidFolios.length === 0
      ? 'Aucun folio impayé à régler'
      : !payFolioId
        ? 'Sélectionnez un folio à régler'
        : !Number.isFinite(payMontantNum) || payMontantNum <= 0
          ? 'Saisissez un montant strictement positif'
          : payExceedsBalance
            ? 'Le montant dépasse le solde dû du folio'
            : undefined;

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-5 overflow-auto p-5 sm:p-7">
      {/* Header Grand Livre Palace */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onBack}
            className="w-fit px-0 text-[#535C6E] hover:bg-transparent hover:text-[#1E2D6B]"
          >
            <ArrowLeft className="size-3.5" />
            Retour à la Balance Âgée (City Ledger)
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
              {company.raisonSociale}
            </h1>
            {company.ice ? (
              <Badge
                variant="secondary"
                className="border border-[#E6E0D4] bg-[#FAF8F4] text-[#141C2F] tabular-nums"
              >
                ICE {company.ice}
              </Badge>
            ) : (
              <Badge variant="warning">ICE manquant</Badge>
            )}
            <Badge
              variant="outline"
              className="border-[#E6E0D4] text-[#535C6E] tabular-nums"
            >
              Délai {company.delaiPaiementJours ?? 30} j
            </Badge>
            {synthese.plafondDepasse && (
              <Badge variant="destructive">Plafond dépassé</Badge>
            )}
          </div>
          {company.adresse && (
            <p className="text-xs text-[#535C6E]">{company.adresse}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setStatementOpen(true)}
            className="border-[#C29B59]/70 bg-white text-[#1E2D6B] hover:border-[#C29B59] hover:bg-[#FAF8F4]"
          >
            <Printer className="size-4 text-[#C29B59]" />
            Relevé de compte (PDF / Imprimer)
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={unpaidFolios.length === 0}
            disabledReason="Aucun folio impayé à régler"
            onClick={() => openPaymentModal()}
          >
            <Wallet className="size-4" />
            Enregistrer un règlement B2B
          </Button>
        </div>
      </header>

      {/* Synthèse crédit & tranches d'âge */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Encours total B2B"
          value={
            <span className="text-xl leading-7 text-[#141C2F]">
              {formatMoney(synthese.encours)}
            </span>
          }
          hint={
            plafondNum !== null
              ? `Plafond : ${formatMoney(plafondNum)}`
              : 'Aucun plafond configuré'
          }
          icon={Building2}
          tone={
            synthese.plafondDepasse
              ? 'danger'
              : ratioCredit > 80
                ? 'warning'
                : 'primary'
          }
          progress={plafondNum !== null ? ratioCredit : undefined}
          className="border-[#E6E0D4]"
        />

        <KpiCard
          label="Non échu (dans le délai)"
          value={
            <span className="text-xl leading-7 text-emerald-700">
              {formatMoney(synthese.nonEchu)}
            </span>
          }
          hint="Échéance à venir"
          icon={Clock}
          tone="success"
          className="border-[#E6E0D4]"
        />

        <KpiCard
          label="En retard (échu)"
          value={
            <span
              className={`text-xl leading-7 ${
                Number(synthese.totalEnRetard) > 0
                  ? 'text-destructive'
                  : 'text-[#141C2F]'
              }`}
            >
              {formatMoney(synthese.totalEnRetard)}
            </span>
          }
          hint={`1-30j : ${Number(synthese.retard1a30).toFixed(0)} · 31-60j : ${Number(synthese.retard31a60).toFixed(0)} · >60j : ${(Number(synthese.retard61a90) + Number(synthese.retardPlus90)).toFixed(0)} MAD`}
          icon={AlertTriangle}
          tone={Number(synthese.totalEnRetard) > 0 ? 'danger' : 'neutral'}
          className="border-[#E6E0D4]"
        />

        <KpiCard
          label="Séjours à consolider"
          value={
            <span className="text-xl leading-7 text-[#1E2D6B]">
              {billableFolios.length}
            </span>
          }
          hint={`${factures.length} facture(s) émise(s) au total`}
          icon={FileText}
          tone="primary"
          className="border-[#E6E0D4]"
        />
      </div>

      {/* Onglets segmentés Palace */}
      <div className="inline-flex w-fit flex-wrap items-center gap-1 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1">
        {(
          [
            {
              id: 'folios',
              label: `Séjours en compte (${folios.length})`,
              icon: Receipt,
            },
            {
              id: 'factures',
              label: `Factures B2B (${factures.length})`,
              icon: FileText,
            },
            {
              id: 'paiements',
              label: `Règlements (${paiements.length})`,
              icon: Wallet,
            },
            { id: 'fiche', label: 'Fiche & Contacts', icon: Building2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-[background-color,color,box-shadow] duration-150 ease-out ${
              tab === id
                ? 'bg-[#1E2D6B] text-[#FAF8F4] shadow-xs'
                : 'text-[#535C6E] hover:text-[#141C2F]'
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1 : Séjours en compte + consolidation mensuelle */}
      {tab === 'folios' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          {billableFolios.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5">
              <div className="text-xs tabular-nums">
                <span className="font-semibold text-[#141C2F]">
                  {selectedFolioIds.length} séjour(s) sélectionné(s)
                </span>
                {selectedFolioIds.length > 0 && (
                  <span className="ml-2 font-medium text-[#1E2D6B] tabular-nums">
                    Total à consolider : {formatMoney(selectedTotal)}
                  </span>
                )}
              </div>
              <Button
                size="sm"
                disabled={selectedFolioIds.length === 0 || consolidating}
                disabledReason={
                  consolidating
                    ? undefined
                    : selectedFolioIds.length === 0
                      ? 'Sélectionnez au moins un séjour non facturé'
                      : undefined
                }
                onClick={() => void handleConsolidate()}
              >
                <FileText className="size-4" />
                {consolidating
                  ? 'Génération…'
                  : `Générer facture consolidée (${selectedFolioIds.length})`}
              </Button>
            </div>
          )}

          {folios.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#535C6E]">
              Aucun séjour rattaché à cette entreprise pour le moment.
            </p>
          ) : (
            <div className="max-h-[520px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#FAF8F4]">
                  <TableRow className="border-[#E6E0D4]">
                    <TableHead className="w-10">
                      {billableFolios.length > 0 && (
                        <input
                          type="checkbox"
                          aria-label="Tout sélectionner"
                          checked={
                            selectedFolioIds.length > 0 &&
                            selectedFolioIds.length === billableFolios.length
                          }
                          onChange={toggleAllBillable}
                        />
                      )}
                    </TableHead>
                    <TableHead>Client &amp; Chambre</TableHead>
                    <TableHead>Séjour</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Facture</TableHead>
                    <TableHead className="text-right">Charges TTC</TableHead>
                    <TableHead className="text-right">Solde dû</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {folios.map((f) => {
                    const isBillable = !f.factureActive;
                    const unpaid = Number(f.soldeDu) > 0;
                    return (
                      <TableRow key={f.id} className="border-[#E6E0D4]">
                        <TableCell>
                          {isBillable ? (
                            <input
                              type="checkbox"
                              aria-label={`Sélectionner folio #${f.id}`}
                              checked={selectedFolioIds.includes(f.id)}
                              onChange={() => toggleFolio(f.id)}
                            />
                          ) : (
                            <CheckCircle2 className="size-4 text-[#C29B59]" />
                          )}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-[#141C2F]">
                            {f.stay.guest.prenom} {f.stay.guest.nom}
                          </p>
                          <p className="text-xs text-[#535C6E] tabular-nums">
                            Ch. {f.stay.room.numero} · Folio #{f.id}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-[#141C2F] tabular-nums">
                          {new Date(f.stay.dateCheckin).toLocaleDateString(
                            'fr-FR',
                          )}{' '}
                          →{' '}
                          {new Date(
                            f.stay.dateCheckoutReelle ??
                              f.stay.dateCheckoutPrevue,
                          ).toLocaleDateString('fr-FR')}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              f.statutFolio === 'SOLDE'
                                ? 'success'
                                : f.statutFolio === 'EN_COMPTE'
                                  ? 'warning'
                                  : 'secondary'
                            }
                          >
                            {f.statutFolio === 'EN_COMPTE'
                              ? 'En compte'
                              : f.statutFolio === 'SOLDE'
                                ? 'Soldé'
                                : 'Ouvert'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {f.factureActive ? (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                void handleOpenInvoice(f.factureActive!.id)
                              }
                              className="border-[#E6E0D4] text-[#1E2D6B] tabular-nums"
                            >
                              {f.factureActive.numero}
                            </Button>
                          ) : (
                            <span className="text-xs text-[#535C6E]">
                              Non facturé
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium text-[#141C2F] tabular-nums">
                          {formatMoney(f.totalCharges)}
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold tabular-nums ${
                            unpaid ? 'text-destructive' : 'text-emerald-700'
                          }`}
                        >
                          {formatMoney(f.soldeDu)}
                        </TableCell>
                        <TableCell className="text-right">
                          {unpaid && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openPaymentModal(f.id)}
                            >
                              Encaisser
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2 : Factures B2B */}
      {tab === 'factures' && (
        <div className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          {factures.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#535C6E]">
              Aucune facture B2B émise pour cette société.
            </p>
          ) : (
            <div className="max-h-[520px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#FAF8F4]">
                  <TableRow className="border-[#E6E0D4]">
                    <TableHead>N° Facture</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Émise le</TableHead>
                    <TableHead>Échéance</TableHead>
                    <TableHead className="text-right">Total HT</TableHead>
                    <TableHead className="text-right">Total TTC</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="text-right">Document</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {factures.map((inv) => (
                    <TableRow key={inv.id} className="border-[#E6E0D4]">
                      <TableCell className="font-semibold text-[#141C2F] tabular-nums">
                        {inv.numero}
                      </TableCell>
                      <TableCell>
                        {inv.estConsolidee ? (
                          <Badge variant="secondary" className="tabular-nums">
                            Consolidée ({inv.nbFolios} séjours)
                          </Badge>
                        ) : (
                          <Badge variant="outline">Individuelle</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-[#141C2F] tabular-nums">
                        {new Date(inv.createdAt).toLocaleDateString('fr-FR')}
                      </TableCell>
                      <TableCell className="text-xs text-[#141C2F] tabular-nums">
                        {inv.dateEcheance
                          ? new Date(inv.dateEcheance).toLocaleDateString(
                              'fr-FR',
                            )
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right text-xs text-[#535C6E] tabular-nums">
                        {formatMoney(inv.totalHt)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-[#141C2F] tabular-nums">
                        {formatMoney(inv.montantTotal)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            inv.statut === 'EMISE' ? 'success' : 'destructive'
                          }
                        >
                          {inv.statut === 'EMISE' ? 'Émise' : 'Annulée'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleOpenInvoice(inv.id)}
                          >
                            <Printer className="size-3.5" />
                            Aperçu / Imprimer
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            disabled={downloadingInvoiceId === inv.id}
                            onClick={() =>
                              void handleDownloadOfficialPdf(inv.id)
                            }
                            className="bg-[#1E2D6B] text-[#FAF8F4] hover:bg-[#162252]"
                          >
                            <Download className="size-3.5" />
                            {downloadingInvoiceId === inv.id
                              ? 'PDF…'
                              : 'Télécharger PDF officiel'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3 : Règlements reçus */}
      {tab === 'paiements' && (
        <div className="rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
          {paiements.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#535C6E]">
              Aucun règlement B2B enregistré pour cette société.
            </p>
          ) : (
            <div className="max-h-[520px] overflow-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#FAF8F4]">
                  <TableRow className="border-[#E6E0D4]">
                    <TableHead>Date</TableHead>
                    <TableHead>Client &amp; Chambre</TableHead>
                    <TableHead>Mode de règlement</TableHead>
                    <TableHead className="text-right">Montant</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paiements.map((p) => (
                    <TableRow key={p.id} className="border-[#E6E0D4]">
                      <TableCell className="text-xs text-[#141C2F] tabular-nums">
                        {new Date(p.createdAt).toLocaleDateString('fr-FR')}
                      </TableCell>
                      <TableCell className="text-[#141C2F]">
                        {p.guestNom}{' '}
                        <span className="text-xs text-[#535C6E] tabular-nums">
                          (Ch. {p.roomNumero})
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {getMoyenLabel(p.moyen)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(p.montant)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4 : Fiche & Contacts */}
      {tab === 'fiche' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => void handleSaveFiche(e)}
            className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]"
          >
            <div className="flex items-center gap-2 border-b border-[#EFEAE0] pb-2.5">
              <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Paramètres du compte B2B
              </h3>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-ice">ICE (15 chiffres)</Label>
              <Input
                id="edit-ice"
                value={ice}
                onChange={(e) => setIce(e.target.value.replace(/\s+/g, ''))}
                maxLength={15}
                className="tabular-nums"
              />
              {ficheIceInvalid && (
                <p className="text-destructive text-xs">
                  L'ICE marocain doit contenir exactement 15 chiffres (
                  {trimmedIce.length}/15).
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-adresse">Adresse</Label>
              <Input
                id="edit-adresse"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-delai">Délai paiement (jours)</Label>
                <Input
                  id="edit-delai"
                  type="number"
                  min={0}
                  max={365}
                  value={delai}
                  onChange={(e) => setDelai(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-plafond">Plafond crédit (MAD)</Label>
                <Input
                  id="edit-plafond"
                  type="number"
                  step="0.01"
                  min={0}
                  value={plafond}
                  onChange={(e) => setPlafond(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-cond">Conditions de paiement</Label>
              <Input
                id="edit-cond"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
              />
            </div>
            {ficheError && (
              <p className="text-destructive text-xs">{ficheError}</p>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={savingFiche || ficheIceInvalid}
              disabledReason={
                ficheIceInvalid
                  ? "L'ICE doit contenir exactement 15 chiffres"
                  : undefined
              }
            >
              {savingFiche
                ? 'Enregistrement…'
                : 'Enregistrer les modifications'}
            </Button>
          </form>

          <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(30,45,107,0.08)]">
            <div className="flex items-center gap-2 border-b border-[#EFEAE0] pb-2.5">
              <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
              <h3 className="font-serif text-base font-semibold text-[#141C2F]">
                Contacts entreprise
              </h3>
            </div>
            {company.contacts.length === 0 ? (
              <p className="text-xs text-[#535C6E]">Aucun contact renseigné.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {company.contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#141C2F]">
                        {c.nom} {c.role ? `· ${c.role}` : ''}
                      </p>
                      <p className="text-[#535C6E] tabular-nums">
                        {[c.telephone, c.email].filter(Boolean).join(' · ') ||
                          '—'}
                      </p>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Supprimer le contact ${c.nom}`}
                      onClick={() => void handleRemoveContact(c.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => void handleAddContact(e)}
              className="mt-2 grid grid-cols-2 gap-2 border-t border-[#E6E0D4] pt-3"
            >
              <Input
                placeholder="Nom du contact"
                value={contactNom}
                onChange={(e) => setContactNom(e.target.value)}
                required
              />
              <Input
                placeholder="Fonction (ex. Comptabilité)"
                value={contactRole}
                onChange={(e) => setContactRole(e.target.value)}
              />
              <Input
                placeholder="Téléphone"
                value={contactTel}
                onChange={(e) => setContactTel(e.target.value)}
                className="tabular-nums"
              />
              <Input
                placeholder="Email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="col-span-2"
                disabled={addingContact || !contactNom.trim()}
                disabledReason={
                  addingContact
                    ? undefined
                    : !contactNom.trim()
                      ? 'Saisissez le nom du contact'
                      : undefined
                }
              >
                <UserPlus className="size-3.5" />
                Ajouter un contact
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Modale Règlement B2B (FormModal Palace) */}
      <FormModal
        open={payOpen}
        onOpenChange={(next) => {
          if (!next && !paying) {
            setPayOpen(false);
            resetPaymentForm();
          }
        }}
        title="Enregistrer un règlement B2B"
        description={company.raisonSociale}
        size="md"
        onSubmit={(e) => void handleRecordPayment(e)}
        submitLabel="Valider le règlement"
        submitting={paying}
        submittingLabel="Enregistrement…"
        submitDisabled={paySubmitDisabled}
        submitDisabledReason={paySubmitDisabledReason}
        error={payError}
      >
        {unpaidFolios.length === 0 ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
            <div className="flex flex-col gap-0.5">
              <p className="font-semibold">Aucun folio impayé à régler</p>
              <p className="text-emerald-800/90">
                Tous les folios de ce compte entreprise sont soldés. Aucun
                règlement B2B n&apos;est requis pour le moment.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="b2b-folio">Folio à régler</Label>
              <Select
                items={unpaidFolioItems}
                value={payFolioId}
                onValueChange={(v) => {
                  if (!v) return;
                  setPayFolioId(v);
                  setPayError(null);
                  const found = unpaidFolios.find((f) => String(f.id) === v);
                  if (found) setPayMontant(found.soldeDu);
                }}
              >
                <SelectTrigger id="b2b-folio" className="w-full">
                  <SelectValue placeholder="Sélectionner un folio…" />
                </SelectTrigger>
                <SelectContent>
                  {unpaidFolioItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedPayFolio && (
              <div
                data-testid="b2b-folio-summary"
                className="flex flex-col gap-2 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#535C6E]">
                  <span className="font-medium text-[#1E2D6B]">
                    Folio #{selectedPayFolio.id} · Ch.{' '}
                    {selectedPayFolio.stay.room.numero} (
                    {`${selectedPayFolio.stay.guest.prenom} ${selectedPayFolio.stay.guest.nom}`.trim()}
                    )
                  </span>
                  {selectedPayFolio.factureActive && (
                    <span className="rounded bg-white px-1.5 py-0.5 font-medium text-[#1E2D6B] ring-1 ring-[#E6E0D4] tabular-nums">
                      Facture {selectedPayFolio.factureActive.numero}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-[#E6E0D4]/80 pt-2 text-xs">
                  <div>
                    <p className="text-[11px] text-[#535C6E]">
                      Montant facturé
                    </p>
                    <p className="font-semibold text-[#141C2F] tabular-nums">
                      {formatMoney(selectedPayFolio.totalCharges)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#535C6E]">Déjà réglé</p>
                    <p className="font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(selectedPayFolio.totalPaye)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-[#535C6E]">Solde dû</p>
                    <p className="font-bold text-[#1E2D6B] tabular-nums">
                      {formatMoney(selectedPayFolio.soldeDu)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="b2b-moyen">Mode de règlement</Label>
                <Select
                  items={MOYEN_B2B}
                  value={payMoyen}
                  onValueChange={(v) => v && setPayMoyen(v as MoyenPaiement)}
                >
                  <SelectTrigger id="b2b-moyen" className="w-full">
                    <SelectValue placeholder="Sélectionner un mode…" />
                  </SelectTrigger>
                  <SelectContent>
                    {MOYEN_B2B.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="b2b-montant">Montant (MAD)</Label>
                <Input
                  id="b2b-montant"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={
                    selectedPayFolio
                      ? Number(selectedPayFolio.soldeDu)
                      : undefined
                  }
                  value={payMontant}
                  onChange={(e) => {
                    setPayMontant(e.target.value);
                    setPayError(null);
                  }}
                  aria-invalid={payExceedsBalance || undefined}
                  className="tabular-nums"
                  required
                />
                {payExceedsBalance && (
                  <p className="text-destructive text-[11px]">
                    Ne peut pas dépasser le solde dû (
                    {formatMoney(selectedPayFolio?.soldeDu)}).
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="b2b-ref">Référence (N° chèque / virement)</Label>
              <Input
                id="b2b-ref"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Ex. Chèque Attijari #458921"
              />
            </div>
          </>
        )}
      </FormModal>

      {/* Modale Relevé de compte Palace 5* (Grand Livre imprimable / PDF) */}
      <CompanyStatementModal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        ledger={ledger}
      />

      {/* Modale d'impression CGI Art. 145 */}
      {printingInvoice && (
        <InvoicePrintModal
          open={Boolean(printingInvoice)}
          onClose={() => setPrintingInvoice(null)}
          invoice={printingInvoice}
          folio={printingInvoice.folio}
          guest={
            printingInvoice.folio.company
              ? {
                  nom: printingInvoice.folio.company.raisonSociale,
                  prenom: '',
                  email: null,
                }
              : printingInvoice.folio.stay.guest
          }
          room={printingInvoice.folio.stay.room}
          stay={printingInvoice.folio.stay}
        />
      )}
    </div>
  );
}

interface StatementEntry {
  id: string;
  date: string;
  timestamp: number;
  reference: string;
  libelle: string;
  debit: number;
  credit: number;
  solde: number;
}

function CompanyStatementModal({
  open,
  onClose,
  ledger,
}: {
  open: boolean;
  onClose: () => void;
  ledger: CompanyLedgerResponse;
}) {
  const [hotelConfig, setHotelConfig] = useState<HotelConfig | null>(null);

  useEffect(() => {
    if (!open) return;
    getHotelConfig()
      .then(setHotelConfig)
      .catch(() => setHotelConfig(null));
  }, [open]);

  const { company, synthese, folios, paiements } = ledger;

  const entries = useMemo<StatementEntry[]>(() => {
    const raw: Array<Omit<StatementEntry, 'solde'>> = [];

    for (const f of folios) {
      const dateStr = f.dateMiseEnCompte ?? f.stay.dateCheckin;
      const ts = new Date(dateStr).getTime();
      const guestName = `${f.stay.guest.prenom} ${f.stay.guest.nom}`.trim();
      const ref = f.factureActive
        ? `Facture ${f.factureActive.numero}`
        : `Folio #${f.id}`;
      raw.push({
        id: `folio-${f.id}`,
        date: dateStr,
        timestamp: Number.isNaN(ts) ? 0 : ts,
        reference: ref,
        libelle: `Séjour Ch. ${f.stay.room.numero} — ${guestName}`,
        debit: Number(f.totalCharges) || 0,
        credit: 0,
      });
    }

    for (const p of paiements) {
      const ts = new Date(p.createdAt).getTime();
      raw.push({
        id: `pay-${p.id}`,
        date: p.createdAt,
        timestamp: Number.isNaN(ts) ? 0 : ts,
        reference: `Règlement · ${getMoyenLabel(p.moyen)}`,
        libelle: `Encaissement Folio #${p.folioId} — Ch. ${p.roomNumero} (${p.guestNom})`,
        debit: 0,
        credit: Number(p.montant) || 0,
      });
    }

    raw.sort((a, b) => a.timestamp - b.timestamp);

    let running = 0;
    return raw.map((row) => {
      running = running + row.debit - row.credit;
      return { ...row, solde: running };
    });
  }, [folios, paiements]);

  const totals = useMemo(() => {
    const totalDebit = entries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredit = entries.reduce((sum, e) => sum + e.credit, 0);
    return {
      totalDebit,
      totalCredit,
      soldeFinal: totalDebit - totalCredit,
    };
  }, [entries]);

  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const hotelName = hotelConfig?.raisonSociale ?? 'Hôtel Makarim Tétouan';

  const hotelLegalLine = [
    hotelConfig?.ice ? `ICE : ${hotelConfig.ice}` : null,
    hotelConfig?.identifiantFiscal
      ? `IF : ${hotelConfig.identifiantFiscal}`
      : null,
    hotelConfig?.rc ? `RC : ${hotelConfig.rc}` : null,
    hotelConfig?.patente ? `Patente : ${hotelConfig.patente}` : null,
    hotelConfig?.cnss ? `CNSS : ${hotelConfig.cnss}` : null,
  ]
    .filter(Boolean)
    .join('  •  ');

  function buildPrintHtml(): string {
    const rowsHtml =
      entries.length === 0
        ? `<tr><td colspan="6" class="empty-cell">Aucune écriture enregistrée dans le Grand Livre de ce compte.</td></tr>`
        : entries
            .map(
              (row, idx) => `
          <tr class="${idx % 2 === 1 ? 'alt-row' : ''}">
            <td class="nowrap muted">${escapeHtml(new Date(row.date).toLocaleDateString('fr-FR'))}</td>
            <td class="ref">${escapeHtml(row.reference)}</td>
            <td class="libelle">${escapeHtml(row.libelle)}</td>
            <td class="num">${row.debit > 0 ? escapeHtml(formatMoney(row.debit)) : '—'}</td>
            <td class="num credit">${row.credit > 0 ? escapeHtml(formatMoney(row.credit)) : '—'}</td>
            <td class="num solde">${escapeHtml(formatMoney(row.solde))}</td>
          </tr>`,
            )
            .join('');

    const enRetardClass =
      Number(synthese.totalEnRetard) > 0 ? 'kpi-danger' : '';

    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Relevé de compte B2B — ${escapeHtml(company.raisonSociale)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #141C2F;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      border: 1px solid #E6E0D4;
      border-radius: 10px;
      overflow: hidden;
      background: #ffffff;
    }
    .header {
      background: #1E2D6B;
      color: #ffffff;
      padding: 18px 22px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .header-eyebrow {
      margin: 0;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #F0DCAC;
    }
    .header-title {
      margin: 4px 0 0;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 18px;
      font-weight: 600;
      color: #ffffff;
    }
    .header-sub {
      margin: 4px 0 0;
      font-size: 10px;
      color: #DCE3F5;
    }
    .header-right {
      text-align: right;
      white-space: nowrap;
    }
    .header-date {
      margin: 2px 0 0;
      font-size: 12px;
      font-weight: 700;
      color: #ffffff;
      font-variant-numeric: tabular-nums;
    }
    .gold-rule { height: 4px; background: #C29B59; }
    .ivory-rule { height: 2px; background: #E6E0D4; }
    .content { padding: 18px 22px; }
    .company-box {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 14px;
      border: 1px solid #E6E0D4;
      border-radius: 8px;
      background: #FAF8F4;
      margin-bottom: 14px;
    }
    .company-eyebrow {
      margin: 0;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #C29B59;
    }
    .company-name {
      margin: 3px 0 0;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 14px;
      font-weight: 600;
      color: #1E2D6B;
    }
    .company-meta { margin: 2px 0 0; font-size: 10px; color: #535C6E; }
    .company-fiscal {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .company-fiscal p { margin: 2px 0; font-size: 10px; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      border: 1px solid #E6E0D4;
      border-radius: 6px;
      padding: 8px 10px;
      background: #ffffff;
    }
    .kpi-label { margin: 0; font-size: 9.5px; color: #535C6E; }
    .kpi-val {
      margin: 3px 0 0;
      font-size: 12px;
      font-weight: 700;
      color: #141C2F;
      font-variant-numeric: tabular-nums;
    }
    .kpi-primary { color: #1E2D6B; }
    .kpi-success { color: #047857; }
    .kpi-danger { color: #B91C1C; }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #E6E0D4;
      font-size: 10px;
    }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #1E2D6B;
      color: #ffffff;
      padding: 8px;
      text-align: left;
      font-weight: 600;
      border-bottom: 2px solid #C29B59;
      white-space: nowrap;
    }
    th.num, td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    td {
      padding: 7px 8px;
      border-bottom: 1px solid #E6E0D4;
      vertical-align: top;
    }
    .alt-row td { background: #FAF8F4; }
    .nowrap { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .muted { color: #535C6E; }
    .ref { font-weight: 600; color: #1E2D6B; white-space: nowrap; }
    .libelle { word-break: break-word; }
    .credit { color: #047857; font-weight: 600; }
    .solde { font-weight: 700; color: #141C2F; }
    .empty-cell { text-align: center; padding: 20px; color: #535C6E; }
    tfoot td {
      border-top: 2px solid #1E2D6B;
      border-bottom: none;
      background: #FAF8F4;
      font-weight: 700;
      padding: 9px 8px;
    }
    .total-label {
      text-align: right;
      color: #1E2D6B;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .total-solde { color: #1E2D6B; }
    .footer {
      margin-top: 16px;
      padding-top: 10px;
      border-top: 1px solid #C29B59;
      text-align: center;
      font-size: 9.5px;
      color: #535C6E;
    }
    .footer-tagline {
      margin: 0;
      font-family: Georgia, "Times New Roman", serif;
      font-style: italic;
      font-size: 10.5px;
      color: #1E2D6B;
    }
    .footer-legal { margin: 4px 0 0; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <p class="header-eyebrow">${escapeHtml(hotelName)} · Comptabilité B2B</p>
        <h1 class="header-title">RELEVÉ DE COMPTE · GRAND LIVRE CLIENT</h1>
        ${hotelConfig?.adresse ? `<p class="header-sub">${escapeHtml(hotelConfig.adresse)}</p>` : ''}
      </div>
      <div class="header-right">
        <p class="header-eyebrow">Date d'arrêté</p>
        <p class="header-date">${escapeHtml(todayLabel)}</p>
        <p class="header-sub">Délai contractuel : ${company.delaiPaiementJours ?? 30} jours</p>
      </div>
    </div>
    <div class="gold-rule"></div>
    <div class="ivory-rule"></div>
    <div class="content">
      <div class="company-box">
        <div>
          <p class="company-eyebrow">Société / Organisme</p>
          <p class="company-name">${escapeHtml(company.raisonSociale)}</p>
          ${company.adresse ? `<p class="company-meta">${escapeHtml(company.adresse)}</p>` : ''}
          ${company.conditionsPaiement ? `<p class="company-meta">Conditions : ${escapeHtml(company.conditionsPaiement)}</p>` : ''}
        </div>
        <div class="company-fiscal">
          <p><span class="muted">ICE : </span><strong>${escapeHtml(company.ice ?? '—')}</strong></p>
          <p><span class="muted">IF : </span><strong>${escapeHtml(company.identifiantFiscal ?? '—')}</strong></p>
          <p><span class="muted">RC : </span><strong>${escapeHtml(company.rc ?? '—')}</strong></p>
        </div>
      </div>

      <div class="kpis">
        <div class="kpi">
          <p class="kpi-label">Encours total</p>
          <p class="kpi-val kpi-primary">${escapeHtml(formatMoney(synthese.encours))}</p>
        </div>
        <div class="kpi">
          <p class="kpi-label">Non échu</p>
          <p class="kpi-val kpi-success">${escapeHtml(formatMoney(synthese.nonEchu))}</p>
        </div>
        <div class="kpi">
          <p class="kpi-label">En retard</p>
          <p class="kpi-val ${enRetardClass}">${escapeHtml(formatMoney(synthese.totalEnRetard))}</p>
        </div>
        <div class="kpi">
          <p class="kpi-label">Plafond crédit</p>
          <p class="kpi-val">${synthese.plafondCredit ? escapeHtml(formatMoney(synthese.plafondCredit)) : 'Non plafonné'}</p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Référence</th>
            <th>Libellé</th>
            <th class="num">Débit</th>
            <th class="num">Crédit</th>
            <th class="num">Solde</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td colspan="3" class="total-label">Totaux &amp; Solde net dû</td>
            <td class="num">${escapeHtml(formatMoney(totals.totalDebit))}</td>
            <td class="num credit">${escapeHtml(formatMoney(totals.totalCredit))}</td>
            <td class="num total-solde">${escapeHtml(formatMoney(totals.soldeFinal))}</td>
          </tr>
        </tfoot>
      </table>

      <div class="footer">
        <p class="footer-tagline">Merci de votre confiance — Service Comptabilité Clients B2B.</p>
        ${hotelLegalLine ? `<p class="footer-legal">${escapeHtml(hotelLegalLine)}</p>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  function handlePrintStatement() {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(buildPrintHtml());
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 250);
    }, 150);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[85vh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden border border-[#E6E0D4] bg-[#FAF8F4] p-0 sm:max-w-4xl">
        {/* Double filet signature Palace Makarim */}
        <div className="h-1 w-full shrink-0 bg-[#1E2D6B]" aria-hidden="true" />
        <div
          className="h-0.5 w-full shrink-0 bg-[#C29B59]"
          aria-hidden="true"
        />

        <DialogHeader className="shrink-0 border-b border-[#E6E0D4] bg-white px-6 py-4 pr-12">
          <DialogTitle className="font-serif text-lg font-semibold text-[#1E2D6B]">
            Relevé de compte B2B — {company.raisonSociale}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#535C6E]">
            Grand Livre client · Arrêté au {todayLabel}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div
            id="releve-compte-imprimable"
            className="mx-auto overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-sm"
          >
            {/* En-tête Palace 5* : Bleu #1E2D6B + double filet Or #C29B59 */}
            <div className="bg-[#1E2D6B] px-6 py-5 text-white">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#F0DCAC] uppercase">
                    {hotelName} · Comptabilité B2B
                  </p>
                  <h2 className="mt-1 font-serif text-xl font-semibold tracking-tight text-white">
                    RELEVÉ DE COMPTE · GRAND LIVRE CLIENT
                  </h2>
                  {hotelConfig?.adresse && (
                    <p className="mt-1 text-xs text-[#DCE3F5]">
                      {hotelConfig.adresse}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium tracking-wider text-[#F0DCAC] uppercase">
                    Date d&apos;arrêté
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                    {todayLabel}
                  </p>
                  <p className="mt-1 text-xs text-[#DCE3F5] tabular-nums">
                    Délai contractuel : {company.delaiPaiementJours ?? 30} jours
                  </p>
                </div>
              </div>
            </div>
            {/* Double filet signature Or brossé */}
            <div className="h-1 w-full bg-[#C29B59]" aria-hidden="true" />
            <div className="h-0.5 w-full bg-[#E6E0D4]" aria-hidden="true" />

            <div className="flex flex-col gap-5 p-6">
              {/* Identité fiscale société (ICE / IF / RC) */}
              <div className="grid gap-4 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#7B5E2A] uppercase">
                    Société / Organisme
                  </p>
                  <p className="mt-1 font-serif text-base font-semibold text-[#1E2D6B]">
                    {company.raisonSociale}
                  </p>
                  {company.adresse && (
                    <p className="mt-0.5 text-xs text-[#535C6E]">
                      {company.adresse}
                    </p>
                  )}
                  {company.conditionsPaiement && (
                    <p className="mt-1 text-xs text-[#535C6E]">
                      Conditions : {company.conditionsPaiement}
                    </p>
                  )}
                </div>
                <div className="flex flex-col justify-center gap-1 text-xs sm:items-end">
                  <p className="font-medium text-[#141C2F] tabular-nums">
                    <span className="text-[#535C6E]">ICE : </span>
                    {company.ice ?? '—'}
                  </p>
                  <p className="font-medium text-[#141C2F] tabular-nums">
                    <span className="text-[#535C6E]">IF : </span>
                    {company.identifiantFiscal ?? '—'}
                  </p>
                  <p className="font-medium text-[#141C2F] tabular-nums">
                    <span className="text-[#535C6E]">RC : </span>
                    {company.rc ?? '—'}
                  </p>
                </div>
              </div>

              {/* Bandeau synthèse financière */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E6E0D4] bg-white p-3">
                  <p className="text-[11px] text-[#535C6E]">Encours total</p>
                  <p className="mt-0.5 text-sm font-bold text-[#1E2D6B] tabular-nums">
                    {formatMoney(synthese.encours)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-white p-3">
                  <p className="text-[11px] text-[#535C6E]">Non échu</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                    {formatMoney(synthese.nonEchu)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-white p-3">
                  <p className="text-[11px] text-[#535C6E]">En retard</p>
                  <p
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      Number(synthese.totalEnRetard) > 0
                        ? 'text-destructive'
                        : 'text-[#141C2F]'
                    }`}
                  >
                    {formatMoney(synthese.totalEnRetard)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6E0D4] bg-white p-3">
                  <p className="text-[11px] text-[#535C6E]">Plafond crédit</p>
                  <p className="mt-0.5 text-sm font-bold text-[#141C2F] tabular-nums">
                    {synthese.plafondCredit
                      ? formatMoney(synthese.plafondCredit)
                      : 'Non plafonné'}
                  </p>
                </div>
              </div>

              {/* Tableau chronologique Grand Livre Débit / Crédit / Solde */}
              <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b-2 border-[#C29B59] bg-[#1E2D6B] text-white">
                      <th className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">
                        Date
                      </th>
                      <th className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">
                        Référence
                      </th>
                      <th className="px-3 py-2.5 text-left font-semibold">
                        Libellé
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        Débit
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        Crédit
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        Solde
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-[#535C6E]"
                        >
                          Aucune écriture enregistrée dans le Grand Livre de ce
                          compte.
                        </td>
                      </tr>
                    ) : (
                      entries.map((row, idx) => (
                        <tr
                          key={row.id}
                          className={`border-b border-[#E6E0D4] ${
                            idx % 2 === 1 ? 'bg-[#FAF8F4]/70' : 'bg-white'
                          }`}
                        >
                          <td className="px-3 py-2 whitespace-nowrap text-[#535C6E] tabular-nums">
                            {new Date(row.date).toLocaleDateString('fr-FR')}
                          </td>
                          <td className="px-3 py-2 font-medium whitespace-nowrap text-[#1E2D6B] tabular-nums">
                            {row.reference}
                          </td>
                          <td className="px-3 py-2 text-[#141C2F]">
                            {row.libelle}
                          </td>
                          <td className="px-3 py-2 text-right font-medium whitespace-nowrap text-[#141C2F] tabular-nums">
                            {row.debit > 0 ? formatMoney(row.debit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium whitespace-nowrap text-emerald-700 tabular-nums">
                            {row.credit > 0 ? formatMoney(row.credit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-[#141C2F] tabular-nums">
                            {formatMoney(row.solde)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#1E2D6B] bg-[#FAF8F4] font-semibold">
                      <td
                        colSpan={3}
                        className="px-3 py-2.5 text-right text-[#1E2D6B] uppercase"
                      >
                        Totaux &amp; Solde net dû
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#141C2F] tabular-nums">
                        {formatMoney(totals.totalDebit)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-emerald-700 tabular-nums">
                        {formatMoney(totals.totalCredit)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#1E2D6B] tabular-nums">
                        {formatMoney(totals.soldeFinal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Pied de page légal Palace */}
              <div className="border-t border-[#C29B59]/70 pt-3 text-center text-[11px] text-[#535C6E]">
                <p className="font-serif text-xs text-[#1E2D6B] italic">
                  Merci de votre confiance — Service Comptabilité Clients B2B.
                </p>
                {hotelLegalLine && (
                  <p className="mt-1 tabular-nums">{hotelLegalLine}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-t border-[#E6E0D4] bg-white px-6 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Fermer
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrintStatement}
            className="bg-[#1E2D6B] text-[#FAF8F4] hover:bg-[#162252]"
          >
            <Printer className="size-4" />
            Imprimer / Enregistrer en PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
