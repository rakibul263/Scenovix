import {
  ANALYTICS_DATE_PRESETS,
  ANALYTICS_EXPORT_FORMATS,
  ANALYTICS_GRANULARITIES,
  ANALYTICS_REPORT_DATASETS,
  type AnalyticsDatePreset,
  type AnalyticsExportFormat,
  type AnalyticsGranularity,
  type AnalyticsReportDataset,
} from '@scenovix/shared';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class AnalyticsFilterDto {
  @IsOptional()
  @IsIn(ANALYTICS_DATE_PRESETS)
  preset?: AnalyticsDatePreset;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fromDate must be YYYY-MM-DD' })
  fromDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'toDate must be YYYY-MM-DD' })
  toDate?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  movieId?: string;

  @IsOptional()
  @IsUUID()
  cinemaId?: string;

  @IsOptional()
  @IsIn(['ALL', 'ONLINE', 'POS'])
  channel?: 'ALL' | 'ONLINE' | 'POS';

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsIn(ANALYTICS_GRANULARITIES)
  granularity?: AnalyticsGranularity;
}

export class AnalyticsExportDto extends AnalyticsFilterDto {
  @IsOptional()
  @IsIn(ANALYTICS_EXPORT_FORMATS)
  format?: AnalyticsExportFormat;

  @IsOptional()
  @IsIn(ANALYTICS_REPORT_DATASETS)
  dataset?: AnalyticsReportDataset;
}
