import {
  CAST_CREDIT_TYPE_VALUES,
  type CastCreditTypeValue,
  MOVIE_MEDIA_STORAGE_PROVIDER_VALUES,
  MOVIE_MEDIA_TYPE_VALUES,
  MOVIE_STATUS_VALUES,
  type MovieMediaStorageProviderValue,
  type MovieMediaTypeValue,
  type MovieStatusValue,
} from '@scenovix/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';

export class MovieMediaItemDto {
  @IsIn(MOVIE_MEDIA_TYPE_VALUES)
  mediaType!: MovieMediaTypeValue;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  url!: string;

  @IsOptional()
  @IsIn(MOVIE_MEDIA_STORAGE_PROVIDER_VALUES)
  storageProvider?: MovieMediaStorageProviderValue = 'EXTERNAL_URL';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  storageKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  altText?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  displayOrder?: number = 0;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean = false;
}

export class MovieCastCrewItemDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(150)
  personName!: string;

  @IsOptional()
  @IsIn(CAST_CREDIT_TYPE_VALUES)
  creditType?: CastCreditTypeValue = 'CAST';

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(64)
  roleType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  characterName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  biography?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  profileImageUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  billingOrder?: number = 0;
}

export class ListMoviesQueryDto {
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
  limit?: number = 10;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @IsIn(MOVIE_STATUS_VALUES)
  status?: MovieStatusValue;

  @IsOptional()
  @IsUUID()
  genreId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  language?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  releaseDateFrom?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  releaseDateTo?: string;

  @IsOptional()
  @IsIn(['title', 'releaseDate', 'durationMinutes', 'status', 'createdAt'])
  sortBy?: 'title' | 'releaseDate' | 'durationMinutes' | 'status' | 'createdAt' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class CreateMovieDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalTitle?: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @MinLength(2)
  @MaxLength(255)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Movie slug may only contain lowercase letters, numbers, and hyphens.',
  })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  fullSynopsis?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes!: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  releaseDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(64)
  language!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  audioLanguages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subtitleLanguages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productionCountry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  ageRating?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ageRatingSystem?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  director?: string;

  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'COMING_SOON', 'NOW_SHOWING'])
  status?: 'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' = 'DRAFT';

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  genreIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MovieMediaItemDto)
  media?: MovieMediaItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MovieCastCrewItemDto)
  castAndCrew?: MovieCastCrewItemDto[];
}

export class UpdateMovieDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalTitle?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @MinLength(2)
  @MaxLength(255)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Movie slug may only contain lowercase letters, numbers, and hyphens.',
  })
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  fullSynopsis?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes?: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  releaseDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(64)
  language?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  audioLanguages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subtitleLanguages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productionCountry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  ageRating?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ageRatingSystem?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  director?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  genreIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MovieMediaItemDto)
  media?: MovieMediaItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MovieCastCrewItemDto)
  castAndCrew?: MovieCastCrewItemDto[];
}

export class UpdateMovieStatusDto {
  @IsIn(MOVIE_STATUS_VALUES)
  status!: MovieStatusValue;
}
