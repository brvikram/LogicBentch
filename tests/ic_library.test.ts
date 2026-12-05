import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllICDefinitions,
  getICDefinition,
  canInsertIntoZif,
  canPlaceOnBreadboard,
  filterICDefinitions,
} from '../src/ic-library';
import {
  buildTerminalRegistry,
  computeMouseGuidanceOffset,
  computeWirePath,
  getTerminalGeometry,
  getTopRowLayout,
  getZifLayout,
} from '../src/trainer/boardLayout';
import { parseOverlineSegments, stripTildeText } from '../src/components/LogicLabel';

test('IC library contains exactly all 25 required IC models with verified pin counts', () => {
  const all = getAllICDefinitions();
  assert.equal(all.length, 25);

  const expectedParts = [
    '7400', '7402', '7404', '7408', '7410', '7420', '7427', '7432', '7486', '4077',
    '7483', '7485', '74138', '7446', '7447', '74148', '74153', '74139', '74151',
    '7474', '7476', '7490', '74192', '7495',
    '6116',
  ];

  for (const part of expectedParts) {
    const ic = getICDefinition(part);
    assert.ok(ic, `Missing IC ${part}`);
    assert.equal(ic.pins.length, ic.pinCount, `Pin count mismatch on ${part}`);
    const pinNums = new Set(ic.pins.map((p) => p.pin));
    assert.equal(pinNums.size, ic.pinCount, `Duplicate pin numbers on ${part}`);
  }
});

test('Non-standard power pins and CMOS vs TTL families are accurately defined', () => {
  assert.equal(getICDefinition('4077')?.family, 'CMOS');
  assert.equal(getICDefinition('7486')?.family, 'TTL');
  assert.equal(getICDefinition('7483')?.pins.find((p) => p.direction === 'power-vcc')?.pin, 5);
  assert.equal(getICDefinition('7483')?.pins.find((p) => p.direction === 'power-gnd')?.pin, 12);
  assert.equal(getICDefinition('7476')?.pins.find((p) => p.direction === 'power-vcc')?.pin, 5);
  assert.equal(getICDefinition('7476')?.pins.find((p) => p.direction === 'power-gnd')?.pin, 13);
  assert.equal(getICDefinition('7490')?.pins.find((p) => p.direction === 'power-vcc')?.pin, 5);
  assert.equal(getICDefinition('7490')?.pins.find((p) => p.direction === 'power-gnd')?.pin, 10);
});

test('Socket compatibility validates 14/16-pin ICs in ZIF1..ZIF5 and 24-pin 6116 RAM only in ZIF5', () => {
  assert.equal(canInsertIntoZif('7400', 'ZIF1').ok, true);
  assert.equal(canInsertIntoZif('7447', 'ZIF4').ok, true);
  assert.equal(canInsertIntoZif('6116', 'ZIF1').ok, false);
  assert.equal(canInsertIntoZif('6116', 'ZIF5').ok, true);
  assert.equal(canInsertIntoZif('7400', 'ZIF5').ok, true);
  assert.equal(canInsertIntoZif('7476', 'ZIF5').ok, true);

  assert.equal(canPlaceOnBreadboard('6116', 1, []).ok, true);
  assert.equal(canPlaceOnBreadboard('6116', 29, []).ok, true);
  assert.equal(canPlaceOnBreadboard('6116', 30, []).ok, false);
});

test('General and natural-language IC search queries return accurate top IC matches', () => {
  const and2 = filterICDefinitions('2 pin and', 'all');
  assert.ok(and2.length > 0);
  assert.equal(and2[0].partNumber, '7408');

  const jkff = filterICDefinitions('jk ff', 'all');
  assert.ok(jkff.length > 0);
  assert.equal(jkff[0].partNumber, '7476');

  const dff = filterICDefinitions('d ff', 'all');
  assert.ok(dff.length > 0);
  assert.equal(dff[0].partNumber, '7474');

  const nand3 = filterICDefinitions('3 pin nand', 'all');
  assert.ok(nand3.length > 0);
  assert.equal(nand3[0].partNumber, '7410');

  const nand4 = filterICDefinitions('4 pin nand', 'all');
  assert.ok(nand4.length > 0);
  assert.equal(nand4[0].partNumber, '7420');

  const seg7 = filterICDefinitions('7 seg', 'all');
  assert.ok(seg7.some((ic) => ic.partNumber === '7447' || ic.partNumber === '7446'));

  const shift = filterICDefinitions('shift', 'all');
  assert.ok(shift.length > 0);
  assert.equal(shift[0].partNumber, '7495');

  const ram = filterICDefinitions('ram', 'all');
  assert.ok(ram.length > 0);
  assert.equal(ram[0].partNumber, '6116');
});

test('computeWirePath routes same-column ZIF connections outward into the inter-socket gutter away from pin labels', () => {
  const p1 = getTerminalGeometry('ZIF1:1')!;
  const p4 = getTerminalGeometry('ZIF1:4')!;
  const path = computeWirePath(p1, p4, 'patch-cord', 0);
  // Midpoint X must be to the left of leftTermX (outer gutter), never to the right over pin numbers
  assert.ok(path.midX < p1.x, `Expected midX (${path.midX}) < p1.x (${p1.x})`);
});

test('computeWirePath automatically avoids overlapping pre-existing patch cords in the same corridor', () => {
  const sw0 = getTerminalGeometry('SW:0')!;
  const z1p1 = getTerminalGeometry('ZIF1:1')!;
  const sw1 = getTerminalGeometry('SW:1')!;
  const z1p2 = getTerminalGeometry('ZIF1:2')!;

  const w1 = computeWirePath(sw0, z1p1, 'patch-cord', 0, undefined, []);
  const w2WithoutAvoidance = computeWirePath(sw0, z1p1, 'patch-cord', 0, undefined, []);
  const w2WithAvoidance = computeWirePath(sw0, z1p1, 'patch-cord', 0, undefined, [
    { from: sw0, to: z1p1, midX: w1.midX, midY: w1.midY },
  ]);

  assert.equal(w1.midX, w2WithoutAvoidance.midX);
  assert.equal(w1.midY, w2WithoutAvoidance.midY);

  const dist = Math.hypot(w2WithAvoidance.midX - w1.midX, w2WithAvoidance.midY - w1.midY);
  assert.ok(dist >= 10, `Expected obstacle-avoiding wire midpoint separation >= 10px, got ${dist}`);

  // Also test adjacent parallel wires sharing the same corridor
  const wAdj = computeWirePath(sw1, z1p2, 'patch-cord', 0, undefined, [
    { from: sw0, to: z1p1, midX: w1.midX, midY: w1.midY },
  ]);
  assert.ok(Number.isFinite(wAdj.midX) && Number.isFinite(wAdj.midY));
});

test('computeMouseGuidanceOffset gently follows mouse path direction while clamping extreme excursions', () => {
  const sw0 = getTerminalGeometry('SW:0')!;
  const z1p1 = getTerminalGeometry('ZIF1:1')!;
  const midX = (sw0.x + z1p1.x) / 2;
  const midY = (sw0.y + z1p1.y) / 2;

  const trailLeft = [
    { x: midX - 70, y: midY + 15 },
    { x: midX - 90, y: midY },
    { x: midX - 85, y: midY - 20 },
  ];
  const trailRight = [
    { x: midX + 70, y: midY + 15 },
    { x: midX + 90, y: midY },
    { x: midX + 85, y: midY - 20 },
  ];

  const offLeft = computeMouseGuidanceOffset(sw0, z1p1, trailLeft);
  const offRight = computeMouseGuidanceOffset(sw0, z1p1, trailRight);

  assert.ok(offLeft && offRight);
  assert.notEqual(Math.sign(offLeft.dx), Math.sign(offRight.dx));
  assert.ok(Math.abs(offLeft.dx) <= 42 && Math.abs(offLeft.dy) <= 42);
  assert.ok(Math.abs(offRight.dx) <= 42 && Math.abs(offRight.dy) <= 42);
});

test('Adaptive DKT boardWidth proportionally enlarges internal components instead of stretching empty gaps when Inspector is minimized', () => {
  const z1Open = getZifLayout('ZIF1', 1400);
  const z1Min = getZifLayout('ZIF1', 1740);
  const z5Open = getZifLayout('ZIF5', 1400);
  const z5Min = getZifLayout('ZIF5', 1740);

  // ZIF cradles & DIP IC bodies enlarge noticeably when Inspector is minimized (zoomed presence, not stretched voids)
  assert.ok(z1Open.bodyW >= 92 && z1Open.bodyW <= 108, `Unexpected open bodyW ${z1Open.bodyW}`);
  assert.ok(z1Min.bodyW >= z1Open.bodyW + 20 && z1Min.bodyW <= 134, `Expected enlarged minimized bodyW, got ${z1Open.bodyW} -> ${z1Min.bodyW}`);
  assert.ok(z5Min.bodyW >= z5Open.bodyW + 20 && z5Min.bodyW <= 150, `Expected enlarged ZIF5 bodyW, got ${z5Open.bodyW} -> ${z5Min.bodyW}`);
  // Inter-socket corridor gaps stay compact rather than stretching into huge empty channels
  assert.ok(z1Min.gap >= z1Open.gap && z1Min.gap <= 28, `Expected compact inter-socket gap <= 28px, got ${z1Min.gap}`);
  // 24-pin ZIF5 gets dedicated extra horizontal width and generous row pitch
  assert.ok(z5Open.width > z1Open.width + 15, `Expected ZIF5 width (${z5Open.width}) > ZIF1 (${z1Open.width})`);
  assert.ok(z5Open.pinStepY >= 26.5, `Expected generous ZIF5 pinStepY >= 26.5, got ${z5Open.pinStepY}`);
  assert.ok(z5Min.baseX + z5Min.width <= 1740 - 30, 'ZIF5 must stay cleanly inside right chassis margin');
  assert.ok(z5Min.baseX > z5Open.baseX);

  // Top-row hardware modules scale their internal controls proportionally
  const topOpen = getTopRowLayout(1400);
  const topMin = getTopRowLayout(1740);
  assert.ok(topMin.leds.bezelR > topOpen.leds.bezelR + 1.2, 'Output LED bezels should enlarge proportionally');
  assert.ok(topMin.leds.domeR > topOpen.leds.domeR + 1.0, 'Output LED domes should enlarge proportionally');
  assert.ok(topMin.power.rockerW > topOpen.power.rockerW + 8, 'Power rocker should enlarge proportionally');
  assert.ok(topMin.clock.btnW > topOpen.clock.btnW + 6, 'Clock controls should enlarge proportionally');
  assert.ok(topMin.display.digitScale > topOpen.display.digitScale + 0.08, '7-seg display should enlarge proportionally');

  const regWide = buildTerminalRegistry(1740);
  const regOpen = buildTerminalRegistry(1400);
  assert.ok(regWide['SW:15'].x > regOpen['SW:15'].x);
  assert.ok(regWide['ZIF1:1'].radius > regOpen['ZIF1:1'].radius + 0.5, 'ZIF jack radii should enlarge proportionally');
  assert.ok(regWide['LED:0'].radius > regOpen['LED:0'].radius + 0.5, 'LED jack radii should enlarge proportionally');

  // Split 7-Segment Display vertical columns have spacious horizontal & vertical separation
  assert.ok(regOpen['DISP1:f'].x - regOpen['DISP1:a'].x >= 45, '7-seg columns must have >= 45px separation');
  assert.ok(regOpen['DISP1:b'].y - regOpen['DISP1:a'].y >= 26, '7-seg rows must have >= 26px pitch');

  // 4-bit nibble grouping on both Output LEDs and Input Switches
  const ledIntraStep = regOpen['LED:3'].x - regOpen['LED:2'].x;
  const ledNibbleStep = regOpen['LED:4'].x - regOpen['LED:3'].x;
  assert.ok(ledNibbleStep > ledIntraStep + 10, `Expected LED nibble gap, got ${ledNibbleStep} vs ${ledIntraStep}`);

  const swIntraStep = regOpen['SW:3'].x - regOpen['SW:2'].x;
  const swNibbleStep = regOpen['SW:4'].x - regOpen['SW:3'].x;
  assert.ok(swNibbleStep > swIntraStep + 8, `Expected switch nibble gap, got ${swNibbleStep} vs ${swIntraStep}`);
});

test('parseOverlineSegments converts all tilde and grouped active-low notations into overline segments without visible tildes', () => {
  assert.deepEqual(parseOverlineSegments('~RD'), [{ text: 'RD', overline: true }]);
  assert.deepEqual(parseOverlineSegments('~1PRE'), [{ text: '1PRE', overline: true }]);
  assert.deepEqual(parseOverlineSegments('~BI/~RBO'), [
    { text: 'BI', overline: true },
    { text: '/', overline: false },
    { text: 'RBO', overline: true },
  ]);
  assert.deepEqual(parseOverlineSegments('1Y = ~(1A · 1B)'), [
    { text: '1Y = ', overline: false },
    { text: '1A · 1B', overline: true },
  ]);
  assert.deepEqual(parseOverlineSegments('~CLK1↓'), [
    { text: 'CLK1', overline: true },
    { text: '↓', overline: false },
  ]);
  assert.equal(stripTildeText('Write: ~CE=0, ~WR=0'), 'Write: CE=0, WR=0');
  assert.equal(stripTildeText('~1PRE').includes('~'), false);
});


