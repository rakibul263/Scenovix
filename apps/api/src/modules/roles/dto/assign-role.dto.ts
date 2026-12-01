import { RoleCode } from '@scenovix/shared';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class AssignRoleDto {
  @IsUUID()
  userId!: string;

  @IsEnum(RoleCode)
  roleCode!: RoleCode;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}
