import type {
  ScreenGeometry,
  SeatGeometry,
  SeatViewingEstimate,
  ViewingAngleZone,
  ViewingDistanceZone,
} from '@scenovix/shared';

export const VIEWING_PERSPECTIVE_DISCLAIMER =
  'Viewing preview is an approximate visualization based on cinema layout geometry. Actual viewing experience may vary.';

const RAD_TO_DEG = 180 / Math.PI;

export function computeSeatViewingEstimate(
  seat: SeatGeometry,
  screen: ScreenGeometry,
): SeatViewingEstimate {
  if (
    !Number.isFinite(seat.xPosition) ||
    !Number.isFinite(seat.yPosition) ||
    !Number.isFinite(screen.stageWidth) ||
    !Number.isFinite(screen.stageDepth) ||
    screen.stageWidth <= 0 ||
    screen.stageDepth <= 0
  ) {
    return {
      available: false,
      unavailableReason: 'Layout geometry coordinates are insufficient for viewing estimation.',
      seatLabel: seat.seatLabel,
      horizontalOffsetNormalized: 0,
      horizontalDirection: 'center',
      horizontalAngleDegrees: null,
      screenCoverageAngleDegrees: null,
      verticalAngleDegrees: null,
      relativeDistanceRatio: 0.5,
      estimatedDistanceMeters: null,
      hasPhysicalScale: false,
      angleZone: 'centered',
      distanceZone: 'balanced_distance',
      guidanceLabels: [],
      normalizedSeatX: 0.5,
      normalizedSeatY: 0.5,
      screenPreviewWidthRatio: 0.65,
      screenPreviewSkewDegrees: 0,
      disclaimer: VIEWING_PERSPECTIVE_DISCLAIMER,
    };
  }

  const isPhysicalMeters =
    screen.layoutConfig?.coordinateSystem === 'METERS_SCREEN_ORIGIN' ||
    screen.coordinateUnit === 'METERS';

  // In NORMALIZED_TOP_LEFT, screen center defaults to X = stageWidth / 2, Y = ~4.2 near front top.
  const screenCenterX =
    screen.screenPositionConfig &&
    Number.isFinite(screen.screenPositionConfig.centerX) &&
    screen.screenPositionConfig.centerX > 0
      ? screen.screenPositionConfig.centerX
      : screen.stageWidth / 2;

  const screenCenterY =
    screen.screenPositionConfig && Number.isFinite(screen.screenPositionConfig.centerY)
      ? Math.max(0, screen.screenPositionConfig.centerY)
      : isPhysicalMeters
        ? 0
        : 4.2;

  const screenZ =
    screen.screenPositionConfig && Number.isFinite(screen.screenPositionConfig.centerZ)
      ? screen.screenPositionConfig.centerZ
      : (screen.layoutConfig?.screenElevationZ ?? 2.0);

  const dx = seat.xPosition - screenCenterX;
  // Ensure positive forward depth separation to prevent degenerate division.
  const dy = Math.max(1.5, Math.abs(seat.yPosition - screenCenterY));
  const halfStageW = Math.max(1, screen.stageWidth / 2);

  const horizontalOffsetNormalized = Math.max(-1, Math.min(1, dx / halfStageW));
  const absNormOffset = Math.abs(horizontalOffsetNormalized);
  const horizontalDirection: SeatViewingEstimate['horizontalDirection'] =
    absNormOffset <= 0.14 ? 'center' : horizontalOffsetNormalized < 0 ? 'left' : 'right';

  // Horizontal off-axis angle: atan2(|xs - xc|, |ys - yc|)
  const horizontalAngleDegrees = Math.round(Math.atan2(Math.abs(dx), dy) * RAD_TO_DEG * 10) / 10;

  const maxDepth = Math.max(1, screen.stageDepth - screenCenterY);
  const relativeDistanceRatio = Math.max(0, Math.min(1, dy / maxDepth));

  const configuredScreenWidth =
    screen.screenWidth && Number.isFinite(screen.screenWidth) && screen.screenWidth > 0
      ? screen.screenWidth
      : null;

  const configuredScreenHeight =
    screen.screenHeight && Number.isFinite(screen.screenHeight) && screen.screenHeight > 0
      ? screen.screenHeight
      : null;

  // Compute physical distance and FOV coverage strictly when physical coordinates are configured.
  let estimatedDistanceMeters: number | null = null;
  let screenCoverageAngleDegrees: number | null = null;

  if (isPhysicalMeters) {
    const distanceM = Math.hypot(dx, dy);
    estimatedDistanceMeters = Math.round(distanceM * 10) / 10;
    if (configuredScreenWidth) {
      screenCoverageAngleDegrees =
        Math.round(2 * Math.atan2(configuredScreenWidth / 2, distanceM) * RAD_TO_DEG * 10) / 10;
    }
  } else if (configuredScreenWidth) {
    // Normalized stage does not provide physical distance; express relative FOV coverage using proportional stage ratio.
    const nominalScreenSpan = screen.stageWidth * 0.65;
    const planarDistanceUnits = Math.hypot(dx, dy);
    screenCoverageAngleDegrees =
      Math.round(2 * Math.atan2(nominalScreenSpan / 2, planarDistanceUnits) * RAD_TO_DEG * 10) / 10;
  }

  // Vertical angle estimate when elevation metadata exists.
  let verticalAngleDegrees: number | null = null;
  const eyeHeight = screen.layoutConfig?.viewerEyeHeight ?? 1.15;
  const seatElevation = Number.isFinite(seat.elevationZ)
    ? seat.elevationZ
    : Number.isFinite(seat.zPosition)
      ? seat.zPosition
      : 0;
  const dz = screenZ - (seatElevation + eyeHeight);
  if (Number.isFinite(dz) && dy > 0 && configuredScreenHeight !== null) {
    const distancePlane = isPhysicalMeters ? Math.hypot(dx, dy) : dy;
    verticalAngleDegrees =
      Math.round(Math.atan2(Math.abs(dz), distancePlane) * RAD_TO_DEG * 10) / 10;
  }

  // Classify horizontal angle zone using transparent geometric thresholds:
  // <= 10 deg -> centered, <= 24 deg -> slightly off-center, > 24 deg -> side-angle.
  const angleZone: ViewingAngleZone =
    horizontalAngleDegrees <= 10
      ? 'centered'
      : horizontalAngleDegrees <= 24
        ? 'slightly_off_center'
        : 'side_angle';

  // Classify depth along hall progression:
  // < 0.30 -> near-screen, <= 0.72 -> balanced, > 0.72 -> farther viewing position.
  const distanceZone: ViewingDistanceZone =
    relativeDistanceRatio < 0.3
      ? 'near_screen'
      : relativeDistanceRatio <= 0.72
        ? 'balanced_distance'
        : 'far_rows';

  const guidanceLabels: string[] = [];
  if (angleZone === 'centered') {
    guidanceLabels.push('Centered view');
  } else if (angleZone === 'slightly_off_center') {
    guidanceLabels.push(`Slightly off-center (${horizontalDirection})`);
  } else {
    guidanceLabels.push(`Side-angle view (${horizontalDirection})`);
  }

  if (distanceZone === 'near_screen') {
    guidanceLabels.push('Near-screen position');
  } else if (distanceZone === 'balanced_distance') {
    guidanceLabels.push('Mid-hall distance');
  } else {
    guidanceLabels.push('Farther viewing position');
  }

  // Derive visual screen width & perspective skew for SVG/CSS frustum representation
  const screenPreviewWidthRatio = Math.max(
    0.32,
    Math.min(0.92, 0.9 - relativeDistanceRatio * 0.48),
  );
  const screenPreviewSkewDegrees = Math.round(-horizontalOffsetNormalized * 14 * 10) / 10;

  return {
    available: true,
    seatLabel: seat.seatLabel,
    horizontalOffsetNormalized: Math.round(horizontalOffsetNormalized * 100) / 100,
    horizontalDirection,
    horizontalAngleDegrees,
    screenCoverageAngleDegrees,
    verticalAngleDegrees,
    relativeDistanceRatio: Math.round(relativeDistanceRatio * 100) / 100,
    estimatedDistanceMeters,
    hasPhysicalScale: isPhysicalMeters,
    angleZone,
    distanceZone,
    guidanceLabels,
    normalizedSeatX: Math.max(0.05, Math.min(0.95, seat.xPosition / screen.stageWidth)),
    normalizedSeatY: Math.max(0.05, Math.min(0.95, seat.yPosition / screen.stageDepth)),
    screenPreviewWidthRatio,
    screenPreviewSkewDegrees,
    disclaimer: VIEWING_PERSPECTIVE_DISCLAIMER,
  };
}
