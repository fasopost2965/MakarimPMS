import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class RoomingListItemDto {
  @IsInt()
  @Min(1)
  id: number;

  @IsOptional()
  @IsString()
  guestNom?: string;

  @IsOptional()
  @IsString()
  guestPrenom?: string;

  @IsOptional()
  @IsString()
  guestCin?: string;

  @IsOptional()
  @IsString()
  guestTelephone?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  roomId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  nbAdultes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  nbEnfants?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tarifNuit?: number;

  @IsOptional()
  @IsBoolean()
  exclu?: boolean;
}

export class UpdateRoomingListDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RoomingListItemDto)
  allocations: RoomingListItemDto[];
}
