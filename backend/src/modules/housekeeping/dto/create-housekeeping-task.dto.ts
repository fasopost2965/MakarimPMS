import { IsInt, IsNotEmpty, IsString, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateHousekeepingTaskDto {
  @IsInt()
  @Min(1)
  roomId: number;

  @Transform(({ value }: { value: string | undefined }) => value?.trim())
  @IsString()
  @IsNotEmpty()
  @MinLength(3, { message: 'Le motif doit comporter au moins 3 caractères' })
  motif: string;
}
