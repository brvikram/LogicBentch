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

export const WIRE_COLOR_HEX: Record<
  WireColor,
  {
    stroke: string;
    dark: string;
    highlight: string;
    sheen: string;
    bootDark: string;
    label: string;
  }
> = {
  red: {
    stroke: '#C83B32',
    dark: '#6D1813',
    highlight: '#EA5E55',
    sheen: 'rgba(255, 214, 208, 0.42)',
    bootDark: '#7C1E18',
    label: '+5V (Red)',
  },
  black: {
    stroke: '#363D45',
    dark: '#14171B',
    highlight: '#687482',
    sheen: 'rgba(218, 228, 238, 0.30)',
    bootDark: '#1C2026',
    label: 'GND (Black)',
  },
  yellow: {
    stroke: '#D29B28',
    dark: '#6E4C0B',
    highlight: '#F0BC4D',
    sheen: 'rgba(255, 245, 206, 0.46)',
    bootDark: '#7D570F',
    label: 'Data (Yellow)',
  },
  blue: {
    stroke: '#3674A8',
    dark: '#173A58',
    highlight: '#5CA0D8',
    sheen: 'rgba(212, 236, 255, 0.40)',
    bootDark: '#1C4466',
    label: 'Clock (Blue)',
  },
  green: {
    stroke: '#35885B',
    dark: '#15442B',
    highlight: '#59B582',
    sheen: 'rgba(214, 250, 228, 0.40)',
    bootDark: '#194E32',
    label: 'Signal (Green)',
  },
};

export const ALL_ZIF_SOCKETS: ZIFSocketId[] = ['ZIF1', 'ZIF2', 'ZIF3', 'ZIF4', 'ZIF5'];
export const MAX_BOARD_WIDTH = 2200;

export function getBoardExpandT(boardWidth: number = BOARD_WIDTH): number {
  const safeW = Math.max(1380, boardWidth);
  return Math.max(0, Math.min(1, (safeW - BOARD_WIDTH) / (MAX_BOARD_WIDTH - BOARD_WIDTH)));
}

export interface TopRowLayout {
  expandT: number;
  power: {
    x: number;
    y: number;
    width: number;
    height: number;
    offsetX: number;
    rockerW: number;
    rockerH: number;
  };
  clock: {
    x: number;
    y: number;
    width: number;
    height: number;
    offsetX: number;
    bayW: number;
    clkX: number;
    clkNX: number;
    pulseX: number;
    btnW: number;
    trigW: number;
    scopeX: number;
  };
  display: {
    x: number;
    y: number;
    width: number;
    height: number;
    offsetX: number;
    dividerX: number;
    digitScale: number;
    centerX: number;
    centerY: number;
    leftColX: number;
    rightColX: number;
    sideRowYs: [number, number, number, number];
    bottomRowY: number;
    bottomColXs: [number, number, number, number];
    col1X: number;
    col2X: number;
    pinStartY: number;
    pinStepY: number;
  };
  leds: {
    x: number;
    y: number;
    width: number;
    height: number;
    colStartX: number;
    colStepX: number;
    nibbleGap: number;
    bezelR: number;
    domeR: number;
    row0LedY: number;
    row1LedY: number;
    row0JackY: number;
    row1JackY: number;
  };
  dustbin: {
    x: number;
    y: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
    canScale: number;
  };
}

export function getLedColX(col: number, leds: TopRowLayout['leds']): number {
  return leds.colStartX + col * leds.colStepX + (col >= 4 ? leds.nibbleGap : 0);
}

export function getTopRowLayout(boardWidth: number = BOARD_WIDTH): TopRowLayout {
  const safeW = Math.max(1380, boardWidth);
  const t = getBoardExpandT(safeW);
  const gap = Math.round(12 + t * 5);
  const innerW = safeW - 64;
  const extraPanelW = Math.max(0, innerW - 4 * gap - 1288);
  const y = 46;
  const height = 176;

  const powerW = Math.round(198 + extraPanelW * 0.145);
  const clockW = Math.round(298 + extraPanelW * 0.275);
  const displayW = Math.round(224 + extraPanelW * 0.155);
  const ledsW = Math.round(456 + extraPanelW * 0.345);

  const powerX = 32;
  const clockX = powerX + powerW + gap;
  const displayX = clockX + clockW + gap;
  const ledsX = displayX + displayW + gap;
  const dustbinX = ledsX + ledsW + gap;
  const dustbinW = Math.max(112, safeW - 32 - dustbinX);

  // Power Supply enlarged rocker dimensions
  const rockerW = Math.round(54 + t * 24);
  const rockerH = Math.round(44 + t * 6);

  // Clock & Pulse Generator enlarged tactile controls + balanced oscilloscope bay
  const bayW = Math.round(68 + t * 28);
  const clockRight = clockX + clockW;
  const clkX = Math.round(clockRight - bayW * 0.76);
  const clkNX = Math.round(clockRight - bayW * 0.28);
  const pulseX = Math.round(clockRight - bayW * 0.52);
  const btnW = Math.round(46 + t * 22);
  const trigW = Math.round(88 + t * 44);
  const scopeX =
    clockX +
    8 +
    Math.max(btnW * 3 + Math.round(10 + t * 6), trigW + Math.round(62 + t * 20));

  // Output LEDs: proportionally enlarged bezels, domes & balanced nibble spacing
  const ledPadX = Math.round(32 + t * 14);
  const nibbleGap = Math.round(14 + t * 18);
  const colStartX = ledsX + ledPadX;
  const colStepX = (ledsW - ledPadX * 2 - nibbleGap) / 7;
  const bezelR = Number((10.8 + t * 3.0).toFixed(2));
  const domeR = Number((7.6 + t * 2.2).toFixed(2));
  const row0LedY = Number((82 - t * 1.4).toFixed(1));
  const row1LedY = Number((158 - t * 1.4).toFixed(1));
  const row0JackY = Number((123 + t * 1.4).toFixed(1));
  const row1JackY = Number((199 + t * 1.4).toFixed(1));

  // Centered 7-Segment Display Bay matching real DKT hardware (display window in the middle,
  // a/b/c/d along left column, e/f/g/dp along bottom row, CA + reference jacks along right column)
  const digitScale = Number((0.82 + t * 0.14).toFixed(3));
  const dispCenterX = Math.round(displayX + displayW * 0.5);
  const dispCenterY = 126;
  const sideInset = Math.round(21 + t * 7);
  const leftColX = displayX + sideInset;
  const rightColX = displayX + displayW - sideInset;
  const sideRowYs: [number, number, number, number] = [80, 108, 136, 164];
  const bottomRowY = 201;
  const botSpan = Math.round(displayW * 0.54);
  const botStartX = Math.round(dispCenterX - botSpan * 0.5);
  const botStepX = botSpan / 3;
  const bottomColXs: [number, number, number, number] = [
    Math.round(botStartX),
    Math.round(botStartX + botStepX),
    Math.round(botStartX + botStepX * 2),
    Math.round(botStartX + botStepX * 3),
  ];
  const dividerX = dispCenterX;
  const col1X = leftColX;
  const col2X = rightColX;

  return {
    expandT: t,
    power: {
      x: powerX,
      y,
      width: powerW,
      height,
      offsetX: Math.round((powerW - 198) / 2),
      rockerW,
      rockerH,
    },
    clock: {
      x: clockX,
      y,
      width: clockW,
      height,
      offsetX: Math.round((clockW - 298) / 2),
      bayW,
      clkX,
      clkNX,
      pulseX,
      btnW,
      trigW,
      scopeX,
    },
    display: {
      x: displayX,
      y,
      width: displayW,
      height,
      offsetX: Math.round((displayW - 224) / 2),
      dividerX,
      digitScale,
      centerX: dispCenterX,
      centerY: dispCenterY,
      leftColX,
      rightColX,
      sideRowYs,
      bottomRowY,
      bottomColXs,
      col1X,
      col2X,
      pinStartY: 80,
      pinStepY: 28,
    },
    leds: {
      x: ledsX,
      y,
      width: ledsW,
      height,
      colStartX,
      colStepX,
      nibbleGap,
      bezelR,
      domeR,
      row0LedY,
      row1LedY,
      row0JackY,
      row1JackY,
    },
    dustbin: {
      x: dustbinX,
      y,
      width: dustbinW,
      height,
      centerX: dustbinX + dustbinW / 2,
      centerY: 138,
      canScale: Number((1 + t * 0.24).toFixed(3)),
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
  zifPinStartY: number;
  zifPinStepY: number;
  topScrewY: number;
  bottomScrewY: number;
  pinStartY: number;
  pinStepY: number;
  vccTermId: TerminalId;
  vccX: number;
  vccY: number;
  gndTermId: TerminalId;
  gndX: number;
  gndY: number;
  expandT: number;
}

export function getZifLayout(socketId: ZIFSocketId, boardWidth: number = BOARD_WIDTH): ZifSocketLayout {
  const index = ALL_ZIF_SOCKETS.indexOf(socketId);
  const is24 = socketId === 'ZIF5';
  const safeW = Math.max(1380, boardWidth);
  const innerW = safeW - 64;
  const t = getBoardExpandT(safeW);
  const gap = Math.round((15 + t * 9) * 10) / 10;
  const bonus24 = Math.round(20 + t * 14);
  const w16 = (innerW - 4 * gap - bonus24) / 5;
  const width = is24 ? w16 + bonus24 : w16;
  const baseX = 32 + index * (w16 + gap);
  const topY = 234;
  const height = 422;

  // Outer blue banana jack columns (keep exact coordinates for all existing wire routing)
  const pinStartY = is24 ? 301 : 310;
  const pinStepY = is24 ? 27.2 : 39.5;

  // Compact, realistically proportioned Textool ZIF socket centered in the middle of the bay
  // with top & bottom centerline mounting screws between +5V / ZIF and ZIF / GND
  const cradleTopY = is24 ? 338 : 352;
  const cradleH = is24 ? 220 : 192;
  const rows = is24 ? 12 : 8;
  const zifPinStepY = is24 ? 15.6 : 20.8;
  const zifPinSpan = (rows - 1) * zifPinStepY;
  const zifPinStartY = Number((cradleTopY + (cradleH - zifPinSpan) / 2).toFixed(2));
  const topScrewY = is24 ? 316 : 324;
  const bottomScrewY = is24 ? 580 : 572;

  const termInset = Math.round(18 + t * 6);
  const bodyW = Math.round((is24 ? 76 : 68) + t * 24);
  const bodyX = baseX + (width - bodyW) / 2;

  return {
    socketId,
    index,
    maxPins: is24 ? 24 : 16,
    rows,
    baseX,
    width,
    gap,
    topY,
    height,
    leftTermX: baseX + termInset,
    rightTermX: baseX + width - termInset,
    bodyX,
    bodyW,
    cradleTopY,
    cradleH,
    zifPinStartY,
    zifPinStepY,
    topScrewY,
    bottomScrewY,
    pinStartY,
    pinStepY,
    vccTermId: `PWR:+5V:${index}`,
    vccX: baseX + width / 2,
    vccY: topY + 35,
    gndTermId: `PWR:GND:${index}`,
    gndX: baseX + width / 2,
    gndY: topY + height - 22,
    expandT: t,
  };
}

export const DUSTBIN_LAYOUT = getTopRowLayout(BOARD_WIDTH).dustbin;

export function getSwitchX(index: number, boardWidth: number = BOARD_WIDTH): number {
  const safeW = Math.max(1380, boardWidth);
  const t = getBoardExpandT(safeW);
  const startX = Math.round(66 + t * 16);
  const endX = safeW - startX;
  const nibbleGap = Math.round(12 + t * 20);
  const step = (endX - startX - 3 * nibbleGap) / 15;
  const nibbleIdx = Math.floor(index / 4);
  return startX + index * step + nibbleIdx * nibbleGap;
}

export function buildTerminalRegistry(boardWidth: number = BOARD_WIDTH): Record<TerminalId, TerminalGeometry> {
  const map: Record<TerminalId, TerminalGeometry> = {};
  const topRow = getTopRowLayout(boardWidth);
  const t = topRow.expandT;
  const add = (term: TerminalGeometry) => {
    map[term.id] = term;
  };

  // Clock & Pulse terminals anchored cleanly to the right terminal bay of the Clock panel
  const clkR = Number((8.0 + t * 1.8).toFixed(2));
  add({ id: 'CLK:OUT', x: topRow.clock.clkX, y: 108, label: 'CLK OUT', group: 'clock', radius: clkR });
  add({ id: 'CLK:OUT_N', x: topRow.clock.clkNX, y: 108, label: '~CLK OUT', group: 'clock', radius: clkR });
  add({ id: 'PULSE:OUT', x: topRow.clock.pulseX, y: 186, label: 'PULSE OUT', group: 'pulse', radius: clkR });

  // Centered Onboard 7-Segment Display (DISP1):
  // Left vertical column: a, b, c, d
  // Bottom horizontal row: e, f, g, dp
  // Top-right jack: CA (+5V Common Anode)
  const dispR = Number((7.0 + t * 1.8).toFixed(2));
  const leftSegs = ['a', 'b', 'c', 'd'] as const;
  leftSegs.forEach((seg, idx) => {
    add({
      id: `DISP1:${seg}`,
      x: topRow.display.leftColX,
      y: topRow.display.sideRowYs[idx],
      label: `DISP1 ${seg}`,
      group: 'display',
      radius: dispR,
    });
  });
  const bottomSegs = ['e', 'f', 'g', 'dp'] as const;
  bottomSegs.forEach((seg, idx) => {
    add({
      id: `DISP1:${seg}`,
      x: topRow.display.bottomColXs[idx],
      y: topRow.display.bottomRowY,
      label: `DISP1 ${seg}`,
      group: 'display',
      radius: dispR,
    });
  });
  add({
    id: 'DISP1:CA',
    x: topRow.display.rightColX,
    y: topRow.display.sideRowYs[0],
    label: 'DISP1 CA (+5V)',
    group: 'display',
    radius: dispR,
  });

  // 16 Output LEDs (2 rows of 8 with 4-bit nibble grouping — terminal below label plate)
  const ledJackR = Number((7.5 + t * 2.0).toFixed(2));
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    add({
      id: `LED:${i}`,
      x: getLedColX(col, topRow.leds),
      y: row === 0 ? topRow.leds.row0JackY : topRow.leds.row1JackY,
      label: `OUT ${i}`,
      group: 'led',
      radius: ledJackR,
    });
  }

  // 5 ZIF Sockets: ZIF1..ZIF4 (16-pin) and ZIF5 (24-pin RAM)
  const pwrR = Number((8.5 + t * 1.9).toFixed(2));
  for (const sock of ALL_ZIF_SOCKETS) {
    const layout = getZifLayout(sock, boardWidth);
    const pinR = Number(((layout.maxPins === 24 ? 6.8 : 7.4) + t * 2.0).toFixed(2));

    add({
      id: layout.vccTermId,
      x: layout.vccX,
      y: layout.vccY,
      label: `+5V (${layout.index + 1})`,
      group: 'power',
      radius: pwrR,
      socketId: sock,
    });
    add({
      id: layout.gndTermId,
      x: layout.gndX,
      y: layout.gndY,
      label: `GND (${layout.index + 1})`,
      group: 'power',
      radius: pwrR,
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
        radius: pinR,
        socketId: sock,
        socketPin: leftPin,
      });
      add({
        id: `${sock}:${rightPin}`,
        x: layout.rightTermX,
        y,
        label: `${sock} Pin ${rightPin}`,
        group: 'zif',
        radius: pinR,
        socketId: sock,
        socketPin: rightPin,
      });
    }
  }

  // 16 Input Switches along bottom bank (4-bit nibble grouped)
  const swJackR = Number((8.0 + t * 2.0).toFixed(2));
  for (let i = 0; i < 16; i++) {
    add({
      id: `SW:${i}`,
      x: getSwitchX(i, boardWidth),
      y: 702,
      label: `IN ${i} (SW${i})`,
      group: 'switch',
      radius: swJackR,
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
  sampledPoints: Point2D[];
  midX: number;
  midY: number;
  isHorizontalChannel: boolean;
  fanDx?: number;
  fanDy?: number;
}

interface ZifPinGutterInfo {
  socketIndex: number;
  side: 'left' | 'right' | 'center';
  gutterId: number; // 0..5 (0 = left of ZIF1, 1..4 = inter-socket alleys, 5 = right of ZIF5)
  gutterX: number;
}

function getGutterCenterX(gutterId: number, boardWidth: number): number {
  const first = getZifLayout('ZIF1', boardWidth);
  if (gutterId <= 0) {
    return Math.max(22, first.baseX - 4);
  }
  if (gutterId >= 5) {
    const last = getZifLayout('ZIF5', boardWidth);
    return Math.min(boardWidth - 22, last.baseX + last.width + 4);
  }
  // Exact center of inter-socket alley between socket (gutterId - 1) and socket (gutterId)
  const leftSock = getZifLayout(ALL_ZIF_SOCKETS[gutterId - 1], boardWidth);
  const rightSock = getZifLayout(ALL_ZIF_SOCKETS[gutterId], boardWidth);
  return (leftSock.baseX + leftSock.width + rightSock.baseX) * 0.5;
}

function getZifPinGutterInfo(
  p: Point2D,
  boardWidth: number = BOARD_WIDTH
): ZifPinGutterInfo | null {
  if (p.y < 245 || p.y > 654) return null;
  let matchedLayout = getZifLayout('ZIF1', boardWidth);
  let bestDist = Infinity;
  for (const sockId of ALL_ZIF_SOCKETS) {
    const lay = getZifLayout(sockId, boardWidth);
    const center = lay.baseX + lay.width * 0.5;
    if (p.x >= lay.baseX - 8 && p.x <= lay.baseX + lay.width + 8) {
      matchedLayout = lay;
      break;
    }
    const d = Math.abs(p.x - center);
    if (d < bestDist) {
      bestDist = d;
      matchedLayout = lay;
    }
  }
  const { index: socketIndex, baseX, width } = matchedLayout;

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

/**
 * Samples a cubic Bezier curve B(t) from p0 to p3 with control points c1, c2
 * into evenly spaced parameter points (including p0 at t=0 and p3 at t=1).
 */
function sampleCubicBezier(
  p0: Point2D,
  c1: Point2D,
  c2: Point2D,
  p3: Point2D,
  steps = 24
): Point2D[] {
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const out: Point2D[] = [{ x: round1(p0.x), y: round1(p0.y) }];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * c1.x +
      3 * mt * t * t * c2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * c1.y +
      3 * mt * t * t * c2.y +
      t * t * t * p3.y;
    out.push({ x: round1(x), y: round1(y) });
  }
  return out;
}

/**
 * Finds the curve parameter t in [0, 1] along a sampled cubic Bezier cord closest to a given SVG point,
 * and returns the exact 1:1 cursor-to-apex sensitivity scale 1 / max(0.28, 4 * t * (1 - t))
 * so grabbing and dragging a patch cord from ANY point along its length bends the cord 1:1 right under the cursor.
 */
export function getPatchCordGrabScale(
  sampledPoints: Point2D[],
  clickPt: Point2D
): number {
  if (sampledPoints.length < 2) return 1;
  let bestIdx = Math.floor(sampledPoints.length / 2);
  let bestDist = Infinity;
  for (let i = 0; i < sampledPoints.length; i++) {
    const d = Math.hypot(sampledPoints[i].x - clickPt.x, sampledPoints[i].y - clickPt.y);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const t = bestIdx / (sampledPoints.length - 1);
  // At t = 0.5 (midpoint), 4*t*(1-t) = 1.0. Nearer the ends, scale up smoothly so the grabbed point tracks 1:1.
  const influence = Math.max(0.28, 4 * t * (1 - t));
  return 1 / influence;
}

/**
 * Legacy helper preserved for polyline-to-bezier conversion.
 */
export function polylineToPatchCordPath(
  rawPoints: Point2D[],
  kind: 'patch-cord' | 'jumper' = 'patch-cord'
): { d: string; mid: Point2D; sampledPoints: Point2D[] } {
  if (rawPoints.length === 0) return { d: '', mid: { x: 0, y: 0 }, sampledPoints: [] };
  if (rawPoints.length === 1) {
    return {
      d: `M ${rawPoints[0].x} ${rawPoints[0].y}`,
      mid: rawPoints[0],
      sampledPoints: [rawPoints[0]],
    };
  }
  const p0 = rawPoints[0];
  const p3 = rawPoints[rawPoints.length - 1];
  const built = buildFlexiblePatchCordCurve(p0, p3, kind, 0, 0, 0, 0, BOARD_WIDTH);
  return {
    d: built.d,
    mid: { x: built.midX, y: built.midY },
    sampledPoints: built.sampledPoints,
  };
}

/**
 * Exact segment-vs-AABB intersection check so marquee selection hits curved patch cords accurately.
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
    if (Math.abs(p.x - q.x) < 1 || Math.abs(p.y - q.y) < 1) {
      return true;
    }
    for (let s = 1; s < 16; s++) {
      const t = s / 16;
      const sx = p.x + (q.x - p.x) * t;
      const sy = p.y + (q.y - p.y) * t;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return true;
    }
  }
  return false;
}

/**
 * Computes the physical banana-plug lead-out vector for a terminal so patch cords exit
 * naturally away from pin columns, IC bodies, Row 1 LEDs, and switch toggle levers.
 */
function getTerminalLeadOut(
  pt: Point2D,
  otherPt: Point2D,
  zInfo: ZifPinGutterInfo | null,
  topRow: ReturnType<typeof getTopRowLayout>,
  isRow0LedPt: boolean
): Point2D {
  const dist = Math.hypot(otherPt.x - pt.x, otherPt.y - pt.y);
  const scale = Math.min(1, Math.max(0.45, dist / 95));

  if (zInfo) {
    if (zInfo.side === 'left') {
      return { x: -24 * scale, y: 10 * scale };
    }
    if (zInfo.side === 'right') {
      return { x: 24 * scale, y: 10 * scale };
    }
    const dirX = otherPt.x >= pt.x ? 1 : -1;
    const dirY = pt.y < 320 ? -8 : 12;
    return { x: dirX * 22 * scale, y: dirY * scale };
  }

  // Bottom switch terminals (SW0..SW15 at y = 702): exit upward into the lower corridor above toggle labels
  if (pt.y > 668) {
    return { x: 0, y: -32 * scale };
  }

  // Row 0 LEDs (LED:0..LED:7 at y = 123): exit downward-left through inter-column gap around Row 1 LEDs
  if (isRow0LedPt && otherPt.y > 145) {
    return { x: -topRow.leds.colStepX * 0.46 * scale, y: 24 * scale };
  }

  // Split 7-Segment Display vertical pin columns: exit cleanly downward-right away from the recessed LED digit
  const isDisplayPin =
    pt.x >= topRow.display.x + 94 &&
    pt.x <= topRow.display.x + topRow.display.width &&
    pt.y >= 72 &&
    pt.y <= 212;
  if (isDisplayPin) {
    return { x: 12 * scale, y: 24 * scale };
  }

  // Top-row modules (Clock, Pulse, Row 1 LEDs): exit downward with gravity
  if (pt.y < 230) {
    return { x: 0, y: 24 * scale };
  }

  return { x: 0, y: 14 * scale };
}

/**
 * Core physical silicone patch-cord curve generator.
 * Produces a single continuous cubic Bezier curve `M P0 C C1, C2, P3` that:
 * 1. Exits each terminal along its physical banana-plug lead-out vector so cords never cut
 *    diagonally across adjacent pin columns or droop over switch toggle labels.
 * 2. Connects terminals directly with realistic gravity catenary drape, outward side-arching
 *    on vertical/same-alley connections, and perpendicular parallel bundle fan-out.
 * 3. Passes EXACTLY through the 2D apex M = M0 + (ox, oy) at t = 0.5 with zero channel clamping,
 *    allowing the user to grab and bend the cord anywhere across the entire trainer board.
 */
function buildFlexiblePatchCordCurve(
  from: Point2D,
  to: Point2D,
  kind: 'patch-cord' | 'jumper',
  ox: number,
  oy: number,
  fanDx: number,
  fanDy: number,
  boardWidth: number
): RoutedWirePath {
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const chordMidX = (from.x + to.x) * 0.5;
  const chordMidY = (from.y + to.y) * 0.5;

  const zFrom = getZifPinGutterInfo(from, boardWidth);
  const zTo = getZifPinGutterInfo(to, boardWidth);
  const topRow = getTopRowLayout(boardWidth);
  const isRow0Led = (p: Point2D) =>
    p.x >= topRow.leds.x && p.x <= topRow.leds.x + topRow.leds.width && p.y >= 110 && p.y <= 134;

  const fromIsRow0 = isRow0Led(from);
  const toIsRow0 = isRow0Led(to);

  const leadFrom = getTerminalLeadOut(from, to, zFrom, topRow, fromIsRow0);
  const leadTo = getTerminalLeadOut(to, from, zTo, topRow, toIsRow0);

  let baseMidX = chordMidX + (leadFrom.x + leadTo.x) * 0.35 + fanDx;
  let baseMidY = chordMidY + (leadFrom.y + leadTo.y) * 0.35 + fanDy;

  // 1. Same inter-socket vertical alley (same column on a ZIF socket or facing columns across an alley)
  if (
    zFrom &&
    zTo &&
    zFrom.side !== 'center' &&
    zTo.side !== 'center' &&
    zFrom.gutterId === zTo.gutterId
  ) {
    if (zFrom.side === zTo.side) {
      const alleyBow = zFrom.side === 'left' ? -8 : 8;
      baseMidX = zFrom.gutterX + alleyBow + fanDx;
    } else {
      baseMidX = zFrom.gutterX + fanDx;
    }
    const verticalSlack = Math.min(20, Math.max(6, dist * 0.085));
    baseMidY = chordMidY + verticalSlack + fanDy * 0.35;
  }
  // 2. Same socket power rail (+5V or GND) to a pin on that same socket: arch outward into the pin's alley
  else if (
    zFrom &&
    zTo &&
    zFrom.socketIndex === zTo.socketIndex &&
    (zFrom.side === 'center' || zTo.side === 'center')
  ) {
    const pinInfo = zFrom.side === 'center' ? zTo : zFrom;
    const outwardX =
      pinInfo.side === 'left'
        ? pinInfo.gutterX - 4
        : pinInfo.side === 'right'
        ? pinInfo.gutterX + 4
        : chordMidX + 26;
    baseMidX = outwardX + fanDx;
    baseMidY = chordMidY + (leadFrom.y + leadTo.y) * 0.25 + fanDy * 0.4;
  }
  // 3. Nearly vertical connection elsewhere on the board: gentle outward side-arch so cord doesn't obscure jacks
  else if (Math.abs(dx) < 55 && Math.abs(dy) > 24) {
    const archDir =
      Math.abs(leadFrom.x + leadTo.x) > 4
        ? Math.sign(leadFrom.x + leadTo.x)
        : chordMidX < boardWidth * 0.5
        ? -1
        : 1;
    const sideArch = Math.min(34, Math.max(18, Math.abs(dy) * 0.14));
    baseMidX = chordMidX + archDir * sideArch + fanDx;
    baseMidY = chordMidY + Math.min(18, dist * 0.06) + fanDy;
  }
  // 4. General horizontal or diagonal patch cord span: natural physical catenary gravity sag
  else {
    const sagFactor = kind === 'jumper' ? 0.105 : 0.14;
    const gravitySag = Math.min(
      56,
      Math.max(14, dist * sagFactor + Math.abs(dx) * 0.03)
    );
    baseMidX = chordMidX + (leadFrom.x + leadTo.x) * 0.35 + fanDx;
    baseMidY = chordMidY + gravitySag + (leadFrom.y + leadTo.y) * 0.35 + fanDy;
  }

  // 5. Smooth inter-column sweep when connecting a Row 0 LED nearly vertically downward
  if ((fromIsRow0 || toIsRow0) && Math.max(from.y, to.y) > 145) {
    const ledPt = fromIsRow0 ? from : to;
    const otherPt = fromIsRow0 ? to : from;
    if (Math.abs(otherPt.x - ledPt.x) < 95) {
      baseMidX = ledPt.x - topRow.leds.colStepX * 0.68 + fanDx;
    }
  }

  // 6. Keep default unbent switch cords draped cleanly inside the lower switch apron above toggle labels (y <= 662)
  const touchesBottomSwitch = from.y > 660 || to.y > 660;
  if (touchesBottomSwitch && Math.min(from.y, to.y) < 650) {
    baseMidY = Math.min(662, baseMidY);
  }

  // Apply user's free-form drag offset (ox, oy) directly to the curve apex M with zero confinement
  const midX = round1(baseMidX + ox);
  const midY = round1(baseMidY + oy);

  // Solve control point center A = (C1 + C2)/2 so B(0.5) === M identically:
  // B(0.5) = 0.25 * chordMid + 0.75 * A = M  ==>  A = (4 * M - chordMid) / 3
  const ax = (4 * midX - chordMidX) / 3;
  const ay = (4 * midY - chordMidY) / 3;

  // Dynamic Physical-Wire Curvature Adjustment during dragging:
  // In a cubic Bezier curve with (C1 + C2)/2 = A = (4*M - chordMid)/3 and (C2 - C1)/2 = T:
  //   1. B(0.5) === M identically for ANY vector T.
  //   2. The actual curve derivative at the apex M is B'(0.5) = 0.75 * dP + 1.5 * T,
  //      which solves to:  T = (2/3) * B'(0.5) - 0.5 * dP.
  // When the user drags the cord, we align B'(0.5) with the unit bisector flow (u1 + u2) of
  // P0 -> M -> P3 scaled by the harmonic leg span 2*d0*d3/(d0+d3), eliminating S-hooks and
  // terminal overshoots when dragging near or past any socket.
  const restTx = dx * 0.23 + (leadTo.x - leadFrom.x) * 0.5;
  const restTy = dy * 0.23 + (leadTo.y - leadFrom.y) * 0.5;
  let tx = restTx;
  let ty = restTy;

  const dragDist = Math.hypot(ox, oy);
  if (dragDist > 0.5) {
    const v0x = midX - from.x;
    const v0y = midY - from.y;
    const d0 = Math.max(1, Math.hypot(v0x, v0y));
    const v3x = to.x - midX;
    const v3y = to.y - midY;
    const d3 = Math.max(1, Math.hypot(v3x, v3y));

    // Unit bisector flow u1 + u2 along P0 -> M -> P3
    const u1x = v0x / d0;
    const u1y = v0y / d0;
    const u2x = v3x / d3;
    const u2y = v3y / d3;
    let bx = u1x + u2x;
    let by = u1y + u2y;
    const bLen = Math.hypot(bx, by);
    if (bLen > 0.04) {
      bx /= bLen;
      by /= bLen;
    } else if (dist > 1) {
      bx = dx / dist;
      by = dy / dist;
    } else {
      bx = 1;
      by = 0;
    }

    // Harmonic leg span naturally widens on perpendicular arches and tightens near terminals
    const harmonicLeg = (2 * d0 * d3) / (d0 + d3);
    const stretchBonus = Math.min(140, dragDist * 0.28);
    const apexSpeed = Math.max(48, harmonicLeg * 2.15 + stretchBonus);
    const targetVx = bx * apexSpeed;
    const targetVy = by * apexSpeed;

    // Solve T_target = (2/3) * B'(0.5) - 0.5 * dP + terminal strain-relief bias
    const strainBiasX = (leadTo.x - leadFrom.x) * 0.25;
    const strainBiasY = (leadTo.y - leadFrom.y) * 0.25;
    const targetTx = (2 / 3) * targetVx - 0.5 * dx + strainBiasX;
    const targetTy = (2 / 3) * targetVy - 0.5 * dy + strainBiasY;

    const blend = Math.min(1, dragDist / 48);
    tx = (1 - blend) * restTx + blend * targetTx;
    ty = (1 - blend) * restTy + blend * targetTy;
  }

  const c1: Point2D = {
    x: round1(ax - tx),
    y: round1(ay - ty),
  };
  const c2: Point2D = {
    x: round1(ax + tx),
    y: round1(ay + ty),
  };
  const p0: Point2D = { x: round1(from.x), y: round1(from.y) };
  const p3: Point2D = { x: round1(to.x), y: round1(to.y) };
  const midPt: Point2D = { x: midX, y: midY };

  const d = `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p3.x} ${p3.y}`;
  const sampledPoints = sampleCubicBezier(p0, c1, c2, p3, 24);
  const points: Point2D[] = [p0, c1, midPt, c2, p3];

  return {
    d,
    points,
    sampledPoints,
    midX,
    midY,
    isHorizontalChannel: Math.abs(dx) >= Math.abs(dy),
    fanDx,
    fanDy,
  };
}

/**
 * O(1) incremental single-wire re-router used during active 60fps wire dragging.
 * Preserves the wire's allocated bundle fan offset (fanDx, fanDy) while recomputing only
 * the dragged wire's dynamic Bezier curve.
 */
export function rerouteDraggedWire(
  from: Point2D,
  to: Point2D,
  kind: 'patch-cord' | 'jumper',
  ox: number,
  oy: number,
  existingRouted?: RoutedWirePath,
  boardWidth: number = BOARD_WIDTH
): RoutedWirePath {
  const hasManualOffset = Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5;
  const fanDx = hasManualOffset ? 0 : (existingRouted?.fanDx ?? 0);
  const fanDy = hasManualOffset ? 0 : (existingRouted?.fanDy ?? 0);
  return buildFlexiblePatchCordCurve(from, to, kind, ox, oy, fanDx, fanDy, boardWidth);
}

/**
 * Fast 2D interior segment intersection test between two sampled Bezier polylines.
 * Excludes the terminal end segments (indices 0 and length-2) so wires sharing a pin jack
 * are not counted as crossing in the interior.
 */
export function countInteriorBezierCrossings(ptsA: Point2D[], ptsB: Point2D[]): number {
  if (ptsA.length < 4 || ptsB.length < 4) return 0;
  let crossings = 0;

  const ccw = (p1: Point2D, p2: Point2D, p3: Point2D) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);

  for (let i = 1; i < ptsA.length - 2; i++) {
    const a1 = ptsA[i];
    const a2 = ptsA[i + 1];
    const aMinX = Math.min(a1.x, a2.x);
    const aMaxX = Math.max(a1.x, a2.x);
    const aMinY = Math.min(a1.y, a2.y);
    const aMaxY = Math.max(a1.y, a2.y);

    for (let j = 1; j < ptsB.length - 2; j++) {
      const b1 = ptsB[j];
      const b2 = ptsB[j + 1];
      if (
        Math.max(b1.x, b2.x) < aMinX ||
        Math.min(b1.x, b2.x) > aMaxX ||
        Math.max(b1.y, b2.y) < aMinY ||
        Math.min(b1.y, b2.y) > aMaxY
      ) {
        continue;
      }
      if (ccw(a1, b1, b2) !== ccw(a2, b1, b2) && ccw(a1, a2, b1) !== ccw(a1, a2, b2)) {
        crossings++;
      }
    }
  }
  return crossings;
}

/**
 * Minimum interior Euclidean clearance between two sampled Bezier curves (t in [0.25, 0.75]).
 */
function minInteriorClearance(ptsA: Point2D[], ptsB: Point2D[]): number {
  const startA = Math.max(1, Math.floor(ptsA.length * 0.25));
  const endA = Math.min(ptsA.length - 2, Math.ceil(ptsA.length * 0.75));
  const startB = Math.max(1, Math.floor(ptsB.length * 0.25));
  const endB = Math.min(ptsB.length - 2, Math.ceil(ptsB.length * 0.75));
  let minD = Infinity;
  for (let i = startA; i <= endA; i++) {
    const pa = ptsA[i];
    for (let j = startB; j <= endB; j++) {
      const pb = ptsB[j];
      const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

/**
 * Computes evenly spaced track offsets inside a bundle of parallel cords so they fan out cleanly.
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
 * Refines track assignments within a bundle bucket using a fast 2-opt pairwise untangling pass
 * that swaps track offsets whenever doing so reduces interior Bezier crossings or separates
 * colliding cable mid-spans.
 */
function optimizeBucketTrackCrossings(
  entries: Array<{
    id: string;
    fromG: Point2D;
    toG: Point2D;
    kind: 'patch-cord' | 'jumper';
    nx: number;
    ny: number;
    hasCustomOffset: boolean;
  }>,
  allocated: Map<string, number>,
  boardWidth: number
): void {
  const unbent = entries.filter((e) => !e.hasCustomOffset);
  if (unbent.length < 2 || unbent.length > 18) return;

  const sampleForTrack = (e: (typeof unbent)[number], trackOffset: number): Point2D[] => {
    const fanDx = Math.round(trackOffset * e.nx * 10) / 10;
    const fanDy = Math.round(trackOffset * e.ny * 10) / 10;
    const curved = buildFlexiblePatchCordCurve(
      e.fromG,
      e.toG,
      e.kind,
      0,
      0,
      fanDx,
      fanDy,
      boardWidth
    );
    // Downsample 25 points (0..24) to 9 coarse points (every 3rd sample) for sub-0.1ms crossing checks
    const coarse: Point2D[] = [];
    for (let i = 0; i < curved.sampledPoints.length; i += 3) {
      coarse.push(curved.sampledPoints[i]);
    }
    return coarse;
  };

  const cache = new Map<string, Point2D[]>();
  for (const e of unbent) {
    cache.set(e.id, sampleForTrack(e, allocated.get(e.id) ?? 0));
  }

  for (let pass = 0; pass < 2; pass++) {
    let improved = false;
    for (let i = 0; i < unbent.length; i++) {
      for (let j = i + 1; j < unbent.length; j++) {
        const ei = unbent[i];
        const ej = unbent[j];
        const si = allocated.get(ei.id) ?? 0;
        const sj = allocated.get(ej.id) ?? 0;
        if (Math.abs(si - sj) < 0.5) continue;

        const ptsI = cache.get(ei.id)!;
        const ptsJ = cache.get(ej.id)!;
        const currCross = countInteriorBezierCrossings(ptsI, ptsJ);
        const currClear = minInteriorClearance(ptsI, ptsJ);
        if (currCross === 0 && currClear >= 6.8) continue;

        const swappedI = sampleForTrack(ei, sj);
        const swappedJ = sampleForTrack(ej, si);
        const nextCross = countInteriorBezierCrossings(swappedI, swappedJ);
        const nextClear = minInteriorClearance(swappedI, swappedJ);

        const reducesCrossings = nextCross < currCross;
        const improvesCrowding =
          nextCross === currCross && currClear < 6.8 && nextClear > currClear + 1.4;

        if (reducesCrossings || improvesCrowding) {
          allocated.set(ei.id, sj);
          allocated.set(ej.id, si);
          cache.set(ei.id, swappedI);
          cache.set(ej.id, swappedJ);
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
}

/**
 * Batch-routes every patch cord on the trainer board as a real-world continuous flexible silicone cable.
 * Parallel cords sharing an inter-socket alley or cross-board span automatically fan out along their
 * true perpendicular normal into concentric non-crossing arcs, run a 2-opt crossing-minimization pass,
 * and allow every cord to be grabbed from anywhere and bent freely across the board.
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
  interface BucketEntry {
    id: string;
    sortKey: number;
    fromG: Point2D;
    toG: Point2D;
    kind: 'patch-cord' | 'jumper';
    nx: number;
    ny: number;
    hasCustomOffset: boolean;
  }

  const gutterBuckets = new Map<number, BucketEntry[]>();
  const spanBuckets = new Map<string, BucketEntry[]>();
  const wireNormalMap = new Map<string, { nx: number; ny: number }>();

  for (const w of wires) {
    const fromG = terminalMap[w.from];
    const toG = terminalMap[w.to];
    if (!fromG || !toG) continue;

    const hasCustomOffset = w.controlOffset !== undefined;
    // Manually bent patch cords are locked strictly to their own two terminals + controlOffset
    // (fan = 0) so connecting, removing, or bending any other probe NEVER shifts their path.
    if (hasCustomOffset) continue;

    const zFrom = getZifPinGutterInfo(fromG, boardWidth);
    const zTo = getZifPinGutterInfo(toG, boardWidth);

    // Same inter-socket vertical alley or same-socket power rail
    if (
      zFrom &&
      zTo &&
      ((zFrom.side !== 'center' && zTo.side !== 'center' && zFrom.gutterId === zTo.gutterId) ||
        (zFrom.socketIndex === zTo.socketIndex && (zFrom.side === 'center' || zTo.side === 'center')))
    ) {
      const pinInfo = zFrom.side === 'center' ? zTo : zFrom;
      const gid = pinInfo.side === 'center' ? zFrom.socketIndex : pinInfo.gutterId;
      const entry: BucketEntry = {
        id: w.id,
        sortKey: (fromG.y + toG.y) * 0.5 + (fromG.x < toG.x ? -0.1 : 0.1),
        fromG,
        toG,
        kind: w.kind,
        nx: 1,
        ny: 0.35,
        hasCustomOffset,
      };
      wireNormalMap.set(w.id, { nx: 1, ny: 0.35 });
      const arr = gutterBuckets.get(gid);
      if (arr) arr.push(entry);
      else gutterBuckets.set(gid, [entry]);
    } else {
      // Orient chord left-to-right so downward perpendicular normal n_down = (-uy, ux) has ny >= 0
      const leftPt = fromG.x <= toG.x ? fromG : toG;
      const rightPt = fromG.x <= toG.x ? toG : fromG;
      const cdx = rightPt.x - leftPt.x;
      const cdy = rightPt.y - leftPt.y;
      const cLen = Math.max(1, Math.hypot(cdx, cdy));
      const ux = cdx / cLen;
      const uy = cdy / cLen;
      const nx = -uy;
      const ny = ux;

      const avgY = (fromG.y + toG.y) * 0.5;
      const avgX = (fromG.x + toG.x) * 0.5;
      const slopeZone = uy > 0.22 ? 'downRight' : uy < -0.22 ? 'upRight' : 'flat';
      const yZone = avgY < 320 ? 'upper' : avgY > 515 ? 'lower' : 'mid';
      const bucketKey = `${yZone}:${slopeZone}`;

      // Project midpoint onto the downward perpendicular normal so parallel diagonal cords sort in true concentric order
      const perpCoord = avgX * nx + avgY * ny;
      const entry: BucketEntry = {
        id: w.id,
        sortKey: perpCoord,
        fromG,
        toG,
        kind: w.kind,
        nx,
        ny,
        hasCustomOffset,
      };
      wireNormalMap.set(w.id, { nx, ny });
      const arr = spanBuckets.get(bucketKey);
      if (arr) arr.push(entry);
      else spanBuckets.set(bucketKey, [entry]);
    }
  }

  const fanDxMap = new Map<string, number>();
  const fanDyMap = new Map<string, number>();

  for (const [gid, entries] of gutterBuckets.entries()) {
    const halfSpan = gid === 0 || gid === 5 ? 10 : 17;
    const allocated = assignOrderedTracks(entries, 6.2, halfSpan);
    optimizeBucketTrackCrossings(entries, allocated, boardWidth);
    for (const [id, offset] of allocated.entries()) {
      fanDxMap.set(id, offset);
      fanDyMap.set(id, Math.round(offset * 0.35 * 10) / 10);
    }
  }

  for (const [, entries] of spanBuckets.entries()) {
    const allocated = assignOrderedTracks(entries, 9.5, 32);
    optimizeBucketTrackCrossings(entries, allocated, boardWidth);
    for (const entry of entries) {
      const s = allocated.get(entry.id) ?? 0;
      fanDxMap.set(entry.id, Math.round(s * entry.nx * 10) / 10);
      fanDyMap.set(entry.id, Math.round(s * entry.ny * 10) / 10);
    }
  }

  const out: Record<string, RoutedWirePath> = {};
  const placedUnbentMidpoints: Array<{ x: number; y: number }> = [];

  for (const w of wires) {
    const fromG = terminalMap[w.from];
    const toG = terminalMap[w.to];
    if (!fromG || !toG) continue;

    const isUnbent = w.controlOffset === undefined;
    const ox = w.controlOffset?.dx ?? 0;
    const oy = w.controlOffset?.dy ?? 0;
    let fanDx = isUnbent ? (fanDxMap.get(w.id) ?? 0) : 0;
    let fanDy = isUnbent ? (fanDyMap.get(w.id) ?? 0) : 0;

    let routed = buildFlexiblePatchCordCurve(
      fromG,
      toG,
      w.kind,
      ox,
      oy,
      fanDx,
      fanDy,
      boardWidth
    );

    // Cross-bucket apex de-stacking: ensure two unbent cords from different buckets never stack their midpoints
    if (isUnbent && placedUnbentMidpoints.length > 0) {
      const isColliding = (mx: number, my: number) =>
        placedUnbentMidpoints.some((p) => Math.hypot(p.x - mx, p.y - my) < 6.4);
      if (isColliding(routed.midX, routed.midY)) {
        const norm = wireNormalMap.get(w.id) ?? { nx: 0, ny: 1 };
        const candidateSteps = [8, -8, 15, -15];
        for (const step of candidateSteps) {
          const candFanDx = Math.round((fanDx + step * norm.nx) * 10) / 10;
          const candFanDy = Math.round((fanDy + step * norm.ny) * 10) / 10;
          const cand = buildFlexiblePatchCordCurve(
            fromG,
            toG,
            w.kind,
            ox,
            oy,
            candFanDx,
            candFanDy,
            boardWidth
          );
          if (!isColliding(cand.midX, cand.midY)) {
            routed = cand;
            fanDx = candFanDx;
            fanDy = candFanDy;
            break;
          }
        }
      }
      placedUnbentMidpoints.push({ x: routed.midX, y: routed.midY });
    }

    out[w.id] = routed;
  }

  return out;
}

/**
 * Computes a single realistic curved patch cord path (used for live wiring preview and single-wire helpers).
 */
export function computeWirePath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  kind: 'patch-cord' | 'jumper',
  indexSeed = 0,
  customOffset?: { dx: number; dy: number },
  existingObstacles?: WireObstacle[],
  boardWidth: number = BOARD_WIDTH
): { d: string; midX: number; midY: number; sampledPoints: Point2D[] } {
  const ox = customOffset?.dx ?? 0;
  const oy = customOffset?.dy ?? 0;
  const baseFan = indexSeed === 0 ? 0 : ((indexSeed % 7) - 3) * 4.5;

  const leftPt = from.x <= to.x ? from : to;
  const rightPt = from.x <= to.x ? to : from;
  const cdx = rightPt.x - leftPt.x;
  const cdy = rightPt.y - leftPt.y;
  const cLen = Math.max(1, Math.hypot(cdx, cdy));
  const nx = -(cdy / cLen);
  const ny = cdx / cLen;

  const evaluateCandidate = (extraShift: number) => {
    const fan = baseFan + extraShift;
    const curved = buildFlexiblePatchCordCurve(
      from,
      to,
      kind,
      ox,
      oy,
      fan * nx,
      fan * ny,
      boardWidth
    );
    return {
      d: curved.d,
      midX: curved.midX,
      midY: curved.midY,
      sampledPoints: curved.sampledPoints,
    };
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
 * Computes a natural free-form guidance offset from the user's mouse path while routing a patch cord.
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
  const rawDx = (avgX - base.midX) * 0.35;
  const rawDy = (avgY - base.midY) * 0.35;

  const dx = Math.round(Math.max(-36, Math.min(36, rawDx)));
  const dy = Math.round(Math.max(-36, Math.min(36, rawDy)));

  if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return undefined;
  return { dx, dy };
}

