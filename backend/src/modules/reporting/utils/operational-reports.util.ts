import {
  FormuleHebergement,
  MoyenPaiement,
  TypeLigneFolio,
} from '@prisma/client';
import { toCsv } from './csv.util';

export interface MainCouranteStayInput {
  stayId: number;
  roomNumero: string;
  roomTypeNom: string;
  guestNom: string;
  guestPrenom: string;
  companyRaisonSociale: string | null;
  formule: FormuleHebergement;
  nbAdultes: number;
  nbEnfants: number;
  statut: string;
  dateCheckin: Date;
  dateCheckoutPrevue: Date;
  lignes: Array<{
    type: TypeLigneFolio;
    montant: number;
    annulee: boolean;
  }>;
}

export interface MainCouranteRow {
  stayId: number;
  chambre: string;
  categorie: string;
  client: string;
  societe: string | null;
  formule: FormuleHebergement;
  adultes: number;
  enfants: number;
  statut: string;
  dateCheckin: string;
  dateCheckoutPrevue: string;
  hebergement: number;
  restauration: number;
  extras: number;
  taxes: number;
  totalTtc: number;
  paiements: number;
  soldeDu: number;
}

export function buildMainCourante(stays: MainCouranteStayInput[]) {
  const rows: MainCouranteRow[] = stays.map((s) => {
    let hebergement = 0;
    let restauration = 0;
    let extras = 0;
    let taxes = 0;
    let paiements = 0;

    for (const l of s.lignes) {
      if (l.annulee) continue;
      switch (l.type) {
        case TypeLigneFolio.HEBERGEMENT:
        case TypeLigneFolio.AJUSTEMENT_HAUSSE:
          hebergement += l.montant;
          break;
        case TypeLigneFolio.AJUSTEMENT_BAISSE:
          hebergement -= l.montant;
          break;
        case TypeLigneFolio.RESTAURANT:
          restauration += l.montant;
          break;
        case TypeLigneFolio.EXTRA:
          extras += l.montant;
          break;
        case TypeLigneFolio.TAXE_SEJOUR:
          taxes += l.montant;
          break;
        case TypeLigneFolio.PAIEMENT:
          paiements += l.montant;
          break;
      }
    }

    const totalTtc = round2(hebergement + restauration + extras + taxes);
    const soldeDu = round2(totalTtc - paiements);

    return {
      stayId: s.stayId,
      chambre: s.roomNumero,
      categorie: s.roomTypeNom,
      client: `${s.guestPrenom} ${s.guestNom}`.trim(),
      societe: s.companyRaisonSociale,
      formule: s.formule,
      adultes: s.nbAdultes,
      enfants: s.nbEnfants,
      statut: s.statut,
      dateCheckin: s.dateCheckin.toISOString().slice(0, 10),
      dateCheckoutPrevue: s.dateCheckoutPrevue.toISOString().slice(0, 10),
      hebergement: round2(hebergement),
      restauration: round2(restauration),
      extras: round2(extras),
      taxes: round2(taxes),
      totalTtc,
      paiements: round2(paiements),
      soldeDu,
    };
  });

  const totaux = rows.reduce(
    (acc, r) => ({
      chambres: acc.chambres + 1,
      adultes: acc.adultes + r.adultes,
      enfants: acc.enfants + r.enfants,
      hebergement: round2(acc.hebergement + r.hebergement),
      restauration: round2(acc.restauration + r.restauration),
      extras: round2(acc.extras + r.extras),
      taxes: round2(acc.taxes + r.taxes),
      totalTtc: round2(acc.totalTtc + r.totalTtc),
      paiements: round2(acc.paiements + r.paiements),
      soldeDu: round2(acc.soldeDu + r.soldeDu),
    }),
    {
      chambres: 0,
      adultes: 0,
      enfants: 0,
      hebergement: 0,
      restauration: 0,
      extras: 0,
      taxes: 0,
      totalTtc: 0,
      paiements: 0,
      soldeDu: 0,
    },
  );

  return { rows, totaux };
}

export interface CashierPaymentInput {
  id: number;
  createdAt: Date;
  moyen: MoyenPaiement;
  montant: number;
  cashierName: string;
  cashierEmail: string | null;
  roomNumero: string;
  guestName: string;
  invoiceNumero: string | null;
}

export function buildCashierControl(payments: CashierPaymentInput[]) {
  const byMethodMap = new Map<
    MoyenPaiement,
    { count: number; total: number }
  >();
  const byCashierMap = new Map<
    string,
    {
      caissier: string;
      email: string | null;
      count: number;
      especes: number;
      carte: number;
      virement: number;
      cheque: number;
      acompte: number;
      total: number;
    }
  >();

  let totalGeneral = 0;

  for (const p of payments) {
    totalGeneral += p.montant;
    const m = byMethodMap.get(p.moyen) ?? { count: 0, total: 0 };
    m.count += 1;
    m.total = round2(m.total + p.montant);
    byMethodMap.set(p.moyen, m);

    const key = p.cashierEmail ?? p.cashierName;
    const c = byCashierMap.get(key) ?? {
      caissier: p.cashierName,
      email: p.cashierEmail,
      count: 0,
      especes: 0,
      carte: 0,
      virement: 0,
      cheque: 0,
      acompte: 0,
      total: 0,
    };
    c.count += 1;
    c.total = round2(c.total + p.montant);
    if (p.moyen === 'ESPECES') c.especes = round2(c.especes + p.montant);
    else if (p.moyen === 'CARTE') c.carte = round2(c.carte + p.montant);
    else if (p.moyen === 'VIREMENT')
      c.virement = round2(c.virement + p.montant);
    else if (p.moyen === 'CHEQUE') c.cheque = round2(c.cheque + p.montant);
    else if (p.moyen === 'ACOMPTE') c.acompte = round2(c.acompte + p.montant);
    byCashierMap.set(key, c);
  }

  const parMoyen = (
    ['ESPECES', 'CARTE', 'VIREMENT', 'CHEQUE', 'ACOMPTE'] as MoyenPaiement[]
  ).map((moyen) => ({
    moyen,
    count: byMethodMap.get(moyen)?.count ?? 0,
    total: byMethodMap.get(moyen)?.total ?? 0,
  }));

  return {
    totalGeneral: round2(totalGeneral),
    nbTransactions: payments.length,
    parMoyen,
    parCaissier: [...byCashierMap.values()].sort((a, b) => b.total - a.total),
    encaissements: payments.map((p) => ({
      id: p.id,
      date: p.createdAt.toISOString(),
      moyen: p.moyen,
      montant: round2(p.montant),
      caissier: p.cashierName,
      chambre: p.roomNumero,
      client: p.guestName,
      facture: p.invoiceNumero,
    })),
  };
}

export interface RestaurantPrepStayInput {
  stayId: number;
  roomNumero: string;
  guestName: string;
  formule: FormuleHebergement;
  nbAdultes: number;
  nbEnfants: number;
}

export function buildRestaurantPrep(stays: RestaurantPrepStayInput[]) {
  let petitDejeuner = 0;
  let dejeuner = 0;
  let diner = 0;
  let adultesTotal = 0;
  let enfantsTotal = 0;

  const chambres = stays.map((s) => {
    const couverts = s.nbAdultes + s.nbEnfants;
    adultesTotal += s.nbAdultes;
    enfantsTotal += s.nbEnfants;

    const hasPd = s.formule !== FormuleHebergement.ROOM_ONLY;
    const hasDej = s.formule === FormuleHebergement.FULL_BOARD;
    const hasDin =
      s.formule === FormuleHebergement.HALF_BOARD ||
      s.formule === FormuleHebergement.FULL_BOARD;

    if (hasPd) petitDejeuner += couverts;
    if (hasDej) dejeuner += couverts;
    if (hasDin) diner += couverts;

    return {
      stayId: s.stayId,
      chambre: s.roomNumero,
      client: s.guestName,
      formule: s.formule,
      adultes: s.nbAdultes,
      enfants: s.nbEnfants,
      couverts,
      petitDejeuner: hasPd,
      dejeuner: hasDej,
      diner: hasDin,
    };
  });

  return {
    totaux: {
      chambres: stays.length,
      adultes: adultesTotal,
      enfants: enfantsTotal,
      couvertsTotal: adultesTotal + enfantsTotal,
      petitDejeuner,
      dejeuner,
      diner,
    },
    chambres,
  };
}

export interface DgiInvoiceExportRow {
  dateEmission: Date;
  numero: string;
  statut: string;
  typeFacture: string;
  estConsolidee: boolean;
  clientOuSociete: string;
  clientIce: string | null;
  chambre: string;
  totalHt: number;
  totalTva10: number;
  totalTva20: number;
  totalTaxes: number;
  montantTotal: number;
  modePaiement: string;
  dateEcheance: Date | null;
}

export function buildDgiExportCsv(invoices: DgiInvoiceExportRow[]): string {
  return toCsv(
    [
      'Date',
      'NumeroFacture',
      'Statut',
      'TypeFacture',
      'Consolidee',
      'ClientOuSociete',
      'ICEClient',
      'Chambre',
      'TotalHT',
      'TVA10',
      'TVA20',
      'TaxesStatutaires',
      'TotalTTC',
      'ModePaiement',
      'DateEcheance',
    ],
    invoices.map((inv) => [
      inv.dateEmission.toISOString().slice(0, 10),
      inv.numero,
      inv.statut,
      inv.typeFacture,
      inv.estConsolidee ? 'OUI' : 'NON',
      inv.clientOuSociete,
      inv.clientIce ?? '',
      inv.chambre,
      inv.totalHt.toFixed(2),
      inv.totalTva10.toFixed(2),
      inv.totalTva20.toFixed(2),
      inv.totalTaxes.toFixed(2),
      inv.montantTotal.toFixed(2),
      inv.modePaiement,
      inv.dateEcheance ? inv.dateEcheance.toISOString().slice(0, 10) : '',
    ]),
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
