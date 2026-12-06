import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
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
import { getInvoice } from '@/features/billing/api';
import type { InvoiceDetail } from '@/features/billing/types';
import { InvoicePrintModal } from '@/features/billing/components/InvoicePrintModal';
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

  // Aperçu / Impression Facture CGI Art. 145
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceDetail | null>(
    null,
  );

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

  async function handleSaveFiche(e: FormEvent) {
    e.preventDefault();
    const trimmedIce = ice.trim();
    if (trimmedIce && !ICE_REGEX.test(trimmedIce)) {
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
    return <p className="text-muted-foreground p-6 text-sm">Chargement du Grand Livre…</p>;
  }
  if (error || !ledger) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <Button variant="outline" size="sm" className="w-fit" onClick={onBack}>
          <ArrowLeft className="size-4" />
          Retour à la Balance Âgée
        </Button>
        <p className="text-destructive text-sm">{error ?? 'Entreprise introuvable.'}</p>
      </div>
    );
  }

  const { company, synthese, folios, factures, paiements } = ledger;
  const encoursNum = Number(synthese.encours);
  const plafondNum = synthese.plafondCredit ? Number(synthese.plafondCredit) : null;
  const ratioCredit =
    plafondNum && plafondNum > 0 ? Math.min(100, (encoursNum / plafondNum) * 100) : 0;

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto p-6">
      {/* Header Grand Livre */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onBack}
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-xs font-medium transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Retour à la Balance Âgée (City Ledger)
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight">
              {company.raisonSociale}
            </h1>
            {company.ice ? (
              <Badge variant="secondary" className="font-mono tabular-nums">
                ICE {company.ice}
              </Badge>
            ) : (
              <Badge variant="warning">ICE manquant</Badge>
            )}
            <Badge variant="outline">
              Délai {company.delaiPaiementJours ?? 30} j
            </Badge>
            {synthese.plafondDepasse && (
              <Badge variant="destructive">Plafond dépassé</Badge>
            )}
          </div>
          {company.adresse && (
            <p className="text-muted-foreground text-xs">{company.adresse}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={unpaidFolios.length === 0}
            onClick={() => openPaymentModal()}
          >
            <Wallet className="size-4" />
            Enregistrer un règlement B2B
          </Button>
        </div>
      </div>

      {/* Synthèse crédit & tranches d'âge */}
      <div className="grid gap-3 md:grid-cols-4">
        <div className="bg-card flex flex-col gap-1.5 rounded-xl p-4 shadow-[var(--shadow-border)]">
          <span className="text-muted-foreground text-xs font-medium">
            Encours total B2B
          </span>
          <span className="font-mono text-xl font-bold tabular-nums">
            {formatMoney(synthese.encours)}
          </span>
          {plafondNum !== null ? (
            <div className="mt-1 flex flex-col gap-1">
              <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
                <div
                  className={`h-full rounded-full transition-all ${
                    synthese.plafondDepasse
                      ? 'bg-destructive'
                      : ratioCredit > 80
                        ? 'bg-warning'
                        : 'bg-emerald-600'
                  }`}
                  style={{ width: `${ratioCredit}%` }}
                />
              </div>
              <span className="text-muted-foreground text-[11px] tabular-nums">
                Plafond : {formatMoney(plafondNum)}
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground text-[11px]">
              Aucun plafond configuré
            </span>
          )}
        </div>

        <div className="bg-card flex flex-col gap-1 rounded-xl p-4 shadow-[var(--shadow-border)]">
          <span className="text-muted-foreground text-xs font-medium">
            Non échu (dans le délai)
          </span>
          <span className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {formatMoney(synthese.nonEchu)}
          </span>
          <span className="text-muted-foreground text-[11px]">
            Échéance à venir
          </span>
        </div>

        <div className="bg-card flex flex-col gap-1 rounded-xl p-4 shadow-[var(--shadow-border)]">
          <span className="text-muted-foreground text-xs font-medium">
            En retard (échu)
          </span>
          <span
            className={`font-mono text-xl font-bold tabular-nums ${
              Number(synthese.totalEnRetard) > 0
                ? 'text-destructive'
                : 'text-foreground'
            }`}
          >
            {formatMoney(synthese.totalEnRetard)}
          </span>
          <span className="text-muted-foreground text-[11px] tabular-nums">
            1-30j : {Number(synthese.retard1a30).toFixed(0)} · 31-60j :{' '}
            {Number(synthese.retard31a60).toFixed(0)} · &gt;60j :{' '}
            {(
              Number(synthese.retard61a90) + Number(synthese.retardPlus90)
            ).toFixed(0)}{' '}
            MAD
          </span>
        </div>

        <div className="bg-card flex flex-col gap-1 rounded-xl p-4 shadow-[var(--shadow-border)]">
          <span className="text-muted-foreground text-xs font-medium">
            Séjours à consolider
          </span>
          <span className="font-mono text-xl font-bold tabular-nums">
            {billableFolios.length}
          </span>
          <span className="text-muted-foreground text-[11px]">
            {factures.length} facture(s) émise(s) au total
          </span>
        </div>
      </div>

      {/* Onglets segmentés concentriques */}
      <div className="bg-muted inline-flex w-fit items-center rounded-lg p-1">
        {(
          [
            { id: 'folios', label: `Séjours en compte (${folios.length})`, icon: Receipt },
            { id: 'factures', label: `Factures B2B (${factures.length})`, icon: FileText },
            { id: 'paiements', label: `Règlements (${paiements.length})`, icon: Wallet },
            { id: 'fiche', label: 'Fiche & Contacts', icon: Building2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 ease-out ${
              tab === id
                ? 'bg-background text-foreground shadow-[var(--shadow-border)]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1 : Séjours en compte + consolidation mensuelle */}
      {tab === 'folios' && (
        <div className="bg-card flex flex-col gap-3 rounded-xl p-4 shadow-[var(--shadow-border)]">
          {billableFolios.length > 0 && (
            <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-3 rounded-lg px-3.5 py-2.5">
              <div className="text-xs">
                <span className="font-semibold">
                  {selectedFolioIds.length} séjour(s) sélectionné(s)
                </span>
                {selectedFolioIds.length > 0 && (
                  <span className="text-muted-foreground ml-2 font-mono tabular-nums">
                    Total à consolider : {formatMoney(selectedTotal)}
                  </span>
                )}
              </div>
              <Button
                size="sm"
                disabled={selectedFolioIds.length === 0 || consolidating}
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
            <p className="text-muted-foreground py-8 text-center text-sm">
              Aucun séjour rattaché à cette entreprise pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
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
                      <TableRow key={f.id}>
                        <TableCell>
                          {isBillable ? (
                            <input
                              type="checkbox"
                              aria-label={`Sélectionner folio #${f.id}`}
                              checked={selectedFolioIds.includes(f.id)}
                              onChange={() => toggleFolio(f.id)}
                            />
                          ) : (
                            <CheckCircle2 className="text-muted-foreground size-4" />
                          )}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">
                            {f.stay.guest.prenom} {f.stay.guest.nom}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            Ch. {f.stay.room.numero} · Folio #{f.id}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {new Date(f.stay.dateCheckin).toLocaleDateString('fr-FR')}{' '}
                          →{' '}
                          {new Date(
                            f.stay.dateCheckoutReelle ?? f.stay.dateCheckoutPrevue,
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
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenInvoice(f.factureActive!.id)
                              }
                              className="text-primary font-mono text-xs underline-offset-2 hover:underline"
                            >
                              {f.factureActive.numero}
                            </button>
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              Non facturé
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {formatMoney(f.totalCharges)}
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono font-semibold tabular-nums ${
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
        <div className="bg-card rounded-xl p-4 shadow-[var(--shadow-border)]">
          {factures.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              Aucune facture B2B émise pour cette société.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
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
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono font-semibold tabular-nums">
                      {inv.numero}
                    </TableCell>
                    <TableCell>
                      {inv.estConsolidee ? (
                        <Badge variant="secondary">
                          Consolidée ({inv.nbFolios} séjours)
                        </Badge>
                      ) : (
                        <Badge variant="outline">Individuelle</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {new Date(inv.createdAt).toLocaleDateString('fr-FR')}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {inv.dateEcheance
                        ? new Date(inv.dateEcheance).toLocaleDateString('fr-FR')
                        : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatMoney(inv.totalHt)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums">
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
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleOpenInvoice(inv.id)}
                      >
                        <Printer className="size-3.5" />
                        Imprimer / PDF
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {/* TAB 3 : Règlements reçus */}
      {tab === 'paiements' && (
        <div className="bg-card rounded-xl p-4 shadow-[var(--shadow-border)]">
          {paiements.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              Aucun règlement B2B enregistré pour cette société.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Client &amp; Chambre</TableHead>
                  <TableHead>Mode de règlement</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paiements.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs tabular-nums">
                      {new Date(p.createdAt).toLocaleDateString('fr-FR')}
                    </TableCell>
                    <TableCell>
                      {p.guestNom}{' '}
                      <span className="text-muted-foreground text-xs">
                        (Ch. {p.roomNumero})
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{p.moyen}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(p.montant)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {/* TAB 4 : Fiche & Contacts */}
      {tab === 'fiche' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => void handleSaveFiche(e)}
            className="bg-card flex flex-col gap-3 rounded-xl p-5 shadow-[var(--shadow-border)]"
          >
            <h3 className="text-sm font-semibold">Paramètres du compte B2B</h3>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-ice">ICE (15 chiffres)</Label>
              <Input
                id="edit-ice"
                value={ice}
                onChange={(e) => setIce(e.target.value.replace(/\s+/g, ''))}
                maxLength={15}
                className="font-mono tabular-nums"
              />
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
            <Button type="submit" size="sm" disabled={savingFiche}>
              {savingFiche ? 'Enregistrement…' : 'Enregistrer les modifications'}
            </Button>
          </form>

          <div className="bg-card flex flex-col gap-3 rounded-xl p-5 shadow-[var(--shadow-border)]">
            <h3 className="text-sm font-semibold">Contacts entreprise</h3>
            {company.contacts.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                Aucun contact renseigné.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {company.contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold">
                        {c.nom} {c.role ? `· ${c.role}` : ''}
                      </p>
                      <p className="text-muted-foreground">
                        {[c.telephone, c.email].filter(Boolean).join(' · ') ||
                          '—'}
                      </p>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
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
              className="mt-2 grid grid-cols-2 gap-2 border-t pt-3"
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
              >
                <UserPlus className="size-3.5" />
                Ajouter un contact
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Dialogue Règlement B2B */}
      <Dialog open={payOpen} onOpenChange={(next) => !next && setPayOpen(false)}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => void handleRecordPayment(e)}
            className="flex flex-col gap-3.5"
          >
            <DialogHeader>
              <DialogTitle>Enregistrer un règlement B2B</DialogTitle>
            </DialogHeader>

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
                      Folio #{f.id} · Ch. {f.stay.room.numero} (
                      {f.stay.guest.nom}) — Solde {f.soldeDu} MAD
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

            {payError && <p className="text-destructive text-xs">{payError}</p>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPayOpen(false)}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={paying || !payFolioId || Number(payMontant) <= 0}
              >
                {paying ? 'Enregistrement…' : 'Valider le règlement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
