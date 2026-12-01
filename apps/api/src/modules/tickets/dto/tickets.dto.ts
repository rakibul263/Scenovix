import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class VerifyTicketQrDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(8)
  @MaxLength(1024)
  qrTokenOrUrl!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  terminalId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceReference?: string;

  @IsOptional()
  @IsBoolean()
  checkIn?: boolean = true;
}

export class VerifyTicketManualDto {
  @IsOptional()
  @IsUUID()
  ticketId?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @MinLength(4)
  @MaxLength(40)
  ticketNumber?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  terminalId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceReference?: string;

  @IsOptional()
  @IsBoolean()
  checkIn?: boolean = true;
}

export class LookupPosTicketsQueryDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(64)
  query!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class ListTicketScanLogsQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 25;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  resultCode?: string;
}

export class VoidTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class UpdateBranchEntryPolicyDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(360)
  entryOpenMinutesBefore!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(360)
  entryCloseMinutesAfterStart?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  entryInstructions?: string | null;
}
