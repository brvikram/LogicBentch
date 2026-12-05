import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllICDefinitions } from '../src/ic-library';
import {
  buildICSearchResults,
  resolveActiveSearchHighlight,
} from '../src/trainer/icSearchSelection';
import {
  board2DToWorld3D,
  build3DCordCurvePoints,
  CAMERA_PRESETS,
  DECK_TOP_Y,
  world3DToBoard2D,
} from '../src/trainer/dkt3d/dkt3dLayout';
import {
  canDropICIntoSocket,
  canMoveOrRemoveIC,
  createInitialLeverState,
  getICVerticalLift,
  getLeverTargetAngleRad,
  reconcileLeverState,
  toggleZifLever,
} from '../src/trainer/dkt3d/dkt3dMechanics';
import {
  ALL_ZIF_SOCKETS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildTerminalRegistry,
  getTopRowLayout,
  getZifLayout,
} from '../src/trainer/boardLayout';

test('typing 7404 dynamically shifts active search highlight from 7400 to 7404', () => {
  const allICs = getAllICDefinitions();
  const res = buildICSearchResults(allICs, '7404');
  assert.equal(res.mode, 'search');
  assert.equal(res.ranked[0]?.ic.partNumber, '7404');

  // Even when the previously selected fallback part was '7400', active highlight MUST be '7404'
  const active = resolveActiveSearchHighlight('7404', res, '7400', null);
  assert.equal(active, '7404');
});

test('typing keyword queries highlights the top matching IC and allows manual card override', () => {
  const allICs = getAllICDefinitions();
  const ramRes = buildICSearchResults(allICs, 'ram');
  assert.equal(resolveActiveSearchHighlight('ram', ramRes, '7400', null), '6116');

  const gateRes = buildICSearchResults(allICs, '7404');
  // Clicking another card within the search results overrides the active highlight
  assert.equal(resolveActiveSearchHighlight('7404', gateRes, '7400', '7408'), '7408');
  // A stale override outside the current results falls back to top match
  assert.equal(resolveActiveSearchHighlight('ram', ramRes, '7400', '7408'), '6116');
});

test('empty search query preserves fallback part in default mode', () => {
  const allICs = getAllICDefinitions();
  const defaultRes = buildICSearchResults(allICs, '');
  assert.equal(defaultRes.mode, 'default');
  assert.equal(resolveActiveSearchHighlight('', defaultRes, '7404', null), '7404');
});

test('board2DToWorld3D and world3DToBoard2D round-trip accurately across board coordinates', () => {
  const samples = [
    { x: 0, y: 0 },
    { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 },
    { x: BOARD_WIDTH - 40, y: BOARD_HEIGHT - 30 },
    { x: 312, y: 428 },
  ];
  for (const s of samples) {
    const w = board2DToWorld3D(s.x, s.y, 0.25);
    assert.ok(Number.isFinite(w.x) && Number.isFinite(w.y) && Number.isFinite(w.z));
    assert.ok(Math.abs(w.y - (DECK_TOP_Y + 0.25)) < 1e-6);
    const back = world3DToBoard2D(w.x, w.z, BOARD_WIDTH);
    assert.ok(Math.abs(back.x - s.x) < 1e-4);
    assert.ok(Math.abs(back.y - s.y) < 1e-4);
  }
});

test('build3DCordCurvePoints generates smooth arched 3D patch cord above deck with lane stratification', () => {
  const from = { x: 240, y: 610 };
  const to = { x: 840, y: 310 };
  const ptsA = build3DCordCurvePoints(from, to, undefined, 'patch-cord', 0, BOARD_WIDTH);
  const ptsB = build3DCordCurvePoints(from, to, undefined, 'patch-cord', 3, BOARD_WIDTH);

  assert.equal(ptsA.length, 7);
  for (const p of ptsA) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    assert.ok(p.y > DECK_TOP_Y, 'Every point on a 3D cord must clear the deck faceplate');
  }

  // Midpoint arch peak should rise noticeably above endpoint plug heights
  const apexA = ptsA[3].y;
  const endY = ptsA[0].y;
  assert.ok(apexA > endY + 0.25, `Expected clear 3D arch height, got apex=${apexA}, end=${endY}`);

  // Different wire indices stratify in 3D height so overlapping cords don't Z-fight
  assert.notEqual(ptsA[3].y, ptsB[3].y);

  // Manual bend offset smoothly shifts the cord midpoint (quadratic Bezier t=0.5 -> 0.5 * bend)
  const ptsBent = build3DCordCurvePoints(from, to, { dx: 120, dy: -80 }, 'patch-cord', 0, BOARD_WIDTH);
  assert.ok(ptsBent[3].x > ptsA[3].x + 0.5);
  assert.ok(ptsBent[3].z < ptsA[3].z - 0.35);

  // Camera presets all have finite coordinates looking near the board
  for (const preset of Object.values(CAMERA_PRESETS)) {
    assert.ok(preset.position.y > DECK_TOP_Y);
  }
});

test('ZIF cam-lock lever mechanics enforce strict lock before moving or discarding ICs', () => {
  // Initial state: occupied ZIF1 starts locked (false), empty ZIF2..ZIF5 start open (true)
  let levers = createInitialLeverState(['ZIF1']);
  assert.equal(levers.ZIF1, false);
  assert.equal(levers.ZIF2, true);
  assert.equal(levers.ZIF3, true);

  // Locked IC cannot be moved or discarded
  const lockedCheck = canMoveOrRemoveIC(levers, 'ZIF1');
  assert.equal(lockedCheck.allowed, false);
  assert.ok(lockedCheck.reason?.includes('LOCKED'));

  // Manually toggling ZIF1 lever UP releases the IC and lifts it slightly
  levers = toggleZifLever(levers, 'ZIF1');
  assert.equal(levers.ZIF1, true);
  assert.equal(canMoveOrRemoveIC(levers, 'ZIF1').allowed, true);
  assert.ok(getICVerticalLift(true) > getICVerticalLift(false));
  assert.ok(getLeverTargetAngleRad(true) < getLeverTargetAngleRad(false));

  // Target drop validation requires unoccupied, compatible, AND open lever
  const occupied = new Set<'ZIF1' | 'ZIF2' | 'ZIF3' | 'ZIF4' | 'ZIF5'>(['ZIF1']);
  assert.equal(canDropICIntoSocket(levers, occupied, 'ZIF2', true).allowed, true);
  assert.equal(canDropICIntoSocket(levers, occupied, 'ZIF1', true).allowed, false);
  assert.equal(canDropICIntoSocket(levers, occupied, 'ZIF2', false).allowed, false);

  // Locking ZIF2 blocks dropping into ZIF2 until opened
  levers = toggleZifLever(levers, 'ZIF2');
  assert.equal(canDropICIntoSocket(levers, occupied, 'ZIF2', true).allowed, false);

  // Reconciling after moving IC from ZIF1 -> ZIF3 auto-clamps ZIF3 DOWN and opens ZIF1 UP
  const reconciled = reconcileLeverState(
    levers,
    new Set(['ZIF1']),
    new Set(['ZIF3'])
  );
  assert.equal(reconciled.ZIF1, true);
  assert.equal(reconciled.ZIF3, false);
  // Preserves untouched manual toggle on ZIF2
  assert.equal(reconciled.ZIF2, false);
});

test('compact Textool ZIF layout and centered 7-Segment Display layout match hardware reference photos', () => {
  for (const sockId of ALL_ZIF_SOCKETS) {
    const zif = getZifLayout(sockId, BOARD_WIDTH);
    // Compact centered ZIF body fits cleanly inside outer blue banana jack columns with mounting screws
    assert.ok(zif.bodyW < zif.rightTermX - zif.leftTermX - 36);
    assert.ok(zif.vccY < zif.topScrewY && zif.topScrewY < zif.cradleTopY);
    assert.ok(zif.cradleTopY + zif.cradleH < zif.bottomScrewY && zif.bottomScrewY < zif.gndY);
    const lastZifPinY = zif.zifPinStartY + (zif.rows - 1) * zif.zifPinStepY;
    assert.ok(zif.zifPinStartY > zif.cradleTopY + 12);
    assert.ok(lastZifPinY < zif.cradleTopY + zif.cradleH - 12);
  }

  const topRow = getTopRowLayout(BOARD_WIDTH);
  const reg = buildTerminalRegistry(BOARD_WIDTH);
  const disp = topRow.display;
  // Display window is centered horizontally between left (a..d) and right (CA) jack columns
  assert.ok(disp.centerX > disp.leftColX + 40 && disp.centerX < disp.rightColX - 40);
  assert.equal(reg['DISP1:a'].x, disp.leftColX);
  assert.equal(reg['DISP1:d'].x, disp.leftColX);
  assert.equal(reg['DISP1:e'].y, disp.bottomRowY);
  assert.equal(reg['DISP1:dp'].y, disp.bottomRowY);
  assert.equal(reg['DISP1:CA'].x, disp.rightColX);
  assert.equal(reg['DISP1:CA'].y, disp.sideRowYs[0]);
});

