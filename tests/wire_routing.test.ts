import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_WIDTH,
  buildTerminalRegistry,
  polylineIntersectsRect,
  polylineToRoundedPath,
  routeAllWires,
} from '../src/trainer/boardLayout';

test('routeAllWires separates parallel wires in the same inter-socket gutter into distinct tracks', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);
  const routed = routeAllWires(
    [
      { id: 'w1', from: 'ZIF1:16', to: 'ZIF2:4', kind: 'patch-cord' },
      { id: 'w2', from: 'ZIF1:15', to: 'ZIF2:5', kind: 'patch-cord' },
      { id: 'w3', from: 'ZIF1:14', to: 'ZIF2:6', kind: 'patch-cord' },
      { id: 'w4', from: 'ZIF1:13', to: 'ZIF2:7', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  const gutterXs = ['w1', 'w2', 'w3', 'w4'].map((id) => routed[id].points[1].x);
  const uniqueXs = new Set(gutterXs);
  assert.equal(uniqueXs.size, 4, `Expected 4 distinct vertical tracks, got ${gutterXs.join(', ')}`);

  const sorted = [...gutterXs].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i] - sorted[i - 1] >= 3.5, 'Parallel gutter tracks must stay visibly separated');
  }
});

test('routeAllWires routes Row 0 LED connections around Row 1 LEDs via inter-column gap', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);
  const routed = routeAllWires(
    [
      { id: 'led0', from: 'ZIF1:15', to: 'LED:0', kind: 'patch-cord' },
      { id: 'led1', from: 'ZIF1:14', to: 'LED:1', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  const led0Path = routed['led0'];
  const led0Term = terminals['LED:0'];
  const led8Term = terminals['LED:8']; // Directly below LED:0 at same X
  assert.ok(led0Path.points.length >= 5, 'Row 0 LED wire should route through bus tray and inter-column sidestep');

  // Verify the vertical drop segment between LED mid-corridor and top bus does NOT align with LED:8 X
  const verticalSegmentsAtRow1 = led0Path.points.filter((p) => p.y > 140 && p.y < 220);
  for (const pt of verticalSegmentsAtRow1) {
    assert.ok(
      Math.abs(pt.x - led8Term.x) > 12,
      `Wire to LED:0 should sidestep Row 1 LED:8 (x=${led8Term.x}), got x=${pt.x}`
    );
  }
  assert.equal(led0Path.points[led0Path.points.length - 1].x, led0Term.x);
  assert.equal(led0Path.points[led0Path.points.length - 1].y, led0Term.y);
});

test('polylineToRoundedPath produces valid rounded SVG path and polylineIntersectsRect detects hits', () => {
  const pts = [
    { x: 100, y: 300 },
    { x: 140, y: 300 },
    { x: 140, y: 400 },
    { x: 180, y: 400 },
  ];
  const d = polylineToRoundedPath(pts, 6);
  assert.ok(d.startsWith('M 100 300'), 'Path must start at first point');
  assert.ok(d.includes('Q 140 300'), 'Path should round first corner');
  assert.ok(d.endsWith('L 180 400'), 'Path must terminate at final point');

  assert.equal(polylineIntersectsRect(pts, 135, 340, 145, 360), true);
  assert.equal(polylineIntersectsRect(pts, 200, 200, 240, 240), false);
});
