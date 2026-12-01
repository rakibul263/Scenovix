import {
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class InitiatePaymentDto {
  @IsIn(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER'])
  paymentMethod!: 'CASH' | 'CARD' | 'BKASH' | 'NAGAD' | 'STRIPE' | 'SSLCOMMERZ' | 'OTHER';

  @IsOptional()
  @IsUrl({ require_tld: false })
  customerOrigin?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class VerifyPaymentReturnDto {
  @IsOptional()
  @IsUUID()
  paymentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  provider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  providerReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  valId?: string;

  @IsOptional()
  @IsIn(['SUCCESS', 'FAILED', 'CANCELLED', 'PENDING'])
  simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
}

export class RequestRefundDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,2})?$/, {
    message: 'Refund amount must be a valid positive decimal.',
  })
  amount?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class SandboxGatewayCompleteDto {
  @IsIn(['SUCCESS', 'FAILED', 'CANCELLED', 'PENDING'])
  outcome!: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bookingId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  paymentId?: string;
}
