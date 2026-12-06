import { BadRequestException } from '@nestjs/common';

// FIN-102 — validation partagée par stay (checkinFromReservation/
// checkinWalkIn) : une occupation doit toujours être physiquement plausible
// (>= 1) et ne jamais dépasser la capacité réelle de la chambre
// effectivement attribuée. Interdiction absolue (mission FIN-102) : jamais
// de repli silencieux `nombreOccupants ?? capacite` ailleurs dans le code —
// cette fonction ne fait que valider une valeur déjà connue, jamais n'en
// invente une. Framework-agnostic hormis l'exception levée (même convention
// que RoomsService/StayService, qui utilisent déjà BadRequestException
// directement — contrairement à common/fiscal, cette fonction n'est pas un
// calcul pur réutilisé hors NestJS).
export function assertNombreOccupantsValide(
  nombreOccupants: number,
  capacite: number,
): void {
  if (!Number.isInteger(nombreOccupants) || nombreOccupants < 1) {
    throw new BadRequestException(
      'nombreOccupants doit être un entier supérieur ou égal à 1.',
    );
  }
  if (nombreOccupants > capacite) {
    throw new BadRequestException(
      `nombreOccupants (${nombreOccupants}) dépasse la capacité de la chambre attribuée (${capacite}).`,
    );
  }
}

// Lot B1 (Fiscalité DGI Maroc) — résolution rétrocompatible du couple
// (nbAdultes, nbEnfants) à partir des champs saisis ou hérités.
// Si seul nombreOccupants est fourni (client/flux legacy), nbAdultes reprend
// nombreOccupants et nbEnfants vaut 0. Les enfants (< 12 ans) comptent dans
// l'occupation physique de la chambre mais sont exonérés de TPT + TS.
export function resolveOccupants(input: {
  nombreOccupants?: number | null;
  nbAdultes?: number | null;
  nbEnfants?: number | null;
}): {
  nombreOccupants: number | undefined;
  nbAdultes: number | undefined;
  nbEnfants: number;
} {
  const nbEnfants = input.nbEnfants ?? 0;
  if (!Number.isInteger(nbEnfants) || nbEnfants < 0) {
    throw new BadRequestException(
      'nbEnfants doit être un entier supérieur ou égal à 0.',
    );
  }

  if (input.nbAdultes !== undefined && input.nbAdultes !== null) {
    if (!Number.isInteger(input.nbAdultes) || input.nbAdultes < 1) {
      throw new BadRequestException(
        'nbAdultes doit être un entier supérieur ou égal à 1.',
      );
    }
    const nombreOccupants = input.nbAdultes + nbEnfants;
    return {
      nombreOccupants,
      nbAdultes: input.nbAdultes,
      nbEnfants,
    };
  }

  if (input.nombreOccupants !== undefined && input.nombreOccupants !== null) {
    const nbAdultes = Math.max(1, input.nombreOccupants - nbEnfants);
    return {
      nombreOccupants: input.nombreOccupants,
      nbAdultes,
      nbEnfants,
    };
  }

  return {
    nombreOccupants: undefined,
    nbAdultes: undefined,
    nbEnfants,
  };
}
