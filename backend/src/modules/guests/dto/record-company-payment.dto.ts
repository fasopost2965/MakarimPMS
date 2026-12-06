import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { MoyenPaiement } from '@prisma/client';

export class RecordCompanyPaymentDto {
  @IsInt()
  folioId: number;

  @IsNumber()
  @Min(0.01)
  montant: number;

  @IsEnum(MoyenPaiement)
  moyen: MoyenPaiement;

  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @IsOptional()
  @IsString()
  reference?: string;
}
