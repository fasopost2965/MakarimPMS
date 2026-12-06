import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';
import { TypeFacture } from '@prisma/client';

export class CreateConsolidatedInvoiceDto {
  @IsArray()
  @ArrayMinSize(1, {
    message: 'Sélectionnez au moins un séjour/folio à consolider.',
  })
  @IsInt({ each: true })
  folioIds: number[];

  @IsOptional()
  @IsEnum(TypeFacture)
  typeFacture?: TypeFacture;

  @IsOptional()
  @IsString()
  notes?: string;
}
