import {
  CircuitSnapshot,
  ExperimentPresetCircuit,
  ManualExperiment,
  PlacedIC,
  TerminalId,
  Wire,
  WireColor,
  ZIFSocketId,
} from '../types/circuit';
import { getICDefinition } from '../ic-library';

/**
 * Maps a 14-pin DIP IC pin (1..14) to its physical 16-pin ZIF socket terminal ID.
 * On the DT-1004 16-pin ZIF sockets, pins 1..7 occupy socket pins 1..7,
 * slots 8 & 9 are NC, and IC pins 8..14 occupy socket pins 10..16.
 */
function z14(socket: ZIFSocketId, icPin: number): TerminalId {
  const socketPin = icPin <= 7 ? icPin : icPin + 2;
  return `${socket}:${socketPin}`;
}

function getSocketPinTerminal(socket: ZIFSocketId, pinCount: number, icPin: number): TerminalId {
  const maxPins = socket === 'ZIF5' ? 24 : 16;
  const halfIC = pinCount / 2;
  const shift = maxPins - pinCount;
  const socketPin = icPin <= halfIC ? icPin : icPin + shift;
  return `${socket}:${socketPin}`;
}

function w(from: TerminalId, to: TerminalId, color?: WireColor) {
  return { from, to, color };
}

function defaultWireColor(from: TerminalId, to: TerminalId): WireColor {
  if (from.startsWith('PWR:+5V') || to.startsWith('PWR:+5V')) return 'red';
  if (from.startsWith('PWR:GND') || to.startsWith('PWR:GND')) return 'black';
  if (from.startsWith('LED:') || to.startsWith('LED:') || from.startsWith('DISP') || to.startsWith('DISP')) {
    return 'green';
  }
  if (from.startsWith('SW:') || to.startsWith('SW:')) return 'blue';
  return 'yellow';
}

/**
 * Normalizes socket power rails so each socket uses its own top +5V (PWR:+5V:k) and bottom GND (PWR:GND:k)
 * jacks, and ensures every placed IC has explicit +5V -> VCC and GND -> GND wires connected.
 */
export function ensurePresetPowerWires(preset: ExperimentPresetCircuit): ExperimentPresetCircuit {
  const normalizedWires = preset.wires.map((entry) => {
    let { from, to } = entry;
    if (from.startsWith('PWR:+5V:') && to.startsWith('ZIF')) {
      const sockNum = Number(to.split(':')[0].replace('ZIF', ''));
      if (sockNum >= 1 && sockNum <= 5) from = `PWR:+5V:${sockNum - 1}`;
    } else if (to.startsWith('PWR:+5V:') && from.startsWith('ZIF')) {
      const sockNum = Number(from.split(':')[0].replace('ZIF', ''));
      if (sockNum >= 1 && sockNum <= 5) to = `PWR:+5V:${sockNum - 1}`;
    } else if (from.startsWith('PWR:GND:') && to.startsWith('ZIF')) {
      const sockNum = Number(to.split(':')[0].replace('ZIF', ''));
      if (sockNum >= 1 && sockNum <= 5) from = `PWR:GND:${sockNum - 1}`;
    } else if (to.startsWith('PWR:GND:') && from.startsWith('ZIF')) {
      const sockNum = Number(from.split(':')[0].replace('ZIF', ''));
      if (sockNum >= 1 && sockNum <= 5) to = `PWR:GND:${sockNum - 1}`;
    }
    return { ...entry, from, to };
  });

  const hasTerminalConnection = (term: TerminalId) =>
    normalizedWires.some((wire) => wire.from === term || wire.to === term);

  for (const placed of preset.placedICs) {
    const def = getICDefinition(placed.partNumber);
    if (!def) continue;
    const sockNum = Number(placed.socketId.replace('ZIF', ''));
    const sockIdx = sockNum >= 1 && sockNum <= 5 ? sockNum - 1 : 0;

    for (const pin of def.pins) {
      if (pin.direction === 'power-vcc') {
        const vccTerm = getSocketPinTerminal(placed.socketId, def.pinCount, pin.pin);
        if (!hasTerminalConnection(vccTerm)) {
          normalizedWires.push(w(`PWR:+5V:${sockIdx}`, vccTerm, 'red'));
        }
      } else if (pin.direction === 'power-gnd') {
        const gndTerm = getSocketPinTerminal(placed.socketId, def.pinCount, pin.pin);
        if (!hasTerminalConnection(gndTerm)) {
          normalizedWires.push(w(`PWR:GND:${sockIdx}`, gndTerm, 'black'));
        }
      }
    }
  }

  return {
    ...preset,
    wires: normalizedWires,
  };
}

/**
 * Converts a manual experiment preset into a ready-to-simulate DT-1004 CircuitSnapshot
 * with explicit +5V (VCC) and GND supply wires connected on every IC.
 */
export function buildCircuitFromExperimentPreset(preset: ExperimentPresetCircuit): CircuitSnapshot {
  const enrichedPreset = ensurePresetPowerWires(preset);
  const switches: (0 | 1)[] = Array(16).fill(0);
  if (enrichedPreset.initialSwitches) {
    for (const [k, v] of Object.entries(enrichedPreset.initialSwitches)) {
      const idx = Number(k);
      if (idx >= 0 && idx < 16) switches[idx] = v;
    }
  }

  const placedICs: PlacedIC[] = enrichedPreset.placedICs.map((item, idx) => ({
    instanceId: `preset_ic_${idx + 1}_${item.partNumber}`,
    partNumber: item.partNumber,
    placement: { kind: 'zif', socketId: item.socketId },
  }));

  const wires: Wire[] = enrichedPreset.wires.map((entry, idx) => ({
    id: `preset_w_${idx + 1}`,
    from: entry.from,
    to: entry.to,
    color: entry.color ?? defaultWireColor(entry.from, entry.to),
    kind: 'patch-cord',
  }));

  return {
    powerOn: true,
    switches,
    clock: {
      mode: preset.clockMode ?? 'manual',
      autoRunning: false,
      frequencyHz: 1,
      dutyCyclePercent: 50,
      level: 0,
    },
    pulse: {
      running: false,
      frequencyHz: 1,
      dutyCyclePercent: 50,
      level: 0,
    },
    placedICs,
    wires,
  };
}

/**
 * Exact 12 Digital Design Hardware (DDH) Lab Manual Experiments (pp. 5–48).
 * Written in plain, clear language for college students, with one-click prebuilt manual circuits.
 */
const RAW_MANUAL_EXPERIMENTS: ManualExperiment[] = [
  // =========================================================================
  // EXP 1 — LOGIC GATES (Manual pp. 5–8)
  // =========================================================================
  {
    id: 'exp-01',
    number: 1,
    expLabel: 'Exp 1',
    title: 'Logic Gates (NAND & NOR)',
    group: 'Combinational Logic',
    manualPages: 'pp. 5–8',
    summary: 'Build NOT, AND, and OR gates using 7400 (NAND), and a Boolean function using 7402 (NOR).',
    parts: [
      {
        id: 'exp-01-not',
        shortTitle: 'NOT (7400)',
        title: 'NOT Gate using 7400 NAND',
        aim: 'Build a NOT gate (inverter) by connecting both inputs of a single 7400 NAND gate together.',
        requiredICs: ['7400'],
        mode: 'combinational',
        controlKey: [
          { control: 'A', label: 'Input pin (1A, 1B)', role: 'input' },
          { control: 'Y', label: 'Output pin (1Y = ~A)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7400 NOT gate in Soc-1.',
          'Set A = 0 and check that Y = 1.',
          'Set A = 1 and check that Y = 0.',
        ],
        pinConnections: [
          { from: 'Input A', to: 'Soc-1 Pin 1 & Pin 2', signal: 'Short both inputs of NAND Gate 1' },
          { from: 'Soc-1 Pin 3 (1Y)', to: 'Output Y', signal: 'Inverted output Y = ~A' },
        ],
        truthTables: [
          {
            id: 'exp01-not-tt',
            title: 'NOT Gate Truth Table',
            inputColumns: [{ key: 'A', label: 'A' }],
            outputColumns: [{ key: 'Y', label: 'Y = ~A' }],
            rows: [
              { id: 'r0', values: { A: '0', Y: '1' }, testInputs: { SW0: 0 }, testExpected: { LED0: 1 } },
              { id: 'r1', values: { A: '1', Y: '0' }, testInputs: { SW0: 1 }, testExpected: { LED0: 0 } },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7400' }],
          wires: [
            w('SW:0', z14('ZIF1', 1)),
            w('SW:0', z14('ZIF1', 2)),
            w(z14('ZIF1', 3), 'LED:0'),
          ],
        },
      },
      {
        id: 'exp-01-and',
        shortTitle: 'AND (7400)',
        title: 'AND Gate using 7400 NAND',
        aim: 'Build an AND gate using two NAND gates in IC 7400 (one NAND followed by an inverter).',
        requiredICs: ['7400'],
        mode: 'combinational',
        controlKey: [
          { control: '1A', label: 'Input A', role: 'input' },
          { control: '1B', label: 'Input B', role: 'input' },
          { control: '2Y', label: 'Output Y = A · B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7400 AND gate in Soc-1.',
          'Try all four combinations of A and B (00, 01, 10, 11).',
          'Check that Y = 1 only when both A = 1 and B = 1.',
        ],
        pinConnections: [
          { from: 'Input A', to: 'Soc-1 Pin 1 (1A)', signal: 'Gate 1 input 1A' },
          { from: 'Input B', to: 'Soc-1 Pin 2 (1B)', signal: 'Gate 1 input 1B' },
          { from: 'Soc-1 Pin 3 (1Y)', to: 'Soc-1 Pin 4 & Pin 5', signal: 'Invert ~(A·B) using Gate 2' },
          { from: 'Soc-1 Pin 6 (2Y)', to: 'Output Y', signal: 'Output Y = A · B' },
        ],
        truthTables: [
          {
            id: 'exp01-and-tt',
            title: 'AND Gate Truth Table',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y = A·B' }],
            rows: [
              { id: 'r0', values: { A: '0', B: '0', Y: '0' }, testInputs: { SW0: 0, SW1: 0 }, testExpected: { LED0: 0 } },
              { id: 'r1', values: { A: '0', B: '1', Y: '0' }, testInputs: { SW0: 0, SW1: 1 }, testExpected: { LED0: 0 } },
              { id: 'r2', values: { A: '1', B: '0', Y: '0' }, testInputs: { SW0: 1, SW1: 0 }, testExpected: { LED0: 0 } },
              { id: 'r3', values: { A: '1', B: '1', Y: '1' }, testInputs: { SW0: 1, SW1: 1 }, testExpected: { LED0: 1 } },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7400' }],
          wires: [
            w('SW:0', z14('ZIF1', 1)),
            w('SW:1', z14('ZIF1', 2)),
            w(z14('ZIF1', 3), z14('ZIF1', 4)),
            w(z14('ZIF1', 3), z14('ZIF1', 5)),
            w(z14('ZIF1', 6), 'LED:0'),
          ],
        },
      },
      {
        id: 'exp-01-or',
        shortTitle: 'OR (7400)',
        title: 'OR Gate using 7400 NAND',
        aim: 'Build an OR gate by inverting A and B first and feeding them into a third 7400 NAND gate.',
        requiredICs: ['7400'],
        mode: 'combinational',
        controlKey: [
          { control: '1A, 1B', label: 'Input A', role: 'input' },
          { control: '2A, 2B', label: 'Input B', role: 'input' },
          { control: '3Y', label: 'Output Y = A + B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7400 OR gate in Soc-1.',
          'Try all four combinations of A and B (00, 01, 10, 11).',
          'Check that Y = 0 only when both A = 0 and B = 0.',
        ],
        pinConnections: [
          { from: 'Input A', to: 'Soc-1 Pin 1 & Pin 2', signal: 'Invert A → Pin 3 (~A)' },
          { from: 'Input B', to: 'Soc-1 Pin 4 & Pin 5', signal: 'Invert B → Pin 6 (~B)' },
          { from: 'Soc-1 Pin 3 & Pin 6', to: 'Soc-1 Pin 9 & Pin 10', signal: 'Feed ~A and ~B into Gate 3' },
          { from: 'Soc-1 Pin 8 (3Y)', to: 'Output Y', signal: 'Output Y = A + B' },
        ],
        truthTables: [
          {
            id: 'exp01-or-tt',
            title: 'OR Gate Truth Table',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y = A+B' }],
            rows: [
              { id: 'r0', values: { A: '0', B: '0', Y: '0' }, testInputs: { SW0: 0, SW1: 0 }, testExpected: { LED0: 0 } },
              { id: 'r1', values: { A: '0', B: '1', Y: '1' }, testInputs: { SW0: 0, SW1: 1 }, testExpected: { LED0: 1 } },
              { id: 'r2', values: { A: '1', B: '0', Y: '1' }, testInputs: { SW0: 1, SW1: 0 }, testExpected: { LED0: 1 } },
              { id: 'r3', values: { A: '1', B: '1', Y: '1' }, testInputs: { SW0: 1, SW1: 1 }, testExpected: { LED0: 1 } },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7400' }],
          wires: [
            w('SW:0', z14('ZIF1', 1)),
            w('SW:0', z14('ZIF1', 2)),
            w('SW:1', z14('ZIF1', 4)),
            w('SW:1', z14('ZIF1', 5)),
            w(z14('ZIF1', 3), z14('ZIF1', 9)),
            w(z14('ZIF1', 6), z14('ZIF1', 10)),
            w(z14('ZIF1', 8), 'LED:0'),
          ],
        },
      },
      {
        id: 'exp-01-nor-fn',
        shortTitle: 'NOR Function (7402)',
        title: 'Boolean Function Y = D(A + B) using 7402 NOR',
        aim: 'Realize the manual SOP function Σm(5, 7, 9, 11, 13, 15) = D(A + B) using only IC 7402 NOR gates.',
        requiredICs: ['7402'],
        mode: 'combinational',
        controlKey: [
          { control: '2A', label: 'Input A', role: 'input' },
          { control: '2B', label: 'Input B', role: 'input' },
          { control: '1A, 1B', label: 'Input D', role: 'input' },
          { control: '3Y', label: 'Output Y = D(A + B)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7402 circuit in Soc-1.',
          'Set D = 1 and set either A = 1 or B = 1 to get Y = 1.',
          'Click "Test All Rows" below to check all 16 combinations.',
        ],
        tip: 'On IC 7402, Pin 1 is the output and Pins 2 & 3 are inputs.',
        pinConnections: [
          { from: 'Input D', to: 'Soc-1 Pin 2 & Pin 3', signal: 'Invert D → Pin 1 (~D)' },
          { from: 'Inputs A, B', to: 'Soc-1 Pin 5 & Pin 6', signal: 'NOR(A, B) → Pin 4' },
          { from: 'Soc-1 Pin 1 & Pin 4', to: 'Soc-1 Pin 8 & Pin 9', signal: 'NOR(~D, ~(A+B))' },
          { from: 'Soc-1 Pin 10 (3Y)', to: 'Output Y', signal: 'Final output Y = D(A + B)' },
        ],
        truthTables: [
          {
            id: 'exp01-nor-tt',
            title: 'Y = D(A + B) Truth Table — Σm(5, 7, 9, 11, 13, 15)',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
              { key: 'C', label: 'C' },
              { key: 'D', label: 'D' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y' }],
            rows: Array.from({ length: 16 }, (_, i) => {
              const A = ((i >> 3) & 1) as 0 | 1;
              const B = ((i >> 2) & 1) as 0 | 1;
              const C = ((i >> 1) & 1) as 0 | 1;
              const D = (i & 1) as 0 | 1;
              const Y = (D & (A | B)) as 0 | 1;
              return {
                id: `m${i}`,
                values: { A: String(A), B: String(B), C: String(C), D: String(D), Y: String(Y) },
                testInputs: { SW0: A, SW1: B, SW2: C, SW3: D },
                testExpected: { LED0: Y },
              };
            }),
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7402' }],
          wires: [
            w('SW:3', z14('ZIF1', 2)),
            w('SW:3', z14('ZIF1', 3)),
            w('SW:0', z14('ZIF1', 5)),
            w('SW:1', z14('ZIF1', 6)),
            w(z14('ZIF1', 1), z14('ZIF1', 8)),
            w(z14('ZIF1', 4), z14('ZIF1', 9)),
            w(z14('ZIF1', 10), 'LED:0'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 2 — ADDERS (Manual pp. 9–12)
  // =========================================================================
  {
    id: 'exp-02',
    number: 2,
    expLabel: 'Exp 2',
    title: '4-Bit Adder/Subtractor & BCD Adder',
    group: 'Combinational Logic',
    manualPages: 'pp. 9–12',
    summary: 'Add or subtract 4-bit binary numbers with 7483 + 7486, and build a single-digit BCD Adder.',
    parts: [
      {
        id: 'exp-02-addsub',
        shortTitle: 'Adder / Subtractor',
        title: '4-Bit Parallel Adder & Subtractor (7483 + 7486)',
        aim: 'Add two 4-bit numbers (Mode = 0) or subtract them using 2\'s complement (Mode = 1, Cin = 1).',
        requiredICs: ['7483', '7486'],
        mode: 'combinational',
        controlKey: [
          { control: 'A1–A4', label: '4-bit number A (LSB to MSB)', role: 'input' },
          { control: 'B1–B4', label: '4-bit number B (LSB to MSB)', role: 'input' },
          { control: 'S', label: 'Mode (0 = Add, 1 = Subtract)', role: 'input' },
          { control: 'Cin', label: 'Carry In (0 for Add, 1 for Sub)', role: 'input' },
          { control: 'S1–S4', label: 'Sum / Difference outputs', role: 'output' },
          { control: 'Cout', label: 'Carry / Borrow output', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Adder/Subtractor (7483 in Soc-1, 7486 in Soc-2).',
          'For Addition: set S = 0 and Cin = 0, enter A1–A4 and B1–B4, and read S1–S4 and Cout.',
          'For Subtraction (A − B): set S = 1 and Cin = 1, enter A1–A4 and B1–B4, and read S1–S4 and Cout.',
        ],
        pinConnections: [
          { from: 'Inputs A1..A4', to: 'Soc-1 Pins 10, 8, 3, 1', signal: 'Number A into 7483' },
          { from: 'Inputs B1..B4', to: 'Soc-2 Pins 1, 4, 9, 12', signal: 'Number B into 7486 XOR gates' },
          { from: 'Mode S', to: 'Soc-2 Pins 2, 5, 10, 13', signal: 'Inverts B when S = 1' },
          { from: 'Input Cin', to: 'Soc-1 Pin 13 (Cin)', signal: 'Carry in to 7483' },
          { from: 'Soc-2 Pins 3, 6, 8, 11', to: 'Soc-1 Pins 11, 7, 4, 16', signal: 'XORed B bits into 7483 B1..B4' },
          { from: 'Soc-1 Pins 9, 6, 2, 15', to: 'Outputs S1..S4', signal: 'Result bits S1..S4' },
          { from: 'Soc-1 Pin 14 (Cout)', to: 'Output Cout', signal: 'Carry out' },
        ],
        truthTables: [
          {
            id: 'exp02-addsub-tt',
            title: 'Manual Verification Cases (Addition & Subtraction)',
            inputColumns: [
              { key: 'S', label: 'Mode (S)' },
              { key: 'Cin', label: 'Cin' },
              { key: 'A', label: 'A (A4..A1)' },
              { key: 'B', label: 'B (B4..B1)' },
            ],
            outputColumns: [
              { key: 'Cout', label: 'Cout' },
              { key: 'Sum', label: 'S4..S1' },
            ],
            rows: [
              {
                id: 'add1',
                values: { S: '0', Cin: '0', A: '1100 (12)', B: '0011 (3)', Cout: '0', Sum: '1111 (15)' },
                note: '12 + 3 = 15',
                testInputs: { SW10: 0, SW11: 0, SW3: 1, SW2: 1, SW1: 0, SW0: 0, SW8: 0, SW7: 0, SW6: 1, SW5: 1 },
                testExpected: { LED4: 0, LED3: 1, LED2: 1, LED1: 1, LED0: 1 },
              },
              {
                id: 'add2',
                values: { S: '0', Cin: '0', A: '1010 (10)', B: '0111 (7)', Cout: '1', Sum: '0001 (1)' },
                note: '10 + 7 = 17 (Carry 1)',
                testInputs: { SW10: 0, SW11: 0, SW3: 1, SW2: 0, SW1: 1, SW0: 0, SW8: 0, SW7: 1, SW6: 1, SW5: 1 },
                testExpected: { LED4: 1, LED3: 0, LED2: 0, LED1: 0, LED0: 1 },
              },
              {
                id: 'sub1',
                values: { S: '1', Cin: '1', A: '1001 (9)', B: '0011 (3)', Cout: '1', Sum: '0110 (+6)' },
                note: '9 − 3 = +6 (2\'s comp)',
                testInputs: { SW10: 1, SW11: 1, SW3: 1, SW2: 0, SW1: 0, SW0: 1, SW8: 0, SW7: 0, SW6: 1, SW5: 1 },
                testExpected: { LED4: 1, LED3: 0, LED2: 1, LED1: 1, LED0: 0 },
              },
              {
                id: 'sub2',
                values: { S: '1', Cin: '1', A: '0100 (4)', B: '0111 (7)', Cout: '0', Sum: '1101 (−3)' },
                note: '4 − 7 = −3 (Cout=0, 2\'s comp)',
                testInputs: { SW10: 1, SW11: 1, SW3: 0, SW2: 1, SW1: 0, SW0: 0, SW8: 0, SW7: 1, SW6: 1, SW5: 1 },
                testExpected: { LED4: 0, LED3: 1, LED2: 1, LED1: 0, LED0: 1 },
              },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7483' },
            { socketId: 'ZIF2', partNumber: '7486' },
          ],
          wires: [
            w('SW:0', 'ZIF1:10'), w('SW:1', 'ZIF1:8'), w('SW:2', 'ZIF1:3'), w('SW:3', 'ZIF1:1'),
            w('SW:5', z14('ZIF2', 1)), w('SW:6', z14('ZIF2', 4)), w('SW:7', z14('ZIF2', 9)), w('SW:8', z14('ZIF2', 12)),
            w('SW:10', z14('ZIF2', 2)), w('SW:10', z14('ZIF2', 5)), w('SW:10', z14('ZIF2', 10)), w('SW:10', z14('ZIF2', 13)),
            w('SW:11', 'ZIF1:13'),
            w(z14('ZIF2', 3), 'ZIF1:11'), w(z14('ZIF2', 6), 'ZIF1:7'), w(z14('ZIF2', 8), 'ZIF1:4'), w(z14('ZIF2', 11), 'ZIF1:16'),
            w('ZIF1:9', 'LED:0'), w('ZIF1:6', 'LED:1'), w('ZIF1:2', 'LED:2'), w('ZIF1:15', 'LED:3'),
            w('ZIF1:14', 'LED:4'),
          ],
        },
      },
      {
        id: 'exp-02-bcd',
        shortTitle: 'BCD Adder',
        title: 'Single-Digit BCD Adder (7483 ×2 + 7408 + 7432)',
        aim: 'Add two BCD digits (0–9). Whenever the binary sum is greater than 9, automatically add 6 (0110) and set BCD Carry = 1.',
        requiredICs: ['7483', '7408', '7432'],
        mode: 'combinational',
        controlKey: [
          { control: 'A1–A4', label: 'First BCD digit A (0–9)', role: 'input' },
          { control: 'B1–B4', label: 'Second BCD digit B (0–9)', role: 'input' },
          { control: 'S1–S4', label: 'BCD Units digit (0–9)', role: 'output' },
          { control: 'Carry', label: 'BCD Tens carry (1 if A + B ≥ 10)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt BCD Adder across Soc-1 to Soc-4.',
          'Enter two BCD digits on A1–A4 and B1–B4 (e.g. 4 + 5 = 9): Carry stays 0 and S4..S1 show 1001.',
          'Try a sum over 9 (e.g. 7 + 8 = 15): Carry becomes 1 and S4..S1 show 0101 (5).',
        ],
        pinConnections: [
          { from: 'A1..A4, B1..B4', to: 'Soc-1 (7483 #1) A & B', signal: 'Binary sum A + B (Cin = GND)' },
          { from: 'Soc-1 S1..S4 (9,6,2,15)', to: 'Soc-2 (7483 #2) A1..A4', signal: 'Send raw sum to correction adder' },
          { from: 'Soc-1 S4,S3,S2,Cout', to: 'Soc-3 (7408) & Soc-4 (7432)', signal: 'Detect sum > 9: K = Cout + S4·S3 + S4·S2' },
          { from: 'Soc-4 Pin 6 (K)', to: 'Soc-2 Pins 7 & 4 + Carry', signal: 'Add 0110 when K = 1 & drive Carry' },
          { from: 'Soc-2 Pins 9, 6, 2, 15', to: 'Outputs S1..S4', signal: 'Corrected BCD sum' },
        ],
        truthTables: [
          {
            id: 'exp02-bcd-tt',
            title: 'BCD Adder Verification Table',
            inputColumns: [
              { key: 'A', label: 'BCD A (A4..A1)' },
              { key: 'B', label: 'BCD B (B4..B1)' },
            ],
            outputColumns: [
              { key: 'Carry', label: 'Carry' },
              { key: 'Sum', label: 'S4..S1' },
            ],
            rows: [
              {
                id: 'b1',
                values: { A: '0100 (4)', B: '0101 (5)', Carry: '0', Sum: '1001 (9)' },
                note: '4 + 5 = 09 (no +6 needed)',
                testInputs: { SW3: 0, SW2: 1, SW1: 0, SW0: 0, SW8: 0, SW7: 1, SW6: 0, SW5: 1 },
                testExpected: { LED4: 0, LED3: 1, LED2: 0, LED1: 0, LED0: 1 },
              },
              {
                id: 'b2',
                values: { A: '0110 (6)', B: '0101 (5)', Carry: '1', Sum: '0001 (1)' },
                note: '6 + 5 = 11 (+6 correction)',
                testInputs: { SW3: 0, SW2: 1, SW1: 1, SW0: 0, SW8: 0, SW7: 1, SW6: 0, SW5: 1 },
                testExpected: { LED4: 1, LED3: 0, LED2: 0, LED1: 0, LED0: 1 },
              },
              {
                id: 'b3',
                values: { A: '0111 (7)', B: '1000 (8)', Carry: '1', Sum: '0101 (5)' },
                note: '7 + 8 = 15 (+6 correction)',
                testInputs: { SW3: 0, SW2: 1, SW1: 1, SW0: 1, SW8: 1, SW7: 0, SW6: 0, SW5: 0 },
                testExpected: { LED4: 1, LED3: 0, LED2: 1, LED1: 0, LED0: 1 },
              },
              {
                id: 'b4',
                values: { A: '1001 (9)', B: '1001 (9)', Carry: '1', Sum: '1000 (8)' },
                note: '9 + 9 = 18 (max BCD sum)',
                testInputs: { SW3: 1, SW2: 0, SW1: 0, SW0: 1, SW8: 1, SW7: 0, SW6: 0, SW5: 1 },
                testExpected: { LED4: 1, LED3: 1, LED2: 0, LED1: 0, LED0: 0 },
              },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7483' },
            { socketId: 'ZIF2', partNumber: '7483' },
            { socketId: 'ZIF3', partNumber: '7408' },
            { socketId: 'ZIF4', partNumber: '7432' },
          ],
          wires: [
            w('SW:0', 'ZIF1:10'), w('SW:1', 'ZIF1:8'), w('SW:2', 'ZIF1:3'), w('SW:3', 'ZIF1:1'),
            w('SW:5', 'ZIF1:11'), w('SW:6', 'ZIF1:7'), w('SW:7', 'ZIF1:4'), w('SW:8', 'ZIF1:16'),
            w('PWR:GND:0', 'ZIF1:13'),
            w('ZIF1:9', 'ZIF2:10'), w('ZIF1:6', 'ZIF2:8'), w('ZIF1:2', 'ZIF2:3'), w('ZIF1:15', 'ZIF2:1'),
            w('ZIF1:15', z14('ZIF3', 1)), w('ZIF1:2', z14('ZIF3', 2)),
            w('ZIF1:15', z14('ZIF3', 4)), w('ZIF1:6', z14('ZIF3', 5)),
            w(z14('ZIF3', 3), z14('ZIF4', 1)), w(z14('ZIF3', 6), z14('ZIF4', 2)),
            w(z14('ZIF4', 3), z14('ZIF4', 4)), w('ZIF1:14', z14('ZIF4', 5)),
            w('PWR:GND:1', 'ZIF2:13'), w('PWR:GND:1', 'ZIF2:11'), w('PWR:GND:1', 'ZIF2:16'),
            w(z14('ZIF4', 6), 'ZIF2:7'), w(z14('ZIF4', 6), 'ZIF2:4'),
            w('ZIF2:9', 'LED:0'), w('ZIF2:6', 'LED:1'), w('ZIF2:2', 'LED:2'), w('ZIF2:15', 'LED:3'),
            w(z14('ZIF4', 6), 'LED:4'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 3 — COMPARATORS (Manual pp. 13–15)
  // =========================================================================
  {
    id: 'exp-03',
    number: 3,
    expLabel: 'Exp 3',
    title: '1-Bit & 4-Bit Magnitude Comparators',
    group: 'Combinational Logic',
    manualPages: 'pp. 13–15',
    summary: 'Compare two binary numbers to see if A > B, A = B, or A < B.',
    parts: [
      {
        id: 'exp-03-1bit',
        shortTitle: '1-Bit Comparator',
        title: '1-Bit Magnitude Comparator (7404 + 7408 + 4077)',
        aim: 'Compare two single bits A and B and verify outputs A < B, A = B, and A > B.',
        requiredICs: ['7404', '7408', '4077'],
        mode: 'combinational',
        controlKey: [
          { control: 'A', label: 'Input bit A', role: 'input' },
          { control: 'B', label: 'Input bit B', role: 'input' },
          { control: 'A < B', label: 'Output (~A · B)', role: 'output' },
          { control: 'A = B', label: 'Output (A ⊙ B)', role: 'output' },
          { control: 'A > B', label: 'Output (A · ~B)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 1-Bit Comparator across Soc-1 to Soc-3.',
          'Set A and B through 00, 01, 10, 11.',
          'Check that only the matching output (A < B, A = B, or A > B) is 1.',
        ],
        pinConnections: [
          { from: 'Inputs A, B', to: 'Soc-1 (7404) Pins 1 & 3', signal: 'Generate ~A (Pin 2) and ~B (Pin 4)' },
          { from: '~A & B', to: 'Soc-2 (7408) Pins 1 & 2 → Pin 3', signal: 'Output A < B' },
          { from: 'A & B', to: 'Soc-3 (4077) Pins 1 & 2 → Pin 3', signal: 'Output A = B (XNOR)' },
          { from: 'A & ~B', to: 'Soc-2 (7408) Pins 4 & 5 → Pin 6', signal: 'Output A > B' },
        ],
        truthTables: [
          {
            id: 'exp03-1bit-tt',
            title: '1-Bit Comparator Truth Table',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
            ],
            outputColumns: [
              { key: 'LT', label: 'A < B' },
              { key: 'EQ', label: 'A = B' },
              { key: 'GT', label: 'A > B' },
            ],
            rows: [
              { id: 'c0', values: { A: '0', B: '0', LT: '0', EQ: '1', GT: '0' }, testInputs: { SW0: 0, SW2: 0 }, testExpected: { LED0: 0, LED1: 1, LED2: 0 } },
              { id: 'c1', values: { A: '0', B: '1', LT: '1', EQ: '0', GT: '0' }, testInputs: { SW0: 0, SW2: 1 }, testExpected: { LED0: 1, LED1: 0, LED2: 0 } },
              { id: 'c2', values: { A: '1', B: '0', LT: '0', EQ: '0', GT: '1' }, testInputs: { SW0: 1, SW2: 0 }, testExpected: { LED0: 0, LED1: 0, LED2: 1 } },
              { id: 'c3', values: { A: '1', B: '1', LT: '0', EQ: '1', GT: '0' }, testInputs: { SW0: 1, SW2: 1 }, testExpected: { LED0: 0, LED1: 1, LED2: 0 } },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7404' },
            { socketId: 'ZIF2', partNumber: '7408' },
            { socketId: 'ZIF3', partNumber: '4077' },
          ],
          wires: [
            w('SW:0', z14('ZIF1', 1)),
            w('SW:2', z14('ZIF1', 3)),
            w(z14('ZIF1', 2), z14('ZIF2', 1)),
            w('SW:2', z14('ZIF2', 2)),
            w(z14('ZIF2', 3), 'LED:0'),
            w('SW:0', z14('ZIF3', 1)),
            w('SW:2', z14('ZIF3', 2)),
            w(z14('ZIF3', 3), 'LED:1'),
            w('SW:0', z14('ZIF2', 4)),
            w(z14('ZIF1', 4), z14('ZIF2', 5)),
            w(z14('ZIF2', 6), 'LED:2'),
          ],
        },
      },
      {
        id: 'exp-03-4bit',
        shortTitle: '4-Bit Comparator (7485)',
        title: '4-Bit Magnitude Comparator using IC 7485',
        aim: 'Compare two 4-bit binary numbers A (A3..A0) and B (B3..B0) using a single 7485 IC.',
        requiredICs: ['7485'],
        mode: 'combinational',
        controlKey: [
          { control: 'A0–A3', label: '4-bit number A (LSB to MSB)', role: 'input' },
          { control: 'B0–B3', label: '4-bit number B (LSB to MSB)', role: 'input' },
          { control: 'A>B', label: 'High when A > B', role: 'output' },
          { control: 'A=B', label: 'High when A = B', role: 'output' },
          { control: 'A<B', label: 'High when A < B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7485 Comparator in Soc-1.',
          'Set any 4-bit numbers on A0–A3 and B0–B3.',
          'Check outputs A>B, A=B, and A<B.',
        ],
        pinConnections: [
          { from: 'Inputs A0..A3', to: 'Soc-1 Pins 10, 12, 13, 15', signal: 'Number A (A0..A3)' },
          { from: 'Inputs B0..B3', to: 'Soc-1 Pins 9, 11, 14, 1', signal: 'Number B (B0..B3)' },
          { from: '+5V / GND', to: 'Pin 3 = +5V; Pins 2 & 4 = GND', signal: 'Cascade inputs for 4-bit mode' },
          { from: 'Soc-1 Pins 5, 6, 7', to: 'Outputs A>B, A=B, A<B', signal: 'Comparison outputs' },
        ],
        truthTables: [
          {
            id: 'exp03-4bit-tt',
            title: '4-Bit Comparator Verification Cases',
            inputColumns: [
              { key: 'A', label: 'A (A3..A0)' },
              { key: 'B', label: 'B (B3..B0)' },
            ],
            outputColumns: [
              { key: 'GT', label: 'A > B' },
              { key: 'EQ', label: 'A = B' },
              { key: 'LT', label: 'A < B' },
            ],
            rows: [
              {
                id: 'r1',
                values: { A: '1110 (14)', B: '0101 (5)', GT: '1', EQ: '0', LT: '0' },
                testInputs: { SW3: 1, SW2: 1, SW1: 1, SW0: 0, SW8: 0, SW7: 1, SW6: 0, SW5: 1 },
                testExpected: { LED0: 1, LED1: 0, LED2: 0 },
              },
              {
                id: 'r2',
                values: { A: '0111 (7)', B: '0111 (7)', GT: '0', EQ: '1', LT: '0' },
                testInputs: { SW3: 0, SW2: 1, SW1: 1, SW0: 1, SW8: 0, SW7: 1, SW6: 1, SW5: 1 },
                testExpected: { LED0: 0, LED1: 1, LED2: 0 },
              },
              {
                id: 'r3',
                values: { A: '0011 (3)', B: '1001 (9)', GT: '0', EQ: '0', LT: '1' },
                testInputs: { SW3: 0, SW2: 0, SW1: 1, SW0: 1, SW8: 1, SW7: 0, SW6: 0, SW5: 1 },
                testExpected: { LED0: 0, LED1: 0, LED2: 1 },
              },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7485' }],
          wires: [
            w('SW:0', 'ZIF1:10'), w('SW:1', 'ZIF1:12'), w('SW:2', 'ZIF1:13'), w('SW:3', 'ZIF1:15'),
            w('SW:5', 'ZIF1:9'), w('SW:6', 'ZIF1:11'), w('SW:7', 'ZIF1:14'), w('SW:8', 'ZIF1:1'),
            w('PWR:GND:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:3'), w('PWR:GND:0', 'ZIF1:4'),
            w('ZIF1:5', 'LED:0'), w('ZIF1:6', 'LED:1'), w('ZIF1:7', 'LED:2'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 4 — CODE CONVERTERS (Manual pp. 16–19)
  // =========================================================================
  {
    id: 'exp-04',
    number: 4,
    expLabel: 'Exp 4',
    title: 'Code Converters (Gray & Excess-3)',
    group: 'Combinational Logic',
    manualPages: 'pp. 16–19',
    summary: 'Convert 4-bit Gray code to Binary using 7486, and BCD (0–9) to Excess-3 code using logic gates.',
    parts: [
      {
        id: 'exp-04-gray',
        shortTitle: 'Gray to Binary',
        title: '4-Bit Gray to Binary Converter (7486)',
        aim: 'Convert a 4-bit Gray code input (G3..G0) into standard Binary (B3..B0) using chained XOR gates.',
        requiredICs: ['7486'],
        mode: 'combinational',
        controlKey: [
          { control: 'G0–G3', label: 'Gray code input', role: 'input' },
          { control: 'B0–B3', label: 'Binary output', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Gray-to-Binary circuit in Soc-1.',
          'Enter any Gray code on G3..G0 (e.g. 0110).',
          'Read the binary result on B3..B0 (0100).',
        ],
        pinConnections: [
          { from: 'Input G3', to: 'Output B3 & Soc-1 Pin 1', signal: 'MSB passes directly (B3 = G3)' },
          { from: 'Input G2', to: 'Soc-1 Pin 2 → Pin 3 (B2)', signal: 'B2 = B3 ⊕ G2' },
          { from: 'Soc-1 Pin 3 & G1', to: 'Soc-1 Pins 4 & 5 → Pin 6 (B1)', signal: 'B1 = B2 ⊕ G1' },
          { from: 'Soc-1 Pin 6 & G0', to: 'Soc-1 Pins 9 & 10 → Pin 8 (B0)', signal: 'B0 = B1 ⊕ G0' },
        ],
        truthTables: [
          {
            id: 'exp04-gray-tt',
            title: '4-Bit Gray to Binary Truth Table',
            inputColumns: [
              { key: 'G3', label: 'G3' },
              { key: 'G2', label: 'G2' },
              { key: 'G1', label: 'G1' },
              { key: 'G0', label: 'G0' },
            ],
            outputColumns: [
              { key: 'B3', label: 'B3' },
              { key: 'B2', label: 'B2' },
              { key: 'B1', label: 'B1' },
              { key: 'B0', label: 'B0' },
            ],
            rows: Array.from({ length: 16 }, (_, bin) => {
              const g = bin ^ (bin >> 1);
              const g3 = ((g >> 3) & 1) as 0 | 1;
              const g2 = ((g >> 2) & 1) as 0 | 1;
              const g1 = ((g >> 1) & 1) as 0 | 1;
              const g0 = (g & 1) as 0 | 1;
              const b3 = ((bin >> 3) & 1) as 0 | 1;
              const b2 = ((bin >> 2) & 1) as 0 | 1;
              const b1 = ((bin >> 1) & 1) as 0 | 1;
              const b0 = (bin & 1) as 0 | 1;
              return {
                id: `g${bin}`,
                values: {
                  G3: String(g3), G2: String(g2), G1: String(g1), G0: String(g0),
                  B3: String(b3), B2: String(b2), B1: String(b1), B0: String(b0),
                },
                testInputs: { SW3: g3, SW2: g2, SW1: g1, SW0: g0 },
                testExpected: { LED3: b3, LED2: b2, LED1: b1, LED0: b0 },
              };
            }),
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7486' }],
          wires: [
            w('SW:3', 'LED:3'),
            w('SW:3', z14('ZIF1', 1)), w('SW:2', z14('ZIF1', 2)), w(z14('ZIF1', 3), 'LED:2'),
            w(z14('ZIF1', 3), z14('ZIF1', 4)), w('SW:1', z14('ZIF1', 5)), w(z14('ZIF1', 6), 'LED:1'),
            w(z14('ZIF1', 6), z14('ZIF1', 9)), w('SW:0', z14('ZIF1', 10)), w(z14('ZIF1', 8), 'LED:0'),
          ],
        },
      },
      {
        id: 'exp-04-xs3',
        shortTitle: 'BCD to Excess-3',
        title: 'BCD to Excess-3 Code Converter (7404 + 7432 + 7408 + 7486)',
        aim: 'Convert a 4-bit BCD digit (0–9) into its Excess-3 value (BCD + 3) using basic logic gates.',
        requiredICs: ['7404', '7432', '7408', '7486'],
        mode: 'combinational',
        controlKey: [
          { control: 'B0–B3', label: 'BCD input (0–9)', role: 'input' },
          { control: 'X0–X3', label: 'Excess-3 output (BCD + 3)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt BCD-to-Excess-3 circuit across Soc-1 to Soc-4.',
          'Enter any BCD digit (0–9) on B3..B0 (e.g. 0000 = 0).',
          'Check X3..X0 — it shows your digit plus 3 (0011 to 1100).',
        ],
        pinConnections: [
          { from: 'Input B0', to: 'Soc-1 (7404) Pin 1 → Pin 2 (X0)', signal: 'X0 = ~B0' },
          { from: 'Inputs B1, B0', to: 'Soc-4 (7486) Pins 1 & 2 → Soc-1 Pin 3 → X1', signal: 'X1 = ~(B1 ⊕ B0)' },
          { from: 'Inputs B1, B0', to: 'Soc-2 (7432) Pins 1 & 2 → Pin 3 (T)', signal: 'T = B1 + B0' },
          { from: 'Input B2 & T', to: 'Soc-4 (7486) Pins 4 & 5 → Pin 6 (X2)', signal: 'X2 = B2 ⊕ (B1 + B0)' },
          { from: 'Input B2 & T → Soc-3 (7408)', to: 'OR with B3 in Soc-2 → X3', signal: 'X3 = B3 + B2·(B1 + B0)' },
        ],
        truthTables: [
          {
            id: 'exp04-xs3-tt',
            title: 'BCD to Excess-3 Truth Table (0–9)',
            inputColumns: [
              { key: 'B3', label: 'B3' },
              { key: 'B2', label: 'B2' },
              { key: 'B1', label: 'B1' },
              { key: 'B0', label: 'B0' },
            ],
            outputColumns: [
              { key: 'X3', label: 'X3' },
              { key: 'X2', label: 'X2' },
              { key: 'X1', label: 'X1' },
              { key: 'X0', label: 'X0' },
            ],
            rows: Array.from({ length: 10 }, (_, d) => {
              const x = d + 3;
              const b3 = ((d >> 3) & 1) as 0 | 1;
              const b2 = ((d >> 2) & 1) as 0 | 1;
              const b1 = ((d >> 1) & 1) as 0 | 1;
              const b0 = (d & 1) as 0 | 1;
              const x3 = ((x >> 3) & 1) as 0 | 1;
              const x2 = ((x >> 2) & 1) as 0 | 1;
              const x1 = ((x >> 1) & 1) as 0 | 1;
              const x0 = (x & 1) as 0 | 1;
              return {
                id: `d${d}`,
                values: {
                  B3: String(b3), B2: String(b2), B1: String(b1), B0: String(b0),
                  X3: String(x3), X2: String(x2), X1: String(x1), X0: String(x0),
                },
                note: `${d} → ${x}`,
                testInputs: { SW3: b3, SW2: b2, SW1: b1, SW0: b0 },
                testExpected: { LED3: x3, LED2: x2, LED1: x1, LED0: x0 },
              };
            }),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7404' },
            { socketId: 'ZIF2', partNumber: '7432' },
            { socketId: 'ZIF3', partNumber: '7408' },
            { socketId: 'ZIF4', partNumber: '7486' },
          ],
          wires: [
            // X0 = B0'
            w('SW:0', z14('ZIF1', 1)),
            w(z14('ZIF1', 2), 'LED:0'),
            // X1 = (B1 XOR B0)'
            w('SW:1', z14('ZIF4', 1)),
            w('SW:0', z14('ZIF4', 2)),
            w(z14('ZIF4', 3), z14('ZIF1', 3)),
            w(z14('ZIF1', 4), 'LED:1'),
            // T = B1 + B0 (ZIF2 pin 3)
            w('SW:1', z14('ZIF2', 1)),
            w('SW:0', z14('ZIF2', 2)),
            // X2 = B2 XOR T
            w('SW:2', z14('ZIF4', 4)),
            w(z14('ZIF2', 3), z14('ZIF4', 5)),
            w(z14('ZIF4', 6), 'LED:2'),
            // X3 = B3 + (B2 · T)
            w('SW:2', z14('ZIF3', 1)),
            w(z14('ZIF2', 3), z14('ZIF3', 2)),
            w('SW:3', z14('ZIF2', 4)),
            w(z14('ZIF3', 3), z14('ZIF2', 5)),
            w(z14('ZIF2', 6), 'LED:3'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 5 — DECODERS (Manual pp. 20–22)
  // =========================================================================
  {
    id: 'exp-05',
    number: 5,
    expLabel: 'Exp 5',
    title: 'Decoders (Full Adder & 7-Segment)',
    group: 'Combinational Logic',
    manualPages: 'pp. 20–22',
    summary: 'Build a Full Adder with a 74138 3:8 decoder, and drive the 7-segment display with IC 7447.',
    parts: [
      {
        id: 'exp-05-fa',
        shortTitle: 'Full Adder (74138)',
        title: 'Full Adder using 74138 Decoder & 7420 NAND',
        aim: 'Combine the active-low minterm outputs of IC 74138 using two 4-input NAND gates (IC 7420) to produce Sum and Carry.',
        requiredICs: ['74138', '7420'],
        mode: 'combinational',
        controlKey: [
          { control: 'A, B, Cin', label: 'Decoder select inputs (C, B, A)', role: 'input' },
          { control: 'Sum', label: 'Sum output = Σm(1, 2, 4, 7)', role: 'output' },
          { control: 'Carry', label: 'Carry output = Σm(3, 5, 6, 7)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74138 + 7420 Full Adder in Soc-1 & Soc-2.',
          'Step A, B, and Cin through all 8 combinations (000 to 111).',
          'Check Sum and Carry against the truth table.',
        ],
        pinConnections: [
          { from: 'Cin, B, A', to: 'Soc-1 (74138) Pins 1, 2, 3', signal: 'Decoder select inputs' },
          { from: '+5V / GND', to: 'Pin 6 = +5V; Pins 4 & 5 = GND', signal: 'Enable 74138' },
          { from: 'Soc-1 ~Y1,~Y2,~Y4,~Y7 (14,13,11,7)', to: 'Soc-2 (7420) Pins 1,2,4,5 → Pin 6', signal: 'Sum output' },
          { from: 'Soc-1 ~Y3,~Y5,~Y6,~Y7 (12,10,9,7)', to: 'Soc-2 (7420) Pins 9,10,12,13 → Pin 8', signal: 'Carry output' },
        ],
        truthTables: [
          {
            id: 'exp05-fa-tt',
            title: 'Full Adder Truth Table',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
              { key: 'Cin', label: 'Cin' },
            ],
            outputColumns: [
              { key: 'Sum', label: 'Sum' },
              { key: 'Cout', label: 'Carry' },
            ],
            rows: Array.from({ length: 8 }, (_, i) => {
              const A = ((i >> 2) & 1) as 0 | 1;
              const B = ((i >> 1) & 1) as 0 | 1;
              const Cin = (i & 1) as 0 | 1;
              const s = A + B + Cin;
              const Sum = (s & 1) as 0 | 1;
              const Cout = ((s >> 1) & 1) as 0 | 1;
              return {
                id: `fa${i}`,
                values: { A: String(A), B: String(B), Cin: String(Cin), Sum: String(Sum), Cout: String(Cout) },
                testInputs: { SW2: A, SW1: B, SW0: Cin },
                testExpected: { LED0: Sum, LED1: Cout },
              };
            }),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '74138' },
            { socketId: 'ZIF2', partNumber: '7420' },
          ],
          wires: [
            w('SW:0', 'ZIF1:1'), w('SW:1', 'ZIF1:2'), w('SW:2', 'ZIF1:3'),
            w('PWR:GND:0', 'ZIF1:4'), w('PWR:GND:0', 'ZIF1:5'), w('PWR:+5V:0', 'ZIF1:6'),
            w('ZIF1:14', z14('ZIF2', 1)), w('ZIF1:13', z14('ZIF2', 2)),
            w('ZIF1:11', z14('ZIF2', 4)), w('ZIF1:7', z14('ZIF2', 5)),
            w(z14('ZIF2', 6), 'LED:0'),
            w('ZIF1:12', z14('ZIF2', 9)), w('ZIF1:10', z14('ZIF2', 10)),
            w('ZIF1:9', z14('ZIF2', 12)), w('ZIF1:7', z14('ZIF2', 13)),
            w(z14('ZIF2', 8), 'LED:1'),
          ],
        },
      },
      {
        id: 'exp-05-7seg',
        shortTitle: '7-Segment Display (7447)',
        title: 'BCD to 7-Segment Display Driver (IC 7447)',
        aim: 'Enter a 4-bit BCD digit (0–9) on inputs D..A and watch IC 7447 display it on DISP1.',
        requiredICs: ['7447'],
        mode: 'display',
        controlKey: [
          { control: 'A, B, C, D', label: 'BCD digit inputs (A = LSB, D = MSB)', role: 'input' },
          { control: 'DISP1', label: '7-Segment Display (a–g)', role: 'display' },
        ],
        steps: [
          'Load the prebuilt 7447 circuit in Soc-1.',
          'Set D, C, B, A to any BCD digit from 0000 (0) to 1001 (9).',
          'Check that DISP1 shows the matching decimal digit.',
        ],
        pinConnections: [
          { from: 'Inputs A, B, C, D', to: 'Soc-1 Pins 7, 1, 2, 6', signal: 'BCD inputs A, B, C, D' },
          { from: '+5V', to: 'Soc-1 Pins 3, 4, 5 & DISP1:CA', signal: 'Keep ~LT, ~BI, ~RBI high and power DISP1' },
          { from: 'Soc-1 Pins 13,12,11,10,9,15,14', to: 'DISP1:a .. DISP1:g', signal: 'Active-low segment outputs' },
        ],
        truthTables: [
          {
            id: 'exp05-7seg-tt',
            title: 'BCD to 7-Segment Display Table (0–9)',
            inputColumns: [
              { key: 'D', label: 'D' },
              { key: 'C', label: 'C' },
              { key: 'B', label: 'B' },
              { key: 'A', label: 'A' },
            ],
            outputColumns: [{ key: 'Digit', label: 'DISP1' }],
            rows: Array.from({ length: 10 }, (_, d) => {
              const D = ((d >> 3) & 1) as 0 | 1;
              const C = ((d >> 2) & 1) as 0 | 1;
              const B = ((d >> 1) & 1) as 0 | 1;
              const A = (d & 1) as 0 | 1;
              return {
                id: `seg${d}`,
                values: { D: String(D), C: String(C), B: String(B), A: String(A), Digit: String(d) },
                testInputs: { SW3: D, SW2: C, SW1: B, SW0: A },
                expectedDisplay: String(d),
              };
            }),
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7447' }],
          wires: [
            w('SW:0', 'ZIF1:7'), w('SW:1', 'ZIF1:1'), w('SW:2', 'ZIF1:2'), w('SW:3', 'ZIF1:6'),
            w('PWR:+5V:0', 'ZIF1:3'), w('PWR:+5V:0', 'ZIF1:4'), w('PWR:+5V:0', 'ZIF1:5'),
            w('ZIF1:13', 'DISP1:a'), w('ZIF1:12', 'DISP1:b'), w('ZIF1:11', 'DISP1:c'),
            w('ZIF1:10', 'DISP1:d'), w('ZIF1:9', 'DISP1:e'), w('ZIF1:15', 'DISP1:f'), w('ZIF1:14', 'DISP1:g'),
            w('PWR:+5V:0', 'DISP1:CA'),
          ],
          initialSwitches: { 0: 0, 1: 0, 2: 0, 3: 1 }, // Shows '8' immediately on load!
        },
      },
    ],
  },

  // =========================================================================
  // EXP 6 — PRIORITY ENCODER (Manual p. 23)
  // =========================================================================
  {
    id: 'exp-06',
    number: 6,
    expLabel: 'Exp 6',
    title: '8:3 Priority Encoder (IC 74148)',
    group: 'Combinational Logic',
    manualPages: 'p. 23',
    summary: 'Encode 8 active-low inputs (D0–D7) into a 3-bit active-low binary code where the highest input wins.',
    parts: [
      {
        id: 'exp-06-74148',
        shortTitle: '8:3 Encoder (74148)',
        title: '8-to-3 Priority Encoder (IC 74148)',
        aim: 'Verify that when multiple inputs are pulled LOW (0), IC 74148 encodes the highest-numbered active input.',
        requiredICs: ['74148'],
        mode: 'combinational',
        controlKey: [
          { control: '~D0–~D7', label: 'Active-low inputs (0 = active)', role: 'input' },
          { control: '~EI', label: 'Enable input (0 = enabled)', role: 'input' },
          { control: '~A0–~A2', label: 'Encoded active-low outputs', role: 'output' },
          { control: '~GS, ~EO', label: 'Group Select & Enable Out', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74148 Priority Encoder in Soc-1 (~EI starts at 0).',
          'Set any input (~D0 to ~D7) to 0 and check its inverted binary code on ~A2..~A0.',
          'Set two inputs to 0 together (e.g. ~D2 = 0 and ~D5 = 0) — the higher input (~D5) always wins.',
        ],
        pinConnections: [
          { from: 'Inputs ~D0..~D3', to: 'Soc-1 Pins 10, 11, 12, 13', signal: 'Active-low inputs ~D0..~D3' },
          { from: 'Inputs ~D4..~D7', to: 'Soc-1 Pins 1, 2, 3, 4', signal: 'Active-low inputs ~D4..~D7' },
          { from: 'Input ~EI', to: 'Soc-1 Pin 5 (~EI)', signal: 'Active-low enable' },
          { from: 'Soc-1 Pins 9, 7, 6', to: 'Outputs ~A0, ~A1, ~A2', signal: 'Encoded outputs' },
          { from: 'Soc-1 Pins 14, 15', to: 'Outputs ~GS, ~EO', signal: 'Status outputs' },
        ],
        truthTables: [
          {
            id: 'exp06-74148-tt',
            title: '74148 Priority Encoder Truth Table (Active-Low)',
            inputColumns: [
              { key: 'EI', label: '~EI' },
              { key: 'Active', label: 'Highest 0 Input' },
            ],
            outputColumns: [
              { key: 'A2', label: '~A2' },
              { key: 'A1', label: '~A1' },
              { key: 'A0', label: '~A0' },
              { key: 'GS', label: '~GS' },
              { key: 'EO', label: '~EO' },
            ],
            rows: [
              {
                id: 'e_dis',
                values: { EI: '1', Active: 'Disabled', A2: '1', A1: '1', A0: '1', GS: '1', EO: '1' },
                testInputs: { SW9: 1, SW7: 1, SW6: 1, SW5: 1, SW4: 1, SW3: 1, SW2: 1, SW1: 1, SW0: 1 },
                testExpected: { LED2: 1, LED1: 1, LED0: 1, LED3: 1, LED4: 1 },
              },
              {
                id: 'e_none',
                values: { EI: '0', Active: 'None (all 1)', A2: '1', A1: '1', A0: '1', GS: '1', EO: '0' },
                testInputs: { SW9: 0, SW7: 1, SW6: 1, SW5: 1, SW4: 1, SW3: 1, SW2: 1, SW1: 1, SW0: 1 },
                testExpected: { LED2: 1, LED1: 1, LED0: 1, LED3: 1, LED4: 0 },
              },
              ...Array.from({ length: 8 }, (_, k) => {
                const inv = 7 - k;
                const a2 = ((inv >> 2) & 1) as 0 | 1;
                const a1 = ((inv >> 1) & 1) as 0 | 1;
                const a0 = (inv & 1) as 0 | 1;
                const sw: Record<string, 0 | 1> = { SW9: 0 };
                for (let j = 0; j < 8; j++) sw[`SW${j}`] = j === k ? 0 : 1;
                return {
                  id: `d${k}`,
                  values: {
                    EI: '0',
                    Active: `~D${k} = 0`,
                    A2: String(a2),
                    A1: String(a1),
                    A0: String(a0),
                    GS: '0',
                    EO: '1',
                  },
                  testInputs: sw,
                  testExpected: { LED2: a2, LED1: a1, LED0: a0, LED3: 0 as const, LED4: 1 as const },
                };
              }),
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '74148' }],
          wires: [
            w('SW:0', 'ZIF1:10'), w('SW:1', 'ZIF1:11'), w('SW:2', 'ZIF1:12'), w('SW:3', 'ZIF1:13'),
            w('SW:4', 'ZIF1:1'), w('SW:5', 'ZIF1:2'), w('SW:6', 'ZIF1:3'), w('SW:7', 'ZIF1:4'),
            w('SW:9', 'ZIF1:5'),
            w('ZIF1:9', 'LED:0'), w('ZIF1:7', 'LED:1'), w('ZIF1:6', 'LED:2'),
            w('ZIF1:14', 'LED:3'), w('ZIF1:15', 'LED:4'),
          ],
          initialSwitches: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 9: 0 },
        },
      },
    ],
  },

  // =========================================================================
  // EXP 7 — MULTIPLEXERS & DEMULTIPLEXER (Manual pp. 24–28)
  // =========================================================================
  {
    id: 'exp-07',
    number: 7,
    expLabel: 'Exp 7',
    title: 'Multiplexers & Demultiplexer',
    group: 'Combinational Logic',
    manualPages: 'pp. 24–28',
    summary: 'Verify 4:1 MUX (74153), Full Adder with MUX, 8:1 MUX function (74151), and 1:4 DEMUX (74139).',
    parts: [
      {
        id: 'exp-07-mux4',
        shortTitle: '4:1 MUX (74153)',
        title: '4:1 Multiplexer using IC 74153',
        aim: 'Route one of four data inputs (1D0..1D3) to output 1Y using select pins S1 and S0.',
        requiredICs: ['74153'],
        mode: 'combinational',
        controlKey: [
          { control: 'S1, S0', label: 'Select inputs', role: 'input' },
          { control: '1D0–1D3', label: 'Data inputs', role: 'input' },
          { control: '1Y', label: 'Selected output', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74153 MUX in Soc-1.',
          'Pick a channel with S1, S0 (00 → 1D0, 01 → 1D1, 10 → 1D2, 11 → 1D3).',
          'Change that channel\'s data input and check that 1Y follows only the selected input.',
        ],
        pinConnections: [
          { from: 'Select S0, S1', to: 'Soc-1 Pins 14 (S0) & 2 (S1)', signal: 'Select lines' },
          { from: 'Data 1D0..1D3', to: 'Soc-1 Pins 6, 5, 4, 3', signal: 'MUX 1 data inputs' },
          { from: 'GND / +5V', to: 'Pin 1 (~E1) = GND; Pin 15 (~E2) = +5V', signal: 'Enable MUX 1' },
          { from: 'Soc-1 Pin 7 (1Y)', to: 'Output 1Y', signal: 'MUX output' },
        ],
        truthTables: [
          {
            id: 'exp07-mux4-tt',
            title: '4:1 MUX Channel Selection Table',
            inputColumns: [
              { key: 'S1', label: 'S1' },
              { key: 'S0', label: 'S0' },
              { key: 'Data', label: 'Active Input' },
            ],
            outputColumns: [{ key: 'Y', label: '1Y' }],
            rows: [
              { id: 'c0', values: { S1: '0', S0: '0', Data: '1D0 = 1', Y: '1' }, testInputs: { SW1: 0, SW0: 0, SW3: 1, SW4: 0, SW5: 0, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c1', values: { S1: '0', S0: '1', Data: '1D1 = 1', Y: '1' }, testInputs: { SW1: 0, SW0: 1, SW3: 0, SW4: 1, SW5: 0, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c2', values: { S1: '1', S0: '0', Data: '1D2 = 1', Y: '1' }, testInputs: { SW1: 1, SW0: 0, SW3: 0, SW4: 0, SW5: 1, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c3', values: { S1: '1', S0: '1', Data: '1D3 = 1', Y: '1' }, testInputs: { SW1: 1, SW0: 1, SW3: 0, SW4: 0, SW5: 0, SW6: 1 }, testExpected: { LED0: 1 } },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '74153' }],
          wires: [
            w('SW:0', 'ZIF1:14'), w('SW:1', 'ZIF1:2'),
            w('SW:3', 'ZIF1:6'), w('SW:4', 'ZIF1:5'), w('SW:5', 'ZIF1:4'), w('SW:6', 'ZIF1:3'),
            w('PWR:GND:0', 'ZIF1:1'), w('PWR:+5V:0', 'ZIF1:15'),
            w('ZIF1:7', 'LED:0'),
          ],
          initialSwitches: { 3: 1 },
        },
      },
      {
        id: 'exp-07-fa-mux',
        shortTitle: 'Full Adder (74153)',
        title: 'Full Adder using Dual 4:1 MUX (74153 + 7404)',
        aim: 'Implement both Sum (MUX 1) and Carry (MUX 2) of a Full Adder using a single 74153 IC and one inverter.',
        requiredICs: ['74153', '7404'],
        mode: 'combinational',
        controlKey: [
          { control: 'A, B, Cin', label: 'Full Adder inputs', role: 'input' },
          { control: '1Y', label: 'Sum output', role: 'output' },
          { control: '2Y', label: 'Carry output', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74153 + 7404 Full Adder in Soc-1 & Soc-2.',
          'Step A, B, and Cin through all 8 combinations.',
          'Check Sum (1Y) and Carry (2Y) against the truth table.',
        ],
        pinConnections: [
          { from: 'Inputs A, B', to: 'Soc-1 Pins 2 (S1) & 14 (S0)', signal: 'MUX select lines (~E1, ~E2 = GND)' },
          { from: 'Input Cin', to: 'Soc-2 (7404) Pin 1 → Pin 2 (~Cin)', signal: 'Invert Cin for Sum inputs' },
          { from: 'Cin, ~Cin, ~Cin, Cin', to: 'Soc-1 Pins 6, 5, 4, 3 → Pin 7 (1Y)', signal: 'MUX 1 produces Sum' },
          { from: '0, Cin, Cin, 1', to: 'Soc-1 Pins 10, 11, 12, 13 → Pin 9 (2Y)', signal: 'MUX 2 produces Carry' },
        ],
        truthTables: [
          {
            id: 'exp07-fa-tt',
            title: 'Full Adder Truth Table (via 74153)',
            inputColumns: [
              { key: 'A', label: 'A' },
              { key: 'B', label: 'B' },
              { key: 'Cin', label: 'Cin' },
            ],
            outputColumns: [
              { key: 'Sum', label: 'Sum' },
              { key: 'Carry', label: 'Carry' },
            ],
            rows: Array.from({ length: 8 }, (_, i) => {
              const A = ((i >> 2) & 1) as 0 | 1;
              const B = ((i >> 1) & 1) as 0 | 1;
              const Cin = (i & 1) as 0 | 1;
              const s = A + B + Cin;
              return {
                id: `mfa${i}`,
                values: { A: String(A), B: String(B), Cin: String(Cin), Sum: String(s & 1), Carry: String((s >> 1) & 1) },
                testInputs: { SW2: A, SW1: B, SW0: Cin },
                testExpected: { LED0: (s & 1) as 0 | 1, LED1: ((s >> 1) & 1) as 0 | 1 },
              };
            }),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '74153' },
            { socketId: 'ZIF2', partNumber: '7404' },
          ],
          wires: [
            w('PWR:GND:0', 'ZIF1:1'), w('PWR:GND:0', 'ZIF1:15'),
            w('SW:1', 'ZIF1:14'), w('SW:2', 'ZIF1:2'),
            w('SW:0', z14('ZIF2', 1)),
            w('SW:0', 'ZIF1:6'), w(z14('ZIF2', 2), 'ZIF1:5'), w(z14('ZIF2', 2), 'ZIF1:4'), w('SW:0', 'ZIF1:3'),
            w('PWR:GND:0', 'ZIF1:10'), w('SW:0', 'ZIF1:11'), w('SW:0', 'ZIF1:12'), w('PWR:+5V:0', 'ZIF1:13'),
            w('ZIF1:7', 'LED:0'), w('ZIF1:9', 'LED:1'),
          ],
        },
      },
      {
        id: 'exp-07-mux8',
        shortTitle: '8:1 MUX Function (74151)',
        title: '4-Variable Boolean Function using 74151 8:1 MUX',
        aim: 'Implement f(a, b, c, d) = Σm(1, 2, 6, 7, 9, 11, 12, 14, 15) using IC 74151 and one 7404 inverter.',
        requiredICs: ['74151', '7404'],
        mode: 'combinational',
        controlKey: [
          { control: 'a, b, c, d', label: '4-variable inputs (S2, S1, S0, d)', role: 'input' },
          { control: 'Y', label: 'Function output f(a, b, c, d)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74151 + 7404 circuit in Soc-1 & Soc-2.',
          'Enter any 4-bit binary value on a, b, c, d (0 to 15).',
          'Check that Y = 1 for minterms 1, 2, 6, 7, 9, 11, 12, 14, and 15.',
        ],
        pinConnections: [
          { from: 'Inputs a, b, c', to: 'Soc-1 Pins 9, 10, 11', signal: 'Select lines S2, S1, S0 (~EN = GND)' },
          { from: 'Input d', to: 'Soc-2 (7404) Pin 1 → Pin 2 (~d)', signal: 'Generate ~d for D1 and D6' },
          { from: 'd, ~d, 0, 1, d, d, ~d, 1', to: 'Soc-1 D0..D7 (4,3,2,1,15,14,13,12)', signal: 'Folded truth-table inputs' },
          { from: 'Soc-1 Pin 5 (Y)', to: 'Output f', signal: 'Boolean function output' },
        ],
        truthTables: [
          {
            id: 'exp07-mux8-tt',
            title: 'f(a,b,c,d) = Σm(1,2,6,7,9,11,12,14,15) Truth Table',
            inputColumns: [
              { key: 'a', label: 'a' },
              { key: 'b', label: 'b' },
              { key: 'c', label: 'c' },
              { key: 'd', label: 'd' },
            ],
            outputColumns: [{ key: 'f', label: 'f (Y)' }],
            rows: Array.from({ length: 16 }, (_, i) => {
              const minterms = new Set([1, 2, 6, 7, 9, 11, 12, 14, 15]);
              const a = ((i >> 3) & 1) as 0 | 1;
              const b = ((i >> 2) & 1) as 0 | 1;
              const c = ((i >> 1) & 1) as 0 | 1;
              const d = (i & 1) as 0 | 1;
              const f = (minterms.has(i) ? 1 : 0) as 0 | 1;
              return {
                id: `f${i}`,
                values: { a: String(a), b: String(b), c: String(c), d: String(d), f: String(f) },
                testInputs: { SW3: a, SW2: b, SW1: c, SW0: d },
                testExpected: { LED0: f },
              };
            }),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '74151' },
            { socketId: 'ZIF2', partNumber: '7404' },
          ],
          wires: [
            w('PWR:GND:0', 'ZIF1:7'),
            w('SW:3', 'ZIF1:9'), w('SW:2', 'ZIF1:10'), w('SW:1', 'ZIF1:11'),
            w('SW:0', z14('ZIF2', 1)),
            w('SW:0', 'ZIF1:4'), w(z14('ZIF2', 2), 'ZIF1:3'), w('PWR:GND:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:1'),
            w('SW:0', 'ZIF1:15'), w('SW:0', 'ZIF1:14'), w(z14('ZIF2', 2), 'ZIF1:13'), w('PWR:+5V:0', 'ZIF1:12'),
            w('ZIF1:5', 'LED:0'),
          ],
        },
      },
      {
        id: 'exp-07-demux',
        shortTitle: '1:4 DEMUX (74139)',
        title: '1:4 Demultiplexer using IC 74139',
        aim: 'Route active-low input ~E2 (D0) to one of four outputs (~2Y0..~2Y3) chosen by 2S1 and 2S0.',
        requiredICs: ['74139'],
        mode: 'combinational',
        controlKey: [
          { control: '2S1, 2S0', label: 'Select inputs (S1, S0)', role: 'input' },
          { control: '~E2', label: 'Data input D0 (0 = active)', role: 'input' },
          { control: '~2Y0–~2Y3', label: 'Active-low outputs (~Y0..~Y3)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74139 Demultiplexer in Soc-1.',
          'Keep ~E2 = 0 so the selected output goes LOW (0) while the other three stay HIGH (1).',
          'Step 2S1, 2S0 through 00, 01, 10, 11 and check that 0 moves across ~2Y0 → ~2Y1 → ~2Y2 → ~2Y3.',
        ],
        pinConnections: [
          { from: 'Select S0, S1', to: 'Soc-1 Pins 14 (2S0) & 13 (2S1)', signal: 'Decoder 2 select lines' },
          { from: 'Data D0', to: 'Soc-1 Pin 15 (~E2)', signal: 'Active-low data / enable input' },
          { from: 'Soc-1 Pins 12, 11, 10, 9', to: 'Outputs ~2Y0..~2Y3', signal: 'Active-low outputs' },
        ],
        truthTables: [
          {
            id: 'exp07-demux-tt',
            title: '1:4 Demultiplexer Truth Table (Active-Low)',
            inputColumns: [
              { key: 'D0', label: '~E2 (D0)' },
              { key: 'S1', label: '2S1' },
              { key: 'S0', label: '2S0' },
            ],
            outputColumns: [
              { key: 'Y0', label: '~2Y0' },
              { key: 'Y1', label: '~2Y1' },
              { key: 'Y2', label: '~2Y2' },
              { key: 'Y3', label: '~2Y3' },
            ],
            rows: [
              { id: 'd0', values: { D0: '0', S1: '0', S0: '0', Y0: '0', Y1: '1', Y2: '1', Y3: '1' }, testInputs: { SW3: 0, SW1: 0, SW0: 0 }, testExpected: { LED0: 0, LED1: 1, LED2: 1, LED3: 1 } },
              { id: 'd1', values: { D0: '0', S1: '0', S0: '1', Y0: '1', Y1: '0', Y2: '1', Y3: '1' }, testInputs: { SW3: 0, SW1: 0, SW0: 1 }, testExpected: { LED0: 1, LED1: 0, LED2: 1, LED3: 1 } },
              { id: 'd2', values: { D0: '0', S1: '1', S0: '0', Y0: '1', Y1: '1', Y2: '0', Y3: '1' }, testInputs: { SW3: 0, SW1: 1, SW0: 0 }, testExpected: { LED0: 1, LED1: 1, LED2: 0, LED3: 1 } },
              { id: 'd3', values: { D0: '0', S1: '1', S0: '1', Y0: '1', Y1: '1', Y2: '1', Y3: '0' }, testInputs: { SW3: 0, SW1: 1, SW0: 1 }, testExpected: { LED0: 1, LED1: 1, LED2: 1, LED3: 0 } },
              { id: 'd4', values: { D0: '1', S1: '0', S0: '0', Y0: '1', Y1: '1', Y2: '1', Y3: '1' }, note: 'Disabled (D0=1)', testInputs: { SW3: 1, SW1: 0, SW0: 0 }, testExpected: { LED0: 1, LED1: 1, LED2: 1, LED3: 1 } },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '74139' }],
          wires: [
            w('SW:0', 'ZIF1:14'), w('SW:1', 'ZIF1:13'), w('SW:3', 'ZIF1:15'),
            w('ZIF1:12', 'LED:0'), w('ZIF1:11', 'LED:1'), w('ZIF1:10', 'LED:2'), w('ZIF1:9', 'LED:3'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 8 — FLIP-FLOP CONVERSIONS (Manual pp. 29–31)
  // =========================================================================
  {
    id: 'exp-08',
    number: 8,
    expLabel: 'Exp 8',
    title: 'Flip-Flop Conversions (JK, T, D)',
    group: 'Sequential Logic',
    manualPages: 'pp. 29–31',
    summary: 'Convert JK to D flip-flop, T to JK flip-flop, and D to JK flip-flop using manual clock pulses.',
    parts: [
      {
        id: 'exp-08-jk2d',
        shortTitle: 'JK → D',
        title: 'JK Flip-Flop to D Flip-Flop (7476 + 7404)',
        aim: 'Make a 7476 JK flip-flop work like a D flip-flop by setting 1J = D and 1K = ~D.',
        requiredICs: ['7476', '7404'],
        mode: 'sequential',
        controlKey: [
          { control: '1J (D)', label: 'Data input D', role: 'input' },
          { control: 'CLK', label: 'Clock pulse (negative edge)', role: 'clock' },
          { control: '1Q, ~1Q', label: 'Flip-flop outputs Q and ~Q', role: 'output' },
        ],
        steps: [
          'Load the prebuilt JK → D circuit in Soc-1 & Soc-2.',
          'Set D = 1 and pulse CLOCK — 1Q becomes 1.',
          'Set D = 0 and pulse CLOCK — 1Q becomes 0.',
        ],
        pinConnections: [
          { from: 'CLK', to: 'Soc-1 Pin 1 (1CLK)', signal: 'Negative-edge clock' },
          { from: '+5V', to: 'Soc-1 Pins 2 (~1PRE) & 3 (~1CLR)', signal: 'Keep preset & clear inactive' },
          { from: 'Input D', to: 'Soc-1 Pin 4 (1J) & Soc-2 (7404) Pin 1', signal: '1J = D and invert D' },
          { from: 'Soc-2 Pin 2 (~D)', to: 'Soc-1 Pin 16 (1K)', signal: '1K = ~D' },
          { from: 'Soc-1 Pins 15 & 14', to: 'Outputs 1Q & ~1Q', signal: 'Flip-flop outputs' },
        ],
        truthTables: [
          {
            id: 'exp08-jk2d-tt',
            title: 'D Flip-Flop Characteristic Table',
            inputColumns: [
              { key: 'CLK', label: 'CLK' },
              { key: 'D', label: 'D' },
            ],
            outputColumns: [
              { key: 'Q', label: '1Q (next)' },
              { key: 'Qn', label: '~1Q (next)' },
            ],
            rows: [
              { id: 'r0', values: { CLK: '↓', D: '0', Q: '0', Qn: '1' }, note: 'Reset' },
              { id: 'r1', values: { CLK: '↓', D: '1', Q: '1', Qn: '0' }, note: 'Set' },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7476' },
            { socketId: 'ZIF2', partNumber: '7404' },
          ],
          wires: [
            w('CLK:OUT', 'ZIF1:1'),
            w('PWR:+5V:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:3'),
            w('SW:0', 'ZIF1:4'), w('SW:0', z14('ZIF2', 1)), w(z14('ZIF2', 2), 'ZIF1:16'),
            w('ZIF1:15', 'LED:0'), w('ZIF1:14', 'LED:1'),
          ],
        },
      },
      {
        id: 'exp-08-t2jk',
        shortTitle: 'T → JK',
        title: 'T Flip-Flop to JK Flip-Flop (7476 + 7408 + 7432)',
        aim: 'Build a JK flip-flop from a T flip-flop (7476 with J & K tied) using T = J·Q\' + K·Q.',
        requiredICs: ['7476', '7408', '7432'],
        mode: 'sequential',
        controlKey: [
          { control: 'J, K', label: 'Flip-flop inputs J and K', role: 'input' },
          { control: 'CLK', label: 'Clock pulse (negative edge)', role: 'clock' },
          { control: '1Q, ~1Q', label: 'Outputs Q and ~Q', role: 'output' },
        ],
        steps: [
          'Load the prebuilt T → JK circuit across Soc-1 to Soc-3.',
          'Test Set (J = 1, K = 0) and Hold (J = 0, K = 0) by pulsing CLOCK.',
          'Test Toggle (J = 1, K = 1) and Reset (J = 0, K = 1) by pulsing CLOCK and watching 1Q.',
        ],
        pinConnections: [
          { from: 'Input J & ~1Q (Soc-1:14)', to: 'Soc-2 (7408) Pins 1 & 2 → Pin 3', signal: 'Compute J · ~Q' },
          { from: 'Input K & 1Q (Soc-1:15)', to: 'Soc-2 (7408) Pins 4 & 5 → Pin 6', signal: 'Compute K · Q' },
          { from: 'Soc-2 Pins 3 & 6', to: 'Soc-3 (7432) Pins 1 & 2 → Soc-1:4 & 16', signal: 'T = J·~Q + K·Q' },
          { from: 'CLK', to: 'Soc-1 Pin 1 (1CLK)', signal: 'Clock pulse (~1PRE, ~1CLR = +5V)' },
        ],
        truthTables: [
          {
            id: 'exp08-t2jk-tt',
            title: 'JK Flip-Flop Truth Table',
            inputColumns: [
              { key: 'J', label: 'J' },
              { key: 'K', label: 'K' },
            ],
            outputColumns: [{ key: 'Q', label: '1Q (next)' }],
            rows: [
              { id: 'r0', values: { J: '0', K: '0', Q: 'Q (No change)' }, note: 'Hold' },
              { id: 'r1', values: { J: '0', K: '1', Q: '0' }, note: 'Reset' },
              { id: 'r2', values: { J: '1', K: '0', Q: '1' }, note: 'Set' },
              { id: 'r3', values: { J: '1', K: '1', Q: 'Q\' (Toggle)' }, note: 'Toggle' },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7476' },
            { socketId: 'ZIF2', partNumber: '7408' },
            { socketId: 'ZIF3', partNumber: '7432' },
          ],
          wires: [
            w('CLK:OUT', 'ZIF1:1'),
            w('PWR:+5V:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:3'),
            w('SW:0', z14('ZIF2', 1)), w('ZIF1:14', z14('ZIF2', 2)),
            w('SW:1', z14('ZIF2', 4)), w('ZIF1:15', z14('ZIF2', 5)),
            w(z14('ZIF2', 3), z14('ZIF3', 1)), w(z14('ZIF2', 6), z14('ZIF3', 2)),
            w(z14('ZIF3', 3), 'ZIF1:4'), w(z14('ZIF3', 3), 'ZIF1:16'),
            w('ZIF1:15', 'LED:0'), w('ZIF1:14', 'LED:1'),
          ],
        },
      },
      {
        id: 'exp-08-d2jk',
        shortTitle: 'D → JK',
        title: 'D Flip-Flop to JK Flip-Flop (7474 + 7408 + 7432 + 7404)',
        aim: 'Make a 7474 D flip-flop act like a JK flip-flop using D = J·Q\' + K\'·Q.',
        requiredICs: ['7474', '7408', '7432', '7404'],
        mode: 'sequential',
        controlKey: [
          { control: 'J, K', label: 'Flip-flop inputs J and K', role: 'input' },
          { control: 'CLK', label: 'Clock pulse (positive edge)', role: 'clock' },
          { control: '1Q, ~1Q', label: 'Outputs Q and ~Q', role: 'output' },
        ],
        steps: [
          'Load the prebuilt D → JK circuit across Soc-1 to Soc-4.',
          'Test Set (J = 1, K = 0), Hold (J = 0, K = 0), Toggle (J = 1, K = 1), and Reset (J = 0, K = 1).',
          'Pulse CLOCK after each change and check 1Q on the rising edge.',
        ],
        pinConnections: [
          { from: 'Input J & ~1Q (Soc-1:6)', to: 'Soc-2 (7408) Pins 1 & 2 → Pin 3', signal: 'Compute J · ~Q' },
          { from: 'Input K → Soc-4 (7404) → ~K & 1Q', to: 'Soc-2 (7408) Pins 4 & 5 → Pin 6', signal: 'Compute ~K · Q' },
          { from: 'Soc-2 Pins 3 & 6', to: 'Soc-3 (7432) → Soc-1 Pin 2 (1D)', signal: '1D = J·~Q + ~K·Q' },
          { from: 'CLK', to: 'Soc-1 Pin 3 (1CLK)', signal: 'Rising-edge clock (~1CLR, ~1PRE = +5V)' },
        ],
        truthTables: [
          {
            id: 'exp08-d2jk-tt',
            title: 'JK Flip-Flop Truth Table (via 7474)',
            inputColumns: [
              { key: 'J', label: 'J' },
              { key: 'K', label: 'K' },
            ],
            outputColumns: [{ key: 'Q', label: '1Q (next)' }],
            rows: [
              { id: 'r0', values: { J: '0', K: '0', Q: 'Q (No change)' }, note: 'Hold' },
              { id: 'r1', values: { J: '0', K: '1', Q: '0' }, note: 'Reset' },
              { id: 'r2', values: { J: '1', K: '0', Q: '1' }, note: 'Set' },
              { id: 'r3', values: { J: '1', K: '1', Q: 'Q\' (Toggle)' }, note: 'Toggle' },
            ],
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7474' },
            { socketId: 'ZIF2', partNumber: '7408' },
            { socketId: 'ZIF3', partNumber: '7432' },
            { socketId: 'ZIF4', partNumber: '7404' },
          ],
          wires: [
            w('PWR:+5V:0', z14('ZIF1', 1)), w('PWR:+5V:0', z14('ZIF1', 4)),
            w('CLK:OUT', z14('ZIF1', 3)),
            w('SW:0', z14('ZIF2', 1)), w(z14('ZIF1', 6), z14('ZIF2', 2)),
            w('SW:1', z14('ZIF4', 1)), w(z14('ZIF4', 2), z14('ZIF2', 4)), w(z14('ZIF1', 5), z14('ZIF2', 5)),
            w(z14('ZIF2', 3), z14('ZIF3', 1)), w(z14('ZIF2', 6), z14('ZIF3', 2)), w(z14('ZIF3', 3), z14('ZIF1', 2)),
            w(z14('ZIF1', 5), 'LED:0'), w(z14('ZIF1', 6), 'LED:1'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 9 — ASYNCHRONOUS COUNTERS (Manual pp. 32–35)
  // =========================================================================
  {
    id: 'exp-09',
    number: 9,
    expLabel: 'Exp 9',
    title: 'Asynchronous Counters (Ripple & 7490)',
    group: 'Sequential Logic',
    manualPages: 'pp. 32–35',
    summary: 'Count 0 to 15 with a 4-bit ripple counter (7476 ×2) and 0 to 9 with a 7490 decade counter.',
    parts: [
      {
        id: 'exp-09-ripple',
        shortTitle: '4-Bit Ripple (7476)',
        title: '4-Bit Asynchronous Ripple Counter (7476 ×2)',
        aim: 'Chain four JK flip-flops in toggle mode so each Q output clocks the next stage, counting 0 → 15.',
        requiredICs: ['7476'],
        mode: 'sequential',
        controlKey: [
          { control: 'CLK', label: 'Manual or Auto Clock (1 Hz)', role: 'clock' },
          { control: 'Q0–Q3', label: '4-bit binary count (0 to 15)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 4-Bit Ripple Counter in Soc-1 & Soc-2.',
          'Pulse CLOCK (or switch CLOCK to AUTO) to advance the count.',
          'Check Q3..Q0 count from 0000 (0) up to 1111 (15) and wrap to 0000.',
        ],
        pinConnections: [
          { from: 'CLK', to: 'Soc-1 Pin 1 (1CLK)', signal: 'External clock drives Stage 0' },
          { from: 'Q0 (Soc-1:15) → 2CLK (Soc-1:6)', to: 'Q1 (Soc-1:11) → 3CLK (Soc-2:1) → Q2 (Soc-2:15) → 4CLK (Soc-2:6)', signal: 'Ripple clock chain' },
          { from: '+5V', to: 'All J, K, ~PRE, ~CLR pins', signal: 'Toggle mode (J = K = 1)' },
          { from: 'Q0, Q1, Q2, Q3', to: 'Outputs Q0..Q3', signal: '4-bit count output' },
        ],
        truthTables: [
          {
            id: 'exp09-ripple-tt',
            title: '4-Bit Ripple Up Counter Sequence (0–15)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
            ],
            rows: Array.from({ length: 16 }, (_, n) => ({
              id: `r${n}`,
              values: {
                Pulse: String(n),
                Q3: String((n >> 3) & 1),
                Q2: String((n >> 2) & 1),
                Q1: String((n >> 1) & 1),
                Q0: String(n & 1),
              },
            })),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7476' },
            { socketId: 'ZIF2', partNumber: '7476' },
          ],
          wires: [
            w('CLK:OUT', 'ZIF1:1'),
            w('ZIF1:15', 'ZIF1:6'),
            w('ZIF1:11', 'ZIF2:1'),
            w('ZIF2:15', 'ZIF2:6'),
            // All ~PRE, ~CLR, J, K tied HIGH (+5V)
            w('PWR:+5V:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:3'), w('PWR:+5V:0', 'ZIF1:4'), w('PWR:+5V:0', 'ZIF1:16'),
            w('PWR:+5V:0', 'ZIF1:7'), w('PWR:+5V:0', 'ZIF1:8'), w('PWR:+5V:0', 'ZIF1:9'), w('PWR:+5V:0', 'ZIF1:12'),
            w('PWR:+5V:1', 'ZIF2:2'), w('PWR:+5V:1', 'ZIF2:3'), w('PWR:+5V:1', 'ZIF2:4'), w('PWR:+5V:1', 'ZIF2:16'),
            w('PWR:+5V:1', 'ZIF2:7'), w('PWR:+5V:1', 'ZIF2:8'), w('PWR:+5V:1', 'ZIF2:9'), w('PWR:+5V:1', 'ZIF2:12'),
            w('ZIF1:15', 'LED:0'), w('ZIF1:11', 'LED:1'), w('ZIF2:15', 'LED:2'), w('ZIF2:11', 'LED:3'),
          ],
        },
      },
      {
        id: 'exp-09-7490',
        shortTitle: 'Decade Counter (7490)',
        title: 'Mod-10 Decade Counter using IC 7490',
        aim: 'Configure IC 7490 in BCD mode (Q0 connected to CKB) to count 0 through 9 and reset automatically to 0.',
        requiredICs: ['7490'],
        mode: 'sequential',
        controlKey: [
          { control: 'CLK', label: 'Manual or Auto Clock (CKA)', role: 'clock' },
          { control: 'Q0–Q3', label: 'BCD count (0 to 9)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7490 Decade Counter in Soc-1.',
          'Pulse CLOCK (or enable AUTO clock) 10 times.',
          'Check Q3..Q0 count 0000 (0) to 1001 (9) and reset to 0000 on pulse 10.',
        ],
        pinConnections: [
          { from: 'CLK', to: 'Soc-1 Pin 14 (CKA)', signal: 'Clock input A' },
          { from: 'Soc-1 Pin 12 (Q0)', to: 'Soc-1 Pin 1 (CKB)', signal: 'Cascade ÷2 into ÷5 stage' },
          { from: 'GND', to: 'Soc-1 Pins 2, 3, 6, 7', signal: 'Keep reset pins R0 and R9 low' },
          { from: 'Soc-1 Pins 12, 9, 8, 11', to: 'Outputs Q0..Q3', signal: 'BCD outputs' },
        ],
        truthTables: [
          {
            id: 'exp09-7490-tt',
            title: '7490 Decade Counter Sequence (0–9)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
            ],
            rows: Array.from({ length: 10 }, (_, n) => ({
              id: `d${n}`,
              values: {
                Pulse: String(n),
                Q3: String((n >> 3) & 1),
                Q2: String((n >> 2) & 1),
                Q1: String((n >> 1) & 1),
                Q0: String(n & 1),
              },
            })),
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7490' }],
          wires: [
            w('CLK:OUT', z14('ZIF1', 14)),
            w(z14('ZIF1', 12), z14('ZIF1', 1)),
            w('PWR:GND:0', z14('ZIF1', 2)), w('PWR:GND:0', z14('ZIF1', 3)),
            w('PWR:GND:0', z14('ZIF1', 6)), w('PWR:GND:0', z14('ZIF1', 7)),
            w(z14('ZIF1', 12), 'LED:0'), w(z14('ZIF1', 9), 'LED:1'),
            w(z14('ZIF1', 8), 'LED:2'), w(z14('ZIF1', 11), 'LED:3'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 10 — SYNCHRONOUS COUNTERS (Manual pp. 36–41)
  // =========================================================================
  {
    id: 'exp-10',
    number: 10,
    expLabel: 'Exp 10',
    title: 'Synchronous Counters (3-Bit & 74192)',
    group: 'Sequential Logic',
    manualPages: 'pp. 36–41',
    summary: 'Build a 3-bit synchronous up counter (0–7) and presettable Mod-5 Up (5→9) & Mod-4 Down (8→5) counters.',
    parts: [
      {
        id: 'exp-10-3bit',
        shortTitle: '3-Bit Sync Up',
        title: '3-Bit Synchronous Up Counter (7476 ×2 + 7408)',
        aim: 'Drive all three flip-flops from a single common clock so every bit updates at the exact same instant (0 → 7).',
        requiredICs: ['7476', '7408'],
        mode: 'sequential',
        controlKey: [
          { control: 'CLK', label: 'Common clock for all 3 stages', role: 'clock' },
          { control: 'QA–QC', label: '3-bit count (0 to 7)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 3-Bit Synchronous Up Counter across Soc-1 to Soc-3.',
          'Pulse CLOCK (or switch to AUTO clock).',
          'Check QC..QA count 000 (0) to 111 (7) and wrap back to 000.',
        ],
        pinConnections: [
          { from: 'CLK', to: 'Soc-1:1, Soc-1:6, Soc-2:1', signal: 'Shared synchronous clock' },
          { from: '+5V', to: 'Soc-1:4, Soc-1:16 (+ all ~PRE, ~CLR)', signal: 'Stage A toggles every clock' },
          { from: 'QA (Soc-1:15)', to: 'Soc-1:9 (2J) & Soc-1:12 (2K)', signal: 'Stage B toggles when QA = 1' },
          { from: 'QA · QB via Soc-3 (7408)', to: 'Soc-2:4 (3J) & Soc-2:16 (3K)', signal: 'Stage C toggles when QA·QB = 1' },
          { from: 'QA, QB, QC', to: 'Outputs QA..QC', signal: '3-bit binary output' },
        ],
        truthTables: [
          {
            id: 'exp10-3bit-tt',
            title: '3-Bit Synchronous Counter Table (0–7)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'QC', label: 'QC' },
              { key: 'QB', label: 'QB' },
              { key: 'QA', label: 'QA' },
            ],
            rows: Array.from({ length: 8 }, (_, n) => ({
              id: `s${n}`,
              values: {
                Pulse: String(n),
                QC: String((n >> 2) & 1),
                QB: String((n >> 1) & 1),
                QA: String(n & 1),
              },
            })),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '7476' },
            { socketId: 'ZIF2', partNumber: '7476' },
            { socketId: 'ZIF3', partNumber: '7408' },
          ],
          wires: [
            w('CLK:OUT', 'ZIF1:1'), w('CLK:OUT', 'ZIF1:6'), w('CLK:OUT', 'ZIF2:1'),
            w('PWR:+5V:0', 'ZIF1:2'), w('PWR:+5V:0', 'ZIF1:3'),
            w('PWR:+5V:0', 'ZIF1:7'), w('PWR:+5V:0', 'ZIF1:8'),
            w('PWR:+5V:1', 'ZIF2:2'), w('PWR:+5V:1', 'ZIF2:3'),
            w('PWR:+5V:0', 'ZIF1:4'), w('PWR:+5V:0', 'ZIF1:16'),
            w('ZIF1:15', 'ZIF1:9'), w('ZIF1:15', 'ZIF1:12'),
            w('ZIF1:15', z14('ZIF3', 1)), w('ZIF1:11', z14('ZIF3', 2)),
            w(z14('ZIF3', 3), 'ZIF2:4'), w(z14('ZIF3', 3), 'ZIF2:16'),
            w('ZIF1:15', 'LED:0'), w('ZIF1:11', 'LED:1'), w('ZIF2:15', 'LED:2'),
          ],
        },
      },
      {
        id: 'exp-10-mod5-up',
        shortTitle: 'Mod-5 Up (5 → 9)',
        title: 'Presettable Mod-5 Up Counter 5 → 9 (74192 + 7404 + 7420)',
        aim: 'Use IC 74192 with preset 0101 (5) and decode 0000 back to ~LOAD so the counter cycles 5 → 6 → 7 → 8 → 9 → 5.',
        requiredICs: ['74192', '7404', '7420'],
        mode: 'sequential',
        controlKey: [
          { control: 'CLK', label: 'Clock into UP pin (rising edge)', role: 'clock' },
          { control: 'Q0–Q3', label: 'Count output (cycles 5 → 9)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Mod-5 Up Counter across Soc-1 to Soc-3 (starts at 0101 = 5).',
          'Pulse CLOCK repeatedly (or switch to AUTO clock).',
          'Check Q3..Q0 cycle 5 → 6 → 7 → 8 → 9 → 5.',
        ],
        pinConnections: [
          { from: '+5V / GND', to: 'Preset D,C,B,A = 0101 (5); CLR = 0; DOWN = +5V', signal: 'Preload value = 5' },
          { from: 'CLK', to: 'Soc-1 Pin 5 (UP)', signal: 'Count up on rising edge' },
          { from: 'Q0..Q3 → Soc-2 (7404) → Soc-3 (7420)', to: 'Soc-1 Pin 11 (~LOAD)', signal: 'Reload 0101 when count reaches 0000' },
          { from: 'Soc-1 Pins 3, 2, 6, 7', to: 'Outputs Q0..Q3', signal: 'Current count' },
        ],
        truthTables: [
          {
            id: 'exp10-mod5-tt',
            title: 'Mod-5 Up Counter Sequence (5 → 9 → 5)',
            inputColumns: [{ key: 'Step', label: 'Step' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
              { key: 'Dec', label: 'Decimal' },
            ],
            rows: [5, 6, 7, 8, 9, 5].map((n, idx) => ({
              id: `u${idx}`,
              values: {
                Step: idx === 0 ? 'Start' : `Pulse ${idx}`,
                Q3: String((n >> 3) & 1),
                Q2: String((n >> 2) & 1),
                Q1: String((n >> 1) & 1),
                Q0: String(n & 1),
                Dec: String(n),
              },
            })),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '74192' },
            { socketId: 'ZIF2', partNumber: '7404' },
            { socketId: 'ZIF3', partNumber: '7420' },
          ],
          wires: [
            w('PWR:+5V:0', 'ZIF1:15'), w('PWR:+5V:0', 'ZIF1:10'), w('PWR:+5V:0', 'ZIF1:4'),
            w('PWR:GND:0', 'ZIF1:1'), w('PWR:GND:0', 'ZIF1:9'), w('PWR:GND:0', 'ZIF1:14'),
            w('CLK:OUT', 'ZIF1:5'),
            w('ZIF1:3', 'LED:0'), w('ZIF1:3', z14('ZIF2', 1)),
            w('ZIF1:2', 'LED:1'), w('ZIF1:2', z14('ZIF2', 3)),
            w('ZIF1:6', 'LED:2'), w('ZIF1:6', z14('ZIF2', 5)),
            w('ZIF1:7', 'LED:3'), w('ZIF1:7', z14('ZIF2', 9)),
            w(z14('ZIF2', 2), z14('ZIF3', 1)),
            w(z14('ZIF2', 4), z14('ZIF3', 2)),
            w(z14('ZIF2', 6), z14('ZIF3', 4)),
            w(z14('ZIF2', 8), z14('ZIF3', 5)),
            w(z14('ZIF3', 6), 'ZIF1:11'),
          ],
        },
      },
      {
        id: 'exp-10-mod4-down',
        shortTitle: 'Mod-4 Down (8 → 5)',
        title: 'Presettable Mod-4 Down Counter 8 → 5 (74192 + 7404 + 7420)',
        aim: 'Use IC 74192 with preset 1000 (8) and decode 0100 (4) back to ~LOAD so the counter cycles 8 → 7 → 6 → 5 → 8.',
        requiredICs: ['74192', '7404', '7420'],
        mode: 'sequential',
        controlKey: [
          { control: 'CLK', label: 'Clock into DOWN pin (rising edge)', role: 'clock' },
          { control: 'Q0–Q3', label: 'Count output (cycles 8 → 5)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Mod-4 Down Counter across Soc-1 to Soc-3.',
          'Pulse CLOCK twice from 0 (0 → 9 → 8) to enter the loop, then keep pulsing.',
          'Check Q3..Q0 repeat 8 → 7 → 6 → 5 → 8.',
        ],
        pinConnections: [
          { from: '+5V / GND', to: 'Preset D,C,B,A = 1000 (8); CLR = 0; UP = +5V', signal: 'Preload value = 8' },
          { from: 'CLK', to: 'Soc-1 Pin 4 (DOWN)', signal: 'Count down on rising edge' },
          { from: '~Q3, Q2, ~Q1, ~Q0 → Soc-3 (7420)', to: 'Soc-1 Pin 11 (~LOAD)', signal: 'Reload 1000 (8) when count hits 0100 (4)' },
          { from: 'Soc-1 Pins 3, 2, 6, 7', to: 'Outputs Q0..Q3', signal: 'Current count' },
        ],
        truthTables: [
          {
            id: 'exp10-mod4-tt',
            title: 'Mod-4 Down Counter Loop (8 → 7 → 6 → 5 → 8)',
            inputColumns: [{ key: 'Step', label: 'Loop Step' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
              { key: 'Dec', label: 'Decimal' },
            ],
            rows: [8, 7, 6, 5, 8].map((n, idx) => ({
              id: `dn${idx}`,
              values: {
                Step: `State ${idx + 1}`,
                Q3: String((n >> 3) & 1),
                Q2: String((n >> 2) & 1),
                Q1: String((n >> 1) & 1),
                Q0: String(n & 1),
                Dec: String(n),
              },
            })),
          },
        ],
        preset: {
          placedICs: [
            { socketId: 'ZIF1', partNumber: '74192' },
            { socketId: 'ZIF2', partNumber: '7404' },
            { socketId: 'ZIF3', partNumber: '7420' },
          ],
          wires: [
            w('PWR:+5V:0', 'ZIF1:9'), w('PWR:+5V:0', 'ZIF1:5'),
            w('PWR:GND:0', 'ZIF1:15'), w('PWR:GND:0', 'ZIF1:1'), w('PWR:GND:0', 'ZIF1:10'), w('PWR:GND:0', 'ZIF1:14'),
            w('CLK:OUT', 'ZIF1:4'),
            w('ZIF1:3', 'LED:0'), w('ZIF1:3', z14('ZIF2', 1)),
            w('ZIF1:2', 'LED:1'), w('ZIF1:2', z14('ZIF2', 3)),
            w('ZIF1:6', 'LED:2'), w('ZIF1:6', z14('ZIF3', 4)),
            w('ZIF1:7', 'LED:3'), w('ZIF1:7', z14('ZIF2', 5)),
            w(z14('ZIF2', 2), z14('ZIF3', 1)),
            w(z14('ZIF2', 4), z14('ZIF3', 2)),
            w(z14('ZIF2', 6), z14('ZIF3', 5)),
            w(z14('ZIF3', 6), 'ZIF1:11'),
          ],
        },
      },
    ],
  },

  // =========================================================================
  // EXP 11 — SHIFT REGISTERS (Manual pp. 42–46)
  // =========================================================================
  {
    id: 'exp-11',
    number: 11,
    expLabel: 'Exp 11',
    title: 'Shift Registers & Ring Counter (7495)',
    group: 'Sequential Logic',
    manualPages: 'pp. 42–46',
    summary: 'Shift bits right, load 4 bits in parallel, shift bits left, and build a 4-bit Ring Counter with IC 7495.',
    parts: [
      {
        id: 'exp-11-right',
        shortTitle: 'Shift Right & Parallel',
        title: 'Serial Shift-Right & Parallel Load (IC 7495)',
        aim: 'Shift serial data right (Mode = 0) or load 4 parallel bits at once (Mode = 1) using IC 7495.',
        requiredICs: ['7495'],
        mode: 'sequential',
        controlKey: [
          { control: 'DS', label: 'Serial input (when M = 0)', role: 'input' },
          { control: 'D3–D0', label: 'Parallel inputs (when M = 1)', role: 'input' },
          { control: 'M', label: 'Mode (0 = Shift Right, 1 = Load)', role: 'input' },
          { control: 'CLK', label: 'Clock pulse (negative edge)', role: 'clock' },
          { control: 'Q3–Q0', label: 'Register outputs', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7495 Shift Right / Parallel Load circuit in Soc-1.',
          'Parallel Load: set M = 1, set D3..D0, and pulse CLOCK once to load Q3..Q0.',
          'Shift Right: set M = 0, set DS to 0 or 1, and pulse CLOCK to shift bits from Q3 toward Q0.',
        ],
        pinConnections: [
          { from: 'Input DS', to: 'Soc-1 Pin 1 (DS)', signal: 'Serial right-shift input' },
          { from: 'Inputs D3..D0', to: 'Soc-1 Pins 2, 3, 4, 5', signal: 'Parallel data inputs' },
          { from: 'Input M', to: 'Soc-1 Pin 6 (M)', signal: 'Mode: 0 = Shift Right, 1 = Parallel Load' },
          { from: 'CLK', to: 'Soc-1 Pins 9 (~CLK1) & 8 (~CLK2)', signal: 'Clock pulse' },
          { from: 'Soc-1 Pins 13, 12, 11, 10', to: 'Outputs Q3..Q0', signal: 'Register outputs' },
        ],
        truthTables: [
          {
            id: 'exp11-right-tt',
            title: 'Shift-Right Example (Shifting 1, 0, 1, 1 with M = 0)',
            inputColumns: [
              { key: 'M', label: 'M' },
              { key: 'DS', label: 'DS' },
            ],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
            ],
            rows: [
              { id: 'r1', values: { M: '0', DS: '1', Q3: '1', Q2: '0', Q1: '0', Q0: '0' }, note: 'Pulse 1' },
              { id: 'r2', values: { M: '0', DS: '0', Q3: '0', Q2: '1', Q1: '0', Q0: '0' }, note: 'Pulse 2' },
              { id: 'r3', values: { M: '0', DS: '1', Q3: '1', Q2: '0', Q1: '1', Q0: '0' }, note: 'Pulse 3' },
              { id: 'r4', values: { M: '0', DS: '1', Q3: '1', Q2: '1', Q1: '0', Q0: '1' }, note: 'Pulse 4' },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7495' }],
          wires: [
            w('SW:0', z14('ZIF1', 1)),
            w('SW:2', z14('ZIF1', 2)), w('SW:3', z14('ZIF1', 3)), w('SW:4', z14('ZIF1', 4)), w('SW:5', z14('ZIF1', 5)),
            w('SW:7', z14('ZIF1', 6)),
            w('CLK:OUT', z14('ZIF1', 8)), w('CLK:OUT', z14('ZIF1', 9)),
            w(z14('ZIF1', 13), 'LED:3'), w(z14('ZIF1', 12), 'LED:2'),
            w(z14('ZIF1', 11), 'LED:1'), w(z14('ZIF1', 10), 'LED:0'),
          ],
          initialSwitches: { 0: 1 },
        },
      },
      {
        id: 'exp-11-left',
        shortTitle: 'Shift Left',
        title: 'Serial Shift-Left Register (IC 7495)',
        aim: 'Wire Q0 → D1, Q1 → D2, Q2 → D3 with M = 1 so bits shift left from Q0 toward Q3 on every clock pulse.',
        requiredICs: ['7495'],
        mode: 'sequential',
        controlKey: [
          { control: 'D0', label: 'Serial left input', role: 'input' },
          { control: 'CLK', label: 'Clock pulse (~CLK2)', role: 'clock' },
          { control: 'Q3–Q0', label: 'Register outputs', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Shift-Left circuit in Soc-1 (M is wired to +5V).',
          'Set D0 to 1 or 0 and pulse CLOCK.',
          'Check each new bit enter at Q0 and shift left toward Q3 on every pulse.',
        ],
        pinConnections: [
          { from: 'Input D0', to: 'Soc-1 Pin 5 (D0)', signal: 'Serial input enters from the right' },
          { from: 'Q0(10)→D1(4), Q1(11)→D2(3), Q2(12)→D3(2)', to: 'Soc-1 internal jumpers', signal: 'Each stage feeds the stage to its left' },
          { from: '+5V', to: 'Soc-1 Pin 6 (M)', signal: 'Enable parallel inputs for left shift' },
          { from: 'CLK', to: 'Soc-1 Pin 8 (~CLK2)', signal: 'Shift-left clock' },
          { from: 'Soc-1 Pins 13, 12, 11, 10', to: 'Outputs Q3..Q0', signal: 'Register outputs' },
        ],
        truthTables: [
          {
            id: 'exp11-left-tt',
            title: 'Shift-Left Example (Shifting 1, 0, 1, 1)',
            inputColumns: [{ key: 'D0', label: 'D0' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
            ],
            rows: [
              { id: 'l1', values: { D0: '1', Q3: '0', Q2: '0', Q1: '0', Q0: '1' }, note: 'Pulse 1' },
              { id: 'l2', values: { D0: '0', Q3: '0', Q2: '0', Q1: '1', Q0: '0' }, note: 'Pulse 2' },
              { id: 'l3', values: { D0: '1', Q3: '0', Q2: '1', Q1: '0', Q0: '1' }, note: 'Pulse 3' },
              { id: 'l4', values: { D0: '1', Q3: '1', Q2: '0', Q1: '1', Q0: '1' }, note: 'Pulse 4' },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7495' }],
          wires: [
            w('SW:0', z14('ZIF1', 5)),
            w(z14('ZIF1', 10), z14('ZIF1', 4)),
            w(z14('ZIF1', 11), z14('ZIF1', 3)),
            w(z14('ZIF1', 12), z14('ZIF1', 2)),
            w('PWR:+5V:0', z14('ZIF1', 6)),
            w('CLK:OUT', z14('ZIF1', 8)),
            w(z14('ZIF1', 13), 'LED:3'), w(z14('ZIF1', 12), 'LED:2'),
            w(z14('ZIF1', 11), 'LED:1'), w(z14('ZIF1', 10), 'LED:0'),
          ],
          initialSwitches: { 0: 1 },
        },
      },
      {
        id: 'exp-11-ring',
        shortTitle: 'Ring Counter',
        title: '4-Bit Ring Counter (IC 7495)',
        aim: 'Connect Q0 back to DS so a single 1 circulates continuously through Q3..Q0.',
        requiredICs: ['7495'],
        mode: 'sequential',
        controlKey: [
          { control: 'M', label: 'Mode (1 = Load 0001, 0 = Run Ring)', role: 'input' },
          { control: 'CLK', label: 'Manual or Auto Clock', role: 'clock' },
          { control: 'Q3–Q0', label: 'Ring outputs', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Ring Counter in Soc-1 (M starts at 1).',
          'Pulse CLOCK once with M = 1 to load seed 0001 into Q3..Q0.',
          'Set M = 0 and pulse CLOCK repeatedly — the 1 circulates 1000 → 0100 → 0010 → 0001.',
        ],
        pinConnections: [
          { from: 'Q0 (Soc-1 Pin 10)', to: 'Soc-1 Pin 1 (DS)', signal: 'Ring feedback loop' },
          { from: 'GND, GND, GND, +5V', to: 'Soc-1 Pins 2, 3, 4, 5', signal: 'Hardwired seed 0001' },
          { from: 'Input M', to: 'Soc-1 Pin 6 (M)', signal: 'Mode: 1 = load 0001, 0 = run ring' },
          { from: 'CLK', to: 'Soc-1 Pins 8 & 9', signal: 'Clock pulse' },
          { from: 'Soc-1 Pins 13, 12, 11, 10', to: 'Outputs Q3..Q0', signal: 'Ring outputs' },
        ],
        truthTables: [
          {
            id: 'exp11-ring-tt',
            title: '4-Bit Ring Counter Sequence',
            inputColumns: [
              { key: 'M', label: 'M' },
              { key: 'Step', label: 'Clock' },
            ],
            outputColumns: [
              { key: 'Q3', label: 'Q3' },
              { key: 'Q2', label: 'Q2' },
              { key: 'Q1', label: 'Q1' },
              { key: 'Q0', label: 'Q0' },
            ],
            rows: [
              { id: 'rk0', values: { M: '1', Step: 'Load Pulse', Q3: '0', Q2: '0', Q1: '0', Q0: '1' }, note: 'Loads seed 0001' },
              { id: 'rk1', values: { M: '0', Step: 'Pulse 1', Q3: '1', Q2: '0', Q1: '0', Q0: '0' } },
              { id: 'rk2', values: { M: '0', Step: 'Pulse 2', Q3: '0', Q2: '1', Q1: '0', Q0: '0' } },
              { id: 'rk3', values: { M: '0', Step: 'Pulse 3', Q3: '0', Q2: '0', Q1: '1', Q0: '0' } },
              { id: 'rk4', values: { M: '0', Step: 'Pulse 4', Q3: '0', Q2: '0', Q1: '0', Q0: '1' }, note: 'Back to start' },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF1', partNumber: '7495' }],
          wires: [
            w(z14('ZIF1', 10), z14('ZIF1', 1)),
            w('PWR:GND:0', z14('ZIF1', 2)),
            w('PWR:GND:0', z14('ZIF1', 3)),
            w('PWR:GND:0', z14('ZIF1', 4)),
            w('PWR:+5V:0', z14('ZIF1', 5)),
            w('SW:0', z14('ZIF1', 6)),
            w('CLK:OUT', z14('ZIF1', 8)), w('CLK:OUT', z14('ZIF1', 9)),
            w(z14('ZIF1', 13), 'LED:3'), w(z14('ZIF1', 12), 'LED:2'),
            w(z14('ZIF1', 11), 'LED:1'), w(z14('ZIF1', 10), 'LED:0'),
          ],
          initialSwitches: { 0: 1 },
        },
      },
    ],
  },

  // =========================================================================
  // EXP 12 — PROGRAMMING RAM (Manual pp. 47–48)
  // =========================================================================
  {
    id: 'exp-12',
    number: 12,
    expLabel: 'Exp 12',
    title: 'Static RAM Read & Write (6116)',
    group: 'Memory',
    manualPages: 'pp. 47–48',
    summary: 'Store 4-bit data into 4 memory addresses (00–11) of the 24-pin 6116 SRAM IC and read it back.',
    parts: [
      {
        id: 'exp-12-ram',
        shortTitle: '6116 RAM (4 × 4-Bit)',
        title: 'Programming 6116 Static RAM (Soc-5 24-Pin Socket)',
        aim: 'Write 4-bit data into four addresses (00, 01, 10, 11) and read each value back.',
        requiredICs: ['6116'],
        mode: 'memory',
        controlKey: [
          { control: 'A0, A1', label: '2-bit address (00 to 11)', role: 'input' },
          { control: '~RD', label: 'Read Enable (0 = Read, 1 = Off)', role: 'input' },
          { control: '~WR', label: 'Write Enable (0 = Write, 1 = Off)', role: 'input' },
          { control: 'D0–D3', label: '4-bit data inputs', role: 'input' },
          { control: 'D0–D3', label: '4-bit stored data outputs', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 6116 RAM circuit in Soc-5 (~RD and ~WR start at 1).',
          'To WRITE: set address A1, A0 (e.g. 00), set data D3..D0 (e.g. 1111), set ~WR = 0 to save, then set ~WR = 1.',
          'Repeat for addresses 01 (0001), 10 (0100), and 11 (0111).',
          'To READ: keep ~WR = 1, set ~RD = 0, and step A1, A0 through 00–11 to check saved data on outputs D3..D0.',
        ],
        tip: 'Always keep ~WR = 1 before setting ~RD = 0 so read and write are never active together.',
        pinConnections: [
          { from: 'Address A0, A1', to: 'Soc-5 Pins 8 & 7', signal: '2-bit address lines (A2..A10 open)' },
          { from: 'GND', to: 'Soc-5 Pin 18 (~CE)', signal: 'Enable 6116 RAM chip' },
          { from: 'Controls ~RD, ~WR', to: 'Soc-5 Pins 20 (~RD) & 21 (~WR)', signal: 'Read & Write enable controls' },
          { from: 'Data D0..D3 (In & Out)', to: 'Soc-5 Pins 9, 10, 11, 13 (D0..D3)', signal: '4-bit bidirectional data bus' },
        ],
        truthTables: [
          {
            id: 'exp12-ram-tt',
            title: '6116 RAM Write & Read Verification (Manual Tables 1 & 2)',
            inputColumns: [
              { key: 'RD', label: '~RD' },
              { key: 'WR', label: '~WR' },
              { key: 'Addr', label: 'A1 A0' },
              { key: 'Din', label: 'Data D3..D0' },
            ],
            outputColumns: [{ key: 'Out', label: 'Output D3..D0' }],
            rows: [
              { id: 'm0', values: { RD: '1', WR: '0', Addr: '0 0', Din: '1 1 1 1', Out: 'Saved to 00' }, note: 'Write loc 0' },
              { id: 'm1', values: { RD: '1', WR: '0', Addr: '0 1', Din: '0 0 0 1', Out: 'Saved to 01' }, note: 'Write loc 1' },
              { id: 'm2', values: { RD: '1', WR: '0', Addr: '1 0', Din: '0 1 0 0', Out: 'Saved to 10' }, note: 'Write loc 2' },
              { id: 'm3', values: { RD: '1', WR: '0', Addr: '1 1', Din: '0 1 1 1', Out: 'Saved to 11' }, note: 'Write loc 3' },
              { id: 'm4', values: { RD: '0', WR: '1', Addr: '0 0', Din: 'Ignored', Out: '1 1 1 1' }, note: 'Read loc 0' },
              { id: 'm5', values: { RD: '0', WR: '1', Addr: '0 1', Din: 'Ignored', Out: '0 0 0 1' }, note: 'Read loc 1' },
              { id: 'm6', values: { RD: '0', WR: '1', Addr: '1 0', Din: 'Ignored', Out: '0 1 0 0' }, note: 'Read loc 2' },
              { id: 'm7', values: { RD: '0', WR: '1', Addr: '1 1', Din: 'Ignored', Out: '0 1 1 1' }, note: 'Read loc 3' },
            ],
          },
        ],
        preset: {
          placedICs: [{ socketId: 'ZIF5', partNumber: '6116' }],
          wires: [
            // 2 address bits (A0, A1)
            w('SW:0', 'ZIF5:8'), w('SW:1', 'ZIF5:7'),
            // Required control pins (~CE=GND, ~RD=SW3, ~WR=SW4 — SW2 left empty as gap)
            w('PWR:GND:4', 'ZIF5:18'),
            w('SW:3', 'ZIF5:20'),
            w('SW:4', 'ZIF5:21'),
            // 4 bidirectional data bits (D0..D3 -> SW6..SW9 and LED0..LED3 — SW5 left empty as gap)
            w('SW:6', 'ZIF5:9'), w('SW:7', 'ZIF5:10'), w('SW:8', 'ZIF5:11'), w('SW:9', 'ZIF5:13'),
            w('ZIF5:9', 'LED:0'), w('ZIF5:10', 'LED:1'), w('ZIF5:11', 'LED:2'), w('ZIF5:13', 'LED:3'),
          ],
          initialSwitches: { 3: 1, 4: 1 }, // Start safely in standby (~RD=1, ~WR=1)
        },
      },
    ],
  },
];

export const MANUAL_EXPERIMENTS: ManualExperiment[] = RAW_MANUAL_EXPERIMENTS.map((exp) => ({
  ...exp,
  parts: exp.parts.map((part) => {
    const enrichedPreset = ensurePresetPowerWires(part.preset);
    const powerPinRows = part.preset.placedICs
      .map((placed) => {
        const def = getICDefinition(placed.partNumber);
        if (!def) return null;
        const vccPin = def.pins.find((p) => p.direction === 'power-vcc');
        const gndPin = def.pins.find((p) => p.direction === 'power-gnd');
        if (!vccPin || !gndPin) return null;
        const prettySock = placed.socketId.replace('ZIF', 'Soc-');
        return {
          from: `${prettySock} +5V & GND`,
          to: `${prettySock} Pin ${vccPin.pin} (${vccPin.name}) & Pin ${gndPin.pin} (${gndPin.name})`,
          signal: `IC ${placed.partNumber} power supply (+5V and Ground)`,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    return {
      ...part,
      pinConnections: [...part.pinConnections, ...powerPinRows],
      preset: enrichedPreset,
    };
  }),
}));

