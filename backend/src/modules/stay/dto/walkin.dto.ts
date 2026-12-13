import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FormuleHebergement } from '@prisma/client';
import { GuestInputDto } from '../../reservations/dto/guest-input.dto';

export class WalkinDto {
  @IsInt()
  roomId: number;

  @IsDateString()
  dateCheckoutPrevue: string;

  // FIN-102 + Lot B1 : nombreOccupants ou nbAdultes obligatoire (résolu par
  // resolveOccupants côté StayService).
  @ValidateIf((o: WalkinDto) => o.nbAdultes === undefined)
  @IsInt()
  @Min(1)
  nombreOccupants?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  nbAdultes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  nbEnfants?: number;

  @IsOptional()
  @IsInt()
  guestId?: number;

  // Lot B2 (B2B / City Ledger)
  @IsOptional()
  @IsInt()
  companyId?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => GuestInputDto)
  guest?: GuestInputDto;

  // Défaut BED_AND_BREAKFAST (même défaut que le schéma) si omis.
  @IsOptional()
  @IsEnum(FormuleHebergement)
  formule?: FormuleHebergement;
}
