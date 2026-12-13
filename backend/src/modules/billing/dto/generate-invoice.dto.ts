import { IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import { TypeFacture } from '@prisma/client';

export class GenerateInvoiceDto {
  @IsOptional()
  @IsString()
  notes?: string;

  // Lot B1 (CGI Art. 145) — format de facture enregistré à l'émission
  // (DETAILLEE par défaut, SYNTHETIQUE ou PROFORMA).
  @IsOptional()
  @IsEnum(TypeFacture)
  typeFacture?: TypeFacture;

  // Lot B1 — ICE client (15 chiffres) figé sur la facture si renseigné.
  @IsOptional()
  @IsString()
  @Matches(/^\d{15}$/, {
    message: "L'ICE client doit contenir exactement 15 chiffres.",
  })
  clientIce?: string;
}
