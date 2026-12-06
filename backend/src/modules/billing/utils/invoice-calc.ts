import { FolioLine, TaxRateConfig, TypeLigneFolio } from '@prisma/client';
import { Prisma, TaxMode } from '@prisma/client';
import { ventilerMontantTTC } from '../../../common/fiscal/ttc-ventilation';

export const INVOICE_NUMBER_FORMAT_DEFAULT = 'FAC-YYYYMM-NNNNNN';
export const INVOICE_NUMBER_FORMAT_ANNUAL = 'NNN/AA';

export interface InvoiceFiscalBreakdown {
  totalHt: Prisma.Decimal;
  totalTva10: Prisma.Decimal;
  totalTva20: Prisma.Decimal;
  totalTaxes: Prisma.Decimal;
  montantTotal: Prisma.Decimal;
}

// Lot B1 (CGI Art. 145 Maroc) — ventilation fiscale figée d'une facture à
// l'émission, dérivée des lignes facturables TTC via la fonction canonique
// `ventilerMontantTTC` et des taux configurés dans TaxRateConfig :
//  - HEBERGEMENT / AJUSTEMENT_HAUSSE (+) / AJUSTEMENT_BAISSE (-) → TVA_HEBERGEMENT (10 %)
//  - RESTAURANT → TVA_RESTAURATION (sinon TVA_HEBERGEMENT = 10 %)
//  - EXTRA → TVA_ANNEXE (20 %)
//  - TAXE_SEJOUR (TS + TPT) → 0 % TVA (isolé dans totalTaxes)
// Invariant garanti par construction :
//   totalHt + totalTva10 + totalTva20 + totalTaxes === montantTotal
export function computeInvoiceFiscalBreakdown(
  folioLines: Pick<FolioLine, 'type' | 'montant' | 'annulee'>[],
  taxRates: Map<string, Prisma.Decimal>,
): InvoiceFiscalBreakdown {
  const tauxHebergement =
    taxRates.get('TVA_HEBERGEMENT') ?? new Prisma.Decimal(10);
  const tauxRestauration =
    taxRates.get('TVA_RESTAURATION') ?? tauxHebergement;
  const tauxExtras = taxRates.get('TVA_ANNEXE') ?? new Prisma.Decimal(20);

  let totalHt = new Prisma.Decimal(0);
  let totalTva10 = new Prisma.Decimal(0);
  let totalTva20 = new Prisma.Decimal(0);
  let totalTaxes = new Prisma.Decimal(0);
  let montantTotal = new Prisma.Decimal(0);

  for (const line of folioLines) {
    if (line.annulee || line.type === TypeLigneFolio.PAIEMENT) {
      continue;
    }

    const montant = new Prisma.Decimal(line.montant);

    switch (line.type) {
      case TypeLigneFolio.HEBERGEMENT:
      case TypeLigneFolio.AJUSTEMENT_HAUSSE: {
        const { montantHT, montantTVA } = ventilerMontantTTC(
          montant,
          tauxHebergement,
        );
        totalHt = totalHt.add(montantHT);
        totalTva10 = totalTva10.add(montantTVA);
        montantTotal = montantTotal.add(montant);
        break;
      }
      case TypeLigneFolio.AJUSTEMENT_BAISSE: {
        const { montantHT, montantTVA } = ventilerMontantTTC(
          montant,
          tauxHebergement,
        );
        totalHt = totalHt.sub(montantHT);
        totalTva10 = totalTva10.sub(montantTVA);
        montantTotal = montantTotal.sub(montant);
        break;
      }
      case TypeLigneFolio.RESTAURANT: {
        const { montantHT, montantTVA } = ventilerMontantTTC(
          montant,
          tauxRestauration,
        );
        totalHt = totalHt.add(montantHT);
        if (tauxRestauration.equals(tauxExtras)) {
          totalTva20 = totalTva20.add(montantTVA);
        } else {
          totalTva10 = totalTva10.add(montantTVA);
        }
        montantTotal = montantTotal.add(montant);
        break;
      }
      case TypeLigneFolio.EXTRA: {
        const { montantHT, montantTVA } = ventilerMontantTTC(
          montant,
          tauxExtras,
        );
        totalHt = totalHt.add(montantHT);
        totalTva20 = totalTva20.add(montantTVA);
        montantTotal = montantTotal.add(montant);
        break;
      }
      case TypeLigneFolio.TAXE_SEJOUR: {
        totalTaxes = totalTaxes.add(montant);
        montantTotal = montantTotal.add(montant);
        break;
      }
    }
  }

  return {
    totalHt,
    totalTva10,
    totalTva20,
    totalTaxes,
    montantTotal,
  };
}

// Résout le taux de TVA applicable à un type de ligne de folio selon TaxRateConfig.
export function resolveTauxTvaForLineType(
  type: TypeLigneFolio,
  taxRates: Map<string, Prisma.Decimal>,
): Prisma.Decimal {
  const tauxHebergement =
    taxRates.get('TVA_HEBERGEMENT') ?? new Prisma.Decimal(10);
  const tauxRestauration =
    taxRates.get('TVA_RESTAURATION') ?? tauxHebergement;
  const tauxExtras = taxRates.get('TVA_ANNEXE') ?? new Prisma.Decimal(20);

  switch (type) {
    case TypeLigneFolio.HEBERGEMENT:
    case TypeLigneFolio.AJUSTEMENT_HAUSSE:
    case TypeLigneFolio.AJUSTEMENT_BAISSE:
      return tauxHebergement;
    case TypeLigneFolio.RESTAURANT:
      return tauxRestauration;
    case TypeLigneFolio.EXTRA:
      return tauxExtras;
    case TypeLigneFolio.TAXE_SEJOUR:
    case TypeLigneFolio.PAIEMENT:
    default:
      return new Prisma.Decimal(0);
  }
}

// Calcul du montant total d'une facture à partir des lignes de folio.
// ADR-008 (§4.2/§4.4) : les montants HEBERGEMENT/EXTRA/RESTAURANT sont déjà
// TTC dès leur écriture (FolioLine.montant) — cette fonction ne fait plus
// que sommer les montants déjà TTC, elle n'ajoute plus jamais de TVA
// par-dessus (l'ancien comportement additif est le bug corrigé par
// FIN-101B/ADR-008). Signature simplifiée : plus besoin de `taxRates`
// puisqu'aucun taux fiscal n'influence plus le total — appelant unique
// (BillingService.generateInvoice) adapté en conséquence, aucun contrat API
// public ne dépend du détail d'implémentation de cette fonction interne.
export function calculateInvoiceTotal(folioLines: FolioLine[]): Prisma.Decimal {
  let total = new Prisma.Decimal(0);

  for (const line of folioLines) {
    if (line.annulee) {
      continue;
    }

    // PAIEMENT est explicitement exclu du total de facture (défense en
    // profondeur n°2 — la n°1 est le filtrage fait en amont dans
    // BillingService.generateInvoice) : un règlement/acompte déjà encaissé
    // ne doit jamais être compté comme une charge facturée — Invoice.
    // montantTotal reste la somme des seules charges dues, jamais net des
    // paiements déjà reçus (voir invoice.pdf.ts, "Déjà réglé"/"Reste à
    // payer" calculés séparément). Comportement inchangé par DESIGN-009B.1.
    if (line.type === TypeLigneFolio.PAIEMENT) {
      continue;
    }

    // AJUSTEMENT_BAISSE (DESIGN-009B.1) est en revanche un vrai crédit sur
    // la CHARGE elle-même (le tarif contractuel a réellement diminué, ce
    // n'est pas un règlement) — soustrait du total facturable, même
    // convention exacte que StayService/computeSoldeDu (stay/utils/solde.ts,
    // seule autre fonction traitant ce type). Le sens est porté par `type`,
    // jamais par le signe stocké (montant toujours >= 0, contrainte CHECK
    // CH-025).
    if (line.type === TypeLigneFolio.AJUSTEMENT_BAISSE) {
      total = total.sub(new Prisma.Decimal(line.montant));
      continue;
    }

    // HEBERGEMENT, EXTRA, RESTAURANT, TAXE_SEJOUR et AJUSTEMENT_HAUSSE
    // (DESIGN-009B.1) sont tous ajoutés tels quels (déjà TTC, jamais de
    // majoration) — couverture explicite de RESTAURANT, absent de toute
    // branche avant ADR-008.
    if (
      line.type === TypeLigneFolio.HEBERGEMENT ||
      line.type === TypeLigneFolio.EXTRA ||
      line.type === TypeLigneFolio.RESTAURANT ||
      line.type === TypeLigneFolio.TAXE_SEJOUR ||
      line.type === TypeLigneFolio.AJUSTEMENT_HAUSSE
    ) {
      total = total.add(new Prisma.Decimal(line.montant));
    }
  }

  return total;
}

// Montant d'une ligne de taxe configurable à matérialiser en FolioLine à la
// facturation (BillingService.generateInvoice) — appelé une fois par taxe
// applicable, avant la création de la ligne (pas à l'intérieur de
// calculateInvoiceTotal, qui ne fait que sommer des lignes déjà résolues,
// comme le fait déjà TAXE_SEJOUR). BR-FAC-004 : la taxe de séjour (et toute
// taxe MONTANT_FIXE assimilée) s'applique par nuit × personne, jamais sur
// les extras. `nbPersonnes` est ici le proxy RoomType.capacite (aucun champ
// nombre d'adultes dans le schéma — même convention que Priorité 3
// Formules d'hébergement).
export function computeTaxLineAmount(
  tax: Pick<TaxRateConfig, 'mode' | 'taux'>,
  nights: number,
  nbPersonnes: number,
  sousTotalHebergementHt: Prisma.Decimal,
): Prisma.Decimal {
  if (tax.mode === TaxMode.MONTANT_FIXE) {
    return new Prisma.Decimal(tax.taux).mul(nights).mul(nbPersonnes);
  }
  return sousTotalHebergementHt.mul(tax.taux).div(100);
}

// Lot B1 — résolution du scope de séquence atomique InvoiceSequence selon le
// format configuré dans HotelConfig.formatNumeroFacture.
export function getInvoiceSequenceScope(
  format: string = INVOICE_NUMBER_FORMAT_DEFAULT,
  now: Date = new Date(),
): string {
  const year = now.getFullYear();
  if (format === INVOICE_NUMBER_FORMAT_ANNUAL) {
    const yy = String(year).slice(-2);
    return `YY-${yy}`;
  }
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `FAC-${year}${month}`;
}

// Lot B1 — formatage déterministe d'un numéro de facture à partir du rang
// séquentiel atomique alloué par InvoiceSequence.
export function formatInvoiceNumber(
  sequenceNumber: number,
  format: string = INVOICE_NUMBER_FORMAT_DEFAULT,
  now: Date = new Date(),
): string {
  const year = now.getFullYear();
  if (format === INVOICE_NUMBER_FORMAT_ANNUAL) {
    const yy = String(year).slice(-2);
    return `${String(sequenceNumber).padStart(3, '0')}/${yy}`;
  }
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `FAC-${year}${month}-${String(sequenceNumber).padStart(6, '0')}`;
}

// Rétrocompatibilité — délègue au format par défaut FAC-YYYYMM-NNNNNN.
export function generateInvoiceNumber(invoiceId: number): string {
  return formatInvoiceNumber(invoiceId, INVOICE_NUMBER_FORMAT_DEFAULT);
}
