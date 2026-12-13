import { IsInt, IsOptional, IsString } from 'class-validator';

export class CreateSecondaryFolioDto {
  @IsOptional()
  @IsString()
  libelle?: string;

  @IsOptional()
  @IsInt()
  companyId?: number;
}
