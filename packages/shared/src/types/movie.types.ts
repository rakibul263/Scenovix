export type MovieStatusValue =
  'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | 'ENDED' | 'ARCHIVED';

export type MovieMediaTypeValue =
  'POSTER' | 'BACKDROP' | 'BANNER' | 'TRAILER' | 'GALLERY' | 'STILL';

export type MovieMediaStorageProviderValue = 'LOCAL_MANAGED' | 'CLOUDINARY' | 'EXTERNAL_URL';

export type CastCreditTypeValue = 'CAST' | 'CREW';

export type BranchMovieStatusValue = 'DRAFT' | 'PUBLISHED' | 'PAUSED' | 'ENDED';

export type ShowtimeStatusValue =
  'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export type PricingDayTypeValue = 'ALL' | 'WEEKDAY' | 'WEEKEND' | 'SPECIAL_DAY';

export interface GenreDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  archivedAt: string | null;
  movieCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MovieMediaDto {
  id: string;
  movieId: string;
  mediaType: MovieMediaTypeValue;
  url: string;
  storageProvider: MovieMediaStorageProviderValue;
  storageKey: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  altText: string | null;
  displayOrder: number;
  isPrimary: boolean;
  createdAt: string;
}

export interface UploadedMovieMediaDto {
  storageProvider: 'LOCAL_MANAGED' | 'CLOUDINARY';
  storageKey: string;
  url: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface MovieCastCrewDto {
  id: string;
  movieId: string;
  personName: string;
  characterName: string | null;
  creditType: CastCreditTypeValue;
  roleType: string;
  biography: string | null;
  billingOrder: number;
  profileImageUrl: string | null;
  createdAt: string;
}

export interface MovieBranchAssignmentDto {
  id: string;
  movieId: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  branchStatusLifecycle: string;
  timezone: string;
  currency: string;
  isAvailable: boolean;
  branchStatus: BranchMovieStatusValue;
  availableFrom: string | null;
  availableUntil: string | null;
  showtimeCount: number;
  upcomingShowtimeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMovieSummaryDto {
  id: string;
  title: string;
  originalTitle: string | null;
  slug: string;
  description: string | null;
  durationMinutes: number;
  releaseDate: string | null;
  endDate: string | null;
  language: string;
  audioLanguages: string[];
  subtitleLanguages: string[];
  productionCountry: string | null;
  ageRating: string | null;
  ageRatingSystem: string | null;
  director: string | null;
  status: MovieStatusValue;
  posterUrl: string | null;
  backdropUrl: string | null;
  trailerUrl: string | null;
  genres: Array<{ id: string; name: string; slug: string }>;
  assignedBranchCount: number;
  showtimeCount: number;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMovieDetailDto extends AdminMovieSummaryDto {
  fullSynopsis: string | null;
  media: MovieMediaDto[];
  castAndCrew: MovieCastCrewDto[];
  branchAssignments: MovieBranchAssignmentDto[];
  allowedStatusTransitions: MovieStatusValue[];
}

export interface ShowtimePricingSummaryDto {
  basePrice: string | null;
  currency: string | null;
  presetName: string | null;
  rules: Array<{
    id: string;
    name: string;
    seatCategoryId: string;
    seatCategoryName: string;
    seatCategoryCode: string;
    basePrice: string;
    categoryAdjustment: string;
    dayType: PricingDayTypeValue;
    currency: string;
    priority: number;
    isActive: boolean;
  }>;
}

export interface AdminShowtimeSummaryDto {
  id: string;
  movieId: string;
  movieTitle: string;
  movieSlug: string;
  movieDurationMinutes: number;
  moviePosterUrl: string | null;
  branchId: string;
  branchName: string;
  branchCode: string;
  branchTimezone: string;
  cinemaId: string;
  cinemaName: string;
  cinemaCode: string;
  screenId: string;
  screenName: string;
  screenCode: string | null;
  screenType: string;
  layoutVersionId: string;
  layoutVersionNumber: number;
  layoutVersionName: string;
  layoutTotalCapacity: number;
  startTime: string;
  endTime: string;
  turnaroundEndsAt: string;
  turnaroundMinutes: number;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  localTurnaroundEndsTime: string;
  language: string;
  subtitleLanguage: string | null;
  basePrice: string | null;
  pricingCurrency: string | null;
  pricingPresetName: string | null;
  status: ShowtimeStatusValue;
  publishedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminShowtimeDetailDto extends AdminShowtimeSummaryDto {
  allowedStatusTransitions: ShowtimeStatusValue[];
  pricing: ShowtimePricingSummaryDto;
}

export interface ScreenAvailabilityConflictDto {
  showtimeId: string;
  movieTitle: string;
  startTime: string;
  endTime: string;
  turnaroundEndsAt: string;
  localStartTime: string;
  localTurnaroundEndsTime: string;
  status: ShowtimeStatusValue;
}

export interface ShowtimeAvailabilityCheckDto {
  isAvailable: boolean;
  reasons: string[];
  movie: {
    id: string;
    title: string;
    durationMinutes: number;
    status: MovieStatusValue;
  };
  branch: {
    id: string;
    name: string;
    timezone: string;
    currency: string;
    status: string;
    movieAssigned: boolean;
    branchMovieStatus: BranchMovieStatusValue | null;
  };
  cinema: {
    id: string;
    name: string;
    status: string;
  };
  screen: {
    id: string;
    name: string;
    status: string;
    defaultTurnaroundMinutes: number;
  };
  publishedLayoutVersion: {
    id: string;
    versionNumber: number;
    name: string;
    totalCapacity: number;
    publishedAt: string | null;
  } | null;
  computedWindow: {
    startTime: string;
    endTime: string;
    turnaroundEndsAt: string;
    turnaroundMinutes: number;
    localDate: string;
    localStartTime: string;
    localEndTime: string;
  } | null;
  conflicts: ScreenAvailabilityConflictDto[];
}

export interface PublicMovieSummaryDto {
  id: string;
  title: string;
  originalTitle: string | null;
  slug: string;
  description: string | null;
  durationMinutes: number;
  releaseDate: string | null;
  endDate: string | null;
  language: string;
  audioLanguages: string[];
  subtitleLanguages: string[];
  ageRating: string | null;
  ageRatingSystem: string | null;
  status: MovieStatusValue;
  posterUrl: string | null;
  backdropUrl: string | null;
  genres: Array<{ id: string; name: string; slug: string }>;
  availableBranchCount: number;
  upcomingShowtimeCount: number;
}

export interface PublicShowtimeDto {
  id: string;
  movieId: string;
  branchId: string;
  branchName: string;
  branchSlug: string;
  branchCity: string;
  branchTimezone: string;
  cinemaId: string;
  cinemaName: string;
  screenId: string;
  screenName: string;
  screenType: string;
  layoutVersionId: string;
  layoutTotalCapacity: number;
  startTime: string;
  endTime: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  language: string;
  subtitleLanguage: string | null;
  basePrice: string | null;
  pricingCurrency: string | null;
  status: ShowtimeStatusValue;
  availableSeats?: number;
}

export interface PublicBranchSummaryDto {
  id: string;
  name: string;
  code: string;
  slug: string;
  city: string;
  area: string | null;
  country: string;
  address: string;
  openingTime: string;
  closingTime: string;
  operatingDays: string[];
  timezone: string;
  currency: string;
  cinemaCount: number;
  screenCount: number;
}

export interface PublicBranchDetailDto extends PublicBranchSummaryDto {
  description: string | null;
  postalCode: string | null;
  cinemas: Array<{
    id: string;
    name: string;
    code: string;
    locationWithinBranch: string | null;
    screens: Array<{
      id: string;
      name: string;
      screenNumber: number;
      screenType: string;
    }>;
  }>;
  movies: PublicMovieSummaryDto[];
  showtimes: PublicShowtimeDto[];
}

export interface PublicShowtimeDetailDto {
  showtime: PublicShowtimeDto;
  movie: {
    id: string;
    title: string;
    slug: string;
    posterUrl: string | null;
    backdropUrl: string | null;
    durationMinutes: number;
    ageRating: string | null;
    language: string;
    status: MovieStatusValue;
  };
  availability: {
    inventoryInitialized: boolean;
    totalSeats: number;
    availableSeats: number;
    heldSeats: number;
    soldSeats: number;
    blockedSeats: number;
    bookable: boolean;
  };
}

export interface PublicMovieDetailDto extends PublicMovieSummaryDto {
  fullSynopsis: string | null;
  productionCountry: string | null;
  director: string | null;
  trailerUrl: string | null;
  galleryImages: MovieMediaDto[];
  castAndCrew: MovieCastCrewDto[];
  branches: Array<{
    branchId: string;
    branchName: string;
    branchCode: string;
    branchSlug: string;
    city: string;
    timezone: string;
    currency: string;
    availableFrom: string | null;
    availableUntil: string | null;
  }>;
  showtimes: PublicShowtimeDto[];
}
