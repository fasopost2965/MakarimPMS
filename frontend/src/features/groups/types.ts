export type StatutGroupe =
  'OPTION' | 'CONFIRME' | 'EN_SEJOUR' | 'CLOTURE' | 'ANNULE';

export type ModeExtrasGroupe = 'GLOBAL' | 'PAR_CHAMBRE';

export type FormuleHebergement =
  'ROOM_ONLY' | 'BED_AND_BREAKFAST' | 'HALF_BOARD' | 'FULL_BOARD';

export interface GroupListItem {
  id: number;
  code: string;
  nom: string;
  statut: StatutGroupe;
  formule: FormuleHebergement;
  modeExtras: ModeExtrasGroupe;
  dateArrivee: string;
  dateDepart: string;
  dateOption: string | null;
  contactNom: string | null;
  contactTel: string | null;
  contactEmail: string | null;
  company: { id: number; raisonSociale: string; ice: string | null } | null;
  nuits: number;
  kpi: {
    totalChambres: number;
    actives: number;
    assignees: number;
    checkedIn: number;
    checkedOut: number;
    totalEstime: string;
  };
}

export interface GroupAllocationItem {
  id: number;
  groupId: number;
  roomTypeId: number;
  roomType: { id: number; nom: string; capacite: number; prixBase: string };
  roomId: number | null;
  room: { id: number; numero: string; statut: string } | null;
  stayId: number | null;
  stay: {
    id: number;
    statut: 'EN_COURS' | 'CHECKOUT';
    dateCheckin: string;
    dateCheckoutPrevue: string;
    dateCheckoutReelle: string | null;
    guest: {
      id: number;
      nom: string;
      prenom: string;
      pieceIdentite?: string | null;
    };
    room: { id: number; numero: string };
    policeRecords?: Array<{
      id: number;
      numeroPiece: string;
      estPrincipal: boolean;
    }>;
    folios: Array<{
      id: number;
      numero: number;
      libelle: string;
      statutFolio: 'OUVERT' | 'SOLDE' | 'EN_COMPTE';
      lignes: Array<{
        id: number;
        type: string;
        libelle: string;
        montant: string;
        annulee: boolean;
      }>;
    }>;
  } | null;
  guestNom: string | null;
  guestPrenom: string | null;
  guestCin: string | null;
  guestTelephone: string | null;
  nbAdultes: number;
  nbEnfants: number;
  tarifNuit: string;
  exclu: boolean;
}

export interface GroupAvailableRoom {
  id: number;
  numero: string;
  statut: string;
  roomTypeId: number;
  roomTypeNom: string;
  capacite: number;
}

export interface GroupDetail {
  id: number;
  code: string;
  nom: string;
  statut: StatutGroupe;
  formule: FormuleHebergement;
  modeExtras: ModeExtrasGroupe;
  dateArrivee: string;
  dateDepart: string;
  dateOption: string | null;
  contactNom: string | null;
  contactTel: string | null;
  contactEmail: string | null;
  notes: string | null;
  companyId: number | null;
  company: {
    id: number;
    raisonSociale: string;
    ice: string | null;
    adresse: string | null;
    plafondCredit: string | null;
  } | null;
  nuits: number;
  allocations: GroupAllocationItem[];
  availableRooms: GroupAvailableRoom[];
  consolidatedInvoice: {
    id: number;
    numero: string;
    montantTotal: string;
    statut: string;
    createdAt: string;
  } | null;
  kpi: {
    totalChambres: number;
    actives: number;
    assignees: number;
    checkedIn: number;
    checkedOut: number;
    totalMontant: string;
    soldeRestant: string;
  };
}

export interface CreateGroupInput {
  nom: string;
  companyId?: number;
  contactNom?: string;
  contactTel?: string;
  contactEmail?: string;
  dateArrivee: string;
  dateDepart: string;
  dateOption?: string;
  statut?: StatutGroupe;
  formule?: FormuleHebergement;
  modeExtras?: ModeExtrasGroupe;
  notes?: string;
  blocs: Array<{ roomTypeId: number; quantite: number; tarifNuit?: number }>;
}

export interface UpdateRoomingListRow {
  id: number;
  guestNom?: string;
  guestPrenom?: string;
  guestCin?: string;
  guestTelephone?: string;
  roomId?: number | null;
  nbAdultes?: number;
  nbEnfants?: number;
  tarifNuit?: number;
  exclu?: boolean;
}
