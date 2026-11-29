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
  red: { stroke: '#B83A32', highlight: '#DF5D55', label: '+5V (Red)' },
  black: { stroke: '#1D2126', highlight: '#454D56', label: 'GND (Black)' },
  yellow: { stroke: '#C6972C', highlight: '#E4B84D', label: 'Data (Yellow)' },
  blue: { stroke: '#3C6E91', highlight: '#5D92B8', label: 'Clock (Blue)' },
  green: { stroke: '#4A785D', highlight: '#6CA181', label: 'Signal (Green)' },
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

interface ZifPinGutterInfo {
  socketIndex: number;
  side: 'left' | 'right' | 'center';
  gutterX: number;
}

function getZifPinGutterInfo(
  p: { x: number; y: number },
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
    return {
      socketIndex,
      side: 'left',
      gutterX: Math.max(16, baseX - gap * 0.5),
    };
  }
  if (p.x > baseX + width * 0.7) {
    return {
      socketIndex,
      side: 'right',
      gutterX: Math.min(boardWidth - 16, baseX + width + gap * 0.5),
    };
  }
  return {
    socketIndex,
    side: 'center',
    gutterX: p.x,
  };
}

function buildBaseWireCandidate(
  from: { x: number; y: number },
  to: { x: number; y: number },
  kind: 'patch-cord' | 'jumper',
  indexSeed: number,
  ox: number,
  oy: number,
  boardWidth: number
): { d: string; midX: number; midY: number; isHorizontalChannel: boolean } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);

  const lane = ((indexSeed % 7) - 3) * 3.2;
  const zFrom = getZifPinGutterInfo(from, boardWidth);
  const zTo = getZifPinGutterInfo(to, boardWidth);
  const isTopBank = (p: { x: number; y: number }) => p.y < 230;
  const isBottomBank = (p: { x: number; y: number }) => p.y > 660;

  if (zFrom && zTo) {
    if (
      zFrom.socketIndex === zTo.socketIndex &&
      zFrom.side === zTo.side &&
      zFrom.side !== 'center'
    ) {
      const gutterX =
        zFrom.side === 'left'
          ? zFrom.gutterX - ((indexSeed % 3) - 1) * 2.5
          : zFrom.gutterX + ((indexSeed % 3) - 1) * 2.5;
      const midX = gutterX + ox;
      const midY = (from.y + to.y) * 0.5 + oy;
      const c1x = gutterX + ox;
      const c1y = from.y + dy * 0.12 + oy;
      const c2x = gutterX + ox;
      const c2y = to.y - dy * 0.12 + oy;
      return {
        d: `M ${from.x} ${from.y} C ${c1x} ${c1y}, ${midX} ${midY}, ${midX} ${midY} C ${midX} ${midY}, ${c2x} ${c2y}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: false,
      };
    }

    if (
      zFrom.socketIndex === zTo.socketIndex &&
      (zFrom.side === 'center' || zTo.side === 'center')
    ) {
      const pinInfo = zFrom.side === 'center' ? zTo : zFrom;
      const gutterX =
        pinInfo.side === 'left'
          ? pinInfo.gutterX + 2
          : pinInfo.side === 'right'
          ? pinInfo.gutterX - 2
          : from.x + 28;
      const midX = gutterX + ox;
      const midY = (from.y + to.y) * 0.5 + oy;
      return {
        d: `M ${from.x} ${from.y} C ${gutterX + ox} ${from.y + oy}, ${midX} ${midY}, ${midX} ${midY} C ${midX} ${midY}, ${gutterX + ox} ${to.y + oy}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: false,
      };
    }

    if (Math.abs(zFrom.gutterX - zTo.gutterX) < 34) {
      const sharedGutterX = (zFrom.gutterX + zTo.gutterX) * 0.5 + lane * 0.45;
      const midX = sharedGutterX + ox;
      const midY = (from.y + to.y) * 0.5 + oy;
      return {
        d: `M ${from.x} ${from.y} C ${sharedGutterX + ox} ${from.y + oy}, ${midX} ${midY}, ${midX} ${midY} C ${midX} ${midY}, ${sharedGutterX + ox} ${to.y + oy}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: false,
      };
    }

    // Cross-socket or opposite-column ZIF-to-ZIF: exit into each pin's outer gutter and bridge via top/bottom horizontal channel
    // Respect oy if the user's mouse path swept toward the top vs bottom channel
    const avgY = (from.y + to.y) * 0.5 + oy * 1.4;
    const baseChannelY = avgY < 456 ? 225 : 653;
    const channelY = baseChannelY + lane * 0.55 + oy;
    const g1 = zFrom.gutterX + lane * 0.35 + ox;
    const g2 = zTo.gutterX - lane * 0.35 + ox;
    const midX = (g1 + g2) * 0.5;
    const midY = channelY;
    return {
      d: `M ${from.x} ${from.y} C ${g1} ${from.y}, ${g1} ${channelY}, ${midX} ${midY} C ${g2} ${channelY}, ${g2} ${to.y}, ${to.x} ${to.y}`,
      midX,
      midY,
      isHorizontalChannel: true,
    };
  }

  if ((zFrom && isTopBank(to)) || (zTo && isTopBank(from))) {
    const zInfo = (zFrom ?? zTo)!;
    const gutterX = zInfo.gutterX + lane * 0.5 + ox;
    const channelY = 225 + lane * 0.5 + oy;
    if (zFrom) {
      const midX = gutterX + (to.x - gutterX) * 0.35;
      const midY = channelY;
      return {
        d: `M ${from.x} ${from.y} C ${gutterX} ${from.y}, ${gutterX} ${channelY}, ${midX} ${midY} C ${to.x} ${channelY}, ${to.x} ${to.y + 24}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: true,
      };
    } else {
      const midX = gutterX + (from.x - gutterX) * 0.35;
      const midY = channelY;
      return {
        d: `M ${from.x} ${from.y} C ${from.x} ${from.y + 24}, ${from.x} ${channelY}, ${midX} ${midY} C ${gutterX} ${channelY}, ${gutterX} ${to.y}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: true,
      };
    }
  }

  if ((zFrom && isBottomBank(to)) || (zTo && isBottomBank(from))) {
    const zInfo = (zFrom ?? zTo)!;
    const gutterX = zInfo.gutterX + lane * 0.5 + ox;
    const channelY = 653 + lane * 0.5 + oy;
    if (zFrom) {
      const midX = gutterX + (to.x - gutterX) * 0.35;
      const midY = channelY;
      return {
        d: `M ${from.x} ${from.y} C ${gutterX} ${from.y}, ${gutterX} ${channelY}, ${midX} ${midY} C ${to.x} ${channelY}, ${to.x} ${to.y - 20}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: true,
      };
    } else {
      const midX = gutterX + (from.x - gutterX) * 0.35;
      const midY = channelY;
      return {
        d: `M ${from.x} ${from.y} C ${from.x} ${from.y - 20}, ${from.x} ${channelY}, ${midX} ${midY} C ${gutterX} ${channelY}, ${gutterX} ${to.y}, ${to.x} ${to.y}`,
        midX,
        midY,
        isHorizontalChannel: true,
      };
    }
  }

  let c1x: number;
  let c1y: number;
  let c2x: number;
  let c2y: number;

  if (kind === 'jumper' || dist < 130) {
    const sideBend = Math.abs(dx) < 95 ? (to.x >= from.x ? 22 : -22) : 0;
    const arch = Math.min(26, Math.max(12, dist * 0.18));
    c1x = from.x + dx * 0.28 + sideBend + ox;
    c1y = from.y + dy * 0.28 - arch * 0.4 + oy;
    c2x = from.x + dx * 0.72 + sideBend + ox;
    c2y = from.y + dy * 0.72 + arch * 0.4 + oy;
  } else {
    const sag = Math.min(85, Math.max(20, dist * 0.16)) + lane;
    c1x = from.x + dx * 0.25 + lane + ox;
    c1y = from.y + Math.max(16, dy * 0.25) + sag * 0.5 + oy;
    c2x = from.x + dx * 0.75 - lane + ox;
    c2y = to.y + Math.max(16, -dy * 0.25) + sag * 0.5 + oy;
  }

  const midX = 0.125 * from.x + 0.375 * c1x + 0.375 * c2x + 0.125 * to.x;
  const midY = 0.125 * from.y + 0.375 * c1y + 0.375 * c2y + 0.125 * to.y;

  return {
    d: `M ${from.x} ${from.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${to.x} ${to.y}`,
    midX,
    midY,
    isHorizontalChannel: Math.abs(dx) >= Math.abs(dy),
  };
}

/**
 * Generates a realistic, smooth physical patch-cord Bezier path that:
 * 1. Exits ZIF pins outward into the inter-socket gutters and horizontal channels.
 * 2. Avoids overlapping existing patch cords (`existingObstacles`) by automatically selecting
 *    a clear parallel lane if another patch cord is already in the way.
 * 3. Smoothly incorporates `customOffset` (from manual wire adjustment or mouse trajectory guidance).
 */
export function computeWirePath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  kind: 'patch-cord' | 'jumper',
  indexSeed = 0,
  customOffset?: { dx: number; dy: number },
  existingObstacles?: WireObstacle[],
  boardWidth: number = BOARD_WIDTH
): { d: string; midX: number; midY: number } {
  const ox = customOffset?.dx ?? 0;
  const oy = customOffset?.dy ?? 0;

  const base = buildBaseWireCandidate(from, to, kind, indexSeed, ox, oy, boardWidth);
  if (!existingObstacles || existingObstacles.length === 0) {
    return { d: base.d, midX: base.midX, midY: base.midY };
  }

  // Evaluate whether the base path collides with or overlaps any pre-existing patch cord
  const minClearanceFor = (candMidX: number, candMidY: number): number => {
    let minD = Infinity;
    const minX = Math.min(from.x, to.x, candMidX) - 12;
    const maxX = Math.max(from.x, to.x, candMidX) + 12;
    const minY = Math.min(from.y, to.y, candMidY) - 12;
    const maxY = Math.max(from.y, to.y, candMidY) + 12;

    for (const obs of existingObstacles) {
      const dMid = Math.hypot(candMidX - obs.midX, candMidY - obs.midY);
      if (dMid < minD) minD = dMid;

      const obsMinX = Math.min(obs.from.x, obs.to.x, obs.midX);
      const obsMaxX = Math.max(obs.from.x, obs.to.x, obs.midX);
      const obsMinY = Math.min(obs.from.y, obs.to.y, obs.midY);
      const obsMaxY = Math.max(obs.from.y, obs.to.y, obs.midY);

      // Check parallel horizontal channel overlap
      if (maxX >= obsMinX && minX <= obsMaxX && Math.abs(candMidY - obs.midY) < 16) {
        const channelDist = Math.abs(candMidY - obs.midY) * 1.15;
        if (channelDist < minD) minD = channelDist;
      }
      // Check parallel vertical gutter overlap
      if (maxY >= obsMinY && minY <= obsMaxY && Math.abs(candMidX - obs.midX) < 16) {
        const gutterDist = Math.abs(candMidX - obs.midX) * 1.15;
        if (gutterDist < minD) minD = gutterDist;
      }
    }
    return minD;
  };

  const baseClearance = minClearanceFor(base.midX, base.midY);
  if (baseClearance >= 10.5) {
    return { d: base.d, midX: base.midX, midY: base.midY };
  }

  // Another patch cord is in the way — test parallel lane shifts to avoid overlapping it
  const shiftCandidates: Array<{ sx: number; sy: number }> = base.isHorizontalChannel
    ? [
        { sx: 0, sy: 0 },
        { sx: -5, sy: -9 },
        { sx: 5, sy: 9 },
        { sx: -8, sy: 14 },
        { sx: 8, sy: -14 },
        { sx: -11, sy: -20 },
        { sx: 11, sy: 20 },
        { sx: 0, sy: -26 },
        { sx: 0, sy: 26 },
      ]
    : [
        { sx: 0, sy: 0 },
        { sx: -7, sy: -8 },
        { sx: 7, sy: 8 },
        { sx: -12, sy: 12 },
        { sx: 12, sy: -12 },
        { sx: -16, sy: 0 },
        { sx: 16, sy: 0 },
      ];

  let best = base;
  let bestScore = baseClearance;

  for (let i = 1; i < shiftCandidates.length; i++) {
    const { sx, sy } = shiftCandidates[i];
    const cand = buildBaseWireCandidate(from, to, kind, indexSeed, ox + sx, oy + sy, boardWidth);
    const clearance = minClearanceFor(cand.midX, cand.midY);
    const penalty = Math.hypot(sx, sy) * 0.08;
    const score = clearance - penalty;
    if (clearance >= 10.5) {
      return { d: cand.d, midX: cand.midX, midY: cand.midY };
    }
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return { d: best.d, midX: best.midX, midY: best.midY };
}

/**
 * Computes a gentle, bounded guidance offset from the user's mouse path while routing a patch cord,
 * so the wire follows the general side/direction of the user's cursor without blindly copying jitter.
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

  // Filter trail points that are meaningfully away from both endpoints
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

  const base = buildBaseWireCandidate(from, to, 'patch-cord', 0, 0, 0, boardWidth);
  const rawDx = (avgX - base.midX) * 0.28;
  const rawDy = (avgY - base.midY) * 0.28;

  const dx = Math.round(Math.max(-42, Math.min(42, rawDx)));
  const dy = Math.round(Math.max(-42, Math.min(42, rawDy)));

  if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return undefined;
  return { dx, dy };
}
