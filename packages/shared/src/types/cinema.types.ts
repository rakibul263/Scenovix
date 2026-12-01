export type CinemaStatusValue = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
export type ScreenStatusValue = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
export type ScreenTypeValue =
  | 'STANDARD_2D'
  | 'DIGITAL_3D'
  | 'IMAX'
  | 'DOLBY_ATMOS'
  | 'VIP_LOUNGE'
  | 'FOUR_DX'
  | 'PREMIUM'
  | 'CUSTOM';
export type ScreenOrientationValue =
  'FRONT_CENTER' | 'ANGLED_LEFT' | 'ANGLED_RIGHT' | 'CURVED' | 'CUSTOM';

export type LayoutVersionStatusValue = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type SectionTypeValue = 'LEFT' | 'CENTER' | 'RIGHT' | 'BALCONY' | 'CUSTOM';
export type RowAlignmentValue = 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFY';
export type SeatStatusValue = 'ACTIVE' | 'BLOCKED' | 'REMOVED';
export type LayoutElementTypeValue =
  'AISLE' | 'WALKWAY' | 'ACCESSIBLE_SPACE' | 'EXIT' | 'STAIRS' | 'CUSTOM';
export type LayoutElementOrientationValue = 'HORIZONTAL' | 'VERTICAL' | 'NONE';

export interface SeatCategoryDto {
  id: string;
  code: string;
  name: string;
  categoryType: string;
  description: string | null;
  colorHex: string | null;
  basePriceMultiplier: string;
  isAccessibleDefault: boolean;
  isSellable: boolean;
  isActive: boolean;
  displayOrder: number;
  seatUsageCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SeatCategoryCapacityDto {
  categoryId: string;
  code: string;
  name: string;
  colorHex: string | null;
  sellableCount: number;
  totalCount: number;
  accessibleCount: number;
}

export interface LayoutCapacitySummaryDto {
  totalSellableSeats: number;
  totalPhysicalSeats: number;
  activeSeats: number;
  blockedSeats: number;
  accessibleSeats: number;
  nonSellableSeats: number;
  aisleAndElementCount: number;
  byCategory: SeatCategoryCapacityDto[];
}

export interface LayoutSeatDto {
  id: string;
  stableSeatKey: string | null;
  sectionId: string;
  rowId: string;
  seatNumber: number;
  seatLabel: string;
  categoryId: string;
  xPosition: number;
  yPosition: number;
  zPosition: number;
  rotation: number;
  isAccessible: boolean;
  isSellable: boolean;
  accessibilityType: string | null;
  companionSeatLabel: string | null;
  accessibilityNotes: string | null;
  status: SeatStatusValue;
}

export interface LayoutRowDto {
  id: string;
  sectionId: string;
  rowLabel: string;
  rowOrder: number;
  xPosition: number;
  yPosition: number;
  elevationZ: number;
  seatSpacing: number;
  rowSpacing: number;
  rowCurve: number;
  alignment: RowAlignmentValue;
  seats: LayoutSeatDto[];
}

export interface LayoutSectionDto {
  id: string;
  name: string;
  sectionCode: string;
  sectionType: SectionTypeValue;
  customTypeLabel: string | null;
  displayOrder: number;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  horizontalSpacing: number;
  verticalSpacing: number;
  metadata: Record<string, unknown> | null;
  rows: LayoutRowDto[];
}

export interface LayoutNonSeatElementDto {
  id: string;
  elementType: LayoutElementTypeValue;
  label: string;
  orientation: LayoutElementOrientationValue;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  rotation: number;
  metadata: Record<string, unknown> | null;
}

export interface ScreenLayoutVersionSummaryDto {
  id: string;
  screenId: string;
  versionNumber: number;
  name: string;
  status: LayoutVersionStatusValue;
  isCurrentPublished: boolean;
  sourceVersionId: string | null;
  lockVersion: number;
  totalCapacity: number;
  notes: string | null;
  createdBy: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LayoutPublicationHistoryItemDto {
  id: string;
  screenId: string;
  layoutVersionId: string;
  versionNumber: number;
  versionName: string;
  previousVersionId: string | null;
  publishedBy: string | null;
  publishedByName: string | null;
  totalCapacity: number;
  categoryBreakdown: Array<{
    categoryId: string;
    code: string;
    name: string;
    count: number;
  }>;
  notes: string | null;
  publishedAt: string;
}

export interface LayoutValidationIssueDto {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  targetType?: 'layout' | 'section' | 'row' | 'seat' | 'element';
  targetId?: string;
}

export interface LayoutValidationResultDto {
  valid: boolean;
  errors: LayoutValidationIssueDto[];
  warnings: LayoutValidationIssueDto[];
  capacitySummary: LayoutCapacitySummaryDto;
}

export interface ScreenMinimalContextDto {
  id: string;
  name: string;
  code: string | null;
  screenNumber: number;
  screenType: ScreenTypeValue;
  customTypeLabel: string | null;
  orientation: ScreenOrientationValue;
  screenWidth: number;
  screenHeight: number;
  branchId: string;
  branchName: string;
  branchCode: string;
  cinemaId: string;
  cinemaName: string;
  cinemaCode: string;
}

export interface ScreenLayoutDataDto {
  screen: ScreenMinimalContextDto;
  version: ScreenLayoutVersionSummaryDto;
  stageWidth: number;
  stageDepth: number;
  coordinateUnit: string;
  sections: LayoutSectionDto[];
  elements: LayoutNonSeatElementDto[];
  categories: SeatCategoryDto[];
  capacitySummary: LayoutCapacitySummaryDto;
}

export interface ScreenLayoutWorkspaceDto {
  screen: ScreenMinimalContextDto;
  draftVersion: ScreenLayoutDataDto | null;
  currentPublishedVersion: ScreenLayoutDataDto | null;
  activeEditorVersion: ScreenLayoutDataDto;
  versions: ScreenLayoutVersionSummaryDto[];
  publicationHistory: LayoutPublicationHistoryItemDto[];
  categories: SeatCategoryDto[];
  validation: LayoutValidationResultDto;
}

export interface AdminCinemaSummaryDto {
  id: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  name: string;
  code: string;
  locationWithinBranch: string | null;
  description: string | null;
  status: CinemaStatusValue;
  screenCount: number;
  totalCapacity: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCinemaScreenItemDto {
  id: string;
  name: string;
  code: string | null;
  screenNumber: number;
  screenType: ScreenTypeValue;
  customTypeLabel: string | null;
  orientation: ScreenOrientationValue;
  status: ScreenStatusValue;
  totalCapacity: number;
  publishedVersionNumber: number | null;
  hasDraft: boolean;
}

export interface AdminCinemaDetailDto extends AdminCinemaSummaryDto {
  screens: AdminCinemaScreenItemDto[];
}

export interface AdminScreenSummaryDto {
  id: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  cinemaId: string;
  cinemaName: string;
  cinemaCode: string;
  name: string;
  code: string | null;
  screenNumber: number;
  screenType: ScreenTypeValue;
  customTypeLabel: string | null;
  description: string | null;
  orientation: ScreenOrientationValue;
  screenWidth: string;
  screenHeight: string;
  defaultTurnaroundMinutes: number;
  status: ScreenStatusValue;
  totalCapacity: number;
  publishedVersionNumber: number | null;
  hasDraft: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminScreenDetailDto extends AdminScreenSummaryDto {
  capacitySummary: LayoutCapacitySummaryDto;
  draftCapacitySummary: LayoutCapacitySummaryDto | null;
  currentPublishedVersion: ScreenLayoutVersionSummaryDto | null;
  currentDraftVersion: ScreenLayoutVersionSummaryDto | null;
  showtimeCount: number;
}
