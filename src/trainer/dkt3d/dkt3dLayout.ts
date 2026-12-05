import { BOARD_HEIGHT, BOARD_WIDTH } from '../boardLayout';

export const WORLD_SCALE = 0.01; // 100 SVG px = 1.0 world unit (1320px -> 13.2 units wide, 760px -> 7.6 units deep)
export const BOARD_3D_WIDTH = BOARD_WIDTH * WORLD_SCALE;
export const BOARD_3D_DEPTH = BOARD_HEIGHT * WORLD_SCALE;
export const CHASSIS_HEIGHT = 0.56;
export const DECK_TOP_Y = CHASSIS_HEIGHT;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type CameraPresetId = 'bench' | 'top' | 'angle' | 'sockets';

export interface CameraPresetConfig {
  id: CameraPresetId;
  label: string;
  position: Vec3Like;
  target: Vec3Like;
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetConfig> = {
  bench: {
    id: 'bench',
    label: 'Lab Bench',
    position: { x: 0, y: 12.2, z: 9.2 },
    target: { x: 0, y: 0.35, z: 0.15 },
  },
  top: {
    id: 'top',
    label: 'Top Wiring',
    position: { x: 0, y: 15.6, z: 0.9 },
    target: { x: 0, y: 0.35, z: 0.05 },
  },
  angle: {
    id: 'angle',
    label: '3D Depth',
    position: { x: -5.8, y: 8.6, z: 10.8 },
    target: { x: 0, y: 0.38, z: 0.1 },
  },
  sockets: {
    id: 'sockets',
    label: 'ZIF Macro',
    position: { x: -1.8, y: 5.8, z: 5.4 },
    target: { x: -1.6, y: 0.5, z: 0.05 },
  },
};

/**
 * Converts a 2D DKT board coordinate (x in [0..BOARD_WIDTH], y in [0..BOARD_HEIGHT])
 * to 3D world space on the DKT deck surface (X right, Y up, Z toward viewer).
 */
export function board2DToWorld3D(
  bx: number,
  by: number,
  heightAboveDeck = 0,
  boardWidth = BOARD_WIDTH
): Vec3Like {
  const halfW = (boardWidth * WORLD_SCALE) / 2;
  const halfD = BOARD_3D_DEPTH / 2;
  return {
    x: bx * WORLD_SCALE - halfW,
    y: DECK_TOP_Y + heightAboveDeck,
    z: by * WORLD_SCALE - halfD,
  };
}

/**
 * Converts a 3D world coordinate on the deck plane back to 2D board SVG space.
 */
export function world3DToBoard2D(
  wx: number,
  wz: number,
  boardWidth = BOARD_WIDTH
): { x: number; y: number } {
  const halfW = (boardWidth * WORLD_SCALE) / 2;
  const halfD = BOARD_3D_DEPTH / 2;
  return {
    x: (wx + halfW) / WORLD_SCALE,
    y: (wz + halfD) / WORLD_SCALE,
  };
}

/**
 * Builds a realistic, smooth, kink-free 3D silicone patch cord trajectory between two 2D board
 * terminal positions. Rises cleanly vertically out of both 4mm stackable banana plugs, forms a
 * natural taut-yet-supple laboratory cable arch over sockets, and smoothly tracks user manual
 * drag adjustments (`controlOffset`) without harsh corners or unnatural sideways loops.
 */
export function build3DCordCurvePoints(
  from2D: { x: number; y: number },
  to2D: { x: number; y: number },
  controlOffset?: { dx: number; dy: number },
  kind: 'patch-cord' | 'jumper' = 'patch-cord',
  wireIndex = 0,
  boardWidth = BOARD_WIDTH
): Vec3Like[] {
  const pStart = board2DToWorld3D(from2D.x, from2D.y, 0.2, boardWidth);
  const pEnd = board2DToWorld3D(to2D.x, to2D.y, 0.2, boardWidth);

  const dx = pEnd.x - pStart.x;
  const dz = pEnd.z - pStart.z;
  const span = Math.hypot(dx, dz);

  // Subtle deterministic vertical lane stratification so crossing cables clear each other cleanly
  const layerLift = (wireIndex % 6) * 0.036;
  const plugExitLift = kind === 'jumper' ? 0.34 : 0.42;

  // Natural smooth laboratory arch height proportional to span (no dramatic rollercoaster humps)
  const baseArch =
    (kind === 'jumper' ? 0.44 : 0.52) +
    Math.min(0.68, span * 0.095) +
    layerLift;

  const bendX = controlOffset ? controlOffset.dx * WORLD_SCALE : 0;
  const bendZ = controlOffset ? controlOffset.dy * WORLD_SCALE : 0;

  // When unbent, keep the cord super clean and direct with only a whisper of natural cable sag
  // toward the front of the bench (+Z) — eliminates awkward random S-kinks!
  const naturalFrontDrape = !controlOffset ? Math.min(0.14, span * 0.022) : 0;

  const midX = (pStart.x + pEnd.x) * 0.5 + bendX;
  const midZ = (pStart.z + pEnd.z) * 0.5 + bendZ + naturalFrontDrape;

  // Compute smooth 7-point quadratic Bezier sampling in XZ paired with a smooth raised arch in Y
  // so CatmullRomCurve3 renders a buttery-smooth kink-free silicone tube!
  const sampleQuadratic = (t: number, yVal: number): Vec3Like => {
    const omt = 1 - t;
    return {
      x: omt * omt * pStart.x + 2 * omt * t * midX + t * t * pEnd.x,
      y: yVal,
      z: omt * omt * pStart.z + 2 * omt * t * midZ + t * t * pEnd.z,
    };
  };

  // Vertical strain-relief exit directly above each banana plug before curving smoothly into span
  const exitStart: Vec3Like = {
    x: pStart.x + (midX - pStart.x) * 0.06,
    y: DECK_TOP_Y + plugExitLift,
    z: pStart.z + (midZ - pStart.z) * 0.06,
  };
  const exitEnd: Vec3Like = {
    x: pEnd.x + (midX - pEnd.x) * 0.06,
    y: DECK_TOP_Y + plugExitLift,
    z: pEnd.z + (midZ - pEnd.z) * 0.06,
  };

  const q1 = sampleQuadratic(0.24, DECK_TOP_Y + plugExitLift + (baseArch - plugExitLift) * 0.72);
  const apex = sampleQuadratic(0.5, DECK_TOP_Y + baseArch);
  const q3 = sampleQuadratic(0.76, DECK_TOP_Y + plugExitLift + (baseArch - plugExitLift) * 0.72);

  return [pStart, exitStart, q1, apex, q3, exitEnd, pEnd];
}
