import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  raisonSociale?: string;

  @IsOptional()
  @ValidateIf((o: UpdateCompanyDto) => o.ice !== undefined && o.ice !== '')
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
