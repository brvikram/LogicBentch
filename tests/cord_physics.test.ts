import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCordElasticTension,
  createCordSpringState,
  releaseCordSpring,
  stepCordSpring,
} from '../src/trainer/cordPhysics';

test('drag spring follows target smoothly with elastic lag and converges', () => {
  let state = createCordSpringState('w1', 0, 0);
  state = { ...state, targetDx: 140, targetDy: -80 };

  // First frame should move partway toward target (tactile elastic follow, not instant teleport)
  const firstFrame = stepCordSpring(state, 1 / 60, false);
  assert.ok(firstFrame.dx > 0 && firstFrame.dx < 140, `Expected elastic lag on frame 1, got dx=${firstFrame.dx}`);
  assert.ok(firstFrame.dy < 0 && firstFrame.dy > -80, `Expected elastic lag on frame 1, got dy=${firstFrame.dy}`);
  assert.ok(firstFrame.lift > 0 && firstFrame.lift < 1, `Expected smooth lift ramp, got ${firstFrame.lift}`);

  // After ~0.6s of frames, drag spring converges closely to target and lift reaches 1
  state = firstFrame;
  for (let i = 0; i < 45; i++) {
    state = stepCordSpring(state, 1 / 60, false);
  }
  assert.ok(Math.abs(state.dx - 140) < 0.5, `Expected dx near 140, got ${state.dx}`);
  assert.ok(Math.abs(state.dy - -80) < 0.5, `Expected dy near -80, got ${state.dy}`);
  assert.equal(state.lift, 1);
  assert.equal(state.settled, false, 'Active dragging spring should never self-settle');
});

test('release spring exhibits subtle damped elastic rebound and settles cleanly on committed offset', () => {
  let state = createCordSpringState('w2', 120, -60);
  state = { ...state, targetDx: 120, targetDy: -60, lift: 1 };
  const tension = computeCordElasticTension(120, -60, { x: 100, y: 200 }, { x: 300, y: 200 });
  state = releaseCordSpring(state, 120, -60, tension, false);

  assert.equal(state.dragging, false);
  assert.equal(state.settled, false);

  let maxDeviationFromCommitted = 0;
  let framesToSettle = 0;
  for (let i = 0; i < 180; i++) {
    state = stepCordSpring(state, 1 / 60, false);
    const dev = Math.hypot(state.dx - 120, state.dy - -60);
    if (dev > maxDeviationFromCommitted) maxDeviationFromCommitted = dev;
    framesToSettle = i + 1;
    if (state.settled) break;
  }

  assert.ok(
    maxDeviationFromCommitted >= 1.0 && maxDeviationFromCommitted <= 22,
    `Expected subtle elastic settle deflection (1..22px), got ${maxDeviationFromCommitted}`
  );
  assert.equal(state.settled, true, 'Spring must reach settled=true within 3 seconds');
  assert.ok(framesToSettle <= 120, `Expected settle within 2s, took ${framesToSettle} frames`);
  assert.equal(state.dx, 120);
  assert.equal(state.dy, -60);
  assert.equal(state.lift, 0);
});

test('large dt spikes are safely clamped and never produce NaN or runaway explosion', () => {
  let state = createCordSpringState('w3', 0, 0);
  state = { ...state, targetDx: 260, targetDy: 180 };
  const stepped = stepCordSpring(state, 4.5, false);

  assert.ok(Number.isFinite(stepped.dx) && Number.isFinite(stepped.dy));
  assert.ok(Number.isFinite(stepped.vx) && Number.isFinite(stepped.vy));
  assert.ok(Math.abs(stepped.dx) <= 950 && Math.abs(stepped.dy) <= 950);
});

test('reduced-motion mode snaps immediately without oscillation', () => {
  let state = createCordSpringState('w4', 0, 0);
  state = { ...state, targetDx: 180, targetDy: -90 };

  const dragged = stepCordSpring(state, 1 / 60, true);
  assert.equal(dragged.dx, 180);
  assert.equal(dragged.dy, -90);
  assert.equal(dragged.vx, 0);
  assert.equal(dragged.lift, 1);

  const released = releaseCordSpring(dragged, 180, -90, 0.5, true);
  assert.equal(released.settled, true);
  assert.equal(released.lift, 0);
  assert.equal(released.dx, 180);
  assert.equal(released.dy, -90);
});

test('computeCordElasticTension is 0 at rest and increases monotonically within [0, 1]', () => {
  const from = { x: 120, y: 300 };
  const to = { x: 320, y: 300 };

  const t0 = computeCordElasticTension(0, 0, from, to, 0);
  const tSmall = computeCordElasticTension(40, 20, from, to, 0);
  const tMed = computeCordElasticTension(160, 80, from, to, 150);
  const tHigh = computeCordElasticTension(500, 320, from, to, 600);

  assert.equal(t0, 0);
  assert.ok(tSmall > t0 && tSmall < tMed);
  assert.ok(tMed < tHigh);
  assert.ok(tHigh > 0.7 && tHigh <= 1);
});
