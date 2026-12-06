import { IsInt, IsOptional } from 'class-validator';

export class AssignFolioCompanyDto {
  @IsOptional()
  @IsInt()
  companyId?: number | null;
}
