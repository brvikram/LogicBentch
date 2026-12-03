import { TerminalId, WireColor, ZIFSocketId } from '../types/circuit';

export const BOARD_WIDTH = 1400;
export const BOARD_HEIGHT = 860;

export interface TerminalGeometry {
  id: TerminalId;
  x: number;
  y: number;
  label: string;
  group: 'power' | 'switch' | 'led' | 'clock' | 'pulse' | 'display' | 'zif';
  radius: number;
  socketId?: ZIFSocketId;
  socketPin?: number;
}

export interface WireObstacle {
  from: { x: number; y: number };
  to: { x: number; y: number };
  midX: number;
  midY: number;
}

export const WIRE_COLOR_HEX: Record<WireColor, { stroke: string; highlight: string; label: string }> = {
  red: { stroke: '#D44A42', highlight: '#FF736A', label: '+5V (Red)' },
  black: { stroke: '#5C6672', highlight: '#94A2B2', label: 'GND (Black)' },
  yellow: { stroke: '#D9A738', highlight: '#F6CA5E', label: 'Data (Yellow)' },
  blue: { stroke: '#4A89B8', highlight: '#76B8E8', label: 'Clock (Blue)' },
  green: { stroke: '#4F9A71', highlight: '#7AD09F', label: 'Signal (Green)' },
};

export const ALL_ZIF_SOCKETS: ZIFSocketId[] = ['ZIF1', 'ZIF2', 'ZIF3', 'ZIF4', 'ZIF5'];

export interface TopRowLayout {
  power: { x: number; y: number; width: number; height: number; offsetX: number };
  clock: { x: number; y: number; width: number; height: number; offsetX: number };
  display: { x: number; y: number; width: number; height: number; offsetX: number };
  leds: { x: number; y: number; width: number; height: number; colStartX: number; colStepX: number };
  dustbin: { x: number; y: number; width: number; height: number; centerX: number; centerY: number };
}

export function getTopRowLayout(boardWidth: number = BOARD_WIDTH): TopRowLayout {
  const safeW = Math.max(1380, boardWidth);
  const extraW = Math.max(0, safeW - 1400);
  const gap = 12;
  const y = 46;
  const height = 174;

  const powerW = Math.round(194 + extraW * 0.11);
  const clockW = Math.round(290 + extraW * 0.18);
  const displayW = Math.round(216 + extraW * 0.14);
  const ledsW = Math.round(472 + extraW * 0.45);

  const powerX = 32;
  const clockX = powerX + powerW + gap;
  const displayX = clockX + clockW + gap;
  const ledsX = displayX + displayW + gap;
  const dustbinX = ledsX + ledsW + gap;
  const dustbinW = Math.max(116, safeW - 32 - dustbinX);

  const ledPadX = 38;
  const colStartX = ledsX + ledPadX;
  const colStepX = (ledsW - ledPadX * 2) / 7;

  return {
    power: {
      x: powerX,
      y,
      width: powerW,
      height,
      offsetX: Math.round((powerW - 194) / 2),
    },
    clock: {
      x: clockX,
      y,
      width: clockW,
      height,
      offsetX: Math.round((clockW - 290) / 2),
    },
    display: {
      x: displayX,
      y,
      width: displayW,
      height,
      offsetX: Math.round((displayW - 216) / 2),
    },
    leds: {
      x: ledsX,
      y,
      width: ledsW,
      height,
      colStartX,
      colStepX,
    },
    dustbin: {
      x: dustbinX,
      y,
      width: dustbinW,
      height,
      centerX: dustbinX + dustbinW / 2,
      centerY: 138,
    },
  };
}

export interface ZifSocketLayout {
  socketId: ZIFSocketId;
  index: number;
  maxPins: 16 | 24;
  rows: 8 | 12;
  baseX: number;
  width: number;
  gap: number;
  topY: number;
  height: number;
  leftTermX: number;
  rightTermX: number;
  bodyX: number;
  bodyW: number;
  cradleTopY: number;
  cradleH: number;
  pinStartY: number;
  pinStepY: number;
  vccTermId: TerminalId;
  vccX: number;
  vccY: number;
  gndTermId: TerminalId;
  gndX: number;
  gndY: number;
}

export function getZifLayout(socketId: ZIFSocketId, boardWidth: number = BOARD_WIDTH): ZifSocketLayout {
  const index = ALL_ZIF_SOCKETS.indexOf(socketId);
  const is24 = socketId === 'ZIF5';
  const safeW = Math.max(1380, boardWidth);
  const innerW = safeW - 64;
  const gap = Math.max(16.5, Math.min(28, 16.5 + (safeW - 1400) * 0.035));
  const width = (innerW - 4 * gap) / 5;
  const baseX = 32 + index * (width + gap);
  const topY = 232;
  const height = 414;

  const pinStartY = is24 ? 306 : 314;
  const pinStepY = is24 ? 24.8 : 36;
  const cradleTopY = is24 ? 290 : 294;
  const cradleH = is24 ? 304 : 292;

  // Keep pin label plates compact (~52px) with zero wasted void while giving the ZIF cradle
  // and DIP IC package substantial, authentic proportions across viewport widths
  const targetPlateW = 52;
  const bodyW = Math.round(Math.max(88, Math.min(126, width - 2 * (31 + targetPlateW))));
  const bodyX = baseX + (width - bodyW) / 2;

  return {
    socketId,
    index,
    maxPins: is24 ? 24 : 16,
    rows: is24 ? 12 : 8,
    baseX,
    width,
    gap,
    topY,
    height,
    leftTermX: baseX + 20,
    rightTermX: baseX + width - 20,
    bodyX,
    bodyW,
    cradleTopY,
    cradleH,
    pinStartY,
    pinStepY,
    vccTermId: `PWR:+5V:${index}`,
    vccX: baseX + width / 2,
    vccY: topY + 36,
    gndTermId: `PWR:GND:${index}`,
    gndX: baseX + width / 2,
    gndY: topY + height - 20,
  };
}

export const DUSTBIN_LAYOUT = getTopRowLayout(BOARD_WIDTH).dustbin;

export function getSwitchX(index: number, boardWidth: number = BOARD_WIDTH): number {
  const safeW = Math.max(1380, boardWidth);
  const startX = 74;
  const endX = safeW - 74;
  return startX + index * ((endX - startX) / 15);
}

export function buildTerminalRegistry(boardWidth: number = BOARD_WIDTH): Record<TerminalId, TerminalGeometry> {
  const map: Record<TerminalId, TerminalGeometry> = {};
  const topRow = getTopRowLayout(boardWidth);
  const add = (t: TerminalGeometry) => {
    map[t.id] = t;
  };

  // Clock & Pulse terminals (translated with the Clock & Pulse panel)
  const clkOx = topRow.clock.x - 238 + topRow.clock.offsetX;
  add({ id: 'CLK:OUT', x: 468 + clkOx, y: 108, label: 'CLK OUT', group: 'clock', radius: 8 });
  add({ id: 'CLK:OUT_N', x: 506 + clkOx, y: 108, label: '~CLK OUT', group: 'clock', radius: 8 });
  add({ id: 'PULSE:OUT', x: 487 + clkOx, y: 186, label: 'PULSE OUT', group: 'pulse', radius: 8 });

  // Single Onboard 7-Segment Display (DISP1)
  const dispOx = topRow.display.x - 540 + topRow.display.offsetX;
  const segRow1 = ['a', 'b', 'c', 'd', 'e'] as const;
  const segRow2 = ['f', 'g', 'dp', 'CA'] as const;
  segRow1.forEach((seg, idx) => {
    add({
      id: `DISP1:${seg}`,
      x: 572 + dispOx + idx * 38,
      y: 168,
      label: `DISP1 ${seg}`,
      group: 'display',
      radius: 7.0,
    });
  });
  segRow2.forEach((seg, idx) => {
    add({
      id: `DISP1:${seg}`,
      x: 591 + dispOx + idx * 38,
      y: 200,
      label: `DISP1 ${seg}`,
      group: 'display',
      radius: 7.0,
    });
  });

  // 16 Output LEDs (2 rows of 8 across the LED panel — terminal below label plate so wires never obscure labels)
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    add({
      id: `LED:${i}`,
      x: topRow.leds.colStartX + col * topRow.leds.colStepX,
      y: row === 0 ? 122 : 197,
      label: `OUT ${i}`,
      group: 'led',
      radius: 7.5,
    });
  }

  // 5 ZIF Sockets: ZIF1..ZIF4 (16-pin) and ZIF5 (24-pin RAM)
  for (const sock of ALL_ZIF_SOCKETS) {
    const layout = getZifLayout(sock, boardWidth);

    add({
      id: layout.vccTermId,
      x: layout.vccX,
      y: layout.vccY,
      label: `+5V (${layout.index + 1})`,
      group: 'power',
      radius: 8.5,
      socketId: sock,
    });
    add({
      id: layout.gndTermId,
      x: layout.gndX,
      y: layout.gndY,
      label: `GND (${layout.index + 1})`,
      group: 'power',
      radius: 8.5,
      socketId: sock,
    });

    for (let row = 0; row < layout.rows; row++) {
      const y = layout.pinStartY + row * layout.pinStepY;
      const leftPin = row + 1;
      const rightPin = layout.maxPins - row;
      add({
        id: `${sock}:${leftPin}`,
        x: layout.leftTermX,
        y,
        label: `${sock} Pin ${leftPin}`,
        group: 'zif',
        radius: layout.maxPins === 24 ? 6.4 : 7.2,
        socketId: sock,
        socketPin: leftPin,
      });
      add({
        id: `${sock}:${rightPin}`,
        x: layout.rightTermX,
        y,
        label: `${sock} Pin ${rightPin}`,
        group: 'zif',
        radius: layout.maxPins === 24 ? 6.4 : 7.2,
        socketId: sock,
        socketPin: rightPin,
      });
    }
  }

  // 16 Input Switches along bottom bank
  for (let i = 0; i < 16; i++) {
    add({
      id: `SW:${i}`,
      x: getSwitchX(i, boardWidth),
      y: 696,
      label: `IN ${i} (SW${i})`,
      group: 'switch',
      radius: 8,
    });
  }

  return map;
}

export const TERMINAL_REGISTRY = buildTerminalRegistry(BOARD_WIDTH);
export const ALL_TERMINAL_LIST = Object.values(TERMINAL_REGISTRY);

export function getTerminalGeometry(
  id: TerminalId,
  boardWidth: number = BOARD_WIDTH,
  registryOverride?: Record<TerminalId, TerminalGeometry>
): TerminalGeometry | undefined {
  if (registryOverride) return registryOverride[id];
  if (boardWidth === BOARD_WIDTH) return TERMINAL_REGISTRY[id];
  return buildTerminalRegistry(boardWidth)[id];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface RoutedWirePath {
  d: string;
  points: Point2D[];
  midX: number;
  midY: number;
  isHorizontalChannel: boolean;
}

interface ZifPinGutterInfo {
  socketIndex: number;
  side: 'left' | 'right' | 'center';
  gutterId: number; // 0..5 (0 = left of ZIF1, 1..4 = inter-socket alleys, 5 = right of ZIF5)
  gutterX: number;
}

function getGutterCenterX(gutterId: number, boardWidth: number): number {
  const first = getZifLayout('ZIF1', boardWidth);
  const stride = first.width + first.gap;
  if (gutterId <= 0) {
    return Math.max(22, first.baseX - 4);
  }
  if (gutterId >= 5) {
    const last = getZifLayout('ZIF5', boardWidth);
    return Math.min(boardWidth - 22, last.baseX + last.width + 4);
  }
  // Exact center of inter-socket alley between socket (gutterId - 1) and socket (gutterId)
  const leftSocketRight = 32 + (gutterId - 1) * stride + first.width;
  return leftSocketRight + first.gap * 0.5;
}

function getZifPinGutterInfo(
  p: Point2D,
  boardWidth: number = BOARD_WIDTH
): ZifPinGutterInfo | null {
  if (p.y < 245 || p.y > 645) return null;
  const firstLayout = getZifLayout('ZIF1', boardWidth);
  const width = firstLayout.width;
  const gap = firstLayout.gap;
  const stride = width + gap;
  const rawIdx = Math.floor((p.x - 24) / stride);
  const socketIndex = Math.max(0, Math.min(4, rawIdx));
  const baseX = 32 + socketIndex * stride;

  if (p.x < baseX + width * 0.3) {
    const gutterId = socketIndex;
    return {
      socketIndex,
      side: 'left',
      gutterId,
      gutterX: getGutterCenterX(gutterId, boardWidth),
    };
  }
  if (p.x > baseX + width * 0.7) {
    const gutterId = socketIndex + 1;
    return {
      socketIndex,
      side: 'right',
      gutterId,
      gutterX: getGutterCenterX(gutterId, boardWidth),
    };
  }
  return {
    socketIndex,
    side: 'center',
    gutterId: socketIndex,
    gutterX: p.x,
  };
}

/**
 * Collapses redundant adjacent / collinear vertices so rounded-corner path generation
 * stays crisp and never creates micro-kinks.
 */
function simplifyOrthogonalPoints(raw: Point2D[]): Point2D[] {
  const deduped: Point2D[] = [];
  for (const pt of raw) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.75) {
      deduped.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    }
  }
  if (deduped.length <= 2) return deduped;

  const clean: Point2D[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = clean[clean.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.75 && Math.abs(b.x - c.x) < 0.75;
    const sameY = Math.abs(a.y - b.y) < 0.75 && Math.abs(b.y - c.y) < 0.75;
    if (!sameX && !sameY) {
      clean.push(b);
    }
  }
  clean.push(deduped[deduped.length - 1]);
  return clean;
}

/**
 * Converts an orthogonal polyline into a precision PCB-style SVG path with smooth rounded corners.
 */
export function polylineToRoundedPath(rawPoints: Point2D[], cornerRadius = 6): string {
  const pts = simplifyOrthogonalPoints(rawPoints);
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const segs: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.5 || len2 < 0.5) {
      segs.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.45, len2 * 0.45);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    segs.push(`L ${Math.round(p1x * 10) / 10} ${Math.round(p1y * 10) / 10}`);
    segs.push(
      `Q ${curr.x} ${curr.y} ${Math.round(p2x * 10) / 10} ${Math.round(p2y * 10) / 10}`
    );
  }
  const last = pts[pts.length - 1];
  segs.push(`L ${last.x} ${last.y}`);
  return segs.join(' ');
}

function getPolylineMidpoint(pts: Point2D[]): Point2D {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];

  let total = 0;
  const lengths: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lengths.push(l);
    total += l;
  }
  if (total < 1e-4) return pts[0];

  let target = total * 0.5;
  for (let i = 0; i < lengths.length; i++) {
    if (target <= lengths[i] || i === lengths.length - 1) {
      const ratio = lengths[i] > 1e-4 ? target / lengths[i] : 0;
      return {
        x: Math.round((pts[i].x + (pts[i + 1].x - pts[i].x) * ratio) * 10) / 10,
        y: Math.round((pts[i].y + (pts[i + 1].y - pts[i].y) * ratio) * 10) / 10,
      };
    }
    target -= lengths[i];
  }
  return pts[Math.floor(pts.length / 2)];
}

/**
 * Exact segment-vs-AABB intersection check so marquee selection hits orthogonal wires accurately.
 */
export function polylineIntersectsRect(
  points: Point2D[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) return true;
    if (i === points.length - 1) continue;
    const q = points[i + 1];
    const segMinX = Math.min(p.x, q.x);
    const segMaxX = Math.max(p.x, q.x);
    const segMinY = Math.min(p.y, q.y);
    const segMaxY = Math.max(p.y, q.y);
    if (segMaxX < minX || segMinX > maxX || segMaxY < minY || segMinY > maxY) {
      continue;
    }
    // Axis-aligned segment overlap check (fast path)
    if (Math.abs(p.x - q.x) < 1 || Math.abs(p.y - q.y) < 1) {
      return true;
    }
    // General parametric clipping fallback for any diagonal stub
    for (let s = 1; s < 16; s++) {
      const t = s / 16;
      const sx = p.x + (q.x - p.x) * t;
      const sy = p.y + (q.y - p.y) * t;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return true;
    }
  }
  return false;
}

interface CorridorOffsets {
  fromGutterDx?: number;
  toGutterDx?: number;
  busDy?: number;
  ledMidDy?: number;
}

/**
 * Builds crisp, collision-free orthogonal Manhattan waypoints between any two trainer terminals
 * using dedicated vertical inter-socket alleys and top/bottom horizontal bus trays.
 */
function buildOrthogonalWaypoints(
  from: Point2D,
  to: Point2D,
  boardWidth: number,
  ox: number,
  oy: number,
  offsets: CorridorOffsets = {}
): { points: Point2D[]; isHorizontalChannel: boolean } {
  const zFrom = getZifPinGutterInfo(from, boardWidth);
  const zTo = getZifPinGutterInfo(to, boardWidth);
  const topRow = getTopRowLayout(boardWidth);

  const isTopBank = (p: Point2D) => p.y < 228;
  const isBottomBank = (p: Point2D) => p.y > 655;
  const isRow0Led = (p: Point2D) =>
    p.x >= topRow.leds.x && p.x <= topRow.leds.x + topRow.leds.width && p.y >= 110 && p.y <= 134;

  const topBusBaseY = 226 + (offsets.busDy ?? 0) + oy;
  const botBusBaseY = 653 + (offsets.busDy ?? 0) + oy;
  const ledMidY = 136 + (offsets.ledMidDy ?? 0);

  // Helper to attach cleanly to any top-bank terminal without crossing LED Row 1 badges/lamps
  const buildTopBankDrop = (p: Point2D, targetBusY: number): Point2D[] => {
    if (isRow0Led(p)) {
      // Drop briefly into the inter-row LED corridor (y ~ 136), sidestep into the inter-column gap
      // between Row 1 LEDs, then descend cleanly to the Top Bus Tray without touching Row 1 lamps.
      const colGapX = p.x - topRow.leds.colStepX * 0.44;
      return [
        { x: p.x, y: p.y },
        { x: p.x, y: ledMidY },
        { x: colGapX, y: ledMidY },
        { x: colGapX, y: targetBusY },
      ];
    }
    return [
      { x: p.x, y: p.y },
      { x: p.x, y: targetBusY },
    ];
  };

  // CASE 1: ZIF-area to ZIF-area (includes socket +5V and GND terminals)
  if (zFrom && zTo) {
    // 1A. Same socket: +5V or GND rail to a pin on the same socket
    if (
      zFrom.socketIndex === zTo.socketIndex &&
      (zFrom.side === 'center' || zTo.side === 'center')
    ) {
      const pinInfo = zFrom.side === 'center' ? zTo : zFrom;
      const centerPt = zFrom.side === 'center' ? from : to;
      const pinPt = zFrom.side === 'center' ? to : from;
      const gX =
        pinInfo.side === 'left'
          ? pinInfo.gutterX + (offsets.fromGutterDx ?? 0) + ox
          : pinInfo.side === 'right'
          ? pinInfo.gutterX + (offsets.toGutterDx ?? offsets.fromGutterDx ?? 0) + ox
          : centerPt.x + 24 + ox;
      const pts: Point2D[] =
        zFrom.side === 'center'
          ? [
              centerPt,
              { x: gX, y: centerPt.y },
              { x: gX, y: pinPt.y },
              pinPt,
            ]
          : [
              pinPt,
              { x: gX, y: pinPt.y },
              { x: gX, y: centerPt.y },
              centerPt,
            ];
      return { points: simplifyOrthogonalPoints(pts), isHorizontalChannel: false };
    }

    // 1B. Same vertical alley (same column on same socket OR facing columns of two adjacent sockets)
    if (
      zFrom.side !== 'center' &&
      zTo.side !== 'center' &&
      zFrom.gutterId === zTo.gutterId
    ) {
      const gX = zFrom.gutterX + (offsets.fromGutterDx ?? 0) + ox;
      return {
        points: simplifyOrthogonalPoints([
          from,
          { x: gX, y: from.y },
          { x: gX, y: to.y },
          to,
        ]),
        isHorizontalChannel: false,
      };
    }

    // 1C. Cross-socket or opposite-column ZIF-to-ZIF:
    // Exit into each pin's nearest vertical gutter, bridge cleanly via top or bottom bus tray
    const fromGx =
      zFrom.side === 'center'
        ? getGutterCenterX(to.x >= from.x ? zFrom.socketIndex + 1 : zFrom.socketIndex, boardWidth) +
          (offsets.fromGutterDx ?? 0)
        : zFrom.gutterX + (offsets.fromGutterDx ?? 0);
    const toGx =
      zTo.side === 'center'
        ? getGutterCenterX(from.x >= to.x ? zTo.socketIndex + 1 : zTo.socketIndex, boardWidth) +
          (offsets.toGutterDx ?? 0)
        : zTo.gutterX + (offsets.toGutterDx ?? 0);

    const avgY = (from.y + to.y) * 0.5 + oy * 1.4;
    const useTopBus = avgY < 455;
    const busY = useTopBus ? topBusBaseY : botBusBaseY;

    return {
      points: simplifyOrthogonalPoints([
        from,
        { x: fromGx + ox, y: from.y },
        { x: fromGx + ox, y: busY },
        { x: toGx + ox, y: busY },
        { x: toGx + ox, y: to.y },
        to,
      ]),
      isHorizontalChannel: true,
    };
  }

  // CASE 2: ZIF pin <-> Top Row (Clock, Pulse, 7-Seg Display, Output LEDs)
  if ((zFrom && isTopBank(to)) || (zTo && isTopBank(from))) {
    const busY = topBusBaseY;
    if (zFrom) {
      const gX =
        (zFrom.side === 'center'
          ? getGutterCenterX(to.x >= from.x ? zFrom.socketIndex + 1 : zFrom.socketIndex, boardWidth)
          : zFrom.gutterX) +
        (offsets.fromGutterDx ?? 0) +
        ox;
      const topLegs = buildTopBankDrop(to, busY).reverse();
      return {
        points: simplifyOrthogonalPoints([
          from,
          { x: gX, y: from.y },
          { x: gX, y: busY },
          ...topLegs,
        ]),
        isHorizontalChannel: true,
      };
    } else {
      const zInfo = zTo!;
      const gX =
        (zInfo.side === 'center'
          ? getGutterCenterX(from.x >= to.x ? zInfo.socketIndex + 1 : zInfo.socketIndex, boardWidth)
          : zInfo.gutterX) +
        (offsets.toGutterDx ?? offsets.fromGutterDx ?? 0) +
        ox;
      const topLegs = buildTopBankDrop(from, busY);
      return {
        points: simplifyOrthogonalPoints([
          ...topLegs,
          { x: gX, y: busY },
          { x: gX, y: to.y },
          to,
        ]),
        isHorizontalChannel: true,
      };
    }
  }

  // CASE 3: ZIF pin <-> Bottom Switch Bank
  if ((zFrom && isBottomBank(to)) || (zTo && isBottomBank(from))) {
    const busY = botBusBaseY;
    if (zFrom) {
      const gX =
        (zFrom.side === 'center'
          ? getGutterCenterX(to.x >= from.x ? zFrom.socketIndex + 1 : zFrom.socketIndex, boardWidth)
          : zFrom.gutterX) +
        (offsets.fromGutterDx ?? 0) +
        ox;
      return {
        points: simplifyOrthogonalPoints([
          from,
          { x: gX, y: from.y },
          { x: gX, y: busY },
          { x: to.x, y: busY },
          to,
        ]),
        isHorizontalChannel: true,
      };
    } else {
      const zInfo = zTo!;
      const gX =
        (zInfo.side === 'center'
          ? getGutterCenterX(from.x >= to.x ? zInfo.socketIndex + 1 : zInfo.socketIndex, boardWidth)
          : zInfo.gutterX) +
        (offsets.toGutterDx ?? offsets.fromGutterDx ?? 0) +
        ox;
      return {
        points: simplifyOrthogonalPoints([
          from,
          { x: from.x, y: busY },
          { x: gX, y: busY },
          { x: gX, y: to.y },
          to,
        ]),
        isHorizontalChannel: true,
      };
    }
  }

  // CASE 4: Top Bank <-> Bottom Bank (e.g. Switch straight to LED or Display)
  if ((isTopBank(from) && isBottomBank(to)) || (isBottomBank(from) && isTopBank(to))) {
    const midX = (from.x + to.x) * 0.5;
    // Choose nearest vertical inter-socket gutter so the wire never cuts across an IC body
    let bestGutter = 0;
    let bestDist = Infinity;
    for (let g = 0; g <= 5; g++) {
      const gx = getGutterCenterX(g, boardWidth);
      const d = Math.abs(gx - midX);
      if (d < bestDist) {
        bestDist = d;
        bestGutter = g;
      }
    }
    const gX = getGutterCenterX(bestGutter, boardWidth) + (offsets.fromGutterDx ?? 0) + ox;
    if (isTopBank(from)) {
      const topLegs = buildTopBankDrop(from, topBusBaseY);
      return {
        points: simplifyOrthogonalPoints([
          ...topLegs,
          { x: gX, y: topBusBaseY },
          { x: gX, y: botBusBaseY },
          { x: to.x, y: botBusBaseY },
          to,
        ]),
        isHorizontalChannel: true,
      };
    } else {
      const topLegs = buildTopBankDrop(to, topBusBaseY).reverse();
      return {
        points: simplifyOrthogonalPoints([
          from,
          { x: from.x, y: botBusBaseY },
          { x: gX, y: botBusBaseY },
          { x: gX, y: topBusBaseY },
          ...topLegs,
        ]),
        isHorizontalChannel: true,
      };
    }
  }

  // CASE 5: Same-bank (e.g. Top <-> Top, Bottom <-> Bottom, or live mouse cursor preview)
  if (isTopBank(from) && isTopBank(to)) {
    const topFrom = buildTopBankDrop(from, topBusBaseY);
    const topTo = buildTopBankDrop(to, topBusBaseY).reverse();
    return {
      points: simplifyOrthogonalPoints([...topFrom, ...topTo]),
      isHorizontalChannel: true,
    };
  }
  if (isBottomBank(from) && isBottomBank(to)) {
    return {
      points: simplifyOrthogonalPoints([
        from,
        { x: from.x, y: botBusBaseY },
        { x: to.x, y: botBusBaseY },
        to,
      ]),
      isHorizontalChannel: true,
    };
  }

  // General fallback (e.g. live wiring rubber-band cursor over open board area)
  const midX = Math.round(((from.x + to.x) * 0.5 + ox) * 10) / 10;
  return {
    points: simplifyOrthogonalPoints([
      from,
      { x: midX, y: from.y },
      { x: midX, y: to.y },
      to,
    ]),
    isHorizontalChannel: Math.abs(to.x - from.x) >= Math.abs(to.y - from.y),
  };
}

/**
 * Computes evenly spaced track offsets inside a routing corridor of given usable half-width,
 * ensuring parallel wires never overlap each other.
 */
function assignOrderedTracks(
  entries: Array<{ id: string; sortKey: number }>,
  idealStep: number,
  maxHalfSpan: number
): Map<string, number> {
  const result = new Map<string, number>();
  const n = entries.length;
  if (n === 0) return result;
  if (n === 1) {
    result.set(entries[0].id, 0);
    return result;
  }
  const sorted = [...entries].sort((a, b) => a.sortKey - b.sortKey);
  const step = Math.min(idealStep, (maxHalfSpan * 2) / (n - 1));
  const start = -((n - 1) * step) / 2;
  sorted.forEach((entry, idx) => {
    result.set(entry.id, Math.round((start + idx * step) * 10) / 10);
  });
  return result;
}

/**
 * Batch-routes every wire on the trainer board using deterministic orthogonal channel allocation.
 * Wires sharing a vertical inter-socket gutter or horizontal bus tray are automatically sorted
 * and spread into clean, parallel, non-overlapping PCB ribbon tracks.
 */
export function routeAllWires(
  wires: Array<{
    id: string;
    from: TerminalId;
    to: TerminalId;
    kind: 'patch-cord' | 'jumper';
    controlOffset?: { dx: number; dy: number };
  }>,
  terminalMap: Record<TerminalId, TerminalGeometry>,
  boardWidth: number = BOARD_WIDTH
): Record<string, RoutedWirePath> {
  const gutterBuckets = new Map<number, Array<{ id: string; sortKey: number }>>();
  const topBusEntries: Array<{ id: string; sortKey: number }> = [];
  const botBusEntries: Array<{ id: string; sortKey: number }> = [];
  const ledMidEntries: Array<{ id: string; sortKey: number }> = [];

  const pushBucket = (map: Map<number, Array<{ id: string; sortKey: number }>>, key: number, item: { id: string; sortKey: number }) => {
    const arr = map.get(key);
    if (arr) arr.push(item);
    else map.set(key, [item]);
  };

  const topRow = getTopRowLayout(boardWidth);
  const isTopBank = (p: Point2D) => p.y < 228;
  const isBottomBank = (p: Point2D) => p.y > 655;
  const isRow0Led = (p: Point2D) =>
    p.x >= topRow.leds.x && p.x <= topRow.leds.x + topRow.leds.width && p.y >= 110 && p.y <= 134;

  // Pass 1: Classify every wire into the vertical gutters and horizontal bus trays it traverses
  const meta = new Map<
    string,
    {
      from: Point2D;
      to: Point2D;
      fromGutterKey?: string;
      toGutterKey?: string;
      fromGutterId?: number;
      toGutterId?: number;
      busTray?: 'top' | 'bot';
      usesLedMid?: boolean;
    }
  >();

  for (const w of wires) {
    const fromG = terminalMap[w.from];
    const toG = terminalMap[w.to];
    if (!fromG || !toG) continue;

    const zFrom = getZifPinGutterInfo(fromG, boardWidth);
    const zTo = getZifPinGutterInfo(toG, boardWidth);
    const entry: {
      from: Point2D;
      to: Point2D;
      fromGutterKey?: string;
      toGutterKey?: string;
      fromGutterId?: number;
      toGutterId?: number;
      busTray?: 'top' | 'bot';
      usesLedMid?: boolean;
    } = { from: fromG, to: toG };

    if (isRow0Led(fromG) || isRow0Led(toG)) {
      entry.usesLedMid = true;
      const ledPt = isRow0Led(fromG) ? fromG : toG;
      ledMidEntries.push({ id: w.id, sortKey: ledPt.x });
    }

    if (zFrom && zTo) {
      if (zFrom.socketIndex === zTo.socketIndex && (zFrom.side === 'center' || zTo.side === 'center')) {
        const pinInfo = zFrom.side === 'center' ? zTo : zFrom;
        if (pinInfo.side !== 'center') {
          entry.fromGutterId = pinInfo.gutterId;
          entry.fromGutterKey = `${w.id}:from`;
          pushBucket(gutterBuckets, pinInfo.gutterId, {
            id: entry.fromGutterKey,
            sortKey: Math.min(fromG.y, toG.y),
          });
        }
      } else if (zFrom.side !== 'center' && zTo.side !== 'center' && zFrom.gutterId === zTo.gutterId) {
        if (Math.abs(fromG.y - toG.y) >= 1) {
          entry.fromGutterId = zFrom.gutterId;
          entry.fromGutterKey = `${w.id}:from`;
          // Sort by vertical span so shorter inner connections stay closer to center, avoiding crossings
          pushBucket(gutterBuckets, zFrom.gutterId, {
            id: entry.fromGutterKey,
            sortKey: (fromG.y + toG.y) * 0.5 + (fromG.x < toG.x ? -0.1 : 0.1),
          });
        }
      } else {
        const fGid =
          zFrom.side === 'center'
            ? toG.x >= fromG.x
              ? zFrom.socketIndex + 1
              : zFrom.socketIndex
            : zFrom.gutterId;
        const tGid =
          zTo.side === 'center'
            ? fromG.x >= toG.x
              ? zTo.socketIndex + 1
              : zTo.socketIndex
            : zTo.gutterId;
        entry.fromGutterId = fGid;
        entry.toGutterId = tGid;
        entry.fromGutterKey = `${w.id}:from`;
        entry.toGutterKey = `${w.id}:to`;
        pushBucket(gutterBuckets, fGid, { id: entry.fromGutterKey, sortKey: fromG.y });
        pushBucket(gutterBuckets, tGid, { id: entry.toGutterKey, sortKey: toG.y });

        const avgY = (fromG.y + toG.y) * 0.5 + (w.controlOffset?.dy ?? 0) * 1.4;
        if (avgY < 455) {
          entry.busTray = 'top';
          topBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) * 1000 + Math.abs(toG.x - fromG.x) });
        } else {
          entry.busTray = 'bot';
          botBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) * 1000 + Math.abs(toG.x - fromG.x) });
        }
      }
    } else if ((zFrom && isTopBank(toG)) || (zTo && isTopBank(fromG))) {
      const zInfo = (zFrom ?? zTo)!;
      const otherPt = zFrom ? toG : fromG;
      const zPt = zFrom ? fromG : toG;
      const gid =
        zInfo.side === 'center'
          ? otherPt.x >= zPt.x
            ? zInfo.socketIndex + 1
            : zInfo.socketIndex
          : zInfo.gutterId;
      entry.busTray = 'top';
      topBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) * 1000 + Math.abs(toG.x - fromG.x) });
      if (zFrom) {
        entry.fromGutterId = gid;
        entry.fromGutterKey = `${w.id}:from`;
        pushBucket(gutterBuckets, gid, { id: entry.fromGutterKey, sortKey: zPt.y });
      } else {
        entry.toGutterId = gid;
        entry.toGutterKey = `${w.id}:to`;
        pushBucket(gutterBuckets, gid, { id: entry.toGutterKey, sortKey: zPt.y });
      }
    } else if ((zFrom && isBottomBank(toG)) || (zTo && isBottomBank(fromG))) {
      const zInfo = (zFrom ?? zTo)!;
      const otherPt = zFrom ? toG : fromG;
      const zPt = zFrom ? fromG : toG;
      const gid =
        zInfo.side === 'center'
          ? otherPt.x >= zPt.x
            ? zInfo.socketIndex + 1
            : zInfo.socketIndex
          : zInfo.gutterId;
      entry.busTray = 'bot';
      botBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) * 1000 + Math.abs(toG.x - fromG.x) });
      if (zFrom) {
        entry.fromGutterId = gid;
        entry.fromGutterKey = `${w.id}:from`;
        pushBucket(gutterBuckets, gid, { id: entry.fromGutterKey, sortKey: -zPt.y });
      } else {
        entry.toGutterId = gid;
        entry.toGutterKey = `${w.id}:to`;
        pushBucket(gutterBuckets, gid, { id: entry.toGutterKey, sortKey: -zPt.y });
      }
    } else if (isTopBank(fromG) && isTopBank(toG)) {
      entry.busTray = 'top';
      topBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) });
    } else if (isBottomBank(fromG) && isBottomBank(toG)) {
      entry.busTray = 'bot';
      botBusEntries.push({ id: w.id, sortKey: Math.min(fromG.x, toG.x) });
    }

    meta.set(w.id, entry);
  }

  // Pass 2: Allocate clean parallel tracks inside every gutter and bus tray
  const gutterOffsets = new Map<string, number>();
  for (const [gid, entries] of gutterBuckets.entries()) {
    // Outer gutters (0 and 5) have 16px span; inter-socket alleys (1..4) have 34px span
    const halfSpan = gid === 0 || gid === 5 ? 7 : 15;
    const allocated = assignOrderedTracks(entries, 4.4, halfSpan);
    for (const [k, v] of allocated.entries()) {
      gutterOffsets.set(k, v);
    }
  }

  const topBusOffsets = assignOrderedTracks(topBusEntries, 3.8, 7.5);
  const botBusOffsets = assignOrderedTracks(botBusEntries, 3.8, 7.5);
  const ledMidOffsets = assignOrderedTracks(ledMidEntries, 3.2, 5.5);

  // Pass 3: Generate crisp rounded-corner orthogonal SVG paths
  const out: Record<string, RoutedWirePath> = {};
  for (const w of wires) {
    const m = meta.get(w.id);
    if (!m) continue;
    const ox = w.controlOffset?.dx ?? 0;
    const oy = w.controlOffset?.dy ?? 0;
    const offsets: CorridorOffsets = {
      fromGutterDx: m.fromGutterKey ? gutterOffsets.get(m.fromGutterKey) ?? 0 : 0,
      toGutterDx: m.toGutterKey ? gutterOffsets.get(m.toGutterKey) ?? 0 : 0,
      busDy:
        m.busTray === 'top'
          ? topBusOffsets.get(w.id) ?? 0
          : m.busTray === 'bot'
          ? botBusOffsets.get(w.id) ?? 0
          : 0,
      ledMidDy: m.usesLedMid ? ledMidOffsets.get(w.id) ?? 0 : 0,
    };

    const { points, isHorizontalChannel } = buildOrthogonalWaypoints(
      m.from,
      m.to,
      boardWidth,
      ox,
      oy,
      offsets
    );
    const d = polylineToRoundedPath(points, 6);
    const mid = getPolylineMidpoint(points);
    out[w.id] = {
      d,
      points,
      midX: mid.x,
      midY: mid.y,
      isHorizontalChannel,
    };
  }

  return out;
}

/**
 * Computes a single orthogonal rounded-corner wire path (used for live wiring preview and single-wire helpers).
 */
export function computeWirePath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  _kind: 'patch-cord' | 'jumper',
  indexSeed = 0,
  customOffset?: { dx: number; dy: number },
  existingObstacles?: WireObstacle[],
  boardWidth: number = BOARD_WIDTH
): { d: string; midX: number; midY: number } {
  const ox = customOffset?.dx ?? 0;
  const oy = customOffset?.dy ?? 0;
  const baseLane = indexSeed === 0 ? 0 : ((indexSeed % 7) - 3) * 3.0;

  const evaluateCandidate = (extraShift: number) => {
    const lane = baseLane + extraShift;
    const { points } = buildOrthogonalWaypoints(from, to, boardWidth, ox, oy, {
      fromGutterDx: lane,
      toGutterDx: lane,
      busDy: lane * 0.85,
    });
    const d = polylineToRoundedPath(points, 6);
    const mid = getPolylineMidpoint(points);
    return { d, midX: mid.x, midY: mid.y };
  };

  let best = evaluateCandidate(0);
  if (existingObstacles && existingObstacles.length > 0 && !customOffset) {
    const minDistToObstacles = (cand: { midX: number; midY: number }) =>
      existingObstacles.reduce(
        (min, obs) => Math.min(min, Math.hypot(cand.midX - obs.midX, cand.midY - obs.midY)),
        Infinity
      );

    let bestDist = minDistToObstacles(best);
    if (bestDist < 12) {
      const candidateShifts = [14, -14, 24, -24, 34, -34];
      for (const shift of candidateShifts) {
        const cand = evaluateCandidate(shift);
        const dist = minDistToObstacles(cand);
        if (dist > bestDist) {
          best = cand;
          bestDist = dist;
          if (bestDist >= 14) break;
        }
      }
    }
  }

  return best;
}

/**
 * Computes a gentle, bounded guidance offset from the user's mouse path while routing a patch cord.
 */
export function computeMouseGuidanceOffset(
  from: { x: number; y: number },
  to: { x: number; y: number },
  trail: Array<{ x: number; y: number }>,
  boardWidth: number = BOARD_WIDTH
): { dx: number; dy: number } | undefined {
  if (trail.length < 3) return undefined;
  const chordLen = Math.hypot(to.x - from.x, to.y - from.y);
  if (chordLen < 60) return undefined;

  const midPoints = trail.filter((pt) => {
    const dFrom = Math.hypot(pt.x - from.x, pt.y - from.y);
    const dTo = Math.hypot(pt.x - to.x, pt.y - to.y);
    return dFrom > 32 && dTo > 32;
  });

  if (midPoints.length === 0) return undefined;

  let sumX = 0;
  let sumY = 0;
  for (const pt of midPoints) {
    sumX += pt.x;
    sumY += pt.y;
  }
  const avgX = sumX / midPoints.length;
  const avgY = sumY / midPoints.length;

  const base = computeWirePath(from, to, 'patch-cord', 0, undefined, undefined, boardWidth);
  const rawDx = (avgX - base.midX) * 0.25;
  const rawDy = (avgY - base.midY) * 0.25;

  const dx = Math.round(Math.max(-24, Math.min(24, rawDx)));
  const dy = Math.round(Math.max(-24, Math.min(24, rawDy)));

  if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return undefined;
  return { dx, dy };
}
