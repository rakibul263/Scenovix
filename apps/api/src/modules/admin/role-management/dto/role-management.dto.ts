import { ArrayMinSize, IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ListPermissionsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  resource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class UpdateRolePermissionsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'A role must retain at least one permission.' })
  @IsUUID('4', { each: true })
  permissionIds!: string[];
}
