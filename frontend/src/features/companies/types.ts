import type { MoyenPaiement } from '@/features/payments/types';
import type { TypeFacture } from '@/features/billing/types';

export interface CompanyContact {
  id: number;
  companyId: number;
  nom: string;
  role: string | null;
  telephone: string | null;
  email: string | null;
}

export interface Company {
  id: number;
  raisonSociale: string;
  ice: string | null;
  identifiantFiscal?: string | null;
  rc?: string | null;
  adresse?: string | null;
  conditionsPaiement: string | null;
  delaiPaiementJours?: number;
  plafondCredit: string | null;
  contacts: CompanyContact[];
  createdAt: string;
}

export interface CreateCompanyInput {
  raisonSociale: string;
  ice?: string;
  adresse?: string;
  conditionsPaiement?: string;
  delaiPaiementJours?: number;
  plafondCredit?: number;
}

export type UpdateCompanyInput = Partial<CreateCompanyInput>;

export interface CreateCompanyContactInput {
  nom: string;
  role?: string;
  telephone?: string;
  email?: string;
}

export interface ReceivablesKpis {
  totalComptes: number;
  totalEncours: string;
  totalEnRetard: string;
  comptesEnRetard: number;
  comptesPlafondDepasse: number;
  enCoursNonFacture: string;
  encaisseCeMois: string;
}

export interface ReceivablesRow {
  company: Company;
  nonEchu: string;
  retard1a30: string;
  retard31a60: string;
  retard61a90: string;
  retardPlus90: string;
  totalEnRetard: string;
  soldeTotal: string;
  enCoursNonFacture: string;
  nbFoliosNonFactures: number;
  plafondDepasse: boolean;
  dernierPaiement: { montant: string; date: string; moyen: string } | null;
}

export interface ReceivablesResponse {
  kpis: ReceivablesKpis;
  rows: ReceivablesRow[];
}

export interface CompanyLedgerFolio {
  id: number;
  libelle: string;
  statutFolio: 'OUVERT' | 'SOLDE' | 'EN_COMPTE';
  dateMiseEnCompte: string | null;
  dateEcheance: string;
  totalCharges: string;
  totalPaye: string;
  soldeDu: string;
  factureActive: {
    id: number;
    numero: string;
    estConsolidee: boolean;
  } | null;
  stay: {
    id: number;
    statut: string;
    dateCheckin: string;
    dateCheckoutPrevue: string;
    dateCheckoutReelle: string | null;
    guest: { id: number; nom: string; prenom: string };
    room: { id: number; numero: string };
  };
}

export interface CompanyLedgerInvoice {
  id: number;
  numero: string;
  montantTotal: string;
  totalHt: string;
  totalTva10: string;
  totalTva20: string;
  totalTaxes: string;
  statut: 'EMISE' | 'ANNULEE_PAR_AVOIR';
  estConsolidee: boolean;
  nbFolios: number;
  printCount: number;
  dateEcheance: string | null;
  createdAt: string;
}

export interface CompanyLedgerPayment {
  id: number;
  folioId: number;
  roomNumero: string;
  guestNom: string;
  moyen: MoyenPaiement;
  montant: string;
  createdAt: string;
}

export interface CompanyLedgerResponse {
  company: Company;
  synthese: {
    encours: string;
    nonEchu: string;
    retard1a30: string;
    retard31a60: string;
    retard61a90: string;
    retardPlus90: string;
    totalEnRetard: string;
    plafondCredit: string | null;
    creditDisponible: string | null;
    plafondDepasse: boolean;
  };
  folios: CompanyLedgerFolio[];
  factures: CompanyLedgerInvoice[];
  paiements: CompanyLedgerPayment[];
}

export interface CreateConsolidatedInvoiceInput {
  folioIds: number[];
  typeFacture?: TypeFacture;
  notes?: string;
}

export interface RecordCompanyPaymentInput {
  folioId: number;
  montant: number;
  moyen: MoyenPaiement;
  idempotencyKey: string;
  reference?: string;
}
