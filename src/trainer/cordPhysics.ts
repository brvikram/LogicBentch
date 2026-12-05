export interface CordSpringParams {
  stiffness: number;
  damping: number;
}

export interface CordSpringState {
  wireId: string;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  targetDx: number;
  targetDy: number;
  /** Smooth 0..1 elevation factor (0 = resting on board, 1 = lifted during drag) */
  lift: number;
  dragging: boolean;
  settled: boolean;
}

/** Responsive, slightly supple spring while actively dragging a silicone patch cord */
export const CORD_DRAG_SPRING: CordSpringParams = {
  stiffness: 380,
  damping: 26,
};

/** Subtle underdamped spring for one crisp physical settle rebound on release (~240-320ms) */
export const CORD_RELEASE_SPRING: CordSpringParams = {
  stiffness: 360,
  damping: 24,
};

const MAX_DT_SECONDS = 0.08;
const POSITION_EPSILON = 0.35;
const VELOCITY_EPSILON = 2.0;
const LIFT_EPSILON = 0.02;
const LIFT_FOLLOW_RATE = 24;
const MAX_OFFSET = 950;

export function createCordSpringState(
  wireId: string,
  initialDx: number,
  initialDy: number
): CordSpringState {
  const dx = clampOffset(initialDx);
  const dy = clampOffset(initialDy);
  return {
    wireId,
    dx,
    dy,
    vx: 0,
    vy: 0,
    targetDx: dx,
    targetDy: dy,
    lift: 0,
    dragging: true,
    settled: false,
  };
}

export function clampOffset(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, val));
}

/**
 * Computes normalized elastic tension [0..1] for a patch cord based on how far
 * its bend control offset stretches away from its natural endpoint chord.
 */
export function computeCordElasticTension(
  dx: number,
  dy: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  velocityMag = 0
): number {
  const chordLen = Math.hypot(to.x - from.x, to.y - from.y);
  const offsetMag = Math.hypot(dx, dy);
  // Longer cords have slightly more slack before feeling taut; short jumpers tense sooner
  const referenceSpan = Math.max(95, Math.min(340, chordLen * 0.65 + 75));
  const bendTension = offsetMag / (offsetMag + referenceSpan);
  // Dynamic pull velocity contributes subtle transient tautness
  const dynamicTension = Math.min(0.28, (Math.max(0, velocityMag) / 1400) * 0.28);
  const combined = bendTension * 1.15 + dynamicTension;
  return Math.max(0, Math.min(1, combined));
}

/**
 * Transitions an active drag spring into its release-settle phase, preserving
 * current momentum plus a subtle physical relaxation impulse proportional to
 * cord tension so even slow drags settle tangibly onto the board.
 */
export function releaseCordSpring(
  state: CordSpringState,
  committedDx: number,
  committedDy: number,
  tension: number,
  reducedMotion = false
): CordSpringState {
  const targetDx = clampOffset(committedDx);
  const targetDy = clampOffset(committedDy);

  if (reducedMotion) {
    return {
      ...state,
      dx: targetDx,
      dy: targetDy,
      vx: 0,
      vy: 0,
      targetDx,
      targetDy,
      lift: 0,
      dragging: false,
      settled: true,
    };
  }

  // Add a subtle elastic relaxation kick inward (opposite offset direction) so the cord
  // gives a realistic damped settle onto the board even when released from a steady hold.
  const offsetMag = Math.hypot(targetDx, targetDy);
  const clampedTension = Math.max(0, Math.min(1, tension));
  let kickVx = 0;
  let kickVy = 0;
  if (offsetMag > 4) {
    const kickStrength = 38 + clampedTension * 82;
    kickVx = -(targetDx / offsetMag) * kickStrength;
    kickVy = -(targetDy / offsetMag) * kickStrength;
  }

  // Clamp total release velocity so rapid flicks stay graceful and never whip wildly
  const rawVx = state.vx * 0.45 + kickVx;
  const rawVy = state.vy * 0.45 + kickVy;
  const speed = Math.hypot(rawVx, rawVy);
  const maxReleaseSpeed = 440;
  const scale = speed > maxReleaseSpeed ? maxReleaseSpeed / speed : 1;

  return {
    ...state,
    targetDx,
    targetDy,
    vx: rawVx * scale,
    vy: rawVy * scale,
    dragging: false,
    settled: false,
  };
}

/**
 * Advances the patch cord spring by `dtSeconds` using semi-implicit Euler integration
 * with 4-substep timestep clamping for guaranteed stability across frame drops and background tabs.
 */
export function stepCordSpring(
  state: CordSpringState,
  dtSeconds: number,
  reducedMotion = false
): CordSpringState {
  const targetDx = clampOffset(state.targetDx);
  const targetDy = clampOffset(state.targetDy);

  if (reducedMotion) {
    return {
      ...state,
      dx: targetDx,
      dy: targetDy,
      vx: 0,
      vy: 0,
      targetDx,
      targetDy,
      lift: state.dragging ? 1 : 0,
      settled: !state.dragging,
    };
  }

  const dt = Number.isFinite(dtSeconds)
    ? Math.max(0.001, Math.min(MAX_DT_SECONDS, dtSeconds))
    : 1 / 60;

  const spring = state.dragging ? CORD_DRAG_SPRING : CORD_RELEASE_SPRING;

  // Four substeps keep high-stiffness spring integration unconditionally stable up to 80ms dt
  const subDt = dt / 4;
  let dx = state.dx;
  let dy = state.dy;
  let vx = state.vx;
  let vy = state.vy;

  for (let i = 0; i < 4; i++) {
    const ax = (targetDx - dx) * spring.stiffness - vx * spring.damping;
    const ay = (targetDy - dy) * spring.stiffness - vy * spring.damping;
    vx += ax * subDt;
    vy += ay * subDt;
    dx += vx * subDt;
    dy += vy * subDt;
  }

  dx = clampOffset(dx);
  dy = clampOffset(dy);

  const targetLift = state.dragging ? 1 : 0;
  const liftAlpha = 1 - Math.exp(-LIFT_FOLLOW_RATE * dt);
  let lift = state.lift + (targetLift - state.lift) * liftAlpha;
  if (Math.abs(targetLift - lift) < LIFT_EPSILON) {
    lift = targetLift;
  }

  const distToTarget = Math.hypot(targetDx - dx, targetDy - dy);
  const speed = Math.hypot(vx, vy);

  if (
    !state.dragging &&
    distToTarget < POSITION_EPSILON &&
    speed < VELOCITY_EPSILON &&
    lift === 0
  ) {
    return {
      ...state,
      dx: targetDx,
      dy: targetDy,
      vx: 0,
      vy: 0,
      targetDx,
      targetDy,
      lift: 0,
      settled: true,
    };
  }

  return {
    ...state,
    dx,
    dy,
    vx,
    vy,
    targetDx,
    targetDy,
    lift,
    settled: false,
  };
}
