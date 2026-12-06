import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class ForceCheckoutDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;

  @ValidateIf((o: ForceCheckoutDto) => o.force === true)
  @IsString()
  @MinLength(10, {
    message: 'Le motif doit contenir au moins 10 caractères.',
  })
  motif?: string;

  // Lot B2 (City Ledger) — autorise le check-out avec solde impayé en passant
  // le folio en statut EN_COMPTE sur une société (sous contrôle plafondCredit).
  @IsOptional()
  @IsBoolean()
  miseEnCompte?: boolean;

  @IsOptional()
  @IsInt()
  companyId?: number;
}
