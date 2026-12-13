import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { TypeOccupant, TypePiece } from '@prisma/client';

export class UpsertPoliceRecordDto {
  @IsString()
  @IsNotEmpty()
  numeroPiece: string;

  @IsEnum(TypePiece)
  typePiece: TypePiece;

  @IsString()
  @IsNotEmpty()
  nationalite: string;

  @IsDateString()
  dateNaissance: string;

  // Lot B3 (DGSN 1-to-N) — distinction occupant principal / co-occupants
  @IsOptional()
  @IsBoolean()
  estPrincipal?: boolean;

  @IsOptional()
  @IsEnum(TypeOccupant)
  typeOccupant?: TypeOccupant;

  @IsOptional()
  @IsString()
  nomComplet?: string;

  @IsOptional()
  @IsString()
  paysProvenance?: string;

  @IsOptional()
  @IsString()
  villeProvenance?: string;

  @IsOptional()
  @IsString()
  paysDestination?: string;

  @IsOptional()
  @IsString()
  villeDestination?: string;

  @IsOptional()
  @IsDateString()
  dateArrivee?: string;

  @IsOptional()
  @IsDateString()
  dateDepart?: string;
}
