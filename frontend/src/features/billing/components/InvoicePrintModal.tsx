import { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getHotelConfig } from '@/features/parameters/api';
import type { HotelConfig } from '@/features/parameters/types';
import { montantEnLettres } from '@/lib/montant-en-lettres';
import { downloadInvoicePdf, recordInvoicePrint } from '../api';
import type { Folio, Invoice, TypeFacture } from '../types';

const TYPE_LIGNE_LABEL: Record<string, string> = {
  HEBERGEMENT: 'Hébergement',
  EXTRA: 'Extra',
  RESTAURANT: 'Restauration',
  TAXE_SEJOUR: 'Taxe de séjour / TPT',
  PAIEMENT: 'Paiement',
  AJUSTEMENT_HAUSSE: 'Ajustement (hausse)',
  AJUSTEMENT_BAISSE: 'Ajustement (baisse)',
};

const FORMAT_OPTIONS: { value: TypeFacture; label: string }[] = [
  { value: 'DETAILLEE', label: 'Détaillée' },
  { value: 'SYNTHETIQUE', label: 'Synthétique' },
  { value: 'PROFORMA', label: 'Pro-forma' },
];

interface StayMeta {
  id?: number;
  dateCheckin?: string;
  dateCheckoutPrevue?: string;
  dateCheckoutReelle?: string | null;
  nbAdultes?: number | null;
  nbEnfants?: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  folio: Pick<Folio, 'libelle' | 'lignes'>;
  guest: { nom: string; prenom: string; email?: string | null };
  room: { numero: string; roomType: { nom: string } };
  stay?: StayMeta;
  onPrinted?: (printCount: number) => void;
}

interface SyntheticRow {
  key: string;
  label: string;
  tauxLabel: string;
  amount: number;
}

function buildSyntheticRows(lignes: Folio['lignes']): SyntheticRow[] {
  const buckets: SyntheticRow[] = [
    { key: 'HEB', label: 'Hébergement', tauxLabel: 'TVA 10 %', amount: 0 },
    {
      key: 'RESTO',
      label: 'Restauration & Repas',
      tauxLabel: 'TVA 10 %',
      amount: 0,
    },
    {
      key: 'EXTRA',
      label: 'Extras & Services annexes',
      tauxLabel: 'TVA 20 %',
      amount: 0,
    },
    {
      key: 'TAXES',
      label: 'Taxes statutaires (TPT + Taxe de séjour)',
      tauxLabel: '0 % TVA',
      amount: 0,
    },
  ];
  for (const l of lignes) {
    if (l.annulee || l.type === 'PAIEMENT') continue;
    const val = Number(l.montant);
    if (l.type === 'HEBERGEMENT' || l.type === 'AJUSTEMENT_HAUSSE') {
      buckets[0].amount += val;
    } else if (l.type === 'AJUSTEMENT_BAISSE') {
      buckets[0].amount -= val;
    } else if (l.type === 'RESTAURANT') {
      buckets[1].amount += val;
    } else if (l.type === 'EXTRA') {
      buckets[2].amount += val;
    } else if (l.type === 'TAXE_SEJOUR') {
      buckets[3].amount += val;
    }
  }
  return buckets.filter((b) => Math.abs(b.amount) > 0.0001);
}

// Lot B1 (CGI Art. 145 Maroc) — aperçu & impression facture conforme DGI :
// - Coordonnées légales issues exclusivement de HotelConfig (zéro valeur inventée)
// - Ventilation fiscale figée à l'émission (HT / TVA 10 % / TVA 20 % / TPT+TS / TTC)
// - 3 formats commutables : Détaillée / Synthétique / Pro-forma
// - Montant en toutes lettres (Dirhams marocains)
// - Traçabilité d'impression via POST /invoices/:id/print → DUPLICATA dès la 2ème impression
export function InvoicePrintModal({
  open,
  onClose,
  invoice,
  folio,
  guest,
  room,
  stay,
  onPrinted,
}: Props) {
  const [hotelConfig, setHotelConfig] = useState<HotelConfig | null>(null);
  const [format, setFormat] = useState<TypeFacture>(
    invoice?.typeFacture ?? 'DETAILLEE',
  );
  const [printCount, setPrintCount] = useState<number>(
    invoice?.printCount ?? 0,
  );
  const [printingBusy, setPrintingBusy] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormat(invoice?.typeFacture ?? 'DETAILLEE');
    setPrintCount(invoice?.printCount ?? 0);
    getHotelConfig()
      .then(setHotelConfig)
      .catch(() => setHotelConfig(null));
  }, [open, invoice?.id, invoice?.typeFacture, invoice?.printCount]);

  const lignesPrestations = useMemo(
    () => folio.lignes.filter((l) => l.type !== 'PAIEMENT' && !l.annulee),
    [folio.lignes],
  );
  const syntheticRows = useMemo(
    () => buildSyntheticRows(lignesPrestations),
    [lignesPrestations],
  );

  function launchIframePrint() {
    const content = document.getElementById('facture-imprimable');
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
    doc.write(`<html><head><title>${invoice?.numero ?? 'Facture'}</title>`);
    document.head
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((el) => doc.write(el.outerHTML));
    doc.write(
      '<style>@page { size: A4; margin: 12mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; color: #0f172a; margin: 0; font-family: system-ui, -apple-system, sans-serif; }</style>',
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
    }, 350);
  }

  async function handlePrint() {
    if (!invoice) return;
    // Une facture pro-forma est un document non comptable : elle n'incrémente
    // pas le compteur d'impressions officielles.
    if (format === 'PROFORMA') {
      launchIframePrint();
      return;
    }

    setPrintingBusy(true);
    try {
      const res = await recordInvoicePrint(invoice.id);
      setPrintCount(res.printCount);
      onPrinted?.(res.printCount);
      // Laisse React appliquer l'éventuel filigrane DUPLICATA dans le DOM avant capture.
      setTimeout(() => launchIframePrint(), 50);
    } catch {
      // Dégradation gracieuse si appel hors-ligne ou mocké sans endpoint print.
      launchIframePrint();
    } finally {
      setPrintingBusy(false);
    }
  }

  async function handleDownloadPdf() {
    if (!invoice) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(invoice.id, format);
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (!invoice) return null;

  const isProforma = format === 'PROFORMA';
  const isDuplicate = !isProforma && printCount > 1;
  const nextPrintWillBeDuplicate = !isProforma && printCount === 1;

  const dernierPaiement = [...invoice.payments].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )[0];

  const dejaRegle = folio.lignes
    .filter((l) => l.type === 'PAIEMENT' && !l.annulee)
    .reduce((acc, l) => acc + Number(l.montant), 0);
  const totalTTC = Number(invoice.montantTotal);
  const resteAPayer = Math.max(0, totalTTC - dejaRegle);
  const creditClient = Math.max(0, dejaRegle - totalTTC);

  // Ventilation fiscale figée côté serveur (ADR-004, jamais recalculée client)
  const totalHt = Number(invoice.totalHt ?? 0);
  const totalTva10 = Number(invoice.totalTva10 ?? 0);
  const totalTva20 = Number(invoice.totalTva20 ?? 0);
  const totalTaxes = Number(invoice.totalTaxes ?? 0);
  const hasFiscalBreakdown =
    totalHt > 0 || totalTva10 > 0 || totalTva20 > 0 || totalTaxes > 0;

  const legalIds = [
    hotelConfig?.ice ? `ICE: ${hotelConfig.ice}` : null,
    hotelConfig?.rc ? `RC: ${hotelConfig.rc}` : null,
    hotelConfig?.identifiantFiscal
      ? `IF: ${hotelConfig.identifiantFiscal}`
      : null,
    hotelConfig?.patente ? `Patente: ${hotelConfig.patente}` : null,
    hotelConfig?.cnss ? `CNSS: ${hotelConfig.cnss}` : null,
  ].filter(Boolean);

  const contactLine = [
    hotelConfig?.telephone ? `Tél : ${hotelConfig.telephone}` : null,
    hotelConfig?.fax ? `Fax : ${hotelConfig.fax}` : null,
    hotelConfig?.email ? hotelConfig.email : null,
    hotelConfig?.siteWeb ? hotelConfig.siteWeb : null,
  ].filter(Boolean);

  const dateCheckout = stay?.dateCheckoutReelle ?? stay?.dateCheckoutPrevue;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92vh] sm:max-w-3xl overflow-y-auto">
        <DialogHeader className="flex flex-col gap-3 pr-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <DialogTitle className="whitespace-nowrap">
              Facture {invoice.numero}
            </DialogTitle>
            {isDuplicate && <Badge variant="warning">DUPLICATA</Badge>}
            {isProforma && <Badge variant="secondary">Pro-forma</Badge>}
          </div>

          <div
            role="group"
            aria-label="Format de facture"
            className="bg-muted inline-flex w-fit shrink-0 items-center rounded-lg p-1"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFormat(opt.value)}
                aria-pressed={format === opt.value}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ease-out ${
                  format === opt.value
                    ? 'bg-background text-foreground shadow-[var(--shadow-border)]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </DialogHeader>

        {nextPrintWillBeDuplicate && (
          <div
            role="status"
            className="border-warning/40 bg-warning/10 text-warning rounded-md border px-3 py-2 text-xs"
          >
            Déjà imprimée 1 fois (Original). La prochaine impression portera
            automatiquement la mention <strong>DUPLICATA</strong>.
          </div>
        )}

        <div
          id="facture-imprimable"
          className="relative flex flex-col gap-5 rounded-lg bg-white p-6 text-slate-900 shadow-[var(--shadow-border)]"
        >
          {/* Filigrane discret DUPLICATA / PRO-FORMA */}
          {(isDuplicate || isProforma) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
            >
              <span className="-rotate-30 text-6xl font-black tracking-widest text-slate-900/6 uppercase">
                {isProforma ? 'PRO-FORMA' : 'DUPLICATA'}
              </span>
            </div>
          )}

          {/* En-tête légal CGI Art. 145 */}
          <div className="relative flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex flex-col gap-1">
              {hotelConfig?.logoUrl && (
                <img
                  src={hotelConfig.logoUrl}
                  alt="Logo"
                  className="mb-1 h-12 w-12 object-contain"
                />
              )}
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                {hotelConfig?.raisonSociale || 'Hôtel'}
              </h2>
              {hotelConfig?.adresse && (
                <p className="text-xs text-slate-600">{hotelConfig.adresse}</p>
              )}
              {contactLine.length > 0 && (
                <p className="text-xs text-slate-500">
                  {contactLine.join(' • ')}
                </p>
              )}
              {legalIds.length > 0 && (
                <p className="text-[11px] font-medium text-slate-600">
                  {legalIds.join(' — ')}
                </p>
              )}
            </div>

            <div className="shrink-0 text-right">
              <p className="text-primary text-lg font-bold tracking-tight">
                {isProforma ? 'FACTURE PRO-FORMA' : 'FACTURE'}
              </p>
              <p className="font-mono text-sm font-semibold tabular-nums">
                N° {invoice.numero}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Émise le{' '}
                {new Date(invoice.createdAt).toLocaleDateString('fr-FR')}
              </p>
              {isDuplicate && (
                <p className="mt-1 inline-block rounded border border-amber-500/50 bg-amber-50 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-800 uppercase">
                  DUPLICATA (n°{printCount})
                </p>
              )}
              {isProforma && (
                <p className="mt-1 text-[11px] text-slate-500 italic">
                  Document non comptable
                </p>
              )}
              {invoice.statut === 'ANNULEE_PAR_AVOIR' && (
                <p className="text-destructive mt-1 text-xs font-bold">
                  Annulée par avoir
                </p>
              )}
            </div>
          </div>

          {/* Bloc Client & Séjour */}
          <div className="relative grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Facturé à
              </p>
              <p className="font-semibold text-slate-900">
                {guest.nom} {guest.prenom}
              </p>
              {guest.email && (
                <p className="text-xs text-slate-600">{guest.email}</p>
              )}
              {invoice.clientIce && (
                <p className="mt-0.5 font-mono text-xs text-slate-700 tabular-nums">
                  ICE Client : {invoice.clientIce}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Séjour
              </p>
              <p className="font-semibold text-slate-900">
                Chambre {room.numero} ({room.roomType.nom})
              </p>
              <p className="text-xs text-slate-600">{folio.libelle}</p>
              {stay?.dateCheckin && dateCheckout ? (
                <p className="text-xs text-slate-500 tabular-nums">
                  Du {new Date(stay.dateCheckin).toLocaleDateString('fr-FR')} au{' '}
                  {new Date(dateCheckout).toLocaleDateString('fr-FR')}
                </p>
              ) : (
                <p className="text-xs text-slate-500 tabular-nums">
                  {new Date(invoice.createdAt).toLocaleDateString('fr-FR')}
                </p>
              )}
              {stay?.nbAdultes != null && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {stay.nbAdultes} adulte{stay.nbAdultes > 1 ? 's' : ''}
                  {stay.nbEnfants && stay.nbEnfants > 0
                    ? `, ${stay.nbEnfants} enfant${stay.nbEnfants > 1 ? 's' : ''}`
                    : ''}
                </p>
              )}
            </div>
          </div>

          {/* Tableau des prestations (Détaillée / Pro-forma vs Synthétique) */}
          <table className="relative w-full text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left text-xs tracking-wide text-slate-600 uppercase">
                <th className="py-2 font-semibold">Description</th>
                <th className="py-2 text-center font-semibold">TVA</th>
                <th className="py-2 text-right font-semibold">
                  Montant TTC (MAD)
                </th>
              </tr>
            </thead>
            <tbody>
              {format === 'SYNTHETIQUE'
                ? syntheticRows.map((row) => (
                    <tr key={row.key} className="border-b border-slate-100">
                      <td className="py-2 font-medium text-slate-800">
                        {row.label}
                      </td>
                      <td className="py-2 text-center text-xs whitespace-nowrap text-slate-500 tabular-nums">
                        {row.tauxLabel}
                      </td>
                      <td className="py-2 text-right font-mono whitespace-nowrap tabular-nums">
                        {row.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                : lignesPrestations.map((ligne) => {
                    const tauxNum = Number(ligne.tauxTva);
                    const tauxBadge =
                      ligne.type === 'TAXE_SEJOUR'
                        ? '0 %'
                        : tauxNum > 0
                          ? `${tauxNum.toFixed(0)} %`
                          : ligne.type === 'EXTRA'
                            ? '20 %'
                            : '10 %';
                    return (
                      <tr key={ligne.id} className="border-b border-slate-100">
                        <td className="py-2">
                          <span className="text-slate-900">
                            {ligne.libelle}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({TYPE_LIGNE_LABEL[ligne.type] ?? ligne.type})
                          </span>
                        </td>
                        <td className="py-2 text-center text-xs whitespace-nowrap text-slate-500 tabular-nums">
                          {tauxBadge}
                        </td>
                        <td className="py-2 text-right font-mono whitespace-nowrap tabular-nums">
                          {ligne.type === 'AJUSTEMENT_BAISSE' ? '-' : ''}
                          {Number(ligne.montant).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>

          {/* Bloc Ventilation Fiscale CGI Art. 145 & Totaux */}
          <div className="relative flex justify-end">
            <div className="flex w-80 flex-col gap-1.5 text-sm">
              {hasFiscalBreakdown && (
                <div className="flex flex-col gap-1 border-t border-slate-200 pt-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Total HT</span>
                    <span className="font-mono tabular-nums">
                      {totalHt.toFixed(2)} MAD
                    </span>
                  </div>
                  {totalTva10 > 0 && (
                    <div className="flex justify-between">
                      <span>TVA 10 % (Hébergement &amp; Restauration)</span>
                      <span className="font-mono tabular-nums">
                        {totalTva10.toFixed(2)} MAD
                      </span>
                    </div>
                  )}
                  {totalTva20 > 0 && (
                    <div className="flex justify-between">
                      <span>TVA 20 % (Extras &amp; Services)</span>
                      <span className="font-mono tabular-nums">
                        {totalTva20.toFixed(2)} MAD
                      </span>
                    </div>
                  )}
                  {totalTaxes > 0 && (
                    <div className="flex justify-between">
                      <span>Taxes statutaires TPT + TS (0 % TVA)</span>
                      <span className="font-mono tabular-nums">
                        {totalTaxes.toFixed(2)} MAD
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
                <span>Total TTC</span>
                <span className="font-mono tabular-nums">
                  {Number(invoice.montantTotal).toFixed(2)} MAD
                </span>
              </div>

              {dejaRegle > 0 && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Déjà réglé</span>
                    <span className="font-mono tabular-nums">
                      {dejaRegle.toFixed(2)} MAD
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Reste à payer</span>
                    <span className="font-mono tabular-nums">
                      {resteAPayer.toFixed(2)} MAD
                    </span>
                  </div>
                  {creditClient > 0 && (
                    <div className="flex justify-between font-medium text-emerald-700">
                      <span>Crédit client / Trop-perçu</span>
                      <span className="font-mono tabular-nums">
                        {creditClient.toFixed(2)} MAD
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Arrêtée en toutes lettres (CGI Art. 145) */}
          <div className="relative border-t border-slate-200 pt-3 text-xs text-slate-700">
            <p className="italic">
              Arrêtée la présente facture à la somme de :{' '}
              <strong className="font-semibold not-italic">
                {montantEnLettres(totalTTC)}
              </strong>
              .
            </p>
            {dernierPaiement && (
              <p className="mt-1 text-slate-500">
                Règlement {dernierPaiement.moyen} le{' '}
                {new Date(dernierPaiement.createdAt).toLocaleDateString(
                  'fr-FR',
                )}
                .
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
          >
            <Download className="size-4" />
            {downloadingPdf ? 'Téléchargement…' : 'Télécharger PDF'}
          </Button>
          <Button
            type="button"
            disabled={printingBusy}
            onClick={() => void handlePrint()}
          >
            <Printer className="size-4" />
            {printingBusy ? 'Préparation…' : 'Imprimer / PDF'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
