import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class GeneralSettingsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  platformName!: string;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== '' && value !== undefined && value !== null)
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  platformLogoUrl?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  defaultTimezone!: string;

  @IsString()
  @Length(3, 3)
  defaultCurrency!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(16)
  defaultLanguage!: string;
}

export class RegionalSettingsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  country!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(32)
  dateFormat!: string;

  @IsIn(['12h', '24h'])
  timeFormat!: '12h' | '24h';

  @IsString()
  @MinLength(3)
  @MaxLength(32)
  currencyDisplayFormat!: string;
}

export class PlatformRulesSettingsDto {
  @IsBoolean()
  maintenanceMode!: boolean;

  @IsBoolean()
  customerRegistrationEnabled!: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  defaultHoldDurationSeconds!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  maxSeatsPerBooking!: number;
}

export class NotificationSettingsDto {
  @IsBoolean()
  emailEnabled!: boolean;

  @IsBoolean()
  bookingConfirmationEnabled!: boolean;

  @IsBoolean()
  employeeInviteEnabled!: boolean;
}

export class UpdateSystemSettingsDto {
  @ValidateNested()
  @Type(() => GeneralSettingsDto)
  general!: GeneralSettingsDto;

  @ValidateNested()
  @Type(() => RegionalSettingsDto)
  regional!: RegionalSettingsDto;

  @ValidateNested()
  @Type(() => PlatformRulesSettingsDto)
  platform!: PlatformRulesSettingsDto;

  @ValidateNested()
  @Type(() => NotificationSettingsDto)
  notifications!: NotificationSettingsDto;
}

export class UpdateAdminProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(16)
  preferredLanguage?: string;
}
