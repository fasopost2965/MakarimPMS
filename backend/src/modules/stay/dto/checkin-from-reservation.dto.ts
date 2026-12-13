import { IsInt, IsOptional, Min } from 'class-validator';

// FIN-102 (composition du tarif public TTC) — nombreOccupants est repris de
// Reservation.nombreOccupants quand la réservation le renseigne déjà
// (CreateReservationDto.nombreOccupants, optionnel). Ce corps de requête ne
// sert que de secours pour les réservations qui ne le renseignent pas (ex.
// créées avant ce déploiement, ou canal ne le demandant pas encore) :
// StayService.checkinFromReservation refuse le check-in (400) si ni la
// réservation ni ce corps de requête ne le fournissent — un nouveau séjour
// ne doit jamais être créé avec Stay.nombreOccupants NULL.
export class CheckinFromReservationDto {
  @IsOptional()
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
  companyId?: number;
}
