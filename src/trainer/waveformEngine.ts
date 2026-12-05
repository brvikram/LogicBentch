export interface WaveTransitionSample {
  tMs: number;
  level: 0 | 1;
}

export interface PeriodicWaveOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  frequencyHz: number;
  dutyCyclePercent: number;
  /** Continuously advancing phase in cycles (1.0 = one full period scrolled right-to-left) */
  phaseCycles: number;
  /** Visible time window in seconds (default 2.0s) */
  windowSeconds?: number;
}

export interface PeriodicWaveResult {
  pathD: string;
  fillD: string;
  rightEdgeY: number;
  rightEdgeLevel: 0 | 1;
  cyclesVisible: number;
}

export interface HistoryWaveOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  samples: WaveTransitionSample[];
  currentLevel: 0 | 1;
  nowMs: number;
  windowMs?: number;
}

export interface HistoryWaveResult {
  pathD: string;
  fillD: string;
  rightEdgeY: number;
  rightEdgeLevel: 0 | 1;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Generates an exact, continuously scrolling SVG square-wave path synced to frequency (Hz),
 * duty cycle (%), and live phase (in cycles). Wavefronts travel smoothly right-to-left like
 * a real benchtop oscilloscope trace, with higher frequencies compressing cycles and scrolling faster.
 */
export function buildPeriodicSquareWavePath(opts: PeriodicWaveOptions): PeriodicWaveResult {
  const {
    x,
    y,
    width,
    height,
    frequencyHz,
    dutyCyclePercent,
    phaseCycles,
    windowSeconds = 2.0,
  } = opts;

  const padX = 4;
  const padTop = 7;
  const padBot = 7;
  const leftX = x + padX;
  const rightX = x + Math.max(padX + 12, width - padX);
  const innerW = rightX - leftX;
  const yHi = y + padTop;
  const yLo = y + Math.max(padTop + 8, height - padBot);

  const safeFreq = clamp(Number.isFinite(frequencyHz) ? frequencyHz : 1, 0.25, 20);
  const duty = clamp(Number.isFinite(dutyCyclePercent) ? dutyCyclePercent / 100 : 0.5, 0.08, 0.92);
  // Keep cycles visible directly proportional to frequencyHz, clamped cleanly for legibility
  const cyclesVisible = clamp(safeFreq * windowSeconds, 1.0, 7.0);
  const pxPerCycle = innerW / cyclesVisible;

  // At the right edge (t = now), cycle coordinate c = phaseCycles.
  // At xPos along [leftX..rightX], c(xPos) = phaseCycles - ((rightX - xPos) / innerW) * cyclesVisible.
  const cStart = phaseCycles - cyclesVisible;
  const cEnd = phaseCycles;

  const levelAtCycle = (c: number): 0 | 1 => {
    const frac = ((c % 1) + 1) % 1;
    return frac < duty ? 1 : 0;
  };

  const cToX = (c: number) => leftX + (c - cStart) * pxPerCycle;

  // Collect all edge transition cycle coordinates strictly inside (cStart, cEnd)
  const edges: Array<{ c: number; toLevel: 0 | 1 }> = [];
  const firstInt = Math.floor(cStart);
  const lastInt = Math.ceil(cEnd);
  for (let k = firstInt; k <= lastInt; k++) {
    // Rising edge at integer k (0 -> 1)
    if (k > cStart + 1e-6 && k < cEnd - 1e-6) {
      edges.push({ c: k, toLevel: 1 });
    }
    // Falling edge at k + duty (1 -> 0)
    const fallC = k + duty;
    if (fallC > cStart + 1e-6 && fallC < cEnd - 1e-6) {
      edges.push({ c: fallC, toLevel: 0 });
    }
  }
  edges.sort((a, b) => a.c - b.c);

  const startLevel = levelAtCycle(cStart);
  const endLevel = levelAtCycle(cEnd);
  let currY = startLevel === 1 ? yHi : yLo;

  const pts: string[] = [`M ${leftX.toFixed(1)} ${currY.toFixed(1)}`];
  for (const edge of edges) {
    const ex = clamp(cToX(edge.c), leftX, rightX);
    const nextY = edge.toLevel === 1 ? yHi : yLo;
    pts.push(`L ${ex.toFixed(1)} ${currY.toFixed(1)}`);
    pts.push(`L ${ex.toFixed(1)} ${nextY.toFixed(1)}`);
    currY = nextY;
  }

  const endY = endLevel === 1 ? yHi : yLo;
  pts.push(`L ${rightX.toFixed(1)} ${currY.toFixed(1)}`);
  if (Math.abs(endY - currY) > 0.1) {
    pts.push(`L ${rightX.toFixed(1)} ${endY.toFixed(1)}`);
  }

  const pathD = pts.join(' ');
  const fillD = `${pathD} L ${rightX.toFixed(1)} ${yLo.toFixed(1)} L ${leftX.toFixed(1)} ${yLo.toFixed(1)} Z`;

  return {
    pathD,
    fillD,
    rightEdgeY: endY,
    rightEdgeLevel: endLevel,
    cyclesVisible,
  };
}

/**
 * Generates a real-time scrolling logic-analyzer step trace from captured manual/single-step
 * transitions. Pressing HOLD PULSE or STEP immediately raises/drops the right edge and scrolls
 * historical pulses smoothly right-to-left.
 */
export function buildHistorySquareWavePath(opts: HistoryWaveOptions): HistoryWaveResult {
  const {
    x,
    y,
    width,
    height,
    samples,
    currentLevel,
    nowMs,
    windowMs = 2600,
  } = opts;

  const padX = 4;
  const padTop = 7;
  const padBot = 7;
  const leftX = x + padX;
  const rightX = x + Math.max(padX + 12, width - padX);
  const innerW = rightX - leftX;
  const yHi = y + padTop;
  const yLo = y + Math.max(padTop + 8, height - padBot);

  const safeWindow = Math.max(400, windowMs);
  const tStart = nowMs - safeWindow;
  const tToX = (t: number) => leftX + ((t - tStart) / safeWindow) * innerW;

  // Determine level just before tStart
  let startLevel: 0 | 1 = currentLevel;
  const inWindow: WaveTransitionSample[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.tMs <= tStart) {
      startLevel = s.level;
    } else if (s.tMs <= nowMs) {
      inWindow.push(s);
    }
  }
  if (samples.length > 0 && samples[0].tMs > tStart) {
    // Before first recorded transition, assume inverse of first transition or 0
    startLevel = samples[0].level === 1 ? 0 : 1;
  }

  let currY = startLevel === 1 ? yHi : yLo;
  const pts: string[] = [`M ${leftX.toFixed(1)} ${currY.toFixed(1)}`];

  for (const s of inWindow) {
    const sx = clamp(tToX(s.tMs), leftX, rightX);
    const nextY = s.level === 1 ? yHi : yLo;
    pts.push(`L ${sx.toFixed(1)} ${currY.toFixed(1)}`);
    pts.push(`L ${sx.toFixed(1)} ${nextY.toFixed(1)}`);
    currY = nextY;
  }

  const endY = currentLevel === 1 ? yHi : yLo;
  pts.push(`L ${rightX.toFixed(1)} ${currY.toFixed(1)}`);
  if (Math.abs(endY - currY) > 0.1) {
    pts.push(`L ${rightX.toFixed(1)} ${endY.toFixed(1)}`);
  }

  const pathD = pts.join(' ');
  const fillD = `${pathD} L ${rightX.toFixed(1)} ${yLo.toFixed(1)} L ${leftX.toFixed(1)} ${yLo.toFixed(1)} Z`;

  return {
    pathD,
    fillD,
    rightEdgeY: endY,
    rightEdgeLevel: currentLevel,
  };
}
