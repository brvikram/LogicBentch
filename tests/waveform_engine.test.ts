import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHistorySquareWavePath,
  buildPeriodicSquareWavePath,
} from '../src/trainer/waveformEngine';

test('buildPeriodicSquareWavePath compresses cycles as frequency increases and shifts phase right-to-left', () => {
  const slow = buildPeriodicSquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    frequencyHz: 1.0,
    dutyCyclePercent: 50,
    phaseCycles: 0.25,
    windowSeconds: 2.0,
  });

  const fast = buildPeriodicSquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    frequencyHz: 3.0,
    dutyCyclePercent: 50,
    phaseCycles: 0.25,
    windowSeconds: 2.0,
  });

  assert.ok(fast.cyclesVisible > slow.cyclesVisible, 'Higher frequency must display more cycles');
  assert.equal(slow.rightEdgeLevel, 1, 'Phase 0.25 with 50% duty must be HI at right edge');

  const later = buildPeriodicSquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    frequencyHz: 1.0,
    dutyCyclePercent: 50,
    phaseCycles: 0.75,
    windowSeconds: 2.0,
  });

  assert.equal(later.rightEdgeLevel, 0, 'Phase 0.75 with 50% duty must be LO at right edge');
  assert.notEqual(slow.pathD, later.pathD, 'Advancing phase must move waveform geometry');
});

test('buildPeriodicSquareWavePath reflects asymmetric duty cycle accurately', () => {
  const duty20 = buildPeriodicSquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    frequencyHz: 1.0,
    dutyCyclePercent: 20,
    phaseCycles: 0.35,
  });
  const duty80 = buildPeriodicSquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    frequencyHz: 1.0,
    dutyCyclePercent: 80,
    phaseCycles: 0.35,
  });

  assert.equal(duty20.rightEdgeLevel, 0);
  assert.equal(duty80.rightEdgeLevel, 1);
  assert.ok(duty20.rightEdgeY > duty80.rightEdgeY, 'LO level Y must sit below HI level Y');
});

test('buildHistorySquareWavePath scrolls manual pulse transitions right-to-left over time', () => {
  const samples = [
    { tMs: 1000, level: 1 as const },
    { tMs: 1400, level: 0 as const },
  ];

  const tEarly = buildHistorySquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    samples,
    currentLevel: 0,
    nowMs: 1600,
    windowMs: 2000,
  });

  const tLate = buildHistorySquareWavePath({
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    samples,
    currentLevel: 0,
    nowMs: 2400,
    windowMs: 2000,
  });

  assert.ok(tEarly.pathD.startsWith('M '));
  assert.ok(tLate.pathD.startsWith('M '));
  assert.notEqual(tEarly.pathD, tLate.pathD, 'Manual pulse must scroll left as time advances');
  assert.equal(tLate.rightEdgeLevel, 0);
});
