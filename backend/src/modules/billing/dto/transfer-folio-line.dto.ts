import { IsInt, IsOptional, IsString } from 'class-validator';

export class TransferFolioLineDto {
  @IsInt()
  targetFolioId: number;

  @IsOptional()
  @IsString()
  motif?: string;
}
