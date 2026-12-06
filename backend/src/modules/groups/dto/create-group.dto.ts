import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  FormuleHebergement,
  ModeExtrasGroupe,
  StatutGroupe,
} from '@prisma/client';

export class GroupBlockInputDto {
  @IsInt()
  @Min(1)
  roomTypeId: number;

  @IsInt()
  @Min(1)
  @Max(100)
  quantite: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tarifNuit?: number;
}

export class CreateGroupDto {
  @IsString()
  @MinLength(2)
  nom: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  companyId?: number;

  @IsOptional()
  @IsString()
  contactNom?: string;

  @IsOptional()
  @IsString()
  contactTel?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsDateString()
  dateArrivee: string;

  @IsDateString()
  dateDepart: string;

  @IsOptional()
  @IsDateString()
  dateOption?: string;

  @IsOptional()
  @IsEnum(StatutGroupe)
  statut?: StatutGroupe;

  @IsOptional()
  @IsEnum(FormuleHebergement)
  formule?: FormuleHebergement;

  @IsOptional()
  @IsEnum(ModeExtrasGroupe)
  modeExtras?: ModeExtrasGroupe;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GroupBlockInputDto)
  blocs: GroupBlockInputDto[];
}
