import { Transform, Type } from 'class-transformer';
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

export class QuoteBookingPriceDto {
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

export class CreateBookingFromHoldDto extends QuoteBookingPriceDto {
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class CancelBookingDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}

export class ListCustomerBookingsQueryDto {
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
  limit?: number = 10;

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
}
