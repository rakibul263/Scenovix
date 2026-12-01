import {
  PRICING_DAY_TYPE_VALUES,
  type PricingDayTypeValue,
  SHOWTIME_STATUS_VALUES,
  type ShowtimeStatusValue,
} from '@scenovix/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ShowtimeCategoryPriceOverrideDto {
  @IsUUID()
  seatCategoryId!: string;

  @IsString()
  @Matches(/^\d+(?:\.\d{1,2})?$/)
  basePrice!: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(?:\.\d{1,2})?$/)
  categoryAdjustment?: string = '0.00';

  @IsOptional()
  @IsIn(PRICING_DAY_TYPE_VALUES)
  dayType?: PricingDayTypeValue = 'ALL';
}

export class ListShowtimesQueryDto {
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
  limit?: number = 20;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  cinemaId?: string;

  @IsOptional()
  @IsUUID()
  screenId?: string;

  @IsOptional()
  @IsUUID()
  movieId?: string;

  @IsOptional()
  @IsIn(SHOWTIME_STATUS_VALUES)
  status?: ShowtimeStatusValue;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'asc';
}

export class ShowtimeAvailabilityQueryDto {
  @IsUUID()
  movieId!: string;

  @IsUUID()
  branchId!: string;

  @IsUUID()
  screenId!: string;

  @IsOptional()
  @IsISO8601()
  startTime?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  localDate?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  localStartTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  turnaroundMinutes?: number;

  @IsOptional()
  @IsUUID()
  excludeShowtimeId?: string;
}

export class CreateShowtimeDto {
  @IsUUID()
  movieId!: string;

  @IsUUID()
  branchId!: string;

  @IsUUID()
  screenId!: string;

  @IsOptional()
  @IsUUID()
  layoutVersionId?: string;

  @IsOptional()
  @IsISO8601()
  startTime?: string;

  @IsOptional()
  @IsISO8601()
  endTime?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  localDate?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  localStartTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  turnaroundMinutes?: number;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(64)
  language!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  subtitleLanguage?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,2})?$/)
  basePrice?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  pricingPresetName?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShowtimeCategoryPriceOverrideDto)
  categoryOverrides?: ShowtimeCategoryPriceOverrideDto[];

  @IsOptional()
  @IsIn(['DRAFT', 'SCHEDULED', 'PUBLISHED'])
  status?: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' = 'PUBLISHED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateShowtimeDto {
  @IsOptional()
  @IsUUID()
  screenId?: string;

  @IsOptional()
  @IsISO8601()
  startTime?: string;

  @IsOptional()
  @IsISO8601()
  endTime?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  localDate?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  localStartTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  turnaroundMinutes?: number;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(64)
  language?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  subtitleLanguage?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,2})?$/)
  basePrice?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  pricingPresetName?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShowtimeCategoryPriceOverrideDto)
  categoryOverrides?: ShowtimeCategoryPriceOverrideDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateShowtimeStatusDto {
  @IsIn(SHOWTIME_STATUS_VALUES)
  status!: ShowtimeStatusValue;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cancellationReason?: string;
}

export class ShowtimeCalendarQueryDto {
  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  view?: 'day' | 'week' | 'month' = 'week';

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  cinemaId?: string;

  @IsOptional()
  @IsUUID()
  screenId?: string;

  @IsOptional()
  @IsUUID()
  movieId?: string;

  @IsOptional()
  @IsIn(SHOWTIME_STATUS_VALUES)
  status?: ShowtimeStatusValue;
}
