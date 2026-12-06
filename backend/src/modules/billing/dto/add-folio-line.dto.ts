import { IsDecimal, IsIn, IsNotEmpty, IsString } from 'class-validator';
import { TypeLigneFolio } from '@prisma/client';
import { IsPositiveDecimal } from '../../../common/validators/is-positive-decimal.validator';

// Lot A (ADR-002 / ADR-004) — la route POST /folios/:id/lignes est réservée
// aux charges manuelles EXTRA : les paiements passent exclusivement par
// PaymentsService (payments:write + idempotence), les notes restaurant par
// RestaurantService, les nuitées/ajustements par StayService.
export class AddFolioLineDto {
  @IsIn([TypeLigneFolio.EXTRA], {
    message:
      'Seules les lignes de type EXTRA peuvent être ajoutées manuellement sur un folio.',
  })
  type: TypeLigneFolio;

  @IsString()
  @IsNotEmpty()
  libelle: string;

  @IsDecimal({ decimal_digits: '1,2' })
  @IsPositiveDecimal()
  montant: string;
}
