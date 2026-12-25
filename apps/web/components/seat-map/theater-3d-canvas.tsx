'use client';

import type {
  ScreenGeometry,
  SeatGeometry,
  SeatViewingEstimate,
  ShowtimeSeatMapSectionDto,
} from '@scenovix/shared';
import { useEffect, useMemo, useRef } from 'react';

export type Theater3DViewMode = 'pov' | 'hall' | 'side';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface CameraState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
}

interface HallSeat3D {
  seatId: string;
  x: number;
  y: number;
  z: number;
  colorHex: string;
  isInspected: boolean;
  isSelected: boolean;
  isOccupied: boolean;
}

const HALL_HALF_WIDTH = 12.2;
const HALL_DEPTH = 27.5;
const HALL_CEILING_Y = 10.6;
const SCREEN_Z = 0.8;
const SCREEN_WIDTH = 16.4;
const SCREEN_HEIGHT = 7.4;
const SCREEN_BASE_Y = 1.65;
const SCREEN_CURVE_DEPTH = 1.15;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function projectPoint(
  pt: Vec3,
  cam: CameraState,
  cosYaw: number,
  sinYaw: number,
  cosPitch: number,
  sinPitch: number,
  focal: number,
  cx: number,
  cy: number,
): { sx: number; sy: number; depth: number } | null {
  const dx = pt.x - cam.x;
  const dy = pt.y - cam.y;
  const dz = pt.z - cam.z;

  // World +Z goes backward from screen; screen is at Z ~ 0.8 so forward direction is -Z.
  // Forward depth = -(dz * cosYaw - dx * sinYaw)? Let's derive cleanly:
  // Yaw = 0 looks straight toward -Z (screen).
  // Rotate world around Y by -yaw, then X by -pitch:
  const rx = dx * cosYaw + dz * sinYaw;
  const rz = -dx * sinYaw + dz * cosYaw; // negative when in front of camera

  const ry = dy * cosPitch - rz * sinPitch;
  const depth = -dy * sinPitch - rz * cosPitch; // positive when in front of camera!

  if (depth <= 0.18) {
    return null;
  }

  const inv = focal / depth;
  return {
    sx: cx + rx * inv,
    sy: cy - ry * inv,
    depth,
  };
}

function buildSeat3DList(
  inspectedSeat: SeatGeometry,
  estimate: SeatViewingEstimate,
  screen: ScreenGeometry,
  sections?: ShowtimeSeatMapSectionDto[],
  selectedSeatIds?: ReadonlySet<string>,
): { seats3d: HallSeat3D[]; targetSeat3d: HallSeat3D } {
  const targetX = clamp(estimate.horizontalOffsetNormalized * 9.2, -10.0, 10.0);
  const targetDepth = clamp(estimate.relativeDistanceRatio, 0.08, 0.96);
  const targetZ = 5.4 + targetDepth * 19.6;
  const targetY = Math.pow(targetDepth, 1.15) * 4.8;

  if (sections && sections.length > 0) {
    const seats3d: HallSeat3D[] = [];
    let matchedTarget: HallSeat3D | null = null;
    const sw = Math.max(1, screen.stageWidth);
    const sd = Math.max(1, screen.stageDepth);
    const screenCenterX =
      screen.screenPositionConfig && Number.isFinite(screen.screenPositionConfig.centerX)
        ? screen.screenPositionConfig.centerX
        : sw / 2;
    const screenCenterY =
      screen.screenPositionConfig && Number.isFinite(screen.screenPositionConfig.centerY)
        ? Math.max(0, screen.screenPositionConfig.centerY)
        : 4.2;
    const maxDepth = Math.max(1, sd - screenCenterY);

    for (const sec of sections) {
      for (const row of sec.rows) {
        for (const s of row.seats) {
          const normX = clamp((s.xPosition - screenCenterX) / (sw / 2), -1, 1);
          const normDepth = clamp(Math.abs(s.yPosition - screenCenterY) / maxDepth, 0.08, 0.96);
          const x = clamp(normX * 9.2, -10.2, 10.2);
          const z = 5.4 + normDepth * 19.6;
          const elevationExtra = Math.min(2.2, (row.elevationZ ?? 0) * 0.25);
          const y = Math.pow(normDepth, 1.15) * 4.6 + elevationExtra;

          const isInspected = s.seatId === inspectedSeat.seatId;
          const isSelected = Boolean(selectedSeatIds?.has(s.seatId));
          const isOccupied = s.state === 'SOLD' || s.state === 'HELD';
          const entry: HallSeat3D = {
            seatId: s.seatId,
            x,
            y,
            z,
            colorHex: s.categoryColorHex || '#64748b',
            isInspected,
            isSelected,
            isOccupied,
          };
          if (isInspected) matchedTarget = entry;
          seats3d.push(entry);
        }
      }
    }

    if (seats3d.length > 0) {
      return {
        seats3d,
        targetSeat3d: matchedTarget ?? {
          seatId: inspectedSeat.seatId,
          x: targetX,
          y: targetY,
          z: targetZ,
          colorHex: '#e11d48',
          isInspected: true,
          isSelected: true,
          isOccupied: false,
        },
      };
    }
  }

  // Fallback balanced auditorium seating when sections aren't supplied
  const seats3d: HallSeat3D[] = [];
  const rows = 9;
  const cols = 12;
  let closestIdx = -1;
  let closestDist = Infinity;

  for (let r = 0; r < rows; r++) {
    const rowDepth = 0.1 + (r / (rows - 1)) * 0.84;
    const z = 5.4 + rowDepth * 19.6;
    const y = Math.pow(rowDepth, 1.15) * 4.8;
    for (let c = 0; c < cols; c++) {
      const colNorm = (c / (cols - 1)) * 2 - 1;
      const x = colNorm * 9.0;
      const d = Math.hypot(x - targetX, z - targetZ);
      const entry: HallSeat3D = {
        seatId: `synth-${r}-${c}`,
        x,
        y,
        z,
        colorHex: rowDepth > 0.72 ? '#d97706' : rowDepth > 0.38 ? '#2563eb' : '#64748b',
        isInspected: false,
        isSelected: false,
        isOccupied: (r + c) % 7 === 0,
      };
      if (d < closestDist) {
        closestDist = d;
        closestIdx = seats3d.length;
      }
      seats3d.push(entry);
    }
  }

  if (closestIdx >= 0) {
    seats3d[closestIdx]!.isInspected = true;
    seats3d[closestIdx]!.isSelected = true;
    seats3d[closestIdx]!.x = targetX;
    seats3d[closestIdx]!.y = targetY;
    seats3d[closestIdx]!.z = targetZ;
  }

  return {
    seats3d,
    targetSeat3d: seats3d[closestIdx] ?? {
      seatId: inspectedSeat.seatId,
      x: targetX,
      y: targetY,
      z: targetZ,
      colorHex: '#e11d48',
      isInspected: true,
      isSelected: true,
      isOccupied: false,
    },
  };
}

function computeTargetCamera(
  targetSeat: HallSeat3D,
  mode: Theater3DViewMode,
  yawOffset: number,
  pitchOffset: number,
): CameraState {
  const screenCenterY = SCREEN_BASE_Y + SCREEN_HEIGHT * 0.52;

  if (mode === 'pov') {
    const camX = targetSeat.x;
    const camY = targetSeat.y + 1.24;
    const camZ = targetSeat.z - 0.1;
    const dz = camZ - SCREEN_Z;
    const dx = -camX;
    const dy = screenCenterY - camY;
    const baseYaw = Math.atan2(dx, dz);
    const basePitch = Math.atan2(dy, Math.hypot(dx, dz));
    return {
      x: camX,
      y: camY,
      z: camZ,
      yaw: baseYaw + yawOffset,
      pitch: clamp(basePitch + pitchOffset, -0.55, 0.55),
      fov: 66,
    };
  }

  if (mode === 'hall') {
    const camX = clamp(targetSeat.x * 0.72, -8.5, 8.5);
    const camY = targetSeat.y + 2.7;
    const camZ = Math.min(HALL_DEPTH + 1.6, targetSeat.z + 5.2);
    const focusX = targetSeat.x * 0.35;
    const focusY = (SCREEN_BASE_Y + SCREEN_HEIGHT * 0.45 + targetSeat.y + 0.6) * 0.5;
    const focusZ = Math.max(SCREEN_Z + 1.5, targetSeat.z * 0.45);
    const baseYaw = Math.atan2(focusX - camX, camZ - focusZ);
    const basePitch = Math.atan2(focusY - camY, Math.hypot(focusX - camX, camZ - focusZ));
    return {
      x: camX,
      y: camY,
      z: camZ,
      yaw: baseYaw + yawOffset,
      pitch: clamp(basePitch + pitchOffset, -0.65, 0.45),
      fov: 62,
    };
  }

  // 'side' diagonal mezzanine tier inspection
  const onLeft = targetSeat.x <= 0;
  const camX = onLeft ? 9.4 : -9.4;
  const camY = targetSeat.y + 3.4;
  const camZ = clamp(targetSeat.z * 0.76 + 3.8, 10, 26);
  const focusX = targetSeat.x * 0.4;
  const focusY = SCREEN_BASE_Y + SCREEN_HEIGHT * 0.38;
  const focusZ = (targetSeat.z + SCREEN_Z) * 0.44;
  const baseYaw = Math.atan2(focusX - camX, camZ - focusZ);
  const basePitch = Math.atan2(focusY - camY, Math.hypot(focusX - camX, camZ - focusZ));
  return {
    x: camX,
    y: camY,
    z: camZ,
    yaw: baseYaw + yawOffset,
    pitch: clamp(basePitch + pitchOffset, -0.6, 0.4),
    fov: 60,
  };
}

export function Theater3DCanvas({
  seat,
  estimate,
  screen,
  sections,
  selectedSeatIds,
  movieTitle,
  viewMode,
  yawOffset,
  pitchOffset,
  large = false,
  onDragDelta,
}: {
  seat: SeatGeometry;
  estimate: SeatViewingEstimate;
  screen: ScreenGeometry;
  sections?: ShowtimeSeatMapSectionDto[];
  selectedSeatIds?: ReadonlySet<string>;
  movieTitle?: string;
  viewMode: Theater3DViewMode;
  yawOffset: number;
  pitchOffset: number;
  large?: boolean;
  onDragDelta: (dYaw: number, dPitch: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const { seats3d, targetSeat3d } = useMemo(
    () => buildSeat3DList(seat, estimate, screen, sections, selectedSeatIds),
    [estimate, screen, seat, sections, selectedSeatIds],
  );

  const desiredCam = useMemo(
    () => computeTargetCamera(targetSeat3d, viewMode, yawOffset, pitchOffset),
    [pitchOffset, targetSeat3d, viewMode, yawOffset],
  );

  const camRef = useRef<CameraState | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!camRef.current) {
      camRef.current = { ...desiredCam };
    }
    const screenTitle = movieTitle || screen.screenName;
    const screenSubtitle = `${screen.screenName} · ${screen.screenType.replace(/_/g, ' ')}`;

    let animId = 0;
    let running = true;

    const drawFrame = () => {
      if (!running || !camRef.current) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        if (
          canvas.width !== Math.round(width * dpr) ||
          canvas.height !== Math.round(height * dpr)
        ) {
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
        }
      }

      // Smooth damped camera flight toward target seat/angle
      const cur = camRef.current;
      const dst = desiredCam;
      const lerp = 0.14;
      cur.x += (dst.x - cur.x) * lerp;
      cur.y += (dst.y - cur.y) * lerp;
      cur.z += (dst.z - cur.z) * lerp;
      cur.yaw += (dst.yaw - cur.yaw) * lerp;
      cur.pitch += (dst.pitch - cur.pitch) * lerp;
      cur.fov += (dst.fov - cur.fov) * lerp;

      const settled =
        Math.abs(dst.x - cur.x) < 0.004 &&
        Math.abs(dst.y - cur.y) < 0.004 &&
        Math.abs(dst.z - cur.z) < 0.004 &&
        Math.abs(dst.yaw - cur.yaw) < 0.001 &&
        Math.abs(dst.pitch - cur.pitch) < 0.001;

      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) {
        animId = requestAnimationFrame(drawFrame);
        return;
      }

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // 1. Dark Cinema Auditorium Atmosphere Backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#050509');
      bgGrad.addColorStop(0.55, '#090910');
      bgGrad.addColorStop(1, '#040407');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const cosYaw = Math.cos(cur.yaw);
      const sinYaw = Math.sin(cur.yaw);
      const cosPitch = Math.cos(cur.pitch);
      const sinPitch = Math.sin(cur.pitch);
      const focal = (w * 0.5) / Math.tan((cur.fov * Math.PI) / 360);
      const cx = w * 0.5;
      const cy = h * 0.5;

      const proj = (pt: Vec3) =>
        projectPoint(pt, cur, cosYaw, sinYaw, cosPitch, sinPitch, focal, cx, cy);

      // Helper to draw filled/stroked quad cleanly
      const drawPoly = (
        pts: Vec3[],
        fill: string | CanvasGradient,
        stroke?: string,
        lineWidth = 1,
      ) => {
        const projected = pts.map(proj);
        if (projected.some((p) => p === null)) return null;
        const valid = projected as Array<{ sx: number; sy: number; depth: number }>;
        ctx.beginPath();
        ctx.moveTo(valid[0]!.sx, valid[0]!.sy);
        for (let i = 1; i < valid.length; i++) {
          ctx.lineTo(valid[i]!.sx, valid[i]!.sy);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lineWidth * dpr;
          ctx.stroke();
        }
        return valid;
      };

      // 2. Ceiling & Side Acoustic Walls
      const ceilingPts: Vec3[] = [
        { x: -HALL_HALF_WIDTH, y: HALL_CEILING_Y, z: 0 },
        { x: HALL_HALF_WIDTH, y: HALL_CEILING_Y, z: 0 },
        { x: HALL_HALF_WIDTH, y: HALL_CEILING_Y + 1.8, z: HALL_DEPTH },
        { x: -HALL_HALF_WIDTH, y: HALL_CEILING_Y + 1.8, z: HALL_DEPTH },
      ];
      drawPoly(ceilingPts, '#07070c', 'rgba(255,255,255,0.03)', 1);

      // Ceiling acoustic ribs + ceiling projector port beam
      for (let z = 3.5; z <= 24.5; z += 4.2) {
        const ceilY = HALL_CEILING_Y + (z / HALL_DEPTH) * 1.8;
        const p1 = proj({ x: -HALL_HALF_WIDTH, y: ceilY, z });
        const p2 = proj({ x: HALL_HALF_WIDTH, y: ceilY, z });
        if (p1 && p2) {
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.strokeStyle = 'rgba(255,255,255,0.045)';
          ctx.lineWidth = 1.2 * dpr;
          ctx.stroke();
        }
      }

      // Left & Right acoustic walls
      drawPoly(
        [
          { x: -HALL_HALF_WIDTH, y: 0, z: 0 },
          { x: -HALL_HALF_WIDTH, y: HALL_CEILING_Y, z: 0 },
          { x: -HALL_HALF_WIDTH, y: HALL_CEILING_Y + 1.8, z: HALL_DEPTH },
          { x: -HALL_HALF_WIDTH, y: 4.8, z: HALL_DEPTH },
        ],
        '#0b0b12',
        'rgba(255,255,255,0.04)',
      );
      drawPoly(
        [
          { x: HALL_HALF_WIDTH, y: 0, z: 0 },
          { x: HALL_HALF_WIDTH, y: HALL_CEILING_Y, z: 0 },
          { x: HALL_HALF_WIDTH, y: HALL_CEILING_Y + 1.8, z: HALL_DEPTH },
          { x: HALL_HALF_WIDTH, y: 4.8, z: HALL_DEPTH },
        ],
        '#0b0b12',
        'rgba(255,255,255,0.04)',
      );

      // Warm Amber Cinema Wall Sconces
      for (const wallX of [-HALL_HALF_WIDTH + 0.15, HALL_HALF_WIDTH - 0.15]) {
        for (let z = 6; z <= 23; z += 5.5) {
          const yBase = Math.pow(z / HALL_DEPTH, 1.15) * 4.5 + 3.4;
          const p = proj({ x: wallX, y: yBase, z });
          if (p) {
            const rad = clamp((16 * dpr) / p.depth, 3 * dpr, 24 * dpr);
            const g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, rad * 3.4);
            g.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
            g.addColorStop(0.35, 'rgba(245, 158, 11, 0.15)');
            g.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, rad * 3.4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#fde68a';
            ctx.fillRect(p.sx - 1.4 * dpr, p.sy - 4 * dpr, 2.8 * dpr, 8 * dpr);
          }
        }
      }

      // 3. Tiered Stadium Floor & Illuminated Aisle Stair Steps
      const floorStrips = 12;
      for (let i = 0; i < floorStrips; i++) {
        const z0 = (i / floorStrips) * HALL_DEPTH;
        const z1 = ((i + 1) / floorStrips) * HALL_DEPTH;
        const y0 = z0 < 4.5 ? 0 : Math.pow((z0 - 4.5) / (HALL_DEPTH - 4.5), 1.15) * 5.1;
        const y1 = z1 < 4.5 ? 0 : Math.pow((z1 - 4.5) / (HALL_DEPTH - 4.5), 1.15) * 5.1;

        const shade = Math.round(13 + (1 - i / floorStrips) * 10);
        drawPoly(
          [
            { x: -HALL_HALF_WIDTH, y: y0, z: z0 },
            { x: HALL_HALF_WIDTH, y: y0, z: z0 },
            { x: HALL_HALF_WIDTH, y: y1, z: z1 },
            { x: -HALL_HALF_WIDTH, y: y1, z: z1 },
          ],
          `rgb(${shade}, ${shade}, ${shade + 5})`,
          'rgba(255,255,255,0.03)',
        );

        // Luminous crimson aisle stair step strips on left & right walkways
        if (z0 >= 4.5) {
          for (const aisleX of [-10.7, 10.7]) {
            const a0 = proj({ x: aisleX, y: y0 + 0.04, z: z0 });
            const a1 = proj({ x: aisleX, y: y1 + 0.04, z: z1 });
            if (a0 && a1) {
              ctx.beginPath();
              ctx.moveTo(a0.sx, a0.sy);
              ctx.lineTo(a1.sx, a1.sy);
              ctx.strokeStyle = 'rgba(225, 29, 72, 0.55)';
              ctx.lineWidth = 2.2 * dpr;
              ctx.stroke();
            }
          }
        }
      }

      // 4. Curved 3D Cinema Screen Frame + Projection Glow
      const screenSegments = 14;
      const stageP = [
        { x: -SCREEN_WIDTH / 2 - 1.2, y: 0, z: SCREEN_Z + 0.5 },
        { x: SCREEN_WIDTH / 2 + 1.2, y: 0, z: SCREEN_Z + 0.5 },
        { x: SCREEN_WIDTH / 2 + 1.2, y: SCREEN_BASE_Y - 0.15, z: SCREEN_Z + 0.5 },
        { x: -SCREEN_WIDTH / 2 - 1.2, y: SCREEN_BASE_Y - 0.15, z: SCREEN_Z + 0.5 },
      ];
      drawPoly(stageP, '#13131b', 'rgba(255,255,255,0.06)');

      // Screen light bounce onto front stage floor
      const scFloor0 = proj({ x: -SCREEN_WIDTH * 0.48, y: 0.03, z: SCREEN_Z + 0.7 });
      const scFloor1 = proj({ x: SCREEN_WIDTH * 0.48, y: 0.03, z: SCREEN_Z + 0.7 });
      const scFloor2 = proj({ x: SCREEN_WIDTH * 0.36, y: 0.06, z: SCREEN_Z + 6.2 });
      const scFloor3 = proj({ x: -SCREEN_WIDTH * 0.36, y: 0.06, z: SCREEN_Z + 6.2 });
      if (scFloor0 && scFloor1 && scFloor2 && scFloor3) {
        const bounceGrad = ctx.createLinearGradient(0, scFloor0.sy, 0, scFloor2.sy);
        bounceGrad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
        bounceGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.06)');
        bounceGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.beginPath();
        ctx.moveTo(scFloor0.sx, scFloor0.sy);
        ctx.lineTo(scFloor1.sx, scFloor1.sy);
        ctx.lineTo(scFloor2.sx, scFloor2.sy);
        ctx.lineTo(scFloor3.sx, scFloor3.sy);
        ctx.closePath();
        ctx.fillStyle = bounceGrad;
        ctx.fill();
      }

      // Draw Curved Screen Strips
      for (let i = 0; i < screenSegments; i++) {
        const u0 = i / screenSegments;
        const u1 = (i + 1) / screenSegments;
        const x0 = (u0 - 0.5) * SCREEN_WIDTH;
        const x1 = (u1 - 0.5) * SCREEN_WIDTH;
        // Parabolic curve slightly toward the audience at the outer edges
        const z0 = SCREEN_Z + Math.pow((u0 - 0.5) * 2, 2) * SCREEN_CURVE_DEPTH;
        const z1 = SCREEN_Z + Math.pow((u1 - 0.5) * 2, 2) * SCREEN_CURVE_DEPTH;

        drawPoly(
          [
            { x: x0, y: SCREEN_BASE_Y, z: z0 },
            { x: x1, y: SCREEN_BASE_Y, z: z1 },
            { x: x1, y: SCREEN_BASE_Y + SCREEN_HEIGHT, z: z1 },
            { x: x0, y: SCREEN_BASE_Y + SCREEN_HEIGHT, z: z0 },
          ],
          '#0d1729',
          'rgba(125, 211, 252, 0.12)',
          0.7,
        );
      }

      // Inner Cinema Projection Frame + Live Film Title Preview on Curved Screen
      const centerTop = proj({
        x: 0,
        y: SCREEN_BASE_Y + SCREEN_HEIGHT * 0.94,
        z: SCREEN_Z + 0.04,
      });
      const centerBot = proj({
        x: 0,
        y: SCREEN_BASE_Y + SCREEN_HEIGHT * 0.06,
        z: SCREEN_Z + 0.04,
      });
      const leftMid = proj({
        x: -SCREEN_WIDTH * 0.44,
        y: SCREEN_BASE_Y + SCREEN_HEIGHT * 0.5,
        z: SCREEN_Z + SCREEN_CURVE_DEPTH * 0.78,
      });
      const rightMid = proj({
        x: SCREEN_WIDTH * 0.44,
        y: SCREEN_BASE_Y + SCREEN_HEIGHT * 0.5,
        z: SCREEN_Z + SCREEN_CURVE_DEPTH * 0.78,
      });

      if (centerTop && centerBot && leftMid && rightMid) {
        const spanW = Math.hypot(rightMid.sx - leftMid.sx, rightMid.sy - leftMid.sy);
        const spanH = Math.abs(centerBot.sy - centerTop.sy);
        const midX = (leftMid.sx + rightMid.sx) * 0.5;
        const midY = (centerTop.sy + centerBot.sy) * 0.5;

        // Ambient cinematic wash inside screen center
        const glowGrad = ctx.createRadialGradient(
          midX,
          midY - spanH * 0.08,
          spanW * 0.06,
          midX,
          midY,
          spanW * 0.55,
        );
        glowGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        glowGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.16)');
        glowGrad.addColorStop(1, 'rgba(10, 15, 30, 0)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(midX - spanW * 0.46, midY - spanH * 0.44, spanW * 0.92, spanH * 0.88);

        // Movie Title & Format projected cleanly on screen
        if (spanW > 80) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const titleSize = clamp(Math.round(spanW * 0.065), 11 * dpr, 24 * dpr);
          ctx.font = `700 ${titleSize}px sans-serif`;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.fillText(screenTitle, midX, midY - titleSize * 0.25);

          const subSize = clamp(Math.round(spanW * 0.028), 8 * dpr, 12 * dpr);
          ctx.font = `600 ${subSize}px monospace`;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
          ctx.fillText(screenSubtitle, midX, midY + titleSize * 0.68);
          ctx.restore();
        }
      }

      // 5. Render 3D Cinema Seats Sorted Back-to-Front
      const allSeats = seats3d;
      const targetSeat = targetSeat3d;
      const mode = viewMode;

      const sorted = allSeats
        .map((s) => {
          const p = proj({ x: s.x, y: s.y + 0.52, z: s.z });
          if (!p) return null;
          // In POV mode, skip seats behind/on top of the viewer camera so only rows ahead show
          if (mode === 'pov' && s.z >= targetSeat.z - 0.5) return null;
          return { s, p };
        })
        .filter((item): item is { s: HallSeat3D; p: { sx: number; sy: number; depth: number } } =>
          Boolean(item),
        )
        .sort((a, b) => b.p.depth - a.p.depth);

      for (const { s, p } of sorted) {
        const seatW = clamp((0.76 * focal) / p.depth, 3 * dpr, 72 * dpr);
        const seatH = seatW * 1.18;
        const rx = p.sx - seatW * 0.5;
        const ry = p.sy - seatH * 0.55;

        const isHighlighted = s.isInspected || s.isSelected;
        const fill = isHighlighted ? '#e11d48' : s.isOccupied ? '#1f2029' : '#2b2b38';
        const stroke = isHighlighted
          ? '#fda4af'
          : s.isOccupied
            ? 'rgba(255,255,255,0.08)'
            : s.colorHex || 'rgba(255,255,255,0.16)';

        // Seat backrest
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(rx, ry, seatW, seatH * 0.78, Math.max(2 * dpr, seatW * 0.18));
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = (isHighlighted ? 1.8 : 0.9) * dpr;
        ctx.stroke();

        // Cushion / Headrest highlight
        ctx.fillStyle = isHighlighted ? 'rgba(255, 228, 230, 0.36)' : 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(rx + seatW * 0.14, ry + seatH * 0.08, seatW * 0.72, seatH * 0.14);

        // Glowing beacon pin above inspected seat in Hall/Side mode
        if (s.isInspected && mode !== 'pov') {
          const pin = proj({ x: s.x, y: s.y + 1.55, z: s.z });
          if (pin) {
            ctx.beginPath();
            ctx.moveTo(p.sx, ry);
            ctx.lineTo(pin.sx, pin.sy);
            ctx.strokeStyle = 'rgba(251, 113, 133, 0.9)';
            ctx.lineWidth = 1.6 * dpr;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(pin.sx, pin.sy, 4.5 * dpr, 0, Math.PI * 2);
            ctx.fillStyle = '#f43f5e';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();
          }
        }
      }

      // 6. Sightline Laser Guide from Seat Eye Level to Screen Center in Hall/Side Mode
      if (mode !== 'pov') {
        const eyePt = proj({ x: targetSeat.x, y: targetSeat.y + 1.24, z: targetSeat.z });
        const scrPt = proj({
          x: 0,
          y: SCREEN_BASE_Y + SCREEN_HEIGHT * 0.5,
          z: SCREEN_Z + 0.08,
        });
        if (eyePt && scrPt) {
          ctx.save();
          ctx.setLineDash([5 * dpr, 4 * dpr]);
          ctx.beginPath();
          ctx.moveTo(eyePt.sx, eyePt.sy);
          ctx.lineTo(scrPt.sx, scrPt.sy);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.lineWidth = 1.5 * dpr;
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();

      if (!settled) {
        animId = requestAnimationFrame(drawFrame);
      } else {
        animId = 0;
      }
    };

    animId = requestAnimationFrame(drawFrame);

    return () => {
      running = false;
      if (animId) cancelAnimationFrame(animId);
    };
  }, [
    desiredCam,
    seats3d,
    targetSeat3d,
    viewMode,
    large,
    movieTitle,
    screen.screenName,
    screen.screenType,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        onDragDelta(dx * 0.0045, dy * 0.0038);
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    />
  );
}
