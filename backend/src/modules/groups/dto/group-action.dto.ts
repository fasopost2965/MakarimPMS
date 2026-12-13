import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { TypeFacture } from '@prisma/client';

export class GroupCheckinDto {
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  allocationIds?: number[];
}

export class GroupCheckoutDto {
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  allocationIds?: number[];

  @IsOptional()
  @IsBoolean()
  miseEnCompte?: boolean;

  @IsOptional()
  @IsBoolean()
  force?: boolean;

  @IsOptional()
  @IsString()
  motif?: string;
}

export class GroupNominativeInvoiceDto {
  @IsOptional()
  @IsEnum(TypeFacture)
  typeFacture?: TypeFacture;
}
