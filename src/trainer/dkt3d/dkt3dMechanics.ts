import { ZIFSocketId } from '../../types/circuit';
import { ALL_ZIF_SOCKETS } from '../boardLayout';

export type ZifLeverStateMap = Record<ZIFSocketId, boolean>;

/**
 * Creates the initial ZIF cam-lock lever state map.
 * `true` = Lever UP (OPEN / UNLOCKED — IC can be inserted, lifted, moved, or discarded).
 * `false` = Lever DOWN (LOCKED / CLAMPED — IC is mechanically held firmly in the ZIF contacts).
 */
export function createInitialLeverState(occupiedSockets: Iterable<ZIFSocketId>): ZifLeverStateMap {
  const occupied = new Set(occupiedSockets);
  const state = {} as ZifLeverStateMap;
  for (const sock of ALL_ZIF_SOCKETS) {
    // Occupied sockets start clamped/locked (DOWN); empty sockets start open (UP)
    state[sock] = !occupied.has(sock);
  }
  return state;
}

/**
 * Synchronizes lever state when sockets become occupied (newly placed IC auto-clamps)
 * or emptied (emptied socket opens back up), while preserving manual user toggles on
 * sockets whose occupancy did not change.
 */
export function reconcileLeverState(
  prevState: ZifLeverStateMap,
  prevOccupied: Set<ZIFSocketId>,
  nextOccupied: Set<ZIFSocketId>
): ZifLeverStateMap {
  const next = { ...prevState };
  for (const sock of ALL_ZIF_SOCKETS) {
    const wasOcc = prevOccupied.has(sock);
    const isOcc = nextOccupied.has(sock);
    if (!wasOcc && isOcc) {
      // Newly inserted IC automatically engages the ZIF cam-lock lever DOWN
      next[sock] = false;
    } else if (wasOcc && !isOcc) {
      // Removed IC leaves socket lever UP ready for next chip
      next[sock] = true;
    }
  }
  return next;
}

/**
 * Toggles a single ZIF socket cam-lock lever manually between OPEN (true) and LOCKED (false).
 */
export function toggleZifLever(state: ZifLeverStateMap, socketId: ZIFSocketId): ZifLeverStateMap {
  return {
    ...state,
    [socketId]: !state[socketId],
  };
}

/**
 * Returns whether an IC seated in `socketId` is allowed to be lifted, dragged, moved,
 * or discarded into the dustbin. Strictly requires the socket's lever to be UP (unlocked).
 */
export function canMoveOrRemoveIC(
  state: ZifLeverStateMap,
  socketId: ZIFSocketId
): { allowed: boolean; reason?: string } {
  if (state[socketId]) {
    return { allowed: true };
  }
  const num = socketId.replace('ZIF', '');
  return {
    allowed: false,
    reason: `Soc-${num} lever is LOCKED — click its silver lever UP to release the IC first`,
  };
}

/**
 * Returns whether a target socket can receive a dropped IC being moved from another socket.
 * Target socket must be unoccupied and unlocked (lever UP).
 */
export function canDropICIntoSocket(
  state: ZifLeverStateMap,
  occupiedSockets: Set<ZIFSocketId>,
  targetSocketId: ZIFSocketId,
  compatible: boolean
): { allowed: boolean; reason?: string } {
  const num = targetSocketId.replace('ZIF', '');
  if (!compatible) {
    return { allowed: false, reason: `IC requires 24-pin Soc-5` };
  }
  if (occupiedSockets.has(targetSocketId)) {
    return { allowed: false, reason: `Soc-${num} already has an IC installed` };
  }
  if (!state[targetSocketId]) {
    return { allowed: false, reason: `Lift Soc-${num} lever UP before seating an IC` };
  }
  return { allowed: true };
}

/**
 * Computes the target 3D X-rotation (radians) for a ZIF cam-lock lever pivot.
 * - Unlocked (UP): ~0.08 rad (upright vertical, clear of all pins)
 * - Locked (DOWN): ~Math.PI * 0.48 (folded smoothly flat along socket shoulder)
 */
export function getLeverTargetAngleRad(isUnlocked: boolean): number {
  return isUnlocked ? 0.08 : Math.PI * 0.48;
}

/**
 * Computes the subtle vertical ZIF seating height offset for a placed DIP IC.
 * When unlocked (lever UP), the IC sits slightly raised (+0.045 units) as spring contacts release.
 */
export function getICVerticalLift(isUnlocked: boolean): number {
  return isUnlocked ? 0.048 : 0.0;
}
