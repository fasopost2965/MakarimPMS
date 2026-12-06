import {
  IsDecimal,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { MoyenPaiement, StatutAcompte } from '@prisma/client';
import { IsPositiveDecimal } from '../../../common/validators/is-positive-decimal.validator';

export class CreateReservationDepositDto {
  @IsDecimal({ decimal_digits: '1,2' })
  @IsPositiveDecimal()
  montant: string;

  @IsEnum(MoyenPaiement)
  moyen: MoyenPaiement;

  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  // Par défaut ENCAISSE (l'acompte est enregistré au moment où l'argent est
  // effectivement reçu) — EN_ATTENTE reste possible pour un acompte annoncé
  // mais pas encore perçu (ex. Booking.com), non imputé au check-in tant
  // qu'il n'est pas passé à ENCAISSE. IMPUTE/REMBOURSE interdits à la création.
  @IsOptional()
  @IsIn([StatutAcompte.ENCAISSE, StatutAcompte.EN_ATTENTE])
  statut?: StatutAcompte;
}
