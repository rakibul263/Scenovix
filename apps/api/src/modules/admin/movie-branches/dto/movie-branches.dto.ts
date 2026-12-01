import { BRANCH_MOVIE_STATUS_VALUES, type BranchMovieStatusValue } from '@scenovix/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class BranchMovieAssignmentItemDto {
  @IsUUID()
  branchId!: string;

  @IsBoolean()
  isAvailable!: boolean;

  @IsIn(BRANCH_MOVIE_STATUS_VALUES)
  branchStatus!: BranchMovieStatusValue;

  @IsOptional()
  @IsISO8601()
  availableFrom?: string;

  @IsOptional()
  @IsISO8601()
  availableUntil?: string;
}

export class UpdateMovieBranchesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BranchMovieAssignmentItemDto)
  assignments!: BranchMovieAssignmentItemDto[];
}
