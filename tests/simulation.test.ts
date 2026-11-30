import test from 'node:test';
import assert from 'node:assert/strict';
import { DigitalSimulationEngine } from '../src/simulation/engine';
import {
  classifyWireConnection,
  getConnectedPinDisplayName,
  getDisplayedZifPinInfo,
  getICPinTerminalId,
  getTerminalConnectionCallout,
} from '../src/simulation/netlist';
import { getICDefinition } from '../src/ic-library';
import { MANUAL_EXPERIMENTS, buildCircuitFromExperimentPreset } from '../src/experiments/templates';
import { CircuitSnapshot, Wire } from '../src/types/circuit';

function baseCircuit(): CircuitSnapshot {
  return {
    powerOn: true,
    switches: Array(16).fill(0) as (0 | 1)[],
    clock: {
      mode: 'manual',
      autoRunning: false,
      frequencyHz: 1,
      dutyCyclePercent: 50,
      level: 0,
    },
    pulse: {
      running: false,
      frequencyHz: 2,
      dutyCyclePercent: 50,
      level: 0,
    },
    placedICs: [],
    wires: [],
  };
}

let wid = 1;
function wire(from: string, to: string, color: Wire['color'] = 'yellow'): Wire {
  return { id: `w_${wid++}`, from, to, color, kind: 'patch-cord' };
}

test('Test 1: 7400 Quad NAND gate verifies mandatory VCC/GND wiring, full truth table, and reverse-polarity protection', () => {
  const engine = new DigitalSimulationEngine();
  const c = baseCircuit();
  c.placedICs = [{ instanceId: 'ic1', partNumber: '7400', placement: { kind: 'zif', socketId: 'ZIF1' } }];
  c.wires = [
    wire('SW:0', 'ZIF1:1'),
    wire('SW:1', 'ZIF1:2'),
    wire('ZIF1:3', 'LED:0'),
  ];

  // When main trainer power is OFF -> output should be Z and diagnostics report POWER_OFF
  c.powerOn = false;
  let snap = engine.step(c);
  assert.equal(snap.ledStates[0], 'Z');
  assert.ok(snap.diagnostics.some((d) => d.code === 'POWER_OFF'));

  // Switch main trainer power ON without VCC/GND wires -> IC remains unpowered (MISSING_VCC & MISSING_GND)
  c.powerOn = true;
  snap = engine.step(c);
  assert.equal(snap.ledStates[0], 'Z');
  assert.ok(snap.diagnostics.some((d) => d.code === 'MISSING_VCC'));
  assert.ok(snap.diagnostics.some((d) => d.code === 'MISSING_GND'));

  // Connect explicit +5V (Pin 14 -> ZIF1:16) and GND (Pin 7 -> ZIF1:7) wires -> IC operates normally
  c.wires.push(wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:7', 'black'));
  const combos: Array<[0 | 1, 0 | 1, 0 | 1]> = [
    [0, 0, 1],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, 0],
  ];
  for (const [a, b, expected] of combos) {
    c.switches[0] = a;
    c.switches[1] = b;
    snap = engine.step(c);
    assert.equal(snap.ledStates[0], expected, `7400 NAND(${a},${b})`);
  }

  // Reversed polarity on VCC pin (replacing +5V with GND on ZIF1:16) disables IC and reports POWER_REVERSED
  c.wires = c.wires.filter((w) => !(w.from === 'PWR:+5V:0' && w.to === 'ZIF1:16'));
  c.wires.push(wire('PWR:GND:0', 'ZIF1:16', 'black'));
  snap = engine.step(c);
  assert.equal(snap.ledStates[0], 'Z');
  assert.ok(snap.diagnostics.some((d) => d.code === 'POWER_REVERSED'));

  // Remove reversed wire and output wire -> LED returns to Z
  c.wires = c.wires.filter((w) => w.to !== 'ZIF1:16' && w.to !== 'LED:0');
  snap = engine.step(c);
  assert.equal(snap.ledStates[0], 'Z');
});

test('Test 2: Basic Logic Gates (7402 NOR, 7404 NOT, 7408 AND, 7410 3-NAND, 7420 4-NAND, 7427 3-NOR, 7432 OR, 7486 XOR, 4077 CMOS XNOR)', () => {
  // 7402 NOR (pin 1 is output, pins 2 & 3 inputs)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7402', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:2'),
      wire('SW:1', 'ZIF1:3'),
      wire('ZIF1:1', 'LED:0'),
    ];
    c.switches[0] = 0; c.switches[1] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);
    c.switches[0] = 1; c.switches[1] = 0;
    assert.equal(engine.step(c).ledStates[0], 0);
  }

  // 7404 NOT
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'),
      wire('ZIF1:2', 'LED:0'),
    ];
    c.switches[0] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);
    c.switches[0] = 1;
    assert.equal(engine.step(c).ledStates[0], 0);
  }

  // 7408 AND, 7432 OR, 7486 XOR
  for (const [part, table] of [
    ['7408', [0, 0, 0, 1]],
    ['7432', [0, 1, 1, 1]],
    ['7486', [0, 1, 1, 0]],
  ] as const) {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: part, placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'),
      wire('SW:1', 'ZIF1:2'),
      wire('ZIF1:3', 'LED:0'),
    ];
    for (let i = 0; i < 4; i++) {
      c.switches[0] = (i >> 1) as 0 | 1;
      c.switches[1] = (i & 1) as 0 | 1;
      assert.equal(engine.step(c).ledStates[0], table[i], `${part} combo ${i}`);
    }
  }

  // 7410 3-input NAND (Gate 1: pins 1,2,13 -> 12; in ZIF1 pin 13 is ZIF1:15, pin 12 is ZIF1:14)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7410', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'),
      wire('SW:1', 'ZIF1:2'),
      wire('SW:2', 'ZIF1:15'),
      wire('ZIF1:14', 'LED:0'),
    ];
    c.switches[0] = 1; c.switches[1] = 1; c.switches[2] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);
    c.switches[2] = 1;
    assert.equal(engine.step(c).ledStates[0], 0);
  }

  // 7420 4-input NAND (Gate 1: 1,2,4,5 -> 6)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7420', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'),
      wire('SW:1', 'ZIF1:2'),
      wire('SW:2', 'ZIF1:4'),
      wire('SW:3', 'ZIF1:5'),
      wire('ZIF1:6', 'LED:0'),
    ];
    c.switches[0] = 1; c.switches[1] = 1; c.switches[2] = 1; c.switches[3] = 1;
    assert.equal(engine.step(c).ledStates[0], 0);
    c.switches[3] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);
  }

  // 7427 3-input NOR (Gate 1: 1,2,13 -> 12 -> ZIF1:14)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7427', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'),
      wire('SW:1', 'ZIF1:2'),
      wire('SW:2', 'ZIF1:15'),
      wire('ZIF1:14', 'LED:0'),
    ];
    c.switches[0] = 0; c.switches[1] = 0; c.switches[2] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);
    c.switches[2] = 1;
    assert.equal(engine.step(c).ledStates[0], 0);
  }

  // 4077 CMOS XNOR (Gate 2: pins 5,6 -> 4)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '4077', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:5'),
      wire('SW:1', 'ZIF1:6'),
      wire('ZIF1:4', 'LED:0'),
    ];
    c.switches[0] = 0; c.switches[1] = 0;
    const snap = engine.step(c);
    assert.equal(snap.ledStates[0], 1);
    assert.ok(snap.diagnostics.some((d) => d.code === 'CMOS_FLOATING_INPUT'));
    c.switches[0] = 1; c.switches[1] = 0;
    assert.equal(engine.step(c).ledStates[0], 0);
  }
});

test('Test 3: Combinational ICs (7483, 7485, 74138, 74139, 74148, 74151, 74153)', () => {
  // 7483 4-bit Full Adder (non-standard VCC=5, GND=12): 0101 (5) + 0111 (7) + Cin(1) = 13 (1101, C4=0)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7483', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:5', 'red'),
      wire('PWR:GND:0', 'ZIF1:12', 'black'),
      // A = SW0..3 (A1=10, A2=8, A3=3, A4=1)
      wire('SW:0', 'ZIF1:10'), wire('SW:1', 'ZIF1:8'), wire('SW:2', 'ZIF1:3'), wire('SW:3', 'ZIF1:1'),
      // B = SW4..7 (B1=11, B2=7, B3=4, B4=16)
      wire('SW:4', 'ZIF1:11'), wire('SW:5', 'ZIF1:7'), wire('SW:6', 'ZIF1:4'), wire('SW:7', 'ZIF1:16'),
      wire('SW:8', 'ZIF1:13'), // C0
      // Sum -> LED0..3 (S1=9, S2=6, S3=2, S4=15), C4=14 -> LED4
      wire('ZIF1:9', 'LED:0'), wire('ZIF1:6', 'LED:1'), wire('ZIF1:2', 'LED:2'), wire('ZIF1:15', 'LED:3'),
      wire('ZIF1:14', 'LED:4'),
    ];
    // A = 5 (0101)
    c.switches[0] = 1; c.switches[1] = 0; c.switches[2] = 1; c.switches[3] = 0;
    // B = 7 (0111)
    c.switches[4] = 1; c.switches[5] = 1; c.switches[6] = 1; c.switches[7] = 0;
    // Cin = 1 -> 13 (1101, C4=0)
    c.switches[8] = 1;
    let snap = engine.step(c);
    assert.deepEqual(snap.ledStates.slice(0, 5), [1, 0, 1, 1, 0]);

    // A = 15 + B = 1 + Cin = 0 -> 16 (0000, C4=1)
    c.switches[0] = 1; c.switches[1] = 1; c.switches[2] = 1; c.switches[3] = 1;
    c.switches[4] = 1; c.switches[5] = 0; c.switches[6] = 0; c.switches[7] = 0;
    c.switches[8] = 0;
    snap = engine.step(c);
    assert.deepEqual(snap.ledStates.slice(0, 5), [0, 0, 0, 0, 1]);
  }

  // 7485 Magnitude Comparator
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7485', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:2', 'black'), // IA<B = 0
      wire('PWR:+5V:1', 'ZIF1:3', 'red'),  // IA=B = 1
      wire('PWR:GND:2', 'ZIF1:4', 'black'), // IA>B = 0
      wire('SW:0', 'ZIF1:10'), wire('SW:1', 'ZIF1:12'), wire('SW:2', 'ZIF1:13'), wire('SW:3', 'ZIF1:15'),
      wire('SW:4', 'ZIF1:9'), wire('SW:5', 'ZIF1:11'), wire('SW:6', 'ZIF1:14'), wire('SW:7', 'ZIF1:1'),
      wire('ZIF1:5', 'LED:0'), wire('ZIF1:6', 'LED:1'), wire('ZIF1:7', 'LED:2'),
    ];
    // A = 6, B = 6 -> OA=B = 1
    c.switches[1] = 1; c.switches[2] = 1;
    c.switches[5] = 1; c.switches[6] = 1;
    assert.deepEqual(engine.step(c).ledStates.slice(0, 3), [0, 1, 0]);
    // A = 7, B = 6 -> OA>B = 1
    c.switches[0] = 1;
    assert.deepEqual(engine.step(c).ledStates.slice(0, 3), [1, 0, 0]);
  }

  // 74138 3-to-8 Decoder
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74138', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:4', 'black'), // ~G2A
      wire('PWR:GND:2', 'ZIF1:5', 'black'), // ~G2B
      wire('PWR:+5V:1', 'ZIF1:6', 'red'),  // G1
      wire('SW:0', 'ZIF1:1'), wire('SW:1', 'ZIF1:2'), wire('SW:2', 'ZIF1:3'),
      wire('ZIF1:15', 'LED:0'), wire('ZIF1:14', 'LED:1'), wire('ZIF1:13', 'LED:2'), wire('ZIF1:12', 'LED:3'),
      wire('ZIF1:11', 'LED:4'), wire('ZIF1:10', 'LED:5'), wire('ZIF1:9', 'LED:6'), wire('ZIF1:7', 'LED:7'),
    ];
    // CBA = 101 (5) -> ~Y5 = 0
    c.switches[0] = 1; c.switches[1] = 0; c.switches[2] = 1;
    assert.deepEqual(engine.step(c).ledStates.slice(0, 8), [1, 1, 1, 1, 1, 0, 1, 1]);
  }

  // 74139 Dual 2-to-4 Decoder
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74139', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:1', 'black'), // ~1G
      wire('SW:0', 'ZIF1:2'), wire('SW:1', 'ZIF1:3'),
      wire('ZIF1:4', 'LED:0'), wire('ZIF1:5', 'LED:1'), wire('ZIF1:6', 'LED:2'), wire('ZIF1:7', 'LED:3'),
    ];
    c.switches[0] = 0; c.switches[1] = 1; // B=1, A=0 -> idx 2 -> ~Y2 = 0
    assert.deepEqual(engine.step(c).ledStates.slice(0, 4), [1, 1, 0, 1]);
  }

  // 74148 8-to-3 Priority Encoder
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74148', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:5', 'black'), // ~EI = 0
      wire('SW:0', 'ZIF1:10'), wire('SW:1', 'ZIF1:11'), wire('SW:2', 'ZIF1:12'), wire('SW:3', 'ZIF1:13'),
      wire('SW:4', 'ZIF1:1'), wire('SW:5', 'ZIF1:2'), wire('SW:6', 'ZIF1:3'), wire('SW:7', 'ZIF1:4'),
      wire('ZIF1:6', 'LED:2'), wire('ZIF1:7', 'LED:1'), wire('ZIF1:9', 'LED:0'),
      wire('ZIF1:14', 'LED:3'), wire('ZIF1:15', 'LED:4'),
    ];
    for (let i = 0; i < 8; i++) c.switches[i] = 1;
    // Active input 5 (~I5 = 0) & input 2 (~I2 = 0) -> priority 5 (101) -> inverted ~A2..~A0 = 010
    c.switches[2] = 0;
    c.switches[5] = 0;
    const snap = engine.step(c);
    // LED0=~A0=0, LED1=~A1=1, LED2=~A2=0, LED3=~GS=0, LED4=~EO=1
    assert.deepEqual(snap.ledStates.slice(0, 5), [0, 1, 0, 0, 1]);
  }

  // 74151 8-to-1 Mux
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74151', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:7', 'black'), // ~G = 0
      wire('SW:0', 'ZIF1:11'), wire('SW:1', 'ZIF1:10'), wire('SW:2', 'ZIF1:9'), // A,B,C
      wire('SW:3', 'ZIF1:14'), // D5
      wire('ZIF1:5', 'LED:0'), wire('ZIF1:6', 'LED:1'),
    ];
    c.switches[0] = 1; c.switches[1] = 0; c.switches[2] = 1; // select 5
    c.switches[3] = 1; // D5 = 1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 2), [1, 0]);
  }

  // 74153 Dual 4-to-1 Mux
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74153', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:1', 'black'), // ~1G
      wire('SW:0', 'ZIF1:14'), wire('SW:1', 'ZIF1:2'), // A, B
      wire('SW:2', 'ZIF1:4'), // 1C2
      wire('ZIF1:7', 'LED:0'),
    ];
    c.switches[0] = 0; c.switches[1] = 1; // select 2
    c.switches[2] = 1;
    assert.equal(engine.step(c).ledStates[0], 1);
  }
});

test('Test 4: Sequential ICs (7474 pos-edge, 7476 neg-edge, 7490 decade counter, 74192 up/down, 7495 shift)', () => {
  // 7474 D Flip-Flop
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7474', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'), // ~CLR
      wire('SW:1', 'ZIF1:2'), // D
      wire('CLK:OUT', 'ZIF1:3'), // CLK
      wire('SW:2', 'ZIF1:4'), // ~PRE
      wire('ZIF1:5', 'LED:0'), wire('ZIF1:6', 'LED:1'),
    ];
    c.switches[0] = 1; c.switches[2] = 1; c.switches[1] = 1;
    c.clock.level = 0;
    assert.equal(engine.step(c).ledStates[0], 0);
    c.clock.level = 1; // rising edge captures D=1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 2), [1, 0]);
    // Clear active-low
    c.switches[0] = 0;
    assert.deepEqual(engine.step(c).ledStates.slice(0, 2), [0, 1]);
  }

  // 7476 JK Flip-Flop (VCC=5, GND=13, Negative-Edge)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7476', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:5', 'red'),
      wire('PWR:GND:0', 'ZIF1:13', 'black'),
      wire('CLK:OUT', 'ZIF1:1'), // 1CLK
      wire('SW:0', 'ZIF1:2'), // ~1PRE
      wire('SW:1', 'ZIF1:3'), // ~1CLR
      wire('SW:2', 'ZIF1:4'), // 1J
      wire('SW:3', 'ZIF1:16'), // 1K
      wire('ZIF1:15', 'LED:0'), wire('ZIF1:14', 'LED:1'),
    ];
    c.switches[0] = 1; c.switches[1] = 1; c.switches[2] = 1; c.switches[3] = 1; // toggle mode
    c.clock.level = 0;
    assert.equal(engine.step(c).ledStates[0], 0);
    c.clock.level = 1; // rising edge must NOT toggle 7476
    assert.equal(engine.step(c).ledStates[0], 0);
    c.clock.level = 0; // falling edge toggles Q -> 1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 2), [1, 0]);
  }

  // 7490 Decade Counter (VCC=5, GND=10, external QA(12->ZIF1:14) -> CKB(1->ZIF1:1))
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7490', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:5', 'red'),
      wire('PWR:GND:0', 'ZIF1:12', 'black'), // IC pin 10 (GND) -> ZIF1:12
      wire('CLK:OUT', 'ZIF1:16'), // IC pin 14 (CKA) -> ZIF1:16
      wire('ZIF1:14', 'ZIF1:1'),  // IC pin 12 (QA) -> IC pin 1 (CKB)
      wire('SW:0', 'ZIF1:2'), wire('SW:1', 'ZIF1:3'), // R0(1), R0(2)
      wire('PWR:GND:1', 'ZIF1:6', 'black'), wire('PWR:GND:2', 'ZIF1:7', 'black'), // R9=0
      wire('ZIF1:14', 'LED:0'), // QA (pin 12)
      wire('ZIF1:11', 'LED:1'), // QB (pin 9 -> ZIF1:11)
      wire('ZIF1:10', 'LED:2'), // QC (pin 8 -> ZIF1:10)
      wire('ZIF1:13', 'LED:3'), // QD (pin 11 -> ZIF1:13)
    ];
    c.switches[0] = 0; c.switches[1] = 0;
    c.clock.level = 0;
    engine.step(c);

    const observedCounts: number[] = [0];
    for (let i = 0; i < 10; i++) {
      c.clock.level = 1;
      engine.step(c);
      c.clock.level = 0;
      const snap = engine.step(c);
      const val =
        (snap.ledStates[0] as number) +
        ((snap.ledStates[1] as number) << 1) +
        ((snap.ledStates[2] as number) << 2) +
        ((snap.ledStates[3] as number) << 3);
      observedCounts.push(val);
    }
    assert.deepEqual(observedCounts, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  }

  // 74192 Up/Down Counter
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '74192', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:GND:1', 'ZIF1:14', 'black'), // CLR=0
      wire('PWR:+5V:1', 'ZIF1:11', 'red'), // ~LOAD=1
      wire('CLK:OUT', 'ZIF1:5'), // UP
      wire('PWR:+5V:2', 'ZIF1:4', 'red'), // DOWN=1
      wire('ZIF1:3', 'LED:0'), wire('ZIF1:2', 'LED:1'), wire('ZIF1:6', 'LED:2'), wire('ZIF1:7', 'LED:3'),
    ];
    c.clock.level = 0;
    engine.step(c);
    c.clock.level = 1; // rising edge -> 1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 4), [1, 0, 0, 0]);
    c.clock.level = 0;
    engine.step(c);
    c.clock.level = 1; // rising edge -> 2
    assert.deepEqual(engine.step(c).ledStates.slice(0, 4), [0, 1, 0, 0]);
  }

  // 7495 4-bit Shift Register
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'ic', partNumber: '7495', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'),
      wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('SW:0', 'ZIF1:1'), // SER
      wire('PWR:GND:1', 'ZIF1:6', 'black'), // MODE=0 (serial)
      wire('CLK:OUT', 'ZIF1:11'), // ~CLK1 = IC pin 9 -> ZIF1:11
      wire('PWR:+5V:1', 'ZIF1:10', 'red'), // ~CLK2 = IC pin 8 -> ZIF1:10
      // QA=13(ZIF1:15), QB=12(ZIF1:14), QC=11(ZIF1:13), QD=10(ZIF1:12)
      wire('ZIF1:15', 'LED:0'), wire('ZIF1:14', 'LED:1'), wire('ZIF1:13', 'LED:2'), wire('ZIF1:12', 'LED:3'),
    ];
    c.switches[0] = 1;
    c.clock.level = 1; engine.step(c);
    c.clock.level = 0; // shift 1 in -> QA=1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 4), [1, 0, 0, 0]);
    c.switches[0] = 0;
    c.clock.level = 1; engine.step(c);
    c.clock.level = 0; // shift 0 in -> QA=0, QB=1
    assert.deepEqual(engine.step(c).ledStates.slice(0, 4), [0, 1, 0, 0]);
  }
});

test('Test 5: 7447 BCD-to-7-Segment Driver drives onboard LTS542 Common-Anode Display', () => {
  const engine = new DigitalSimulationEngine();
  const c = baseCircuit();
  c.placedICs = [{ instanceId: 'ic', partNumber: '7447', placement: { kind: 'zif', socketId: 'ZIF1' } }];
  c.wires = [
    wire('PWR:+5V:0', 'ZIF1:16', 'red'),
    wire('PWR:GND:0', 'ZIF1:8', 'black'),
    wire('PWR:+5V:1', 'ZIF1:3', 'red'), // ~LT = 1
    wire('PWR:+5V:2', 'ZIF1:4', 'red'), // ~BI/~RBO = 1
    wire('PWR:+5V:3', 'ZIF1:5', 'red'), // ~RBI = 1
    wire('SW:0', 'ZIF1:7'), // A
    wire('SW:1', 'ZIF1:1'), // B
    wire('SW:2', 'ZIF1:2'), // C
    wire('SW:3', 'ZIF1:6'), // D
    // Segments a..g: 13,12,11,10,9,15,14 -> DISP1
    wire('ZIF1:13', 'DISP1:a'),
    wire('ZIF1:12', 'DISP1:b'),
    wire('ZIF1:11', 'DISP1:c'),
    wire('ZIF1:10', 'DISP1:d'),
    wire('ZIF1:9', 'DISP1:e'),
    wire('ZIF1:15', 'DISP1:f'),
    wire('ZIF1:14', 'DISP1:g'),
    wire('PWR:+5V:0', 'DISP1:CA', 'red'),
  ];

  // Digit 5 = 0101 (A=1, B=0, C=1, D=0) -> a,c,d,f,g ON; b,e OFF
  c.switches[0] = 1; c.switches[1] = 0; c.switches[2] = 1; c.switches[3] = 0;
  const snap = engine.step(c);
  assert.deepEqual(snap.displays.DISP1.segments, {
    a: true,
    b: false,
    c: true,
    d: true,
    e: false,
    f: true,
    g: true,
    dp: false,
  });
});

test('Test 6: 6116 2K x 8 Static RAM (~CE=18, ~RD=20, ~WR=21, D0..D7) strictly gates Write and Read even when switches remain wired to D0..D7', () => {
  const def = getICDefinition('6116');
  assert.ok(def);
  assert.equal(def.pins.find((p) => p.pin === 18)?.name, '~CE');
  assert.equal(def.pins.find((p) => p.pin === 20)?.name, '~RD');
  assert.equal(def.pins.find((p) => p.pin === 21)?.name, '~WR');
  assert.equal(def.pins.find((p) => p.pin === 9)?.name, 'D0');
  assert.equal(def.pins.find((p) => p.pin === 12)?.name, 'GND');

  const engine = new DigitalSimulationEngine();
  const c = baseCircuit();
  c.placedICs = [{ instanceId: 'ram1', partNumber: '6116', placement: { kind: 'zif', socketId: 'ZIF5' } }];
  c.wires = [
    wire('PWR:+5V:4', 'ZIF5:24', 'red'),   // VCC (pin 24)
    wire('PWR:GND:4', 'ZIF5:12', 'black'), // GND (pin 12)
    // Address A0, A1 from SW0, SW1; A2..A10 tied to GND
    wire('SW:0', 'ZIF5:8'), // A0 (pin 8)
    wire('SW:1', 'ZIF5:7'), // A1 (pin 7)
    wire('PWR:GND:4', 'ZIF5:6', 'black'),  // A2
    wire('PWR:GND:4', 'ZIF5:5', 'black'),  // A3
    wire('PWR:GND:4', 'ZIF5:4', 'black'),  // A4
    wire('PWR:GND:4', 'ZIF5:3', 'black'),  // A5
    wire('PWR:GND:4', 'ZIF5:2', 'black'),  // A6
    wire('PWR:GND:4', 'ZIF5:1', 'black'),  // A7
    wire('PWR:GND:4', 'ZIF5:23', 'black'), // A8
    wire('PWR:GND:4', 'ZIF5:22', 'black'), // A9
    wire('PWR:GND:4', 'ZIF5:19', 'black'), // A10
    // Control: ~CS=SW2 (pin 18), ~RE=SW3 (pin 20), ~WR=SW4 (pin 21)
    wire('SW:2', 'ZIF5:18'), // ~CS (pin 18)
    wire('SW:3', 'ZIF5:20'), // ~RE (pin 20)
    wire('SW:4', 'ZIF5:21'), // ~WR (pin 21)
    // Data switches SW5..SW8 remain permanently connected to I/O0..I/O3 (pins 9, 10, 11, 13)
    wire('SW:5', 'ZIF5:9'),
    wire('SW:6', 'ZIF5:10'),
    wire('SW:7', 'ZIF5:11'),
    wire('SW:8', 'ZIF5:13'),
    // Monitor I/O0..I/O3 on LEDs 0..3
    wire('ZIF5:9', 'LED:0'),
    wire('ZIF5:10', 'LED:1'),
    wire('ZIF5:11', 'LED:2'),
    wire('ZIF5:13', 'LED:3'),
  ];

  // 1. Write 0b1011 (11) to Address 2 (A1=1, A0=0) with ~CS=0, ~RE=1, ~WR=0
  c.switches[0] = 0; c.switches[1] = 1; // Addr = 2
  c.switches[2] = 0; // ~CS = 0
  c.switches[3] = 1; // ~RE = 1
  c.switches[4] = 0; // ~WR = 0 (WRITE ENABLED)
  c.switches[5] = 1; c.switches[6] = 1; c.switches[7] = 0; c.switches[8] = 1; // 1011
  let snap = engine.step(c);
  assert.deepEqual(snap.ledStates.slice(0, 4), [1, 1, 0, 1]);

  // 2. Write 0b0101 (5) to Address 1 (A1=0, A0=1) with ~CS=0, ~RE=1, ~WR=0
  c.switches[0] = 1; c.switches[1] = 0; // Addr = 1
  c.switches[5] = 1; c.switches[6] = 0; c.switches[7] = 1; c.switches[8] = 0; // 0101
  snap = engine.step(c);
  assert.deepEqual(snap.ledStates.slice(0, 4), [1, 0, 1, 0]);

  // 3. Disable Write (~WR = 1) and disable Read (~RE = 1) while switches SW5..SW8 are flipped to 1111:
  // Because ~WR = 1, the data switches must NOT drive I/O0..I/O3 or overwrite RAM!
  c.switches[4] = 1; // ~WR = 1 (Write Disabled)
  c.switches[3] = 1; // ~RE = 1 (Read Disabled -> Hi-Z)
  c.switches[5] = 1; c.switches[6] = 1; c.switches[7] = 1; c.switches[8] = 1;
  snap = engine.step(c);
  assert.deepEqual(snap.ledStates.slice(0, 4), ['Z', 'Z', 'Z', 'Z']);

  // 4. Enable Read (~CS = 0, ~WR = 1, ~RE = 0) even with data switches SW5..SW8 still wired and set to 0000:
  // Read Addr 2 -> must cleanly output stored 1011 onto I/O0..I/O3 and LEDs 0..3 without bus conflict!
  c.switches[5] = 0; c.switches[6] = 0; c.switches[7] = 0; c.switches[8] = 0;
  c.switches[2] = 0; // ~CS = 0
  c.switches[4] = 1; // ~WR = 1
  c.switches[3] = 0; // ~RE = 0 (READ ENABLED)
  c.switches[0] = 0; c.switches[1] = 1; // Addr = 2
  snap = engine.step(c);
  assert.deepEqual(snap.ledStates.slice(0, 4), [1, 1, 0, 1]);

  // 5. Read Addr 1 -> must cleanly output stored 0101 onto I/O0..I/O3 and LEDs 0..3
  c.switches[0] = 1; c.switches[1] = 0; // Addr = 1
  snap = engine.step(c);
  assert.deepEqual(snap.ledStates.slice(0, 4), [1, 0, 1, 0]);
});

test('Test 7: 16-pin ZIF socket shifts displayed pin numbers from 16 to 14 when a 14-pin IC is inserted', () => {
  // Empty ZIF1 -> physical pin 16 displays as 16, physical pin 10 displays as 10
  const emptyInfo16 = getDisplayedZifPinInfo('ZIF1', 16, []);
  assert.equal(emptyInfo16.displayedPin, 16);
  assert.equal(emptyInfo16.icPinName, null);

  // 14-pin 7400 inserted in ZIF1 -> top-right physical pin 16 shifts to display Pin 14 (VCC),
  // physical pin 10 shifts to display Pin 8 (3Y), and bottom row pins 8 & 9 become NC
  const placed14 = [{ instanceId: 'ic14', partNumber: '7400', placement: { kind: 'zif' as const, socketId: 'ZIF1' as const } }];
  const shiftedTopRight = getDisplayedZifPinInfo('ZIF1', 16, placed14);
  assert.equal(shiftedTopRight.displayedPin, 14);
  assert.equal(shiftedTopRight.icPinName, 'VCC');

  const shiftedRow7Right = getDisplayedZifPinInfo('ZIF1', 10, placed14);
  assert.equal(shiftedRow7Right.displayedPin, 8);
  assert.equal(shiftedRow7Right.icPinName, '3Y');

  const bottomLeftNC = getDisplayedZifPinInfo('ZIF1', 8, placed14);
  const bottomRightNC = getDisplayedZifPinInfo('ZIF1', 9, placed14);
  assert.equal(bottomLeftNC.displayedPin, 'NC');
  assert.equal(bottomRightNC.displayedPin, 'NC');
});

test('Test 8: Multi-IC Experiments across ZIF-1..ZIF-4 (4-IC Gate Chain & 7490 Counter -> 7447 Decoder -> 7-Seg Display)', () => {
  // Part A: 4-IC Combinational Cascade across ZIF-1 (7400 NAND), ZIF-2 (7408 AND), ZIF-3 (7432 OR), ZIF-4 (7404 NOT)
  // Using integrated ZIF socket power (no manual +5V/GND wires needed)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'ic1', partNumber: '7400', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'ic2', partNumber: '7408', placement: { kind: 'zif', socketId: 'ZIF2' } },
      { instanceId: 'ic3', partNumber: '7432', placement: { kind: 'zif', socketId: 'ZIF3' } },
      { instanceId: 'ic4', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF4' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:7', 'black'),
      wire('PWR:+5V:1', 'ZIF2:16', 'red'), wire('PWR:GND:1', 'ZIF2:7', 'black'),
      wire('PWR:+5V:2', 'ZIF3:16', 'red'), wire('PWR:GND:2', 'ZIF3:7', 'black'),
      wire('PWR:+5V:3', 'ZIF4:16', 'red'), wire('PWR:GND:3', 'ZIF4:7', 'black'),
      // ZIF1 (7400): NAND(SW0, SW1) -> Pin 3
      wire('SW:0', 'ZIF1:1'),
      wire('SW:1', 'ZIF1:2'),
      // ZIF2 (7408): AND(ZIF1:3, SW2) -> Pin 3
      wire('ZIF1:3', 'ZIF2:1'),
      wire('SW:2', 'ZIF2:2'),
      // ZIF3 (7432): OR(ZIF2:3, SW3) -> Pin 3
      wire('ZIF2:3', 'ZIF3:1'),
      wire('SW:3', 'ZIF3:2'),
      // ZIF4 (7404): NOT(ZIF3:3) -> Pin 2 -> LED:0
      wire('ZIF3:3', 'ZIF4:1'),
      wire('ZIF4:2', 'LED:0'),
    ];

    // Case 1: SW0=1, SW1=1 -> NAND=0 -> AND(0,1)=0 -> OR(0,0)=0 -> NOT(0)=1
    c.switches[0] = 1; c.switches[1] = 1; c.switches[2] = 1; c.switches[3] = 0;
    assert.equal(engine.step(c).ledStates[0], 1);

    // Case 2: SW0=1, SW1=0 -> NAND=1 -> AND(1,1)=1 -> OR(1,0)=1 -> NOT(1)=0
    c.switches[0] = 1; c.switches[1] = 0; c.switches[2] = 1; c.switches[3] = 0;
    assert.equal(engine.step(c).ledStates[0], 0);
  }

  // Part B: Multi-IC Sequential + Display Cascade: 7490 Decade Counter (ZIF-1) -> 7447 BCD Decoder (ZIF-2) -> DISP1
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'cnt', partNumber: '7490', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'dec', partNumber: '7447', placement: { kind: 'zif', socketId: 'ZIF2' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:5', 'red'), wire('PWR:GND:0', 'ZIF1:12', 'black'),
      wire('PWR:+5V:1', 'ZIF2:16', 'red'), wire('PWR:GND:1', 'ZIF2:8', 'black'),
      // Clock -> 7490 CKA (IC pin 14 -> ZIF1:16)
      wire('CLK:OUT', 'ZIF1:16'),
      // 7490 outputs QA(12->ZIF1:14), QB(9->ZIF1:11), QC(8->ZIF1:10), QD(11->ZIF1:13)
      // to 7447 inputs A(7), B(1), C(2), D(6)
      wire('ZIF1:14', 'ZIF2:7'),
      wire('ZIF1:11', 'ZIF2:1'),
      wire('ZIF1:10', 'ZIF2:2'),
      wire('ZIF1:13', 'ZIF2:6'),
      // 7447 segment outputs a..g (13,12,11,10,9,15,14) -> DISP1:a..g
      wire('ZIF2:13', 'DISP1:a'),
      wire('ZIF2:12', 'DISP1:b'),
      wire('ZIF2:11', 'DISP1:c'),
      wire('ZIF2:10', 'DISP1:d'),
      wire('ZIF2:9', 'DISP1:e'),
      wire('ZIF2:15', 'DISP1:f'),
      wire('ZIF2:14', 'DISP1:g'),
    ];

    // Initial state: count = 0 -> digit 0 on 7-segment display (a..f ON, g OFF)
    c.clock.level = 0;
    let snap = engine.step(c);
    assert.deepEqual(snap.displays.DISP1.segments, {
      a: true, b: true, c: true, d: true, e: true, f: true, g: false, dp: false,
    });

    // Pulse clock 5 times -> count = 5 -> digit 5 on 7-segment display (a,c,d,f,g ON; b,e OFF)
    for (let i = 0; i < 5; i++) {
      c.clock.level = 1;
      engine.step(c);
      c.clock.level = 0;
      snap = engine.step(c);
    }
    assert.deepEqual(snap.displays.DISP1.segments, {
      a: true, b: false, c: true, d: true, e: false, f: true, g: true, dp: false,
    });
  }
});

test('Test 9: Connection classification (INTER-GATE, INTER-IC, EXT-IN, EXT-OUT) and connector pin/direction callouts', () => {
  const placed = [
    { instanceId: 'ic1', partNumber: '7400', placement: { kind: 'zif' as const, socketId: 'ZIF1' as const } },
    { instanceId: 'ic2', partNumber: '7404', placement: { kind: 'zif' as const, socketId: 'ZIF2' as const } },
  ];
  const wExtIn = wire('SW:0', 'ZIF1:1');     // EXT-IN: SW0 -> 7400:1A(IN)
  const wInterGate = wire('ZIF1:3', 'ZIF1:4');   // INTER-GATE: 7400:1Y(OUT) -> 7400:2A(IN)
  const wInterIc = wire('ZIF1:6', 'ZIF2:1');   // INTER-IC: 7400:2Y(OUT) -> 7404:1A(IN)
  const wExtOut = wire('ZIF2:2', 'LED:0');    // EXT-OUT: 7404:1Y(OUT) -> L0(OUT)
  const wires = [wExtIn, wInterGate, wInterIc, wExtOut];

  assert.equal(classifyWireConnection(wExtIn, placed).category, 'EXT-IN');
  assert.equal(classifyWireConnection(wInterGate, placed).category, 'INTER-GATE');
  assert.equal(classifyWireConnection(wInterIc, placed).category, 'INTER-IC');
  assert.equal(classifyWireConnection(wExtOut, placed).category, 'EXT-OUT');

  // Connector callouts at SW:0 and LED:0 display connected IC pin name and direction
  const swCallout = getTerminalConnectionCallout('SW:0', wires, placed);
  assert.ok(swCallout);
  assert.ok(swCallout.badgeText.includes('1A(IN)'));
  assert.equal(swCallout.category, 'EXT-IN');

  const ledCallout = getTerminalConnectionCallout('LED:0', wires, placed);
  assert.ok(ledCallout);
  assert.ok(ledCallout.badgeText.includes('1Y(OUT)'));
  assert.equal(ledCallout.category, 'EXT-OUT');
});

test('Test 10: All 12 Lab Manual experiments (23 prebuilt circuits) are present, valid, and simulate with zero electrical errors', () => {
  assert.equal(MANUAL_EXPERIMENTS.length, 12);

  let totalParts = 0;
  for (let expNum = 1; expNum <= 12; expNum++) {
    const exp = MANUAL_EXPERIMENTS.find((e) => e.number === expNum);
    assert.ok(exp, `Manual Experiment ${expNum} must be present in MANUAL_EXPERIMENTS`);
    assert.ok(exp.parts.length > 0, `Exp ${expNum} must have at least one circuit part`);

    for (const part of exp.parts) {
      totalParts += 1;
      assert.ok(part.requiredICs.length > 0, `${part.id} must declare requiredICs`);
      for (const icPart of part.requiredICs) {
        assert.ok(getICDefinition(icPart), `${part.id} references unknown IC ${icPart}`);
      }
      assert.ok(part.controlKey.length > 0, `${part.id} must declare controlKey`);
      assert.ok(part.steps.length > 0, `${part.id} must include simple steps`);
      assert.ok(part.pinConnections.length > 0, `${part.id} must list pin connections`);
      assert.ok(part.truthTables.length > 0, `${part.id} must include manual truth table(s)`);
      assert.ok(part.preset.placedICs.length > 0, `${part.id} must include prebuilt ICs`);
      assert.ok(part.preset.wires.length > 0, `${part.id} must include prebuilt wires`);

      // Simulate every prebuilt circuit and verify zero errors/shorts/oscillations
      const engine = new DigitalSimulationEngine();
      const circuit = buildCircuitFromExperimentPreset(part.preset);
      const snap = engine.step(circuit);
      const errors = snap.diagnostics.filter((d) => d.severity === 'error');
      assert.equal(
        errors.length,
        0,
        `${part.id} prebuilt circuit produced electrical error(s): ${errors.map((e) => `${e.code}: ${e.detail}`).join('; ')}`
      );
    }
  }

  assert.equal(totalParts, 29);
});

test('Test 11: End-to-end simulation of manual circuits — Exp 1(ii), 5(i), 7(ii-b), 10(ii-a/b) Mod-N 74192 counters, and 11(ii) Ring Counter', () => {
  // Helper to convert 14-pin IC pin number to physical 16-pin ZIF terminal ID (pins 8..14 shift +2)
  const z14 = (sock: string, icPin: number) => `${sock}:${icPin >= 8 ? icPin + 2 : icPin}`;

  // 1. Exp 1(ii): 7402 NOR realization of Y = D(A + B) = Σm(5,7,9,11,13,15)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'u1', partNumber: '7402', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', z14('ZIF1', 14), 'red'), wire('PWR:GND:0', z14('ZIF1', 7), 'black'),
      wire('SW:3', z14('ZIF1', 2)), wire('SW:3', z14('ZIF1', 3)), // Pin 1 = D'
      wire('SW:0', z14('ZIF1', 5)), wire('SW:1', z14('ZIF1', 6)), // Pin 4 = (A+B)'
      wire(z14('ZIF1', 1), z14('ZIF1', 8)),
      wire(z14('ZIF1', 4), z14('ZIF1', 9)),
      wire(z14('ZIF1', 10), 'LED:0'),
    ];
    const minterms = new Set([5, 7, 9, 11, 13, 15]);
    for (let i = 0; i < 16; i++) {
      c.switches[0] = ((i >> 3) & 1) as 0 | 1;
      c.switches[1] = ((i >> 2) & 1) as 0 | 1;
      c.switches[2] = ((i >> 1) & 1) as 0 | 1;
      c.switches[3] = (i & 1) as 0 | 1;
      const expected = minterms.has(i) ? 1 : 0;
      assert.equal(engine.step(c).ledStates[0], expected, `Exp 1(ii) m${i}`);
    }
  }

  // 2. Exp 5(i): Full Adder using 74138 (ZIF1) + 7420 (ZIF2)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'u1', partNumber: '74138', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'u2', partNumber: '7420', placement: { kind: 'zif', socketId: 'ZIF2' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:+5V:1', z14('ZIF2', 14), 'red'), wire('PWR:GND:1', z14('ZIF2', 7), 'black'),
      wire('SW:0', 'ZIF1:1'), wire('SW:1', 'ZIF1:2'), wire('SW:2', 'ZIF1:3'),
      wire('PWR:GND:0', 'ZIF1:4'), wire('PWR:GND:0', 'ZIF1:5'), wire('PWR:+5V:0', 'ZIF1:6'),
      // Sum: ~Y1(14), ~Y2(13), ~Y4(11), ~Y7(7) -> 7420 Gate 1 (1,2,4,5 -> 6)
      wire('ZIF1:14', z14('ZIF2', 1)), wire('ZIF1:13', z14('ZIF2', 2)),
      wire('ZIF1:11', z14('ZIF2', 4)), wire('ZIF1:7', z14('ZIF2', 5)),
      wire(z14('ZIF2', 6), 'LED:0'),
      // Carry: ~Y3(12), ~Y5(10), ~Y6(9), ~Y7(7) -> 7420 Gate 2 (9,10,12,13 -> 8)
      wire('ZIF1:12', z14('ZIF2', 9)), wire('ZIF1:10', z14('ZIF2', 10)),
      wire('ZIF1:9', z14('ZIF2', 12)), wire('ZIF1:7', z14('ZIF2', 13)),
      wire(z14('ZIF2', 8), 'LED:1'),
    ];
    for (let i = 0; i < 8; i++) {
      const A = ((i >> 2) & 1) as 0 | 1;
      const B = ((i >> 1) & 1) as 0 | 1;
      const Cin = (i & 1) as 0 | 1;
      c.switches[2] = A; c.switches[1] = B; c.switches[0] = Cin;
      const sum = A + B + Cin;
      assert.deepEqual(engine.step(c).ledStates.slice(0, 2), [sum & 1, (sum >> 1) & 1], `Exp 5(i) FA ${i}`);
    }
  }

  // 3. Exp 7(ii-b): f(a,b,c,d) = Σm(1,2,6,7,9,11,12,14,15) using 74151 (ZIF1) + 7404 (ZIF2)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'u1', partNumber: '74151', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'u2', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF2' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:+5V:1', z14('ZIF2', 14), 'red'), wire('PWR:GND:1', z14('ZIF2', 7), 'black'),
      wire('PWR:GND:0', 'ZIF1:7'), // ~G = 0
      wire('PWR:GND:0', 'ZIF1:2'), // D2 = 0
      wire('PWR:+5V:0', 'ZIF1:1'), // D3 = 1
      wire('PWR:+5V:0', 'ZIF1:12'), // D7 = 1
      wire('SW:3', 'ZIF1:9'), wire('SW:2', 'ZIF1:10'), wire('SW:1', 'ZIF1:11'), // C=a, B=b, A=c
      wire('SW:0', z14('ZIF2', 1)), // d -> inverter
      wire('SW:0', 'ZIF1:4'), wire('SW:0', 'ZIF1:15'), wire('SW:0', 'ZIF1:14'), // D0, D4, D5 = d
      wire(z14('ZIF2', 2), 'ZIF1:3'), wire(z14('ZIF2', 2), 'ZIF1:13'), // D1, D6 = d'
      wire('ZIF1:5', 'LED:0'),
    ];
    const minterms = new Set([1, 2, 6, 7, 9, 11, 12, 14, 15]);
    for (let i = 0; i < 16; i++) {
      c.switches[3] = ((i >> 3) & 1) as 0 | 1;
      c.switches[2] = ((i >> 2) & 1) as 0 | 1;
      c.switches[1] = ((i >> 1) & 1) as 0 | 1;
      c.switches[0] = (i & 1) as 0 | 1;
      assert.equal(engine.step(c).ledStates[0], minterms.has(i) ? 1 : 0, `Exp 7(ii-b) m${i}`);
    }
  }

  // 4. Exp 10(ii-a): Mod-5 Presettable Up Counter (5 -> 9 -> 5) using 74192 + 7404 + 7420
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'u1', partNumber: '74192', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'u2', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF2' } },
      { instanceId: 'u3', partNumber: '7420', placement: { kind: 'zif', socketId: 'ZIF3' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:+5V:1', z14('ZIF2', 14), 'red'), wire('PWR:GND:1', z14('ZIF2', 7), 'black'),
      wire('PWR:+5V:2', z14('ZIF3', 14), 'red'), wire('PWR:GND:2', z14('ZIF3', 7), 'black'),
      // Preset 0101 (5): A(15)=1, B(1)=0, C(10)=1, D(9)=0; CLR(14)=0; DOWN(4)=1; CLK -> UP(5)
      wire('PWR:+5V:0', 'ZIF1:15'), wire('PWR:+5V:0', 'ZIF1:10'), wire('PWR:+5V:0', 'ZIF1:4'),
      wire('PWR:GND:0', 'ZIF1:1'), wire('PWR:GND:0', 'ZIF1:9'), wire('PWR:GND:0', 'ZIF1:14'),
      wire('CLK:OUT', 'ZIF1:5'),
      // Decode 0000 via 7404 + 7420 -> ~LOAD(11)
      wire('ZIF1:3', 'LED:0'), wire('ZIF1:3', z14('ZIF2', 1)),
      wire('ZIF1:2', 'LED:1'), wire('ZIF1:2', z14('ZIF2', 3)),
      wire('ZIF1:6', 'LED:2'), wire('ZIF1:6', z14('ZIF2', 5)),
      wire('ZIF1:7', 'LED:3'), wire('ZIF1:7', z14('ZIF2', 9)),
      wire(z14('ZIF2', 2), z14('ZIF3', 1)),
      wire(z14('ZIF2', 4), z14('ZIF3', 2)),
      wire(z14('ZIF2', 6), z14('ZIF3', 4)),
      wire(z14('ZIF2', 8), z14('ZIF3', 5)),
      wire(z14('ZIF3', 6), 'ZIF1:11'),
    ];
    const readVal = (leds: (0 | 1 | 'X' | 'Z')[]) =>
      (leds[0] as number) + ((leds[1] as number) << 1) + ((leds[2] as number) << 2) + ((leds[3] as number) << 3);

    c.clock.level = 0;
    let snap = engine.step(c);
    assert.equal(snap.diagnostics.some((d) => d.code === 'OSCILLATION_DETECTED'), false);
    const seq: number[] = [readVal(snap.ledStates)];
    for (let i = 0; i < 6; i++) {
      c.clock.level = 1;
      snap = engine.step(c);
      assert.equal(snap.diagnostics.some((d) => d.code === 'OSCILLATION_DETECTED'), false);
      seq.push(readVal(snap.ledStates));
      c.clock.level = 0;
      engine.step(c);
    }
    assert.deepEqual(seq, [5, 6, 7, 8, 9, 5, 6]);
  }

  // 5. Exp 10(ii-b): Mod-4 Presettable Down Counter (8 -> 5 -> 8) using 74192 + 7404 + 7420
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [
      { instanceId: 'u1', partNumber: '74192', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'u2', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF2' } },
      { instanceId: 'u3', partNumber: '7420', placement: { kind: 'zif', socketId: 'ZIF3' } },
    ];
    c.wires = [
      wire('PWR:+5V:0', 'ZIF1:16', 'red'), wire('PWR:GND:0', 'ZIF1:8', 'black'),
      wire('PWR:+5V:1', z14('ZIF2', 14), 'red'), wire('PWR:GND:1', z14('ZIF2', 7), 'black'),
      wire('PWR:+5V:2', z14('ZIF3', 14), 'red'), wire('PWR:GND:2', z14('ZIF3', 7), 'black'),
      // Preset 1000 (8): D(9)=1, A=B=C=0; CLR(14)=0; UP(5)=1; CLK -> DOWN(4)
      wire('PWR:+5V:0', 'ZIF1:9'), wire('PWR:+5V:0', 'ZIF1:5'),
      wire('PWR:GND:0', 'ZIF1:15'), wire('PWR:GND:0', 'ZIF1:1'), wire('PWR:GND:0', 'ZIF1:10'), wire('PWR:GND:0', 'ZIF1:14'),
      wire('CLK:OUT', 'ZIF1:4'),
      // Decode 0100 (4): Q0', Q1', Q2 (direct!), Q3' -> 7420 -> ~LOAD(11)
      wire('ZIF1:3', 'LED:0'), wire('ZIF1:3', z14('ZIF2', 1)),
      wire('ZIF1:2', 'LED:1'), wire('ZIF1:2', z14('ZIF2', 3)),
      wire('ZIF1:6', 'LED:2'), wire('ZIF1:6', z14('ZIF3', 4)), // Q2 direct!
      wire('ZIF1:7', 'LED:3'), wire('ZIF1:7', z14('ZIF2', 5)),
      wire(z14('ZIF2', 2), z14('ZIF3', 1)),
      wire(z14('ZIF2', 4), z14('ZIF3', 2)),
      wire(z14('ZIF2', 6), z14('ZIF3', 5)),
      wire(z14('ZIF3', 6), 'ZIF1:11'),
    ];
    const readVal = (leds: (0 | 1 | 'X' | 'Z')[]) =>
      (leds[0] as number) + ((leds[1] as number) << 1) + ((leds[2] as number) << 2) + ((leds[3] as number) << 3);

    // Step from power-on 0000 down through 9 -> 8, then verify repeating 8 -> 7 -> 6 -> 5 -> 8 -> 7
    c.clock.level = 0;
    engine.step(c);
    const allSeen: number[] = [];
    for (let i = 0; i < 8; i++) {
      c.clock.level = 1;
      const snap = engine.step(c);
      assert.equal(snap.diagnostics.some((d) => d.code === 'OSCILLATION_DETECTED'), false);
      allSeen.push(readVal(snap.ledStates));
      c.clock.level = 0;
      engine.step(c);
    }
    // 0 -> 9 -> 8 -> 7 -> 6 -> 5 -> (4 loads 8) -> 7 -> 6
    assert.deepEqual(allSeen, [9, 8, 7, 6, 5, 8, 7, 6]);
  }

  // 6. Exp 11(ii): 4-Bit Ring Counter using 7495 (Q0 Pin 10 -> SER Pin 1, seed 0001)
  {
    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = [{ instanceId: 'u1', partNumber: '7495', placement: { kind: 'zif', socketId: 'ZIF1' } }];
    c.wires = [
      wire('PWR:+5V:0', z14('ZIF1', 14), 'red'), wire('PWR:GND:0', z14('ZIF1', 7), 'black'),
      wire(z14('ZIF1', 10), z14('ZIF1', 1)), // QD(10) -> SER(1)
      wire('PWR:GND:0', z14('ZIF1', 2)),
      wire('PWR:GND:0', z14('ZIF1', 3)),
      wire('PWR:GND:0', z14('ZIF1', 4)),
      wire('PWR:+5V:0', z14('ZIF1', 5)), // Seed 0001
      wire('SW:5', z14('ZIF1', 6)), // MODE
      wire('CLK:OUT', z14('ZIF1', 8)), // ~CLK2
      wire('CLK:OUT', z14('ZIF1', 9)), // ~CLK1
      wire(z14('ZIF1', 13), 'LED:3'), // Q3
      wire(z14('ZIF1', 12), 'LED:2'), // Q2
      wire(z14('ZIF1', 11), 'LED:1'), // Q1
      wire(z14('ZIF1', 10), 'LED:0'), // Q0
    ];

    const pulseFall = () => {
      c.clock.level = 1;
      engine.step(c);
      c.clock.level = 0;
      return engine.step(c);
    };

    // Load 0001 with MODE=1
    c.switches[5] = 1;
    let snap = pulseFall();
    assert.deepEqual([snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]], [0, 0, 0, 1]);

    // Shift ring with MODE=0: 1000 -> 0100 -> 0010 -> 0001
    c.switches[5] = 0;
    const expectedRing = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    for (const expBits of expectedRing) {
      snap = pulseFall();
      assert.deepEqual(
        [snap.ledStates[3], snap.ledStates[2], snap.ledStates[1], snap.ledStates[0]],
        expBits
      );
    }
  }
});

test('Test 12: 24-pin ZIF5 accepts and accurately simulates 14-pin (7400) and 16-pin (7476) ICs with top-aligned pin shifting', () => {
  // Part A: 14-pin 7400 NAND inserted in 24-pin ZIF5 (shift = 10 -> IC pin 8..14 map to ZIF5:18..24; rows 8..17 are NC)
  {
    const placed14 = [{ instanceId: 'u14', partNumber: '7400', placement: { kind: 'zif' as const, socketId: 'ZIF5' as const } }];
    assert.equal(getICPinTerminalId(placed14[0], 1), 'ZIF5:1');
    assert.equal(getICPinTerminalId(placed14[0], 7), 'ZIF5:7');
    assert.equal(getICPinTerminalId(placed14[0], 8), 'ZIF5:18');
    assert.equal(getICPinTerminalId(placed14[0], 14), 'ZIF5:24');

    assert.equal(getDisplayedZifPinInfo('ZIF5', 24, placed14).displayedPin, 14);
    assert.equal(getDisplayedZifPinInfo('ZIF5', 24, placed14).icPinName, 'VCC');
    assert.equal(getDisplayedZifPinInfo('ZIF5', 18, placed14).displayedPin, 8);
    assert.equal(getDisplayedZifPinInfo('ZIF5', 18, placed14).icPinName, '3Y');
    for (let ncPin = 8; ncPin <= 17; ncPin++) {
      assert.equal(getDisplayedZifPinInfo('ZIF5', ncPin, placed14).displayedPin, 'NC');
    }

    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = placed14;
    c.wires = [
      wire('PWR:+5V:4', 'ZIF5:24', 'red'),
      wire('PWR:GND:4', 'ZIF5:7', 'black'),
      // Gate 1 (left side: pins 1,2 -> 3) and Gate 3 (right side shifted +10: pins 9,10 -> 8 => ZIF5:19,20 -> ZIF5:18)
      wire('SW:0', 'ZIF5:1'),
      wire('SW:1', 'ZIF5:2'),
      wire('ZIF5:3', 'LED:0'),
      wire('SW:0', 'ZIF5:19'),
      wire('SW:1', 'ZIF5:20'),
      wire('ZIF5:18', 'LED:1'),
    ];
    for (const [a, b, exp] of [[0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]] as const) {
      c.switches[0] = a;
      c.switches[1] = b;
      const snap = engine.step(c);
      assert.equal(snap.diagnostics.filter((d) => d.severity === 'error').length, 0);
      assert.equal(snap.ledStates[0], exp, `7400 in ZIF5 Gate 1 (${a},${b})`);
      assert.equal(snap.ledStates[1], exp, `7400 in ZIF5 Gate 3 (${a},${b})`);
    }
  }

  // Part B: 16-pin 7476 JK Flip-Flop inserted in 24-pin ZIF5 (shift = 8 -> IC pin 9..16 map to ZIF5:17..24; rows 9..16 are NC)
  {
    const placed16 = [{ instanceId: 'u16', partNumber: '7476', placement: { kind: 'zif' as const, socketId: 'ZIF5' as const } }];
    assert.equal(getICPinTerminalId(placed16[0], 1), 'ZIF5:1');
    assert.equal(getICPinTerminalId(placed16[0], 8), 'ZIF5:8');
    assert.equal(getICPinTerminalId(placed16[0], 9), 'ZIF5:17');
    assert.equal(getICPinTerminalId(placed16[0], 16), 'ZIF5:24');

    assert.equal(getDisplayedZifPinInfo('ZIF5', 24, placed16).displayedPin, 16);
    assert.equal(getDisplayedZifPinInfo('ZIF5', 24, placed16).icPinName, '1K');
    assert.equal(getDisplayedZifPinInfo('ZIF5', 23, placed16).displayedPin, 15);
    assert.equal(getDisplayedZifPinInfo('ZIF5', 23, placed16).icPinName, '1Q');
    for (let ncPin = 9; ncPin <= 16; ncPin++) {
      assert.equal(getDisplayedZifPinInfo('ZIF5', ncPin, placed16).displayedPin, 'NC');
    }

    const engine = new DigitalSimulationEngine();
    const c = baseCircuit();
    c.placedICs = placed16;
    c.wires = [
      wire('PWR:+5V:4', 'ZIF5:5', 'red'),
      wire('PWR:GND:4', 'ZIF5:21', 'black'),
      wire('CLK:OUT', 'ZIF5:1'),   // 1CLK (pin 1)
      wire('PWR:+5V:4', 'ZIF5:2'), // ~1PRE (pin 2) = 1
      wire('PWR:+5V:4', 'ZIF5:3'), // ~1CLR (pin 3) = 1
      wire('SW:0', 'ZIF5:4'),      // 1J (pin 4)
      wire('SW:1', 'ZIF5:24'),     // 1K (pin 16 -> ZIF5:24)
      wire('ZIF5:23', 'LED:0'),    // 1Q (pin 15 -> ZIF5:23)
      wire('ZIF5:22', 'LED:1'),    // ~1Q (pin 14 -> ZIF5:22)
    ];
    c.switches[0] = 1;
    c.switches[1] = 1; // Toggle mode
    c.clock.level = 1;
    engine.step(c);
    c.clock.level = 0; // Falling edge toggles Q -> 1
    const snap = engine.step(c);
    assert.equal(snap.diagnostics.filter((d) => d.severity === 'error').length, 0);
    assert.deepEqual(snap.ledStates.slice(0, 2), [1, 0]);
  }
});

test('Test 13: getConnectedPinDisplayName resolves connected IC pin names for switches and LEDs', () => {
  // 7476 JK Flip-Flop wired to SW0(1J), SW1(1K), LED0(1Q), LED1(~1Q)
  const placedJK = [{ instanceId: 'jk', partNumber: '7476', placement: { kind: 'zif' as const, socketId: 'ZIF1' as const } }];
  const jkWires = [
    wire('SW:0', 'ZIF1:4'),   // 1J
    wire('SW:1', 'ZIF1:16'),  // 1K
    wire('ZIF1:15', 'LED:0'), // 1Q
    wire('ZIF1:14', 'LED:1'), // ~1Q
  ];
  assert.equal(getConnectedPinDisplayName('SW:0', jkWires, placedJK), '1J');
  assert.equal(getConnectedPinDisplayName('SW:1', jkWires, placedJK), '1K');
  assert.equal(getConnectedPinDisplayName('LED:0', jkWires, placedJK), '1Q');
  assert.equal(getConnectedPinDisplayName('LED:1', jkWires, placedJK), '~1Q');
  assert.equal(getConnectedPinDisplayName('SW:2', jkWires, placedJK), null);
  assert.equal(getConnectedPinDisplayName('LED:2', jkWires, placedJK), null);

  // Shorted NAND inputs (SW0 -> 1A & 1B)
  const placedNand = [{ instanceId: 'n1', partNumber: '7400', placement: { kind: 'zif' as const, socketId: 'ZIF1' as const } }];
  const nandWires = [wire('SW:0', 'ZIF1:1'), wire('SW:0', 'ZIF1:2'), wire('ZIF1:3', 'LED:0')];
  assert.equal(getConnectedPinDisplayName('SW:0', nandWires, placedNand), '1A,1B');
  assert.equal(getConnectedPinDisplayName('LED:0', nandWires, placedNand), '1Y');

  // Empty socket fallback
  assert.equal(getConnectedPinDisplayName('SW:0', [wire('SW:0', 'ZIF1:1')], []), 'Soc1:P1');

  // Exp 12 6116 Static RAM preset common student-friendly lab pin names (with 1-switch group gaps at SW2 and SW5)
  const ramPart = MANUAL_EXPERIMENTS.find((e) => e.number === 12)!.parts[0];
  const ramCircuit = buildCircuitFromExperimentPreset(ramPart.preset);
  assert.equal(getConnectedPinDisplayName('SW:0', ramCircuit.wires, ramCircuit.placedICs), 'A0');
  assert.equal(getConnectedPinDisplayName('SW:1', ramCircuit.wires, ramCircuit.placedICs), 'A1');
  assert.equal(getConnectedPinDisplayName('SW:2', ramCircuit.wires, ramCircuit.placedICs), null);
  assert.equal(getConnectedPinDisplayName('SW:3', ramCircuit.wires, ramCircuit.placedICs), '~RD');
  assert.equal(getConnectedPinDisplayName('SW:4', ramCircuit.wires, ramCircuit.placedICs), '~WR');
  assert.equal(getConnectedPinDisplayName('SW:5', ramCircuit.wires, ramCircuit.placedICs), null);
  assert.equal(getConnectedPinDisplayName('SW:6', ramCircuit.wires, ramCircuit.placedICs), 'D0');
  assert.equal(getConnectedPinDisplayName('SW:9', ramCircuit.wires, ramCircuit.placedICs), 'D3');
  assert.equal(getConnectedPinDisplayName('LED:0', ramCircuit.wires, ramCircuit.placedICs), 'D0');
  assert.equal(getConnectedPinDisplayName('LED:3', ramCircuit.wires, ramCircuit.placedICs), 'D3');

  // Verify common lab manual pin names on 7483, 7485, 74153, 74151, 7495, and 4077
  assert.equal(getICDefinition('7483')?.pins.find((p) => p.pin === 13)?.name, 'Cin');
  assert.equal(getICDefinition('7483')?.pins.find((p) => p.pin === 14)?.name, 'Cout');
  assert.equal(getICDefinition('7485')?.pins.find((p) => p.pin === 5)?.name, 'A>B');
  assert.equal(getICDefinition('7485')?.pins.find((p) => p.pin === 6)?.name, 'A=B');
  assert.equal(getICDefinition('7485')?.pins.find((p) => p.pin === 7)?.name, 'A<B');
  assert.equal(getICDefinition('74153')?.pins.find((p) => p.pin === 1)?.name, '~E1');
  assert.equal(getICDefinition('74153')?.pins.find((p) => p.pin === 6)?.name, '1D0');
  assert.equal(getICDefinition('74153')?.pins.find((p) => p.pin === 14)?.name, 'S0');
  assert.equal(getICDefinition('74151')?.pins.find((p) => p.pin === 7)?.name, '~EN');
  assert.equal(getICDefinition('74151')?.pins.find((p) => p.pin === 6)?.name, '~Y');
  assert.equal(getICDefinition('7495')?.pins.find((p) => p.pin === 1)?.name, 'DS');
  assert.equal(getICDefinition('7495')?.pins.find((p) => p.pin === 6)?.name, 'M');
  assert.equal(getICDefinition('4077')?.pins.find((p) => p.pin === 7)?.name, 'GND');
  assert.equal(getICDefinition('4077')?.pins.find((p) => p.pin === 14)?.name, 'VCC');
});





