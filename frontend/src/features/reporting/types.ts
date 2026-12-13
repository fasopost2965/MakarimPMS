export interface FinancialSummary {
  periode: { dateDebut: string; dateFin: string };
  caNetHtHebergement: string;
  caNetHtExtras: string;
  tvaHebergementCollectee: string;
  tvaExtrasCollectee: string;
  taxeSejourCollectee: string;
  soldeBrutEncaisse: string;
}

// CH-054 — GET /reporting/taxes (déjà exposé côté backend, jamais consommé
// côté frontend). `tresor` est toujours un sous-ensemble de `detail`
// (taxes collectePourTresor=true), jamais une source distincte.
export interface TaxeCollectee {
  taxeId: number;
  type: string;
  mode: string;
  collectePourTresor: boolean;
  montantCollecte: string;
  nbLignes: number;
}

export interface TaxesReport {
  periode: { dateDebut: string; dateFin: string };
  tresor: TaxeCollectee[];
  detail: TaxeCollectee[];
}

// CH-054 — GET /reporting/police-register?format=json (le CSV était déjà
// exposé, jamais la vue JSON tabulaire).
export interface PoliceRegisterEntry {
  id: number;
  numeroPiece: string;
  typePiece: string;
  nationalite: string;
  dateNaissance: string;
  paysProvenance: string | null;
  villeProvenance: string | null;
  paysDestination: string | null;
  villeDestination: string | null;
  dateArrivee: string;
  dateDepart: string | null;
  guest: { nom: string; prenom: string };
  stay: { room: { numero: string } };
}

// CH-054 — GET /reporting/yield-forecast (F3, Revenue Management), déjà
// exposé côté backend et documenté "implémenté" (docs/modules/reporting.md
// §17), jamais consommé côté frontend.
export type RecommandationTarifaire = 'HAUSSE' | 'BAISSE' | 'MAINTIEN';

export interface YieldForecastJour {
  date: string;
  chambresOccupees: number;
  totalChambres: number;
  tauxOccupation: number;
  prixActuel: string;
  recommandation: RecommandationTarifaire;
  ajustementSuggerePct: number;
  prixSuggere: string;
}

export interface YieldForecastTypeChambre {
  roomTypeId: number;
  nom: string;
  totalChambres: number;
  tauxOccupationMoyen: number;
  previsions: YieldForecastJour[];
}

export interface YieldForecast {
  periode: { dateDebut: string; dateFin: string };
  typesChambre: YieldForecastTypeChambre[];
}

// Lot B4 — Main Courante, Contrôle de Caisse & Préparation Restaurant
export interface MainCouranteRow {
  stayId: number;
  chambre: string;
  categorie: string;
  client: string;
  societe: string | null;
  formule: string;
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

export interface MainCouranteReport {
  date: string;
  rows: MainCouranteRow[];
  totaux: {
    chambres: number;
    adultes: number;
    enfants: number;
    hebergement: number;
    restauration: number;
    extras: number;
    taxes: number;
    totalTtc: number;
    paiements: number;
    soldeDu: number;
  };
}

export interface CashierControlReport {
  periode: { dateDebut: string; dateFin: string };
  totalGeneral: number;
  nbTransactions: number;
  parMoyen: Array<{ moyen: string; count: number; total: number }>;
  parCaissier: Array<{
    caissier: string;
    email: string | null;
    count: number;
    especes: number;
    carte: number;
    virement: number;
    cheque: number;
    acompte: number;
    total: number;
  }>;
  encaissements: Array<{
    id: number;
    date: string;
    moyen: string;
    montant: number;
    caissier: string;
    chambre: string;
    client: string;
    facture: string | null;
  }>;
}

export interface RestaurantPrepReport {
  date: string;
  totaux: {
    chambres: number;
    adultes: number;
    enfants: number;
    couvertsTotal: number;
    petitDejeuner: number;
    dejeuner: number;
    diner: number;
  };
  chambres: Array<{
    stayId: number;
    chambre: string;
    client: string;
    formule: string;
    adultes: number;
    enfants: number;
    couverts: number;
    petitDejeuner: boolean;
    dejeuner: boolean;
    diner: boolean;
  }>;
}
