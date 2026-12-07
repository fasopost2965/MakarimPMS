import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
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

  function openPaymentModal(defaultFolioId?: number) {
    const target =
      unpaidFolios.find((f) => f.id === defaultFolioId) ?? unpaidFolios[0];
    setPayFolioId(target ? String(target.id) : '');
    setPayMontant(target ? target.soldeDu : '');
    setPayMoyen('VIREMENT');
    setPayRef('');
    setPayError(null);
    setPayOpen(true);
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!payFolioId || !payMontant) return;
    setPaying(true);
    setPayError(null);
    try {
      await recordCompanyPayment(companyId, {
        folioId: Number(payFolioId),
        montant: Number(payMontant),
        moyen: payMoyen,
        idempotencyKey: crypto.randomUUID(),
        reference: payRef.trim() || undefined,
      });
      toastManager.add({
        title: 'Règlement B2B enregistré',
        description: `${Number(payMontant).toFixed(2)} MAD (${payMoyen}) imputé au compte.`,
        type: 'success',
      });
      setPayOpen(false);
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

  const paySubmitDisabled = !payFolioId || Number(payMontant) <= 0;
  const paySubmitDisabledReason = !payFolioId
    ? 'Sélectionnez un folio à régler'
    : Number(payMontant) <= 0
      ? 'Saisissez un montant strictement positif'
      : undefined;

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto p-4 sm:p-6">
      {/* Header Grand Livre Palace */}
      <div className="flex flex-wrap items-start justify-between gap-4">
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
      </div>

      {/* Synthèse crédit & tranches d'âge */}
      <div className="grid gap-3 md:grid-cols-4">
        <div className="flex flex-col gap-1.5 rounded-2xl border border-[#E6E0D4] bg-white p-4">
          <span className="text-xs font-medium text-[#535C6E]">
            Encours total B2B
          </span>
          <span className="text-xl font-bold text-[#141C2F] tabular-nums">
            {formatMoney(synthese.encours)}
          </span>
          {plafondNum !== null ? (
            <div className="mt-1 flex flex-col gap-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FAF8F4] ring-1 ring-[#E6E0D4]">
                <div
                  className={`h-full rounded-full transition-all ${
                    synthese.plafondDepasse
                      ? 'bg-destructive'
                      : ratioCredit > 80
                        ? 'bg-[#C29B59]'
                        : 'bg-[#1E2D6B]'
                  }`}
                  style={{ width: `${ratioCredit}%` }}
                />
              </div>
              <span className="text-[11px] text-[#535C6E] tabular-nums">
                Plafond : {formatMoney(plafondNum)}
              </span>
            </div>
          ) : (
            <span className="text-[11px] text-[#535C6E]">
              Aucun plafond configuré
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-[#E6E0D4] bg-white p-4">
          <span className="text-xs font-medium text-[#535C6E]">
            Non échu (dans le délai)
          </span>
          <span className="text-xl font-bold text-emerald-700 tabular-nums">
            {formatMoney(synthese.nonEchu)}
          </span>
          <span className="text-[11px] text-[#535C6E]">Échéance à venir</span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-[#E6E0D4] bg-white p-4">
          <span className="text-xs font-medium text-[#535C6E]">
            En retard (échu)
          </span>
          <span
            className={`text-xl font-bold tabular-nums ${
              Number(synthese.totalEnRetard) > 0
                ? 'text-destructive'
                : 'text-[#141C2F]'
            }`}
          >
            {formatMoney(synthese.totalEnRetard)}
          </span>
          <span className="text-[11px] text-[#535C6E] tabular-nums">
            1-30j : {Number(synthese.retard1a30).toFixed(0)} · 31-60j :{' '}
            {Number(synthese.retard31a60).toFixed(0)} · &gt;60j :{' '}
            {(
              Number(synthese.retard61a90) + Number(synthese.retardPlus90)
            ).toFixed(0)}{' '}
            MAD
          </span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-[#E6E0D4] bg-white p-4">
          <span className="text-xs font-medium text-[#535C6E]">
            Séjours à consolider
          </span>
          <span className="text-xl font-bold text-[#1E2D6B] tabular-nums">
            {billableFolios.length}
          </span>
          <span className="text-[11px] text-[#535C6E] tabular-nums">
            {factures.length} facture(s) émise(s) au total
          </span>
        </div>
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
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="bg-[#FAF8F4]">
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
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="bg-[#FAF8F4]">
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
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
              <Table>
                <TableHeader className="bg-[#FAF8F4]">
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
                        <Badge variant="outline">{p.moyen}</Badge>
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
            <h3 className="font-serif text-base font-semibold text-[#141C2F]">
              Paramètres du compte B2B
            </h3>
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
            <h3 className="font-serif text-base font-semibold text-[#141C2F]">
              Contacts entreprise
            </h3>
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
          if (!next && !paying) setPayOpen(false);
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="b2b-folio">Folio à régler</Label>
          <Select
            value={payFolioId}
            onValueChange={(v) => {
              if (!v) return;
              setPayFolioId(v);
              const found = unpaidFolios.find((f) => String(f.id) === v);
              if (found) setPayMontant(found.soldeDu);
            }}
          >
            <SelectTrigger id="b2b-folio">
              <SelectValue placeholder="Sélectionner un folio…" />
            </SelectTrigger>
            <SelectContent>
              {unpaidFolios.map((f) => (
                <SelectItem key={f.id} value={String(f.id)}>
                  Folio #{f.id} · Ch. {f.stay.room.numero} ({f.stay.guest.nom})
                  — Solde {f.soldeDu} MAD
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="b2b-moyen">Mode de règlement</Label>
            <Select
              value={payMoyen}
              onValueChange={(v) => v && setPayMoyen(v as MoyenPaiement)}
            >
              <SelectTrigger id="b2b-moyen">
                <SelectValue />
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
              value={payMontant}
              onChange={(e) => setPayMontant(e.target.value)}
              className="tabular-nums"
              required
            />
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
        reference: `Règlement ${p.moyen}`,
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

  function handlePrintStatement() {
    const content = document.getElementById('releve-compte-imprimable');
    if (!content) return;

    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(
      `<html><head><title>Relevé de compte — ${company.raisonSociale}</title>`,
    );
    document.head
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((el) => doc.write(el.outerHTML));
    doc.write(
      '<style>@page { size: A4; margin: 12mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; color: #141C2F; margin: 0; font-family: system-ui, -apple-system, sans-serif; }</style>',
    );
    doc.write('</head><body>');
    doc.write(content.outerHTML);
    doc.write('</body></html>');
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 100);
    }, 300);
  }

  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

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

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col overflow-hidden border-[#E6E0D4] bg-[#FAF8F4] p-0">
        <DialogHeader className="border-b border-[#E6E0D4] bg-white px-6 py-4">
          <DialogTitle className="font-serif text-lg font-semibold text-[#1E2D6B]">
            Relevé de compte B2B — {company.raisonSociale}
          </DialogTitle>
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
                    {hotelConfig?.raisonSociale ?? 'Hôtel Makarim'} · City
                    Ledger B2B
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
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#C29B59] uppercase">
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
                      <th className="px-3 py-2.5 text-left font-semibold">
                        Date
                      </th>
                      <th className="px-3 py-2.5 text-left font-semibold">
                        Référence
                      </th>
                      <th className="px-3 py-2.5 text-left font-semibold">
                        Libellé
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Débit
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Crédit
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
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
                          <td className="px-3 py-2 font-medium text-[#1E2D6B] tabular-nums">
                            {row.reference}
                          </td>
                          <td className="px-3 py-2 text-[#141C2F]">
                            {row.libelle}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-[#141C2F] tabular-nums">
                            {row.debit > 0 ? formatMoney(row.debit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-emerald-700 tabular-nums">
                            {row.credit > 0 ? formatMoney(row.credit) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#141C2F] tabular-nums">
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
                      <td className="px-3 py-2.5 text-right text-[#141C2F] tabular-nums">
                        {formatMoney(totals.totalDebit)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 tabular-nums">
                        {formatMoney(totals.totalCredit)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#1E2D6B] tabular-nums">
                        {formatMoney(totals.soldeFinal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Pied de page légal Palace */}
              <div className="border-t border-[#C29B59]/70 pt-3 text-center text-[11px] text-[#535C6E]">
                <p className="font-serif text-xs text-[#1E2D6B] italic">
                  Merci de votre confiance — Service Comptabilité Clients &amp;
                  City Ledger.
                </p>
                {hotelLegalLine && (
                  <p className="mt-1 tabular-nums">{hotelLegalLine}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-[#E6E0D4] bg-white px-6 py-3">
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
