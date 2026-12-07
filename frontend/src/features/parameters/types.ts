export type FormatNumeroFacture = 'FAC-YYYYMM-NNNNNN' | 'NNN/AA';

export interface HotelConfig {
  id: number;
  raisonSociale: string;
  ice: string;
  identifiantFiscal: string;
  rc: string;
  cnss?: string | null;
  patente?: string | null;
  telephone?: string | null;
  fax?: string | null;
  email?: string | null;
  siteWeb?: string | null;
  formatNumeroFacture?: FormatNumeroFacture;
  adresse: string;
  logoUrl: string | null;
  loginBackgroundUrl?: string | null;
  categorieEtoiles: number;
  devise: string;
  formatDate: string;
  updatedAt: string;
}

// Identité visuelle publique (GET /branding, @Public() côté backend) —
// jamais de donnée fiscale ici, voir ParametersService.getBranding.
export interface Branding {
  raisonSociale: string;
  logoUrl: string | null;
  loginBackgroundUrl?: string | null;
}

export interface UpdateHotelConfigInput {
  raisonSociale?: string;
  ice?: string;
  identifiantFiscal?: string;
  rc?: string;
  cnss?: string;
  patente?: string;
  telephone?: string;
  fax?: string;
  email?: string;
  siteWeb?: string;
  formatNumeroFacture?: FormatNumeroFacture;
  adresse?: string;
  logoUrl?: string;
  loginBackgroundUrl?: string | null;
  categorieEtoiles?: number;
  devise?: string;
  formatDate?: string;
  // ADR-005 Smart Motif : requis (≥ 10 car.) uniquement si un paramètre
  // fiscal ou légal (ice, identifiantFiscal, rc, formatNumeroFacture, devise)
  // est modifié ; optionnel pour l'apparence ou les coordonnées.
  motif?: string;
}

export type TaxRateType =
  | 'TVA_HEBERGEMENT'
  | 'TVA_RESTAURATION'
  | 'TVA_ANNEXE'
  | 'TAXE_SEJOUR'
  | 'TPT'
  | string;

export type TaxMode = 'POURCENTAGE' | 'MONTANT_FIXE';

export interface TaxRateConfig {
  id: number;
  type: TaxRateType;
  mode: TaxMode;
  taux: string;
  applicableA: string | null;
  actif: boolean;
  collectePourTresor: boolean;
  applicableParDefaut: boolean;
  actifDepuis: string;
  createdAt: string;
}

export interface CreateTaxRateInput {
  type: string;
  mode: TaxMode;
  taux: string;
  applicableA?: string;
  actif?: boolean;
  collectePourTresor?: boolean;
  applicableParDefaut?: boolean;
  motif: string;
}

export interface UpdateTaxRateInput {
  taux: string;
  mode?: TaxMode;
  applicableA?: string | null;
  actif?: boolean;
  collectePourTresor?: boolean;
  applicableParDefaut?: boolean;
  motif: string;
}

export interface SeasonRate {
  id: number;
  roomTypeId: number;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  prixNuit: string;
}

export interface CreateSeasonRateInput {
  roomTypeId: number;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  prixNuit: string;
  motif: string;
}

export interface UpdateSeasonRateInput {
  libelle?: string;
  dateDebut?: string;
  dateFin?: string;
  prixNuit?: string;
  motif: string;
}

// CH-009 (F10, channel-manager) — WALK_IN/DIRECT existent dans
// CanalReservation côté backend mais ne sont jamais l'origine d'un mapping
// OTA (aucun webhook entrant pour ces deux canaux).
export type CanalOTA = 'BOOKING_COM' | 'EXPEDIA' | 'AIRBNB';

export interface ChannelRoomTypeMapping {
  id: number;
  canal: CanalOTA;
  externalRoomTypeId: string;
  roomTypeId: number;
  roomType: { id: number; nom: string };
  createdAt: string;
}

export interface CreateChannelRoomTypeMappingInput {
  canal: CanalOTA;
  externalRoomTypeId: string;
  roomTypeId: number;
  motif: string;
}

// Handoff design final, lot 6 (Parametres.dc.html, matrice RBAC) — reflet
// en lecture seule de RolePermission (backend), jamais une source de
// vérité distincte.
export interface RbacPermissionItem {
  id: number;
  module: string;
  action: string;
}

export interface RbacMatrix {
  modules: string[];
  allPermissions?: RbacPermissionItem[];
  roles: {
    id: number;
    nom: string;
    actionsParModule: Record<string, string[]>;
  }[];
}

export interface UserAccount {
  id: number;
  nom: string;
  email: string;
  actif: boolean;
  roleId: number;
  role: { id: number; nom: string };
  createdAt: string;
}

export interface CreateUserInput {
  nom: string;
  email: string;
  motDePasse: string;
  roleId: number;
  motif?: string;
}

export interface UpdateUserInput {
  nom?: string;
  roleId?: number;
  actif?: boolean;
  motif?: string;
}

export interface UpdateRolePermissionsInput {
  permissions?: Array<{ module: string; action: string }>;
  permissionIds?: number[];
  motif?: string;
}
