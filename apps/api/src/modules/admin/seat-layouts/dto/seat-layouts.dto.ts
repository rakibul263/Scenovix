import {
  LAYOUT_ELEMENT_ORIENTATION_VALUES,
  LAYOUT_ELEMENT_TYPE_VALUES,
  ROW_ALIGNMENT_VALUES,
  SEAT_STATUS_VALUES,
  SECTION_TYPE_VALUES,
} from '@scenovix/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class LayoutSeatDtoInput {
  @IsUUID()
  id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  stableSeatKey?: string | null;

  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsOptional()
  @IsUUID()
  rowId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(999)
  seatNumber!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(24)
  seatLabel!: string;

  @IsUUID()
  categoryId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  xPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  yPosition!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  zPosition?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number = 0;

  @IsOptional()
  @IsBoolean()
  isAccessible?: boolean = false;

  @IsOptional()
  @IsBoolean()
  isSellable?: boolean = true;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  accessibilityType?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  companionSeatLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  accessibilityNotes?: string | null;

  @IsOptional()
  @IsIn([...SEAT_STATUS_VALUES])
  status?: (typeof SEAT_STATUS_VALUES)[number] = 'ACTIVE';
}

export class LayoutRowDtoInput {
  @IsUUID()
  id!: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(16)
  rowLabel!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  rowOrder!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  xPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  yPosition!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  elevationZ?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(100)
  seatSpacing?: number = 2.6;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(100)
  rowSpacing?: number = 3.2;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-50)
  @Max(50)
  rowCurve?: number = 0;

  @IsOptional()
  @IsIn([...ROW_ALIGNMENT_VALUES])
  alignment?: (typeof ROW_ALIGNMENT_VALUES)[number] = 'CENTER';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayoutSeatDtoInput)
  seats!: LayoutSeatDtoInput[];
}

export class LayoutSectionDtoInput {
  @IsUUID()
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(32)
  sectionCode!: string;

  @IsOptional()
  @IsIn([...SECTION_TYPE_VALUES])
  sectionType?: (typeof SECTION_TYPE_VALUES)[number] = 'CUSTOM';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  customTypeLabel?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  xPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  yPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  width!: number;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  height!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  horizontalSpacing?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  verticalSpacing?: number = 0;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown> | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayoutRowDtoInput)
  rows!: LayoutRowDtoInput[];
}

export class LayoutElementDtoInput {
  @IsUUID()
  id!: string;

  @IsIn([...LAYOUT_ELEMENT_TYPE_VALUES])
  elementType!: (typeof LAYOUT_ELEMENT_TYPE_VALUES)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label!: string;

  @IsOptional()
  @IsIn([...LAYOUT_ELEMENT_ORIENTATION_VALUES])
  orientation?: (typeof LAYOUT_ELEMENT_ORIENTATION_VALUES)[number] = 'NONE';

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  xPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  yPosition!: number;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  width!: number;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  height!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number = 0;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown> | null;
}

export class SaveLayoutDraftDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  versionName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedLockVersion?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(2000)
  stageWidth?: number = 120;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  @Max(2000)
  stageDepth?: number = 100;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayoutSectionDtoInput)
  sections!: LayoutSectionDtoInput[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayoutElementDtoInput)
  elements?: LayoutElementDtoInput[] = [];
}

export class PublishLayoutDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedLockVersion?: number;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  versionName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
