import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateCompanyDto {
  @IsString()
  @IsNotEmpty()
  raisonSociale: string;

  // Lot B2 — validation stricte ICE Maroc (15 chiffres exactement lorsque renseigné)
  @IsOptional()
  @ValidateIf((o: CreateCompanyDto) => o.ice !== undefined && o.ice !== '')
  @IsString()
  @Matches(/^\d{15}$/, {
    message: "L'ICE doit contenir exactement 15 chiffres.",
  })
  ice?: string;

  @IsOptional()
  @IsString()
  adresse?: string;

  @IsOptional()
  @IsString()
  conditionsPaiement?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  delaiPaiementJours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  plafondCredit?: number;
}
