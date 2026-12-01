import {
  SCREEN_ORIENTATION_VALUES,
  SCREEN_STATUS_VALUES,
  SCREEN_TYPE_VALUES,
} from '@scenovix/shared';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListScreensQueryDto {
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
  @IsUUID()
  cinemaId?: string;

  @IsOptional()
  @IsIn([...SCREEN_TYPE_VALUES])
  screenType?: (typeof SCREEN_TYPE_VALUES)[number];

  @IsOptional()
  @IsIn([...SCREEN_STATUS_VALUES])
  status?: (typeof SCREEN_STATUS_VALUES)[number];

  @IsOptional()
  @IsIn(['name', 'screenNumber', 'screenType', 'status', 'createdAt'])
  sortBy?: 'name' | 'screenNumber' | 'screenType' | 'status' | 'createdAt' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class CreateScreenDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  cinemaId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i, {
    message: 'Screen code may contain letters, numbers, hyphens, and underscores.',
  })
  code!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  screenNumber?: number;

  @IsOptional()
  @IsIn([...SCREEN_TYPE_VALUES])
  screenType?: (typeof SCREEN_TYPE_VALUES)[number] = 'STANDARD_2D';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  customTypeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn([...SCREEN_ORIENTATION_VALUES])
  orientation?: (typeof SCREEN_ORIENTATION_VALUES)[number] = 'FRONT_CENTER';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(200)
  screenWidth?: number = 14;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(100)
  screenHeight?: number = 7.5;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  defaultTurnaroundMinutes?: number = 20;

  @IsOptional()
  @IsIn([...SCREEN_STATUS_VALUES])
  status?: (typeof SCREEN_STATUS_VALUES)[number] = 'ACTIVE';
}

export class UpdateScreenDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/i, {
    message: 'Screen code may contain letters, numbers, hyphens, and underscores.',
  })
  code?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  screenNumber?: number;

  @IsOptional()
  @IsIn([...SCREEN_TYPE_VALUES])
  screenType?: (typeof SCREEN_TYPE_VALUES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  customTypeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn([...SCREEN_ORIENTATION_VALUES])
  orientation?: (typeof SCREEN_ORIENTATION_VALUES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(200)
  screenWidth?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(100)
  screenHeight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  defaultTurnaroundMinutes?: number;

  @IsOptional()
  @IsIn([...SCREEN_STATUS_VALUES])
  status?: (typeof SCREEN_STATUS_VALUES)[number];
}

export class UpdateScreenStatusDto {
  @IsIn([...SCREEN_STATUS_VALUES])
  status!: (typeof SCREEN_STATUS_VALUES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
