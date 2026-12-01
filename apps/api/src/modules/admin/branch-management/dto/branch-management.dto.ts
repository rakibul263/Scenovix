import { OPERATING_DAYS } from '@scenovix/shared';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ListBranchesQueryDto {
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
  @IsIn(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED'])
  status?: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'ARCHIVED';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsIn(['name', 'code', 'city', 'status', 'createdAt'])
  sortBy?: 'name' | 'code' | 'city' | 'status' | 'createdAt' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class CreateBranchNewManagerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(32)
  employeeCode!: string;
}

export class CreateBranchDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i, {
    message: 'Branch code may contain letters, numbers, hyphens, and underscores.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^[a-z0-9-]+$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens.',
  })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  alternativePhone?: string;

  @IsOptional()
  @IsUrl()
  website?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  country!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  stateDivision?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  area?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(500)
  address!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/, { message: 'Latitude must be a valid decimal coordinate.' })
  latitude?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/, { message: 'Longitude must be a valid decimal coordinate.' })
  longitude?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  timezone!: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string = 'USD';

  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/, { message: 'Opening time must use HH:MM format.' })
  openingTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/, { message: 'Closing time must use HH:MM format.' })
  closingTime!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(OPERATING_DAYS, { each: true })
  operatingDays!: string[];

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'MAINTENANCE'])
  status?: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' = 'ACTIVE';

  @IsOptional()
  @IsUUID()
  managerUserId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateBranchNewManagerDto)
  newManager?: CreateBranchNewManagerDto;
}

export class UpdateBranchDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^[a-z0-9-]+$/)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  alternativePhone?: string;

  @IsOptional()
  @IsUrl()
  website?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  stateDivision?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  area?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/)
  latitude?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/)
  longitude?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  openingTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  closingTime?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(OPERATING_DAYS, { each: true })
  operatingDays?: string[];

  @IsOptional()
  @IsUUID()
  managerUserId?: string;
}

export class UpdateBranchStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED'])
  status!: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'ARCHIVED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
