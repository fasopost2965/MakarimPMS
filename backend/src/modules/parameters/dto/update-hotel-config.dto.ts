import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

// Même convention que CH-055 (MaintenanceTicket.photoUrl) : data URI base64
// uniquement, jamais une URL externe (aucune persistance disque pour le
// logo). Plafond ~2,2 Mo de fichier source, largement suffisant pour un
// logo d'établissement (le base64 gonfle la taille d'un facteur ~1,37×).
const LOGO_DATA_URI_REGEX = /^data:image\/(jpeg|png|webp);base64,/;
const LOGO_MAX_LENGTH = 3_000_000;

export class UpdateHotelConfigDto {
  @IsOptional()
  @IsString()
  raisonSociale?: string;

  @IsOptional()
  @IsString()
  ice?: string;

  @IsOptional()
  @IsString()
  identifiantFiscal?: string;

  @IsOptional()
  @IsString()
  rc?: string;

  @IsOptional()
  @IsString()
  cnss?: string;

  @IsOptional()
  @IsString()
  patente?: string;

  @IsOptional()
  @IsString()
  telephone?: string;

  @IsOptional()
  @IsString()
  fax?: string;

  @IsOptional()
  @IsEmail({}, { message: "L'adresse email de l'hôtel est invalide." })
  email?: string;

  @IsOptional()
  @IsString()
  siteWeb?: string;

  @IsOptional()
  @IsIn(['FAC-YYYYMM-NNNNNN', 'NNN/AA'], {
    message:
      'formatNumeroFacture doit être FAC-YYYYMM-NNNNNN ou NNN/AA.',
  })
  formatNumeroFacture?: string;

  @IsOptional()
  @IsString()
  adresse?: string;

  @IsOptional()
  @IsString()
  @Matches(LOGO_DATA_URI_REGEX, {
    message:
      'logoUrl doit être un data URI image valide (data:image/jpeg|png|webp;base64,...).',
  })
  @MaxLength(LOGO_MAX_LENGTH, {
    message: 'logoUrl dépasse la taille maximale autorisée (~2,2 Mo).',
  })
  logoUrl?: string;

  // Image de fond de l'écran de connexion : data URI JPEG/PNG/WebP validé
  // côté service (format, taille, dimensions), URL HTTP(S), ou null/vide pour
  // réinitialiser vers l'image par défaut.
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(7_000_000, {
    message:
      "L'image de fond Login dépasse la taille maximale autorisée (4 Mo).",
  })
  loginBackgroundUrl?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  categorieEtoiles?: number;

  @IsOptional()
  @IsString()
  devise?: string;

  @IsOptional()
  @IsString()
  formatDate?: string;

  // ADR-005 Smart Motif : obligatoire (≥ 10 car.) côté service uniquement si
  // un paramètre fiscal/légal (ice, identifiantFiscal, rc, formatNumeroFacture,
  // devise) est effectivement modifié ; optionnel pour l'apparence/coordonnées.
  @IsOptional()
  @IsString()
  motif?: string;
}
