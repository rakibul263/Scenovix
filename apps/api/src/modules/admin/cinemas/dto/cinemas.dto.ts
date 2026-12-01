import { CINEMA_STATUS_VALUES } from '@scenovix/shared';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListCinemasQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsIn([...CINEMA_STATUS_VALUES])
  status?: (typeof CINEMA_STATUS_VALUES)[number];

  @IsOptional()
  @IsIn(['name', 'code', 'status', 'createdAt'])
  sortBy?: 'name' | 'code' | 'status' | 'createdAt' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class CreateCinemaDto {
  @IsUUID()
  branchId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i, {
    message: 'Cinema code may contain letters, numbers, hyphens, and underscores.',
  })
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  locationWithinBranch?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'MAINTENANCE'])
  status?: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' = 'ACTIVE';
}

export class UpdateCinemaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i, {
    message: 'Cinema code may contain letters, numbers, hyphens, and underscores.',
  })
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  locationWithinBranch?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'MAINTENANCE'])
  status?: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
}

export class UpdateCinemaStatusDto {
  @IsIn([...CINEMA_STATUS_VALUES])
  status!: (typeof CINEMA_STATUS_VALUES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
