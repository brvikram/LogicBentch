import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_WIDTH,
  buildTerminalRegistry,
  countInteriorBezierCrossings,
  getPatchCordGrabScale,
  polylineIntersectsRect,
  polylineToRoundedPath,
  rerouteDraggedWire,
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
  assert.ok(led0Path.points.length >= 5, 'Row 0 LED wire should expose control and apex points');

  // Verify the curve control/apex points between LED mid-corridor and top bus do NOT align with LED:8 X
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

  const routed = routeAllWires(
    [{ id: 'cord1', from: 'ZIF1:15', to: 'LED:0', kind: 'patch-cord' }],
    buildTerminalRegistry(BOARD_WIDTH),
    BOARD_WIDTH
  );
  assert.ok(routed.cord1.d.includes(' C '), 'Patch cord path must use smooth cubic Bezier curves');
  assert.ok(
    !routed.cord1.d.includes(' L '),
    'Real-world flexible patch cord must be a continuous cubic Bezier without rigid L segments'
  );
  assert.ok(
    routed.cord1.sampledPoints.length > routed.cord1.points.length,
    'Patch cord must expose sampled curve points for hit testing'
  );
});

test('patch cords can be grabbed anywhere and dragged freely anywhere on the board without channel clamping', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);
  const unbent = routeAllWires(
    [{ id: 'free1', from: 'ZIF1:1', to: 'ZIF3:15', kind: 'patch-cord' }],
    terminals,
    BOARD_WIDTH
  ).free1;

  // Drag the cord 240px horizontally and -180px vertically right over socket bodies
  const bent = routeAllWires(
    [
      {
        id: 'free1',
        from: 'ZIF1:1',
        to: 'ZIF3:15',
        kind: 'patch-cord',
        controlOffset: { dx: 240, dy: -180 },
      },
    ],
    terminals,
    BOARD_WIDTH
  ).free1;

  assert.equal(Math.round(bent.midX - unbent.midX), 240, 'Apex X must shift 1:1 without channel clamping');
  assert.equal(Math.round(bent.midY - unbent.midY), -180, 'Apex Y must shift 1:1 without channel clamping');

  // Verify the actual sampled midpoint at t = 0.5 passes directly through (bent.midX, bent.midY)
  const midSample = bent.sampledPoints[Math.floor(bent.sampledPoints.length / 2)];
  assert.ok(Math.abs(midSample.x - bent.midX) <= 0.5);
  assert.ok(Math.abs(midSample.y - bent.midY) <= 0.5);

  // Verify grab scale is 1.0 at midpoint and > 1.0 near quarter-chord so any grabbed point tracks cursor 1:1
  const midGrabScale = getPatchCordGrabScale(unbent.sampledPoints, {
    x: unbent.midX,
    y: unbent.midY,
  });
  assert.ok(Math.abs(midGrabScale - 1) < 0.05);
  const quarterPt = unbent.sampledPoints[Math.floor(unbent.sampledPoints.length * 0.25)];
  const quarterGrabScale = getPatchCordGrabScale(unbent.sampledPoints, quarterPt);
  assert.ok(quarterGrabScale > 1.25 && quarterGrabScale < 1.5, `Expected ~1.33, got ${quarterGrabScale}`);
});

test('routeAllWires keeps diagonal LED bundles in concentric order and bounds unbent switch cords above toggle labels', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);
  const routed = routeAllWires(
    [
      { id: 'd0', from: 'ZIF5:9', to: 'LED:0', kind: 'patch-cord' },
      { id: 'd1', from: 'ZIF5:10', to: 'LED:1', kind: 'patch-cord' },
      { id: 'd2', from: 'ZIF5:11', to: 'LED:2', kind: 'patch-cord' },
      { id: 'd3', from: 'ZIF5:13', to: 'LED:3', kind: 'patch-cord' },
      { id: 'sw0', from: 'SW:0', to: 'ZIF5:8', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  assert.ok(
    routed.d0.midX < routed.d1.midX &&
      routed.d1.midX < routed.d2.midX &&
      routed.d2.midX < routed.d3.midX,
    'Diagonal LED bundle midpoints must progress monotonically left-to-right without crossing'
  );
  assert.ok(
    routed.sw0.midY <= 662,
    `Unbent bottom switch cord apex must stay in lower switch apron (<= 662), got ${routed.sw0.midY}`
  );

  // Verify zero interior Bezier crossings on nested non-alternating parallel bundles
  const nestedBundle = routeAllWires(
    [
      { id: 'n0', from: 'LED:0', to: 'ZIF5:12', kind: 'patch-cord' },
      { id: 'n1', from: 'LED:1', to: 'ZIF5:11', kind: 'patch-cord' },
      { id: 'n2', from: 'LED:2', to: 'ZIF5:10', kind: 'patch-cord' },
      { id: 'n3', from: 'LED:3', to: 'ZIF5:9', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );
  const nestedIds = ['n0', 'n1', 'n2', 'n3'];
  for (let i = 0; i < nestedIds.length; i++) {
    for (let j = i + 1; j < nestedIds.length; j++) {
      const crossings = countInteriorBezierCrossings(
        nestedBundle[nestedIds[i]].sampledPoints,
        nestedBundle[nestedIds[j]].sampledPoints
      );
      assert.equal(
        crossings,
        0,
        `Expected 0 interior Bezier crossings between nested cords ${nestedIds[i]} and ${nestedIds[j]}, got ${crossings}`
      );
    }
  }
});

test('rerouteDraggedWire dynamically adapts Bezier tangent curvature during dragging while matching full routing in O(1)', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);
  const baseMap = routeAllWires(
    [
      { id: 'w1', from: 'ZIF1:2', to: 'ZIF3:15', kind: 'patch-cord' },
      { id: 'w2', from: 'ZIF1:3', to: 'ZIF3:14', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  const rest = baseMap.w1;
  const restTangentDx = rest.points[3].x - rest.points[1].x;
  const restTangentDy = rest.points[3].y - rest.points[1].y;
  const restTangentMag = Math.hypot(restTangentDx, restTangentDy);

  // Drag wire w1 significantly downward and sideways across the board, seeding from rest.fanDx/fanDy
  // exactly as TrainerBoardSVG does when grabbing an initially fanned wire
  const dragDx = Math.round((rest.fanDx ?? 0) + 140);
  const dragDy = Math.round((rest.fanDy ?? 0) + 190);
  const dragged = rerouteDraggedWire(
    terminals['ZIF1:2'],
    terminals['ZIF3:15'],
    'patch-cord',
    dragDx,
    dragDy,
    rest,
    BOARD_WIDTH
  );

  const dragTangentDx = dragged.points[3].x - dragged.points[1].x;
  const dragTangentDy = dragged.points[3].y - dragged.points[1].y;
  const dragTangentMag = Math.hypot(dragTangentDx, dragTangentDy);

  // Curvature tangent span widens dynamically as the physical cord is stretched into a deep loop
  assert.ok(
    dragTangentMag > restTangentMag * 1.08,
    `Expected dynamic tangent span (${dragTangentMag}) to widen compared to rest (${restTangentMag})`
  );

  // Exact 1:1 cursor tracking at B(0.5) is preserved without any initial jump
  assert.ok(Math.abs(Math.round(dragged.midX - rest.midX) - 140) <= 1);
  assert.ok(Math.abs(Math.round(dragged.midY - rest.midY) - 190) <= 1);

  // Verify O(1) incremental rerouteDraggedWire matches full routeAllWires output bit-for-bit
  const fullWithOffset = routeAllWires(
    [
      {
        id: 'w1',
        from: 'ZIF1:2',
        to: 'ZIF3:15',
        kind: 'patch-cord',
        controlOffset: { dx: dragDx, dy: dragDy },
      },
      { id: 'w2', from: 'ZIF1:3', to: 'ZIF3:14', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  ).w1;
  assert.equal(dragged.d, fullWithOffset.d);
});

test('manually bent patch cords remain bit-for-bit invariant when new probes are connected or other probes are bent', () => {
  const terminals = buildTerminalRegistry(BOARD_WIDTH);

  const afterBendA = routeAllWires(
    [
      {
        id: 'probeA',
        from: 'ZIF1:2',
        to: 'ZIF3:15',
        kind: 'patch-cord',
        controlOffset: { dx: 115, dy: -140 },
      },
      { id: 'probeB', from: 'ZIF1:3', to: 'ZIF3:14', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  // Now connect two brand-new probes into the exact same span bucket AND manually bend probeB
  const afterMoreProbes = routeAllWires(
    [
      {
        id: 'probeA',
        from: 'ZIF1:2',
        to: 'ZIF3:15',
        kind: 'patch-cord',
        controlOffset: { dx: 115, dy: -140 },
      },
      {
        id: 'probeB',
        from: 'ZIF1:3',
        to: 'ZIF3:14',
        kind: 'patch-cord',
        controlOffset: { dx: -85, dy: 120 },
      },
      { id: 'probeC', from: 'ZIF1:4', to: 'ZIF3:13', kind: 'patch-cord' },
      { id: 'probeD', from: 'ZIF1:5', to: 'ZIF3:12', kind: 'patch-cord' },
    ],
    terminals,
    BOARD_WIDTH
  );

  assert.equal(
    afterMoreProbes.probeA.d,
    afterBendA.probeA.d,
    'Previously bent probeA path must stay bit-for-bit identical when new probes are connected or another probe is bent'
  );
  assert.equal(afterMoreProbes.probeA.midX, afterBendA.probeA.midX);
  assert.equal(afterMoreProbes.probeA.midY, afterBendA.probeA.midY);
});


