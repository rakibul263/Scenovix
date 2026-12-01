import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSeatHoldDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID(undefined, { each: true })
  seatIds!: string[];

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class ExtendSeatHoldDto {
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class BlockSeatsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  seatIds!: string[];

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsIn(['BLOCKED', 'UNAVAILABLE'])
  targetState?: 'BLOCKED' | 'UNAVAILABLE' = 'BLOCKED';

  @IsOptional()
  @IsBoolean()
  overrideActiveHold?: boolean = false;
}

export class UnblockSeatsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  seatIds!: string[];

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason?: string;
}
