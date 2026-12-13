import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Download, Plus, Printer, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  MOTIF_PRESETS,
  QuickMotifChips,
} from '@/components/shared/QuickMotifChips';
import { toastManager } from '@/components/ui/toast';
import {
  listFoliosByStay,
  createSecondaryFolio,
  transferFolioLine,
  generateInvoice,
  downloadInvoicePdf,
  requestInvoiceDelivery,
  cancelFolioLine,
  createCreditNote,
} from '../api';
import { RecordPaymentDialog } from '@/features/payments/components/RecordPaymentDialog';
import { InvoicePrintModal } from './InvoicePrintModal';
import { AddFolioLineDialog } from './AddFolioLineDialog';
import type { Folio, Invoice } from '../types';

const TYPE_LIGNE_LABEL: Record<string, string> = {
  HEBERGEMENT: 'Hébergement',
  EXTRA: 'Extra',
  // F11 (docs/modules/restaurant.md) — note restaurant écrite directement
  // en folio par le module restaurant, jamais via ce composant.
  RESTAURANT: 'Restaurant',
  TAXE_SEJOUR: 'Taxe de séjour',
  PAIEMENT: 'Paiement',
  // DESIGN-009B — impact tarifaire d'un changement de chambre en cours de
  // séjour (StayService.changeRoom), jamais saisi manuellement ici.
  AJUSTEMENT_HAUSSE: 'Ajustement (hausse)',
  AJUSTEMENT_BAISSE: 'Ajustement (baisse)',
};

const STATUT_FACTURE_LABEL: Record<string, string> = {
  EMISE: 'Émise',
  ANNULEE_PAR_AVOIR: 'Annulée par avoir',
};

export interface BillingTabContentProps {
  stayId: number;
  // CH-042 — l'aperçu imprimable a besoin de l'identité du client et de la
  // chambre, que ce composant n'a jamais chargées lui-même (le folio ne les
  // porte pas). Le parent (StayDetailsDialog) les a déjà via `stay` — plus
  // simple à faire transiter en props qu'un nouvel appel réseau dédié.
  guest?: { nom: string; prenom: string; email?: string | null };
  room?: { numero: string; roomType: { nom: string } };
}

export function BillingTabContent({
  stayId,
  guest,
  room,
}: BillingTabContentProps) {
  const [folios, setFolios] = useState<Folio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generatingInvoiceId, setGeneratingInvoiceId] = useState<number | null>(
    null,
  );
  const [payingFolioId, setPayingFolioId] = useState<number | null>(null);
  const [addingLineFolioId, setAddingLineFolioId] = useState<number | null>(
    null,
  );
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<
    number | null
  >(null);
  const [sendingInvoiceId, setSendingInvoiceId] = useState<number | null>(null);
  const [printingInvoice, setPrintingInvoice] = useState<{
    invoice: Invoice;
    folio: Folio;
  } | null>(null);
  // CH-040/CH-053 — annulation de ligne EXTRA : motif saisi inline, même
  // convention que SeasonRatesSection (parameters) plutôt qu'un dialog
  // séparé pour une action ponctuelle et déjà contextualisée dans la ligne.
  const [cancelingLineId, setCancelingLineId] = useState<number | null>(null);
  const [cancelMotifs, setCancelMotifs] = useState<Record<number, string>>({});
  const [cancelSubmittingId, setCancelSubmittingId] = useState<number | null>(
    null,
  );
  // Avoir total sur une facture émise (POST /invoices/:id/credit-notes,
  // billing:write) : motif ≥ 10 caractères saisi inline, comme ci-dessus.
  // Chemin nécessaire avant un départ anticipé ou l'ajout d'une charge sur un
  // folio déjà facturé (factures émises immuables, ADR-002/ADR-004).
  const [avoirInvoiceId, setAvoirInvoiceId] = useState<number | null>(null);
  const [avoirMotif, setAvoirMotif] = useState('');
  const [avoirSubmitting, setAvoirSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // Lot B3 — Multi-Folios (1..5) & transfert atomique de lignes
  const [creatingFolio, setCreatingFolio] = useState(false);
  const [transferringLineId, setTransferringLineId] = useState<number | null>(
    null,
  );
  const [transferSubmittingId, setTransferSubmittingId] = useState<
    number | null
  >(null);

  async function handleCreateSecondaryFolio() {
    setCreatingFolio(true);
    setActionError(null);
    try {
      const nextNum = folios.length + 1;
      await createSecondaryFolio(stayId, {
        libelle: nextNum === 2 ? 'Folio 2 — Extras' : `Folio ${nextNum}`,
      });
      toastManager.add({
        title: `Folio ${nextNum} créé`,
        description:
          'Vous pouvez désormais transférer des lignes entre les folios de ce séjour.',
        type: 'success',
      });
      await refetch();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de création de folio',
      );
    } finally {
      setCreatingFolio(false);
    }
  }

  async function handleTransferLine(
    sourceFolioId: number,
    lineId: number,
    targetFolioId: number,
  ) {
    setTransferSubmittingId(lineId);
    setActionError(null);
    try {
      await transferFolioLine(sourceFolioId, lineId, targetFolioId);
      setTransferringLineId(null);
      toastManager.add({
        title: 'Ligne transférée',
        description: 'La charge a été déplacée vers le folio sélectionné.',
        type: 'success',
      });
      await refetch();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de transfert de ligne',
      );
    } finally {
      setTransferSubmittingId(null);
    }
  }

  async function handleCreateAvoir(invoiceId: number) {
    setAvoirSubmitting(true);
    setActionError(null);
    try {
      await createCreditNote(invoiceId, avoirMotif.trim());
      setAvoirInvoiceId(null);
      setAvoirMotif('');
      toastManager.add({
        title: 'Facture annulée par avoir',
        description:
          'Vous pouvez maintenant relancer le check-out ou régénérer une facture corrigée.',
      });
      await refetch();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de création de l’avoir',
      );
    } finally {
      setAvoirSubmitting(false);
    }
  }

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFolios(await listFoliosByStay(stayId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [stayId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  async function handleGenerateInvoice(folioId: number) {
    setGeneratingInvoiceId(folioId);
    setActionError(null);
    try {
      await generateInvoice(folioId);
      await refetch();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de génération de facture',
      );
    } finally {
      setGeneratingInvoiceId(null);
    }
  }

  async function handleDownloadPdf(invoiceId: number) {
    setDownloadingInvoiceId(invoiceId);
    setActionError(null);
    try {
      await downloadInvoicePdf(invoiceId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erreur de téléchargement PDF',
      );
    } finally {
      setDownloadingInvoiceId(null);
    }
  }

  async function handleSendInvoice(invoiceId: number) {
    setSendingInvoiceId(invoiceId);
    setActionError(null);
    try {
      await requestInvoiceDelivery(invoiceId);
      toastManager.add({
        title: 'Envoi demandé',
        description:
          'La facture sera envoyée par email/WhatsApp selon les canaux configurés — voir le journal de notifications pour le résultat.',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Erreur d'envoi");
    } finally {
      setSendingInvoiceId(null);
    }
  }

  async function handleCancelLine(lineId: number) {
    const motif = cancelMotifs[lineId] ?? '';
    if (motif.length < 10) return;
    setCancelSubmittingId(lineId);
    setActionError(null);
    try {
      await cancelFolioLine(lineId, motif);
      toastManager.add({
        title: 'Ligne annulée',
        description: motif,
        type: 'success',
      });
      setCancelingLineId(null);
      await refetch();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erreur d'annulation",
      );
    } finally {
      setCancelSubmittingId(null);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground text-sm">Chargement…</p>;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-destructive text-sm">{error}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          onClick={() => void refetch()}
        >
          Réessayer
        </Button>
      </div>
    );
  }

  if (folios.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucun folio pour ce séjour.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {actionError && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <span>{actionError}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => setActionError(null)}
          >
            Fermer
          </Button>
        </div>
      )}
      {/* Lot B3 — Barre Multi-Folios (1..5) inspirée de Kamra Folio */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {folios.map((f, idx) => (
            <Badge
              key={f.id}
              variant={idx === 0 ? 'default' : 'secondary'}
              className="font-mono text-xs"
            >
              #{f.numero ?? idx + 1} · {f.libelle}
            </Badge>
          ))}
        </div>
        {folios.length < 5 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={creatingFolio}
            onClick={() => void handleCreateSecondaryFolio()}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {creatingFolio ? 'Création…' : 'Nouveau folio'}
          </Button>
        )}
      </div>

      {folios.map((folio) => (
        <div key={folio.id} className="rounded-lg border p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">{folio.libelle}</h3>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={folio.invoices.some((i) => i.statut === 'EMISE')}
                title={
                  folio.invoices.some((i) => i.statut === 'EMISE')
                    ? "Impossible : une facture active existe déjà sur ce folio, elle n'inclurait jamais cette charge"
                    : undefined
                }
                onClick={() => setAddingLineFolioId(folio.id)}
              >
                Ajouter une charge
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPayingFolioId(folio.id)}
              >
                Encaisser un paiement
              </Button>
            </div>
          </div>

          {folio.invoices.some((i) => i.statut === 'EMISE') && (
            <p className="mb-3 text-xs text-amber-700">
              Une facture est déjà émise sur ce folio : elle ne peut plus être
              modifiée. Pour ajouter une charge ou faire un départ anticipé,
              annule d’abord la facture par avoir (bouton « Annuler par avoir »
              ci-dessous), puis génère une nouvelle facture.
            </p>
          )}

          {/* Lignes du folio */}
          <div className="mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase">
              Lignes
            </p>
            <div className="mt-2 space-y-1">
              {folio.lignes.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucune ligne</p>
              ) : (
                folio.lignes.map((ligne) => (
                  <div key={ligne.id} className="flex flex-col gap-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        {/* F11 — distingue au premier coup d'oeil les notes
                            saisies depuis le module restaurant (compte
                            RESTAURATEUR) des autres lignes du folio,
                            plutôt qu'un libellé muted identique aux autres
                            types. Toujours affichée, même annulée (comme
                            les autres libellés de type ci-dessous) — seul
                            le style barré change. */}
                        {ligne.type === 'RESTAURANT' ? (
                          <Badge
                            variant={ligne.annulee ? 'secondary' : 'info'}
                            className={
                              ligne.annulee ? 'line-through' : undefined
                            }
                          >
                            Restaurant
                          </Badge>
                        ) : (
                          <span
                            className={
                              ligne.annulee
                                ? 'text-muted-foreground line-through'
                                : 'text-muted-foreground'
                            }
                          >
                            {TYPE_LIGNE_LABEL[ligne.type] || ligne.type}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={
                            ligne.annulee
                              ? 'font-mono text-muted-foreground line-through'
                              : 'font-mono'
                          }
                        >
                          {ligne.type === 'AJUSTEMENT_BAISSE' ? '-' : ''}
                          {Number(ligne.montant).toFixed(2)} MAD
                        </span>
                        {/* CH-040/CH-053 (BR-AUD-002) — annulation réservée
                            aux lignes EXTRA non déjà annulées, cohérent
                            avec la garde backend. */}
                        {ligne.type === 'EXTRA' && !ligne.annulee && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs"
                            onClick={() =>
                              setCancelingLineId(
                                cancelingLineId === ligne.id ? null : ligne.id,
                              )
                            }
                          >
                            Annuler
                          </Button>
                        )}
                        {/* Lot B3 — transfert de ligne vers un autre folio du même séjour */}
                        {folios.length > 1 &&
                          ligne.type !== 'PAIEMENT' &&
                          !ligne.annulee &&
                          !folio.invoices.some((i) => i.statut === 'EMISE') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-xs"
                              onClick={() =>
                                setTransferringLineId(
                                  transferringLineId === ligne.id
                                    ? null
                                    : ligne.id,
                                )
                              }
                            >
                              <ArrowRightLeft className="mr-1 h-3 w-3" />
                              Transférer
                            </Button>
                          )}
                      </div>
                    </div>
                    {transferringLineId === ligne.id && (
                      <div className="flex flex-wrap items-center gap-2 rounded bg-muted/40 px-2 py-1.5 text-xs">
                        <span className="text-muted-foreground">
                          Déplacer vers :
                        </span>
                        {folios
                          .filter(
                            (target) =>
                              target.id !== folio.id &&
                              !target.invoices.some(
                                (i) => i.statut === 'EMISE',
                              ),
                          )
                          .map((target) => (
                            <Button
                              key={target.id}
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-xs"
                              disabled={transferSubmittingId === ligne.id}
                              onClick={() =>
                                void handleTransferLine(
                                  folio.id,
                                  ligne.id,
                                  target.id,
                                )
                              }
                            >
                              Folio #{target.numero ?? target.id} (
                              {target.libelle})
                            </Button>
                          ))}
                      </div>
                    )}
                    {ligne.annulee && ligne.motifAnnulation && (
                      <p className="text-muted-foreground text-xs italic">
                        Annulée — {ligne.motifAnnulation}
                      </p>
                    )}
                    {cancelingLineId === ligne.id && (
                      <div className="flex items-center gap-2">
                        <Input
                          value={cancelMotifs[ligne.id] ?? ''}
                          onChange={(e) =>
                            setCancelMotifs({
                              ...cancelMotifs,
                              [ligne.id]: e.target.value,
                            })
                          }
                          placeholder="Motif d'annulation (≥ 10 caractères)"
                          className="h-7 flex-1 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={
                            cancelSubmittingId === ligne.id ||
                            (cancelMotifs[ligne.id] ?? '').length < 10
                          }
                          onClick={() => handleCancelLine(ligne.id)}
                        >
                          {cancelSubmittingId === ligne.id
                            ? 'Annulation…'
                            : 'Confirmer'}
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Factures */}
          <div className="mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase">
              Factures
            </p>
            {!folio.invoices.some((inv) => inv.statut === 'EMISE') && (
              <Button
                size="sm"
                onClick={() => handleGenerateInvoice(folio.id)}
                disabled={generatingInvoiceId === folio.id}
                className="mt-2"
              >
                {folio.invoices.length > 0
                  ? 'Régénérer une facture'
                  : 'Générer une facture'}
              </Button>
            )}
            {folio.invoices.length > 0 && (
              <div className="mt-2 space-y-2">
                {folio.invoices.map((invoice) => (
                  <div
                    key={invoice.id}
                    className="flex flex-wrap items-center justify-between rounded bg-gray-50 p-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs">
                        {invoice.numero}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {STATUT_FACTURE_LABEL[invoice.statut] || invoice.statut}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold">
                        {Number(invoice.montantTotal).toFixed(2)} MAD
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        title="Télécharger la facture en PDF"
                        disabled={downloadingInvoiceId === invoice.id}
                        onClick={() => handleDownloadPdf(invoice.id)}
                      >
                        <Download className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        title="Envoyer par email/WhatsApp"
                        disabled={sendingInvoiceId === invoice.id}
                        onClick={() => handleSendInvoice(invoice.id)}
                      >
                        <Send className="size-4" />
                      </Button>
                      {guest && room && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title="Imprimer la facture"
                          onClick={() => setPrintingInvoice({ invoice, folio })}
                        >
                          <Printer className="size-4" />
                        </Button>
                      )}
                    </div>
                    {invoice.statut === 'EMISE' && (
                      <div className="mt-2 w-full basis-full">
                        {avoirInvoiceId === invoice.id ? (
                          <div className="flex flex-col gap-2">
                            <QuickMotifChips
                              presets={MOTIF_PRESETS.billing}
                              value={avoirMotif}
                              onSelect={setAvoirMotif}
                            />
                            <Input
                              value={avoirMotif}
                              onChange={(e) => setAvoirMotif(e.target.value)}
                              placeholder="Choisir un motif rapide ou saisir le motif de l’avoir…"
                              aria-label="Motif de l’avoir"
                              disabled={avoirSubmitting}
                            />
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={
                                  avoirMotif.trim().length < 3 ||
                                  avoirSubmitting
                                }
                                onClick={() =>
                                  void handleCreateAvoir(invoice.id)
                                }
                              >
                                {avoirSubmitting
                                  ? 'Création de l’avoir…'
                                  : 'Confirmer l’avoir'}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={avoirSubmitting}
                                onClick={() => {
                                  setAvoirInvoiceId(null);
                                  setAvoirMotif('');
                                }}
                              >
                                Annuler
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAvoirInvoiceId(invoice.id);
                              setAvoirMotif('');
                            }}
                          >
                            Annuler par avoir
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}

      {payingFolioId !== null && (
        <RecordPaymentDialog
          open
          folioId={payingFolioId}
          onClose={() => setPayingFolioId(null)}
          onRecorded={() => {
            setPayingFolioId(null);
            void refetch();
          }}
        />
      )}

      {addingLineFolioId !== null && (
        <AddFolioLineDialog
          open
          folioId={addingLineFolioId}
          onClose={() => setAddingLineFolioId(null)}
          onAdded={() => {
            setAddingLineFolioId(null);
            void refetch();
          }}
        />
      )}

      {guest && room && (
        <InvoicePrintModal
          open={printingInvoice !== null}
          onClose={() => setPrintingInvoice(null)}
          invoice={printingInvoice?.invoice ?? null}
          folio={printingInvoice?.folio ?? { libelle: '', lignes: [] }}
          guest={guest}
          room={room}
        />
      )}
    </div>
  );
}
