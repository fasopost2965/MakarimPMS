import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class RolePermissionPairDto {
  @IsString()
  @IsNotEmpty()
  module: string;

  @IsString()
  @IsNotEmpty()
  action: string;
}

export class UpdateRolePermissionsDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RolePermissionPairDto)
  permissions?: RolePermissionPairDto[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  permissionIds?: number[];

  @IsOptional()
  @IsString()
  motif?: string;
}
