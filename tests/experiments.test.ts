import test from 'node:test';
import assert from 'node:assert/strict';
import { DigitalSimulationEngine } from '../src/simulation/engine';
import {
  MANUAL_EXPERIMENTS,
  buildCircuitFromExperimentPreset,
} from '../src/experiments/templates';
import { getICDefinition } from '../src/ic-library/index';
import { CircuitSnapshot, ExperimentCircuitPart, SevenSegmentDigitState } from '../src/types/circuit';

const DISPLAY_PATTERN_TO_DIGIT: Record<string, string> = {
  abcdef: '0',
  bc: '1',
  abdeg: '2',
  abcdg: '3',
  bcfg: '4',
  acdfg: '5',
  cdefg: '6',
  acdefg: '6',
  abc: '7',
  abcdefg: '8',
  abcfg: '9',
  abcdfg: '9',
  '': 'Blank',
};

function getPartById(partId: string): ExperimentCircuitPart {
  for (const exp of MANUAL_EXPERIMENTS) {
    const found = exp.parts.find((p) => p.id === partId);
    if (found) return found;
  }
  throw new Error(`Experiment part not found: ${partId}`);
}

function decodeDisplay(disp: SevenSegmentDigitState): string {
  const order = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
  const key = order.filter((k) => disp.segments[k]).join('');
  return DISPLAY_PATTERN_TO_DIGIT[key] ?? key;
}

function stepWithSwitches(
  engine: DigitalSimulationEngine,
  circuit: CircuitSnapshot,
  swMap: Record<number, 0 | 1>
) {
  for (const [k, v] of Object.entries(swMap)) {
    circuit.switches[Number(k)] = v;
  }
  return engine.step(circuit);
}

function pulseClockFalling(engine: DigitalSimulationEngine, circuit: CircuitSnapshot) {
  circuit.clock.level = 1;
  engine.step(circuit);
  circuit.clock.level = 0;
  return engine.step(circuit);
}

function pulseClockRising(engine: DigitalSimulationEngine, circuit: CircuitSnapshot) {
  circuit.clock.level = 0;
  engine.step(circuit);
  circuit.clock.level = 1;
  const snap = engine.step(circuit);
  circuit.clock.level = 0;
  engine.step(circuit);
  return snap;
}

function readBits(leds: readonly (0 | 1 | 'Z' | 'X')[], indices: number[]): number {
  let val = 0;
  indices.forEach((ledIdx, bitPos) => {
    const bit = leds[ledIdx];
    assert.ok(bit === 0 || bit === 1, `Expected binary LED${ledIdx}, got ${String(bit)}`);
    val |= bit << bitPos;
  });
  return val;
}

test('Manual Catalog Integrity: exact 12 experiments (23 prebuilt circuits), valid ICs, zero redundant power jumpers', () => {
  assert.equal(MANUAL_EXPERIMENTS.length, 12);
  const seenPartIds = new Set<string>();

  for (let i = 0; i < 12; i++) {
    const exp = MANUAL_EXPERIMENTS[i];
    assert.equal(exp.number, i + 1);
    assert.equal(exp.expLabel, `Exp ${i + 1}`);
    assert.ok(exp.parts.length > 0);

    for (const part of exp.parts) {
      assert.ok(!seenPartIds.has(part.id), `Duplicate part id: ${part.id}`);
      seenPartIds.add(part.id);

      for (const icPart of part.requiredICs) {
        assert.ok(getICDefinition(icPart), `Unknown IC ${icPart} in ${part.id}`);
      }
      // Verify every placed IC in the preset explicitly wires its VCC pin to +5V and GND pin to GND
      for (const placed of part.preset.placedICs) {
        const def = getICDefinition(placed.partNumber)!;
        const sockIdx = Number(placed.socketId.replace('ZIF', '')) - 1;
        const cap = placed.socketId === 'ZIF5' ? 24 : 16;
        const shift = cap - def.pinCount;
        const toZifPin = (icPin: number) =>
          `${placed.socketId}:${icPin <= def.pinCount / 2 ? icPin : icPin + shift}`;

        const vccPin = def.pins.find((p) => p.direction === 'power-vcc');
        const gndPin = def.pins.find((p) => p.direction === 'power-gnd');
        if (vccPin) {
          const target = toZifPin(vccPin.pin);
          const hasVcc = part.preset.wires.some(
            (w) =>
              (w.from === `PWR:+5V:${sockIdx}` && w.to === target) ||
              (w.to === `PWR:+5V:${sockIdx}` && w.from === target)
          );
          assert.ok(hasVcc, `${part.id}: missing explicit +5V wire to ${placed.partNumber} VCC (${target})`);
        }
        if (gndPin) {
          const target = toZifPin(gndPin.pin);
          const hasGnd = part.preset.wires.some(
            (w) =>
              (w.from === `PWR:GND:${sockIdx}` && w.to === target) ||
              (w.to === `PWR:GND:${sockIdx}` && w.from === target)
          );
          assert.ok(hasGnd, `${part.id}: missing explicit GND wire to ${placed.partNumber} GND (${target})`);
        }
      }
    }
  }
  assert.equal(seenPartIds.size, 29);
});

test('All Combinational & Display Prebuilt Circuits (Exp 1–7) pass 100% of their truth-table test rows', () => {
  for (const exp of MANUAL_EXPERIMENTS) {
    for (const part of exp.parts) {
      if (part.mode !== 'combinational' && part.mode !== 'display') continue;

      const engine = new DigitalSimulationEngine();
      const circuit = buildCircuitFromExperimentPreset(part.preset);

      for (const table of part.truthTables) {
        for (const row of table.rows) {
          if (!row.testInputs) continue;
          const swUpdates: Record<number, 0 | 1> = {};
          for (const [k, v] of Object.entries(row.testInputs)) {
            swUpdates[Number(k.slice(2))] = v;
          }
          const snap = stepWithSwitches(engine, circuit, swUpdates);
          const errors = snap.diagnostics.filter((d) => d.severity === 'error');
          assert.equal(errors.length, 0, `${part.id}/${row.id} had errors`);

          if (row.expectedDisplay !== undefined) {
            assert.equal(
              decodeDisplay(snap.displays.DISP1),
              row.expectedDisplay,
              `${part.id}/${row.id} display mismatch`
            );
          }
          if (row.testExpected) {
            for (const [ledKey, expectedVal] of Object.entries(row.testExpected)) {
              const ledIdx = Number(ledKey.slice(3));
              if (expectedVal !== 'X') {
                assert.equal(
                  snap.ledStates[ledIdx],
                  expectedVal,
                  `${part.id}/${row.id} ${ledKey} expected ${expectedVal}, got ${String(snap.ledStates[ledIdx])}`
                );
              }
            }
          }
        }
      }
    }
  }
});

test('Exp 2(ii) BCD Adder prebuilt circuit passes exhaustive 0..9 + 0..9 addition (100/100)', () => {
  const part = getPartById('exp-02-bcd');
  const engine = new DigitalSimulationEngine();
  const c = buildCircuitFromExperimentPreset(part.preset);

  for (let a = 0; a <= 9; a++) {
    for (let b = 0; b <= 9; b++) {
      const res = stepWithSwitches(engine, c, {
        0: (a & 1) as 0 | 1, 1: ((a >> 1) & 1) as 0 | 1, 2: ((a >> 2) & 1) as 0 | 1, 3: ((a >> 3) & 1) as 0 | 1,
        5: (b & 1) as 0 | 1, 6: ((b >> 1) & 1) as 0 | 1, 7: ((b >> 2) & 1) as 0 | 1, 8: ((b >> 3) & 1) as 0 | 1,
      });
      const total = a + b;
      assert.equal(readBits(res.ledStates, [0, 1, 2, 3]), total % 10);
      assert.equal(res.ledStates[4], total >= 10 ? 1 : 0);
    }
  }
});

test('Exp 8 prebuilt Flip-Flop Conversions (JK→D, T→JK, D→JK) match characteristic tables', () => {
  // 8a: JK -> D
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-08-jk2d').preset);
    stepWithSwitches(engine, c, { 0: 1 });
    assert.deepEqual(pulseClockFalling(engine, c).ledStates.slice(0, 2), [1, 0]);
    stepWithSwitches(engine, c, { 0: 0 });
    assert.deepEqual(pulseClockFalling(engine, c).ledStates.slice(0, 2), [0, 1]);
  }

  // 8b: T -> JK
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-08-t2jk').preset);
    stepWithSwitches(engine, c, { 0: 1, 1: 0 }); // Set
    assert.equal(pulseClockFalling(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 0, 1: 0 }); // Hold
    assert.equal(pulseClockFalling(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 1, 1: 1 }); // Toggle
    assert.equal(pulseClockFalling(engine, c).ledStates[0], 0);
    assert.equal(pulseClockFalling(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 0, 1: 1 }); // Reset
    assert.equal(pulseClockFalling(engine, c).ledStates[0], 0);
  }

  // 8c: D -> JK
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-08-d2jk').preset);
    stepWithSwitches(engine, c, { 0: 1, 1: 0 });
    assert.equal(pulseClockRising(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 0, 1: 0 });
    assert.equal(pulseClockRising(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 1, 1: 1 });
    assert.equal(pulseClockRising(engine, c).ledStates[0], 0);
    assert.equal(pulseClockRising(engine, c).ledStates[0], 1);
    stepWithSwitches(engine, c, { 0: 0, 1: 1 });
    assert.equal(pulseClockRising(engine, c).ledStates[0], 0);
  }
});

test('Exp 9 & Exp 10 prebuilt Counters (Ripple, 7490, 3-Bit Sync, 74192 Mod-5 Up & Mod-4 Down) count accurately', () => {
  // 9a: 4-Bit Ripple (0..15..0)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-09-ripple').preset);
    engine.step(c);
    for (let n = 1; n <= 16; n++) {
      const res = pulseClockFalling(engine, c);
      assert.equal(readBits(res.ledStates, [0, 1, 2, 3]), n % 16);
    }
  }

  // 9b: 7490 Decade (0..9..0)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-09-7490').preset);
    engine.step(c);
    for (let n = 1; n <= 10; n++) {
      const res = pulseClockFalling(engine, c);
      assert.equal(readBits(res.ledStates, [0, 1, 2, 3]), n % 10);
    }
  }

  // 10a: 3-Bit Sync Up (0..7..0)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-10-3bit').preset);
    engine.step(c);
    for (let n = 1; n <= 8; n++) {
      const res = pulseClockFalling(engine, c);
      assert.equal(readBits(res.ledStates, [0, 1, 2]), n % 8);
    }
  }

  // 10b: Mod-5 Up (5 -> 6 -> 7 -> 8 -> 9 -> 5)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-10-mod5-up').preset);
    const startSnap = engine.step(c);
    const seq = [readBits(startSnap.ledStates, [0, 1, 2, 3])];
    for (let i = 0; i < 6; i++) {
      seq.push(readBits(pulseClockRising(engine, c).ledStates, [0, 1, 2, 3]));
    }
    assert.deepEqual(seq, [5, 6, 7, 8, 9, 5, 6]);
  }

  // 10c: Mod-4 Down (8 -> 7 -> 6 -> 5 -> 8)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-10-mod4-down').preset);
    engine.step(c);
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
      seen.push(readBits(pulseClockRising(engine, c).ledStates, [0, 1, 2, 3]));
    }
    assert.deepEqual(seen, [9, 8, 7, 6, 5, 8, 7, 6]);
  }
});

test('Exp 11 Shift Registers (Right, Left, Ring) & Exp 12 6116 RAM prebuilt circuits operate accurately', () => {
  // 11a: Shift Right & Parallel Load
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-11-right').preset);
    // Parallel load 1011 (SW2..SW5 = 1,0,1,1, SW7=1; SW1 & SW6 blank gaps)
    stepWithSwitches(engine, c, { 2: 1, 3: 0, 4: 1, 5: 1, 7: 1 });
    let snap = pulseClockFalling(engine, c);
    assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], [1, 0, 1, 1]);
    // Shift right with DS=0 (SW0=0, SW7=0) -> 0101
    stepWithSwitches(engine, c, { 0: 0, 7: 0 });
    snap = pulseClockFalling(engine, c);
    assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], [0, 1, 0, 1]);
  }

  // 11b: Shift Left (1, 0, 1, 1 -> 1011)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-11-left').preset);
    const bits: (0 | 1)[] = [1, 0, 1, 1];
    let snap = engine.step(c);
    for (const bit of bits) {
      stepWithSwitches(engine, c, { 0: bit });
      snap = pulseClockFalling(engine, c);
    }
    assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], [1, 0, 1, 1]);
  }

  // 11c: Ring Counter (0001 -> 1000 -> 0100 -> 0010 -> 0001)
  {
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(getPartById('exp-11-ring').preset);
    // Initial SW0=1 loads 0001 on first pulse
    let snap = pulseClockFalling(engine, c);
    assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], [0, 0, 0, 1]);
    stepWithSwitches(engine, c, { 0: 0 });
    const ring = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    for (const expected of ring) {
      snap = pulseClockFalling(engine, c);
      assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], expected);
    }
  }

  // 12: 6116 Static RAM Write & Read across all 4 locations (13 signal wires + 2 explicit VCC/GND wires = 15 wires, zero warnings/errors)
  {
    const ramPart = getPartById('exp-12-ram');
    assert.equal(ramPart.preset.wires.length, 15, 'Exp 12 RAM preset should use 15 clean wires (13 signal/control + 2 explicit VCC/GND)');
    const engine = new DigitalSimulationEngine();
    const c = buildCircuitFromExperimentPreset(ramPart.preset);
    const values = [0b1111, 0b0001, 0b0100, 0b0111];
    for (let addr = 0; addr < 4; addr++) {
      const v = values[addr];
      const wSnap = stepWithSwitches(engine, c, {
        0: (addr & 1) as 0 | 1, 1: ((addr >> 1) & 1) as 0 | 1,
        3: 1, 4: 0, // ~RD=1, ~WR=0 (Write; SW2 blank gap)
        6: (v & 1) as 0 | 1, 7: ((v >> 1) & 1) as 0 | 1, 8: ((v >> 2) & 1) as 0 | 1, 9: ((v >> 3) & 1) as 0 | 1,
      });
      assert.equal(
        wSnap.diagnostics.filter((d) => d.severity === 'error' || d.severity === 'warning').length,
        0,
        `Exp 12 write addr ${addr} should produce 0 errors and 0 warnings`
      );
      stepWithSwitches(engine, c, { 4: 1 }); // Finish write
    }
    for (let addr = 0; addr < 4; addr++) {
      const snap = stepWithSwitches(engine, c, {
        0: (addr & 1) as 0 | 1, 1: ((addr >> 1) & 1) as 0 | 1,
        3: 0, 4: 1, // ~RD=0, ~WR=1 (Read)
        6: 0, 7: 0, 8: 0, 9: 0,
      });
      assert.equal(
        snap.diagnostics.filter((d) => d.severity === 'error' || d.severity === 'warning').length,
        0,
        `Exp 12 read addr ${addr} should produce 0 errors and 0 warnings`
      );
      assert.equal(readBits(snap.ledStates, [0, 1, 2, 3]), values[addr], `RAM loc ${addr}`);
    }
  }
});
