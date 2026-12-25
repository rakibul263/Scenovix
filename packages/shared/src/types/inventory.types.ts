export type SeatInventoryStateValue =
  'AVAILABLE' | 'HELD' | 'SOLD' | 'BOOKED' | 'BLOCKED' | 'UNAVAILABLE';

export type CanonicalSeatStateValue = 'AVAILABLE' | 'HELD' | 'SOLD' | 'BLOCKED' | 'UNAVAILABLE';

export type SeatHoldStatusValue = 'ACTIVE' | 'RELEASED' | 'EXPIRED' | 'CONSUMED';

export type HoldChannelValue = 'ONLINE' | 'POS';

export enum InventoryErrorCode {
  SeatAlreadyHeld = 'SEAT_ALREADY_HELD',
  SeatAlreadySold = 'SEAT_ALREADY_SOLD',
  SeatBlocked = 'SEAT_BLOCKED',
  SeatUnavailable = 'SEAT_UNAVAILABLE',
  HoldExpired = 'HOLD_EXPIRED',
  HoldNotFound = 'HOLD_NOT_FOUND',
  HoldNotOwned = 'HOLD_NOT_OWNED',
  HoldExtensionLimitReached = 'HOLD_EXTENSION_LIMIT_REACHED',
  ShowtimeNotAvailable = 'SHOWTIME_NOT_AVAILABLE',
  InvalidSeatSelection = 'INVALID_SEAT_SELECTION',
  MaxSeatsExceeded = 'MAX_SEATS_EXCEEDED',
  BranchAccessDenied = 'BRANCH_ACCESS_DENIED',
  IdempotencyConflict = 'IDEMPOTENCY_CONFLICT',
}

export interface ShowtimeInventorySeatDto {
  showtimeSeatId: string;
  seatId: string;
  sectionId: string;
  rowId: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  categoryColorHex: string;
  seatLabel: string;
  seatNumber: number;
  rowLabel: string;
  sectionCode: string;
  sectionName: string;
  xPosition: number;
  yPosition: number;
  zPosition: number;
  rotation: number;
  isAccessible: boolean;
  accessibilityType: string | null;
  companionSeatLabel: string | null;
  state: CanonicalSeatStateValue;
  price: string;
  currency: string;
  holdExpiresAt: string | null;
  version: number;
}

export interface AdminShowtimeInventorySeatDto extends ShowtimeInventorySeatDto {
  blockReason: string | null;
  blockedAt: string | null;
  activeHoldId: string | null;
  activeHoldGroupId: string | null;
  activeHoldChannel: HoldChannelValue | null;
  activeHoldActorUserId: string | null;
}

export interface ShowtimeSeatMapSectionDto {
  id: string;
  name: string;
  sectionCode: string;
  sectionType: string;
  displayOrder: number;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  rows: Array<{
    id: string;
    rowLabel: string;
    rowOrder: number;
    xPosition: number;
    yPosition: number;
    elevationZ: number;
    seatSpacing: number;
    rowSpacing: number;
    alignment: string;
    seats: ShowtimeInventorySeatDto[];
  }>;
}

export interface ShowtimeSeatMapElementDto {
  id: string;
  elementType: string;
  label: string;
  orientation: string;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  rotation: number;
}

export interface ShowtimeSeatMapResponseDto {
  showtime: {
    id: string;
    movieId: string;
    movieTitle: string;
    movieSlug: string;
    moviePosterUrl?: string | null;
    movieBannerUrl?: string | null;
    durationMinutes: number;
    branchId: string;
    branchName: string;
    branchTimezone: string;
    cinemaId: string;
    cinemaName: string;
    screenId: string;
    screenName: string;
    screenType: string;
    layoutVersionId: string;
    layoutVersionNumber: number;
    layoutVersionName: string;
    stageWidth: number;
    stageDepth: number;
    screenWidth?: number;
    screenHeight?: number;
    orientation?: string;
    screenPositionConfig?: {
      centerX: number;
      centerY: number;
      centerZ: number;
      tiltDegrees: number;
      curvatureRadius?: number;
    } | null;
    coordinateUnit?: string;
    layoutConfig?: {
      coordinateSystem: 'NORMALIZED_TOP_LEFT' | 'METERS_SCREEN_ORIGIN';
      viewerEyeHeight: number;
      rowTierRise: number;
      screenElevationZ: number;
    } | null;
    maxSeatsPerBooking?: number;
    holdDurationSeconds?: number;
    maxHoldExtensions?: number;
    serverNow?: string;
    startTime: string;
    endTime: string;
    localDate: string;
    localStartTime: string;
    localEndTime: string;
    status: string;
    inventoryVersion: number;
  };
  summary: {
    totalSeats: number;
    availableSeats: number;
    heldSeats: number;
    soldSeats: number;
    blockedSeats: number;
    unavailableSeats: number;
  };
  categories: Array<{
    id: string;
    code: string;
    name: string;
    colorHex: string;
    isSellable: boolean;
  }>;
  sections: ShowtimeSeatMapSectionDto[];
  elements: ShowtimeSeatMapElementDto[];
}

export interface SeatHoldItemDto {
  id: string;
  holdGroupId: string;
  showtimeId: string;
  seatId: string;
  showtimeSeatId: string;
  seatLabel: string;
  categoryName: string;
  price: string;
  currency: string;
  channel: HoldChannelValue;
  status: SeatHoldStatusValue;
  extensionCount: number;
  expiresAt: string;
  maxExpiresAt: string | null;
  releasedAt: string | null;
  consumedAt: string | null;
  createdAt: string;
}

export interface SeatHoldGroupDto {
  holdGroupId: string;
  showtimeId: string;
  branchId: string | null;
  channel: HoldChannelValue;
  status: SeatHoldStatusValue;
  holdToken?: string;
  expiresAt: string;
  maxExpiresAt: string | null;
  extensionCount: number;
  inventoryVersion: number;
  seats: SeatHoldItemDto[];
  totalAmount: string;
  currency: string;
}

export interface InventoryInitializationResultDto {
  showtimeId: string;
  layoutVersionId: string;
  initializedCount: number;
  alreadyPresentCount: number;
  excludedNonSellableCount: number;
  totalInventorySeats: number;
  inventoryVersion: number;
}

export interface SeatBlockResultDto {
  showtimeId: string;
  updatedSeatIds: string[];
  releasedHoldIds: string[];
  state: CanonicalSeatStateValue;
  inventoryVersion: number;
}

export type RealtimeSeatEventType =
  | 'seat.inventory.snapshot'
  | 'seat.held'
  | 'seat.released'
  | 'seat.sold'
  | 'seat.blocked'
  | 'seat.availability.updated'
  | 'seat.hold.expired';

export interface RealtimeSeatUpdatePayloadDto {
  eventType: Exclude<RealtimeSeatEventType, 'seat.inventory.snapshot'>;
  showtimeId: string;
  eventVersion: number;
  occurredAt: string;
  seats: Array<{
    seatId: string;
    seatLabel: string;
    state: CanonicalSeatStateValue;
    expiresAt: string | null;
    seatVersion: number;
  }>;
}

export type CustomerSeatVisualState =
  | 'AVAILABLE'
  | 'SELECTED'
  | 'HELD_BY_CURRENT_CUSTOMER'
  | 'HELD_BY_OTHER_CUSTOMER'
  | 'SOLD'
  | 'BLOCKED'
  | 'UNAVAILABLE';

export interface SeatGeometry {
  seatId: string;
  seatLabel: string;
  rowLabel: string;
  sectionName: string;
  sectionType: string;
  xPosition: number;
  yPosition: number;
  zPosition: number;
  elevationZ: number;
}

export interface ScreenGeometry {
  screenName: string;
  screenType: string;
  stageWidth: number;
  stageDepth: number;
  screenWidth?: number;
  screenHeight?: number;
  orientation?: string;
  coordinateUnit?: string;
  screenPositionConfig?: {
    centerX: number;
    centerY: number;
    centerZ: number;
    tiltDegrees: number;
    curvatureRadius?: number;
  } | null;
  layoutConfig?: {
    coordinateSystem: 'NORMALIZED_TOP_LEFT' | 'METERS_SCREEN_ORIGIN';
    viewerEyeHeight: number;
    rowTierRise: number;
    screenElevationZ: number;
  } | null;
}

export type ViewingAngleZone = 'centered' | 'slightly_off_center' | 'side_angle';
export type ViewingDistanceZone = 'near_screen' | 'balanced_distance' | 'far_rows';

export interface SeatViewingEstimate {
  available: boolean;
  unavailableReason?: string;
  seatLabel: string;
  horizontalOffsetNormalized: number;
  horizontalDirection: 'center' | 'left' | 'right';
  horizontalAngleDegrees: number | null;
  screenCoverageAngleDegrees: number | null;
  verticalAngleDegrees: number | null;
  relativeDistanceRatio: number;
  estimatedDistanceMeters: number | null;
  hasPhysicalScale: boolean;
  angleZone: ViewingAngleZone;
  distanceZone: ViewingDistanceZone;
  guidanceLabels: string[];
  normalizedSeatX: number;
  normalizedSeatY: number;
  screenPreviewWidthRatio: number;
  screenPreviewSkewDegrees: number;
  disclaimer: string;
}
