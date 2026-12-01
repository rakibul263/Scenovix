import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const MONEY_REGEX = /^\d+(?:\.\d{1,2})?$/;

export class OptionalBranchQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class CreatePosTerminalDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Terminal code may only contain letters, numbers, hyphens, and underscores.',
  })
  terminalCode!: string;

  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsBoolean()
  allowConcurrentShifts?: boolean;

  @IsOptional()
  @IsIn(['80mm', '58mm', 'A4'])
  paperWidth?: '80mm' | '58mm' | 'A4';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerNote?: string;
}

export class UpdatePosTerminalDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  allowConcurrentShifts?: boolean;

  @IsOptional()
  @IsIn(['80mm', '58mm', 'A4'])
  paperWidth?: '80mm' | '58mm' | 'A4';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerNote?: string;
}

export class OpenCashierShiftDto {
  @IsUUID()
  terminalId!: string;

  @IsString()
  @Matches(MONEY_REGEX, {
    message: 'Opening cash balance must be a valid non-negative decimal.',
  })
  openingCashBalance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  openingNotes?: string;
}

export class CreateCashAdjustmentDto {
  @IsIn(['PAID_IN', 'PAID_OUT', 'SAFE_DROP'])
  adjustmentType!: 'PAID_IN' | 'PAID_OUT' | 'SAFE_DROP';

  @IsString()
  @Matches(MONEY_REGEX, { message: 'Adjustment amount must be a valid positive decimal.' })
  amount!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class CloseCashierShiftDto {
  @IsString()
  @Matches(MONEY_REGEX, {
    message: 'Closing cash balance must be a valid non-negative decimal.',
  })
  closingCashBalance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  closingNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reconciliationNotes?: string;
}

export class ApproveCashierShiftDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class QuotePosSaleDto {
  @IsUUID()
  holdGroupId!: string;

  @IsUUID()
  showtimeId!: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim().toUpperCase() : undefined,
  )
  @MinLength(1)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Promo code must use letters, numbers, hyphens, or underscores.',
  })
  promoCode?: string;
}

export class CreatePosSaleDto extends QuotePosSaleDto {
  @IsUUID()
  terminalId!: string;

  @IsIn(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER'])
  paymentMethod!: 'CASH' | 'CARD' | 'BKASH' | 'NAGAD' | 'STRIPE' | 'SSLCOMMERZ' | 'OTHER';

  @IsOptional()
  @IsString()
  @Matches(MONEY_REGEX, { message: 'Amount tendered must be a valid non-negative decimal.' })
  amountTendered?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  customerPhone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  posNotes?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  customerOrigin?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class RecordReceiptPrintDto {
  @IsOptional()
  @IsIn(['80mm', '58mm', 'A4'])
  paperWidth?: '80mm' | '58mm' | 'A4';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @IsOptional()
  @IsBoolean()
  isReprint?: boolean;
}

export class ListPosSalesQueryDto {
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
  limit?: number = 20;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn([
    'PENDING',
    'CONFIRMED',
    'CANCELLED',
    'EXPIRED',
    'REFUND_PENDING',
    'PARTIALLY_REFUNDED',
    'REFUNDED',
    'FAILED',
  ])
  status?:
    | 'PENDING'
    | 'CONFIRMED'
    | 'CANCELLED'
    | 'EXPIRED'
    | 'REFUND_PENDING'
    | 'PARTIALLY_REFUNDED'
    | 'REFUNDED'
    | 'FAILED';

  @IsOptional()
  @IsIn(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER'])
  paymentMethod?: 'CASH' | 'CARD' | 'BKASH' | 'NAGAD' | 'STRIPE' | 'SSLCOMMERZ' | 'OTHER';

  @IsOptional()
  @IsIn(['ONLINE', 'POS'])
  channel?: 'ONLINE' | 'POS';

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fromDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toDate?: string;
}

export class ListPosShiftsQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsIn(['OPEN', 'CLOSED', 'RECONCILED'])
  status?: 'OPEN' | 'CLOSED' | 'RECONCILED';

  @IsOptional()
  @IsIn(['NOT_REQUIRED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'])
  approvalStatus?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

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
  limit?: number = 20;
}

export class PosReportsQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fromDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toDate?: string;
}

export class ListPosShowtimesQueryDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  movieId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
