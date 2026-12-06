import { FolioLine, Prisma, TypeLigneFolio } from '@prisma/client';
import {
  calculateInvoiceTotal,
  computeInvoiceFiscalBreakdown,
  formatInvoiceNumber,
  getInvoiceSequenceScope,
  INVOICE_NUMBER_FORMAT_ANNUAL,
  INVOICE_NUMBER_FORMAT_DEFAULT,
} from './invoice-calc';

// Ligne de folio minimale pour ces tests unitaires purs — seuls
// `type`/`montant`/`annulee` sont lus par calculateInvoiceTotal.
function ligne(
  type: TypeLigneFolio,
  montant: number,
  annulee = false,
): FolioLine {
  return {
    id: 0,
    folioId: 0,
    type,
    libelle: '',
    montant: new Prisma.Decimal(montant),
    tauxTva: new Prisma.Decimal(0),
    annulee,
    motifAnnulation: null,
    taxRateConfigId: null,
    createdAt: new Date(),
  };
}

describe('calculateInvoiceTotal (ADR-008 — montants déjà TTC)', () => {
  it('HEBERGEMENT 400 + EXTRA 50 + RESTAURANT 14 + TAXE_SEJOUR 3 + PAIEMENT 100 → 467 (PAIEMENT ignoré)', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 400),
      ligne(TypeLigneFolio.EXTRA, 50),
      ligne(TypeLigneFolio.RESTAURANT, 14),
      ligne(TypeLigneFolio.TAXE_SEJOUR, 3),
      ligne(TypeLigneFolio.PAIEMENT, 100),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(467);
  });

  it('exclut les lignes annulées', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 400),
      ligne(TypeLigneFolio.EXTRA, 50, true),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(400);
  });

  // Preuve du bug corrigé par FIN-101B/ADR-008 : une ligne PAIEMENT transmise
  // directement à calculateInvoiceTotal (sans passer par le filtrage amont
  // de BillingService.generateInvoice) reste exclue — défense en profondeur
  // n°2, indépendante du filtrage du service.
  it('exclut une ligne PAIEMENT même transmise directement, sans filtrage amont', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 500),
      ligne(TypeLigneFolio.PAIEMENT, 200),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(500);
  });

  it('aucune TVA ajoutée : HEBERGEMENT 500 seul reste 500 (pas 550)', () => {
    const lignes = [ligne(TypeLigneFolio.HEBERGEMENT, 500)];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(500);
  });

  // DESIGN-009B.1 — AJUSTEMENT_HAUSSE/AJUSTEMENT_BAISSE (changement de
  // chambre, GL-002) étaient auparavant totalement ignorés ici (aucune
  // branche ne les reconnaissait — catégorie B, « ignorés »), alors que
  // computeSoldeDu (stay/utils/solde.ts) les traitait déjà correctement.
  it('AJUSTEMENT_HAUSSE 300 augmente le total facturable de 300', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 1191),
      ligne(TypeLigneFolio.AJUSTEMENT_HAUSSE, 300),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(1491);
  });

  it('AJUSTEMENT_BAISSE 300 diminue le total facturable de 300 (crédit, jamais un montant négatif stocké)', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 1491),
      ligne(TypeLigneFolio.AJUSTEMENT_BAISSE, 300),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(1191);
  });

  it('AJUSTEMENT_HAUSSE annulée est exclue du total, mêmes règles que tout autre type annulé', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 1191),
      ligne(TypeLigneFolio.AJUSTEMENT_HAUSSE, 300, true),
    ];
    const total = calculateInvoiceTotal(lignes);
    expect(total.toNumber()).toBe(1191);
  });

  it('PAIEMENT reste exclu (jamais soustrait) même en présence d’un AJUSTEMENT_BAISSE — les deux crédits ne se confondent pas', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 1491),
      ligne(TypeLigneFolio.PAIEMENT, 500),
      ligne(TypeLigneFolio.AJUSTEMENT_BAISSE, 300),
    ];
    const total = calculateInvoiceTotal(lignes);
    // PAIEMENT ignoré (500 n'apparaît nulle part) ; seul AJUSTEMENT_BAISSE
    // (crédit sur la charge elle-même) est soustrait : 1491 - 300 = 1191.
    expect(total.toNumber()).toBe(1191);
  });
});

describe('Lot B1 — computeInvoiceFiscalBreakdown (CGI Art. 145 Maroc)', () => {
  const taxRates = new Map<string, Prisma.Decimal>([
    ['TVA_HEBERGEMENT', new Prisma.Decimal(10)],
    ['TVA_RESTAURATION', new Prisma.Decimal(10)],
    ['TVA_ANNEXE', new Prisma.Decimal(20)],
  ]);

  it('ventile HEBERGEMENT (10 %), RESTAURANT/PD (10 %), EXTRA (20 %) et TPT+TS (0 %) avec exactitude au centime', () => {
    // Exemple réel Makarim : chambre 400 MAD + PD 45 MAD (10 %) + Extra minibar 120 MAD (20 %) + TS 3 MAD + TPT 1.30 MAD
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 350.7),
      ligne(TypeLigneFolio.RESTAURANT, 45),
      ligne(TypeLigneFolio.EXTRA, 120),
      ligne(TypeLigneFolio.TAXE_SEJOUR, 3),
      ligne(TypeLigneFolio.TAXE_SEJOUR, 1.3),
      ligne(TypeLigneFolio.PAIEMENT, 520),
    ];

    const res = computeInvoiceFiscalBreakdown(lignes, taxRates);

    // Total TTC = 350.70 + 45 + 120 + 3 + 1.30 = 520.00
    expect(res.montantTotal.toFixed(2)).toBe('520.00');
    // Taxes statutaires = 3.00 + 1.30 = 4.30 (0 % TVA)
    expect(res.totalTaxes.toFixed(2)).toBe('4.30');
    // Extra 120 TTC à 20 % → 100.00 HT + 20.00 TVA20
    expect(res.totalTva20.toFixed(2)).toBe('20.00');
    // Hébergement 350.70 (HT 318.82 + TVA 31.88) + PD 45.00 (HT 40.91 + TVA 4.09)
    expect(res.totalTva10.toFixed(2)).toBe('35.97');
    expect(res.totalHt.toFixed(2)).toBe('459.73');
    // Invariant exact : totalHt + totalTva10 + totalTva20 + totalTaxes === montantTotal
    expect(
      res.totalHt
        .add(res.totalTva10)
        .add(res.totalTva20)
        .add(res.totalTaxes)
        .toFixed(2),
    ).toBe(res.montantTotal.toFixed(2));
  });

  it('déduit AJUSTEMENT_BAISSE du HT et de la TVA 10 %', () => {
    const lignes = [
      ligne(TypeLigneFolio.HEBERGEMENT, 550),
      ligne(TypeLigneFolio.AJUSTEMENT_BAISSE, 110),
    ];
    const res = computeInvoiceFiscalBreakdown(lignes, taxRates);
    expect(res.montantTotal.toFixed(2)).toBe('440.00');
    expect(res.totalHt.toFixed(2)).toBe('400.00');
    expect(res.totalTva10.toFixed(2)).toBe('40.00');
  });
});

describe('Lot B1 — formatInvoiceNumber & getInvoiceSequenceScope', () => {
  const fixedDate = new Date('2026-12-06T12:00:00.000Z');

  it('génère le format par défaut FAC-YYYYMM-NNNNNN', () => {
    expect(getInvoiceSequenceScope(INVOICE_NUMBER_FORMAT_DEFAULT, fixedDate)).toBe(
      'FAC-202612',
    );
    expect(formatInvoiceNumber(7, INVOICE_NUMBER_FORMAT_DEFAULT, fixedDate)).toBe(
      'FAC-202612-000007',
    );
  });

  it('génère le format annuel Makarim NNN/AA', () => {
    expect(getInvoiceSequenceScope(INVOICE_NUMBER_FORMAT_ANNUAL, fixedDate)).toBe(
      'YY-26',
    );
    expect(formatInvoiceNumber(12, INVOICE_NUMBER_FORMAT_ANNUAL, fixedDate)).toBe(
      '012/26',
    );
  });
});
