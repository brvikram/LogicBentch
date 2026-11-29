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

/**
 * Maps a 14-pin DIP IC pin (1..14) to its physical 16-pin ZIF socket terminal ID.
 * On the DT-1004 16-pin ZIF sockets, pins 1..7 occupy socket pins 1..7,
 * slots 8 & 9 are NC, and IC pins 8..14 occupy socket pins 10..16.
 */
function z14(socket: ZIFSocketId, icPin: number): TerminalId {
  const socketPin = icPin <= 7 ? icPin : icPin + 2;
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
 * Converts a manual experiment preset into a ready-to-simulate DT-1004 CircuitSnapshot.
 * Uses DT-1004's built-in ZIF socket power rails (+5V / GND) so no redundant supply jumpers are created.
 */
export function buildCircuitFromExperimentPreset(preset: ExperimentPresetCircuit): CircuitSnapshot {
  const switches: (0 | 1)[] = Array(16).fill(0);
  if (preset.initialSwitches) {
    for (const [k, v] of Object.entries(preset.initialSwitches)) {
      const idx = Number(k);
      if (idx >= 0 && idx < 16) switches[idx] = v;
    }
  }

  const placedICs: PlacedIC[] = preset.placedICs.map((item, idx) => ({
    instanceId: `preset_ic_${idx + 1}_${item.partNumber}`,
    partNumber: item.partNumber,
    placement: { kind: 'zif', socketId: item.socketId },
  }));

  const wires: Wire[] = preset.wires.map((entry, idx) => ({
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
export const MANUAL_EXPERIMENTS: ManualExperiment[] = [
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
          { control: 'SW0', label: 'Input A', role: 'input' },
          { control: 'LED0', label: 'Output Y = A\'', role: 'output' },
        ],
        steps: [
          'Click "Load Circuit on Trainer" above to place IC 7400 in ZIF-1 with the manual wiring.',
          'Flip SW0 to 0 and check LED0 — it should turn ON (1).',
          'Flip SW0 to 1 and check LED0 — it should turn OFF (0).',
        ],
        pinConnections: [
          { from: 'SW0 (A)', to: 'ZIF1 Pin 1 & Pin 2', signal: 'Short both inputs of NAND Gate 1' },
          { from: 'ZIF1 Pin 3', to: 'LED0 (Y)', signal: 'Inverted output Y = A\'' },
        ],
        truthTables: [
          {
            id: 'exp01-not-tt',
            title: 'NOT Gate Truth Table',
            inputColumns: [{ key: 'A', label: 'A', sublabel: 'SW0' }],
            outputColumns: [{ key: 'Y', label: 'Y = A\'', sublabel: 'LED0' }],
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
          { control: 'SW0', label: 'Input A', role: 'input' },
          { control: 'SW1', label: 'Input B', role: 'input' },
          { control: 'LED0', label: 'Output Y = A · B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7400 AND circuit onto the trainer.',
          'Try all four combinations of SW0 (A) and SW1 (B).',
          'Confirm LED0 turns ON (1) only when both SW0 and SW1 are 1.',
        ],
        pinConnections: [
          { from: 'SW0 (A)', to: 'ZIF1 Pin 1', signal: 'Gate 1 input 1A' },
          { from: 'SW1 (B)', to: 'ZIF1 Pin 2', signal: 'Gate 1 input 1B' },
          { from: 'ZIF1 Pin 3', to: 'ZIF1 Pin 4 & Pin 5', signal: 'Invert (A·B)\' using Gate 2' },
          { from: 'ZIF1 Pin 6', to: 'LED0 (Y)', signal: 'Output Y = A · B' },
        ],
        truthTables: [
          {
            id: 'exp01-and-tt',
            title: 'AND Gate Truth Table',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW0' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y = A·B', sublabel: 'LED0' }],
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
          { control: 'SW0', label: 'Input A', role: 'input' },
          { control: 'SW1', label: 'Input B', role: 'input' },
          { control: 'LED0', label: 'Output Y = A + B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7400 OR circuit onto the trainer.',
          'Test all four combinations of SW0 (A) and SW1 (B).',
          'Confirm LED0 is OFF (0) only when both switches are 0.',
        ],
        pinConnections: [
          { from: 'SW0 (A)', to: 'ZIF1 Pin 1 & Pin 2', signal: 'Invert A → Pin 3 (A\')' },
          { from: 'SW1 (B)', to: 'ZIF1 Pin 4 & Pin 5', signal: 'Invert B → Pin 6 (B\')' },
          { from: 'ZIF1 Pin 3 & Pin 6', to: 'ZIF1 Pin 9 & Pin 10', signal: 'Feed A\' and B\' into Gate 3' },
          { from: 'ZIF1 Pin 8', to: 'LED0 (Y)', signal: 'Output Y = A + B' },
        ],
        truthTables: [
          {
            id: 'exp01-or-tt',
            title: 'OR Gate Truth Table',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW0' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y = A+B', sublabel: 'LED0' }],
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
          { control: 'SW0', label: 'Input A', role: 'input' },
          { control: 'SW1', label: 'Input B', role: 'input' },
          { control: 'SW2', label: 'Input C (don\'t care)', role: 'input' },
          { control: 'SW3', label: 'Input D', role: 'input' },
          { control: 'LED0', label: 'Output Y = D(A + B)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7402 circuit onto the trainer.',
          'Set SW3 (D) to 1 and turn ON either SW0 (A) or SW1 (B). LED0 should turn ON.',
          'Use "Test All Rows" below to verify all 16 combinations match Σm(5,7,9,11,13,15).',
        ],
        tip: 'Notice that IC 7402 has its output on Pin 1 and inputs on Pins 2 & 3 (reversed compared to 7400).',
        pinConnections: [
          { from: 'SW3 (D)', to: 'ZIF1 Pin 2 & Pin 3', signal: 'Invert D → Pin 1 (D\')' },
          { from: 'SW0 (A), SW1 (B)', to: 'ZIF1 Pin 5 & Pin 6', signal: 'NOR(A, B) → Pin 4 = (A+B)\'' },
          { from: 'ZIF1 Pin 1 & Pin 4', to: 'ZIF1 Pin 8 & Pin 9', signal: 'NOR(D\', (A+B)\')' },
          { from: 'ZIF1 Pin 10', to: 'LED0 (Y)', signal: 'Final output Y = D(A + B)' },
        ],
        truthTables: [
          {
            id: 'exp01-nor-tt',
            title: 'Y = D(A + B) Truth Table — Σm(5, 7, 9, 11, 13, 15)',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW0' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
              { key: 'C', label: 'C', sublabel: 'SW2' },
              { key: 'D', label: 'D', sublabel: 'SW3' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y', sublabel: 'LED0' }],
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
          { control: 'SW0–SW3', label: 'Number A (A1..A4, LSB to MSB)', role: 'input' },
          { control: 'SW5–SW8', label: 'Number B (B1..B4 — SW4 left blank as separator)', role: 'input' },
          { control: 'SW10', label: 'Mode S (0 = Add, 1 = Subtract — SW9 blank)', role: 'input' },
          { control: 'SW11', label: 'Carry In (Cin: 0 for Add, 1 for 2\'s Sub)', role: 'input' },
          { control: 'LED0–LED3', label: 'Sum / Difference (S1..S4)', role: 'output' },
          { control: 'LED4', label: 'Carry / Borrow Out (Cout)', role: 'output' },
        ],
        steps: [
          'Load the circuit onto the trainer (7483 in ZIF-1, 7486 in ZIF-2).',
          'For Addition: keep SW10 = 0 and SW11 = 0, enter A on SW0–SW3 and B on SW5–SW8 (SW4 is an empty gap), then read Sum on LED0–LED4.',
          'For 2\'s Complement Subtraction (A − B): set SW10 = 1 and SW11 = 1. If LED4 = 1, the answer is positive on LED0–LED3.',
        ],
        pinConnections: [
          { from: 'SW0..SW3', to: 'ZIF1 Pins 10, 8, 3, 1', signal: 'Input A1..A4 to 7483' },
          { from: 'SW5..SW8', to: 'ZIF2 Pins 1, 4, 9, 12', signal: 'Input B1..B4 to 7486 XOR gates (SW4 gap)' },
          { from: 'SW10 (Mode)', to: 'ZIF2 Pins 2, 5, 10, 13', signal: 'Control line to invert B when S=1 (SW9 gap)' },
          { from: 'SW11 (Cin)', to: 'ZIF1 Pin 13 (Cin)', signal: 'Initial carry Cin into 7483' },
          { from: 'ZIF2 Pins 3, 6, 8, 11', to: 'ZIF1 Pins 11, 7, 4, 16', signal: 'XORed B bits into 7483 B1..B4' },
          { from: 'ZIF1 Pins 9, 6, 2, 15', to: 'LED0..LED3', signal: 'Result bits S1..S4' },
          { from: 'ZIF1 Pin 14 (Cout)', to: 'LED4', signal: 'Carry out Cout' },
        ],
        truthTables: [
          {
            id: 'exp02-addsub-tt',
            title: 'Manual Verification Cases (Addition & Subtraction)',
            inputColumns: [
              { key: 'S', label: 'Mode', sublabel: 'SW10' },
              { key: 'Cin', label: 'Cin', sublabel: 'SW11' },
              { key: 'A', label: 'A (A4..A1)', sublabel: 'SW3..0' },
              { key: 'B', label: 'B (B4..B1)', sublabel: 'SW8..5' },
            ],
            outputColumns: [
              { key: 'Cout', label: 'Cout', sublabel: 'LED4' },
              { key: 'Sum', label: 'S4..S1', sublabel: 'LED3..0' },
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
          { control: 'SW0–SW3', label: 'First BCD Digit A (0–9)', role: 'input' },
          { control: 'SW5–SW8', label: 'Second BCD Digit B (0–9 — SW4 blank gap)', role: 'input' },
          { control: 'LED0–LED3', label: 'BCD Units Digit (0–9)', role: 'output' },
          { control: 'LED4', label: 'BCD Tens Carry (1 when A+B ≥ 10)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt BCD Adder (uses all 4 ZIF sockets: two 7483s, 7408, and 7432).',
          'Try a sum ≤ 9 (like 4 on SW0–SW3 + 5 on SW5–SW8 = 9): LED4 stays 0 and LED3..0 show 1001.',
          'Try a sum > 9 (like 7 + 8 = 15): LED4 turns ON (tens = 1) and LED3..0 show 0101 (units = 5).',
        ],
        pinConnections: [
          { from: 'SW0..SW3, SW5..SW8', to: 'ZIF1 (7483 #1) A & B', signal: 'Raw binary addition A + B (SW4 blank gap; Cin=GND)' },
          { from: 'ZIF1 S1..S4 (9,6,2,15)', to: 'ZIF2 (7483 #2) A1..A4', signal: 'Send raw sum to correction adder' },
          { from: 'ZIF1 S4,S3,S2,Cout', to: 'ZIF3 (7408) & ZIF4 (7432)', signal: 'Detect sum > 9: K = Cout + S4·S3 + S4·S2' },
          { from: 'ZIF4 Pin 6 (K)', to: 'ZIF2 Pins 7 & 4 + LED4', signal: 'Add 0110 when K=1 & show BCD Carry' },
          { from: 'ZIF2 Pins 9, 6, 2, 15', to: 'LED0..LED3', signal: 'Corrected BCD units sum' },
        ],
        truthTables: [
          {
            id: 'exp02-bcd-tt',
            title: 'BCD Adder Sample Verification Table',
            inputColumns: [
              { key: 'A', label: 'BCD A', sublabel: 'SW3..0' },
              { key: 'B', label: 'BCD B', sublabel: 'SW8..5' },
            ],
            outputColumns: [
              { key: 'Carry', label: 'Carry', sublabel: 'LED4' },
              { key: 'Sum', label: 'BCD Sum', sublabel: 'LED3..0' },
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
        aim: 'Compare two single-bit inputs A and B and light up the matching LED for A < B, A = B, or A > B.',
        requiredICs: ['7404', '7408', '4077'],
        mode: 'combinational',
        controlKey: [
          { control: 'SW0', label: 'Bit A', role: 'input' },
          { control: 'SW2', label: 'Bit B (SW1 left blank as separator)', role: 'input' },
          { control: 'LED0', label: 'A < B (~A · B)', role: 'output' },
          { control: 'LED1', label: 'A = B (A ⊙ B)', role: 'output' },
          { control: 'LED2', label: 'A > B (A · ~B)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 1-Bit Comparator onto the trainer.',
          'Flip SW0 (A) and SW2 (B) through 00, 01, 10, 11 (SW1 is left unused between A and B).',
          'Notice that exactly one of LED0, LED1, or LED2 lights up for every combination.',
        ],
        pinConnections: [
          { from: 'SW0 (A), SW2 (B)', to: 'ZIF1 (7404) Pins 1 & 3', signal: 'Generate ~A (Pin 2) and ~B (Pin 4)' },
          { from: '~A (ZIF1:2) & SW2 (B)', to: 'ZIF2 (7408) Pins 1 & 2 → LED0', signal: 'Output A < B' },
          { from: 'SW0 (A) & SW2 (B)', to: 'ZIF3 (4077) Pins 1 & 2 → LED1', signal: 'Output A = B (XNOR)' },
          { from: 'SW0 (A) & ~B (ZIF1:4)', to: 'ZIF2 (7408) Pins 4 & 5 → LED2', signal: 'Output A > B' },
        ],
        truthTables: [
          {
            id: 'exp03-1bit-tt',
            title: '1-Bit Comparator Truth Table',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW0' },
              { key: 'B', label: 'B', sublabel: 'SW2' },
            ],
            outputColumns: [
              { key: 'LT', label: 'A < B', sublabel: 'LED0' },
              { key: 'EQ', label: 'A = B', sublabel: 'LED1' },
              { key: 'GT', label: 'A > B', sublabel: 'LED2' },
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
          { control: 'SW0–SW3', label: 'Number A (A0..A3)', role: 'input' },
          { control: 'SW5–SW8', label: 'Number B (B0..B3 — SW4 blank gap)', role: 'input' },
          { control: 'LED0', label: 'A > B', role: 'output' },
          { control: 'LED1', label: 'A = B', role: 'output' },
          { control: 'LED2', label: 'A < B', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7485 circuit onto the trainer (cascade pin A=B is pre-wired to +5V).',
          'Set any 4-bit value on SW0–SW3 (A) and another on SW5–SW8 (B) — SW4 is intentionally left empty to separate A and B.',
          'Check LED0 (A > B), LED1 (A = B), and LED2 (A < B).',
        ],
        pinConnections: [
          { from: 'SW0..SW3', to: 'ZIF1 Pins 10, 12, 13, 15', signal: 'Number A (A0..A3)' },
          { from: 'SW5..SW8', to: 'ZIF1 Pins 9, 11, 14, 1', signal: 'Number B (B0..B3 — SW4 blank separator)' },
          { from: '+5V / GND', to: 'Pin 3 = +5V; Pins 2 & 4 = GND', signal: 'Cascade inputs for standalone mode' },
          { from: 'ZIF1 Pins 5, 6, 7', to: 'LED0, LED1, LED2', signal: 'A > B, A = B, A < B outputs' },
        ],
        truthTables: [
          {
            id: 'exp03-4bit-tt',
            title: '4-Bit Comparator Verification Cases',
            inputColumns: [
              { key: 'A', label: 'A (A3..A0)', sublabel: 'SW3..0' },
              { key: 'B', label: 'B (B3..B0)', sublabel: 'SW8..5' },
            ],
            outputColumns: [
              { key: 'GT', label: 'A > B', sublabel: 'LED0' },
              { key: 'EQ', label: 'A = B', sublabel: 'LED1' },
              { key: 'LT', label: 'A < B', sublabel: 'LED2' },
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
          { control: 'SW0–SW3', label: 'Gray Code Input (G0..G3)', role: 'input' },
          { control: 'LED0–LED3', label: 'Binary Output (B0..B3)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Gray-to-Binary circuit onto the trainer.',
          'Enter any Gray code on SW3..SW0 (for example, 0110 for decimal 4).',
          'Read the binary output on LED3..LED0 (0100 for decimal 4).',
        ],
        pinConnections: [
          { from: 'SW3 (G3)', to: 'LED3 (B3) & ZIF1 Pin 1', signal: 'MSB passes straight through (B3 = G3)' },
          { from: 'SW2 (G2)', to: 'ZIF1 Pin 2 → Pin 3 to LED2', signal: 'B2 = B3 ⊕ G2' },
          { from: 'ZIF1 Pin 3 & SW1 (G1)', to: 'ZIF1 Pins 4 & 5 → Pin 6 to LED1', signal: 'B1 = B2 ⊕ G1' },
          { from: 'ZIF1 Pin 6 & SW0 (G0)', to: 'ZIF1 Pins 9 & 10 → Pin 8 to LED0', signal: 'B0 = B1 ⊕ G0' },
        ],
        truthTables: [
          {
            id: 'exp04-gray-tt',
            title: '4-Bit Gray to Binary Truth Table',
            inputColumns: [
              { key: 'G3', label: 'G3', sublabel: 'SW3' },
              { key: 'G2', label: 'G2', sublabel: 'SW2' },
              { key: 'G1', label: 'G1', sublabel: 'SW1' },
              { key: 'G0', label: 'G0', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'B3', label: 'B3', sublabel: 'LED3' },
              { key: 'B2', label: 'B2', sublabel: 'LED2' },
              { key: 'B1', label: 'B1', sublabel: 'LED1' },
              { key: 'B0', label: 'B0', sublabel: 'LED0' },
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
          { control: 'SW0–SW3', label: 'BCD Input (B0..B3, digits 0–9)', role: 'input' },
          { control: 'LED0–LED3', label: 'Excess-3 Output (X0..X3 = BCD + 3)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt BCD-to-Excess-3 circuit onto the trainer.',
          'Enter any decimal digit 0–9 in binary on SW3..SW0 (e.g., 0000 = 0).',
          'Check LED3..LED0 — it always displays your digit plus 3 (0011 = 3 up to 1100 = 12).',
        ],
        pinConnections: [
          { from: 'SW0 (B0)', to: 'ZIF1 (7404) Pin 1 → Pin 2 to LED0', signal: 'X0 = B0\'' },
          { from: 'SW1 (B1), SW0 (B0)', to: 'ZIF4 (7486) Pins 1 & 2 → ZIF1 Pin 3 → LED1', signal: 'X1 = (B1 ⊕ B0)\'' },
          { from: 'SW1 (B1), SW0 (B0)', to: 'ZIF2 (7432) Pins 1 & 2 → Pin 3 (T = B1+B0)', signal: 'Helper term T = B1 + B0' },
          { from: 'SW2 (B2) & T', to: 'ZIF4 (7486) Pins 4 & 5 → LED2', signal: 'X2 = B2 ⊕ (B1 + B0)' },
          { from: 'SW2 (B2) & T → ZIF3 (7408)', to: 'OR with SW3 (B3) in ZIF2 → LED3', signal: 'X3 = B3 + B2·(B1 + B0)' },
        ],
        truthTables: [
          {
            id: 'exp04-xs3-tt',
            title: 'BCD to Excess-3 Truth Table (0–9)',
            inputColumns: [
              { key: 'B3', label: 'B3', sublabel: 'SW3' },
              { key: 'B2', label: 'B2', sublabel: 'SW2' },
              { key: 'B1', label: 'B1', sublabel: 'SW1' },
              { key: 'B0', label: 'B0', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'X3', label: 'X3', sublabel: 'LED3' },
              { key: 'X2', label: 'X2', sublabel: 'LED2' },
              { key: 'X1', label: 'X1', sublabel: 'LED1' },
              { key: 'X0', label: 'X0', sublabel: 'LED0' },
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
          { control: 'SW2, SW1, SW0', label: 'Inputs A (SW2), B (SW1), Cin (SW0)', role: 'input' },
          { control: 'LED0', label: 'Sum = Σm(1, 2, 4, 7)', role: 'output' },
          { control: 'LED1', label: 'Carry = Σm(3, 5, 6, 7)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74138 + 7420 Full Adder onto the trainer.',
          'Toggle SW2 (A), SW1 (B), and SW0 (Cin) across all 8 input combinations.',
          'Check LED0 (Sum) and LED1 (Carry) against the Full Adder truth table.',
        ],
        pinConnections: [
          { from: 'SW0, SW1, SW2', to: 'ZIF1 (74138) Pins 1, 2, 3', signal: 'Select inputs Cin, B, A' },
          { from: '+5V / GND', to: 'Pin 6 = +5V; Pins 4 & 5 = GND', signal: 'Enable the 74138 decoder' },
          { from: 'ZIF1 ~Y1,~Y2,~Y4,~Y7 (14,13,11,7)', to: 'ZIF2 (7420) Pins 1,2,4,5 → Pin 6 to LED0', signal: 'Sum output' },
          { from: 'ZIF1 ~Y3,~Y5,~Y6,~Y7 (12,10,9,7)', to: 'ZIF2 (7420) Pins 9,10,12,13 → Pin 8 to LED1', signal: 'Carry output' },
        ],
        truthTables: [
          {
            id: 'exp05-fa-tt',
            title: 'Full Adder Truth Table',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW2' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
              { key: 'Cin', label: 'Cin', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'Sum', label: 'Sum', sublabel: 'LED0' },
              { key: 'Cout', label: 'Carry', sublabel: 'LED1' },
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
        aim: 'Enter a 4-bit BCD digit (0–9) on switches and watch IC 7447 display the decimal digit on DISP1.',
        requiredICs: ['7447'],
        mode: 'display',
        controlKey: [
          { control: 'SW0–SW3', label: 'BCD Digit (A=LSB .. D=MSB)', role: 'input' },
          { control: 'DISP1', label: '7-Segment Common-Anode Display', role: 'display' },
        ],
        steps: [
          'Load the prebuilt 7447 circuit onto the trainer (DISP1 Common Anode is wired to +5V).',
          'Set SW3..SW0 to any BCD number from 0000 (0) to 1001 (9).',
          'Watch the red 7-segment display (DISP1) light up with the exact digit.',
        ],
        pinConnections: [
          { from: 'SW0, SW1, SW2, SW3', to: 'ZIF1 Pins 7, 1, 2, 6', signal: 'BCD inputs A, B, C, D' },
          { from: '+5V', to: 'ZIF1 Pins 3, 4, 5 & DISP1:CA', signal: 'Keep ~LT, ~BI, ~RBI high and power display' },
          { from: 'ZIF1 Pins 13,12,11,10,9,15,14', to: 'DISP1:a .. DISP1:g', signal: '7-segment active-low drivers' },
        ],
        truthTables: [
          {
            id: 'exp05-7seg-tt',
            title: 'BCD to 7-Segment Display Table (0–9)',
            inputColumns: [
              { key: 'D', label: 'D', sublabel: 'SW3' },
              { key: 'C', label: 'C', sublabel: 'SW2' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
              { key: 'A', label: 'A', sublabel: 'SW0' },
            ],
            outputColumns: [{ key: 'Digit', label: 'DISP1', sublabel: '7-Seg' }],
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
          { control: 'SW0–SW7', label: 'Active-Low Inputs ~D0..~D7 (0 = Active)', role: 'input' },
          { control: 'SW9', label: 'Enable Input ~EI (0 = Enable — SW8 blank gap)', role: 'input' },
          { control: 'LED0–LED2', label: 'Active-Low Code ~A0..~A2', role: 'output' },
          { control: 'LED3, LED4', label: '~GS (LED3) & ~EO (LED4)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74148 circuit — all inputs start HIGH (1) and ~EI (SW9) starts LOW (0), with SW8 left blank as a separator.',
          'Pull any switch SW0–SW7 down to 0 and observe its inverted binary code on LED2..LED0.',
          'Pull two switches down at once (e.g. SW2 = 0 and SW5 = 0) — the higher number (5) always wins!',
        ],
        pinConnections: [
          { from: 'SW0..SW3', to: 'ZIF1 Pins 10, 11, 12, 13', signal: 'Inputs ~D0..~D3' },
          { from: 'SW4..SW7', to: 'ZIF1 Pins 1, 2, 3, 4', signal: 'Inputs ~D4..~D7' },
          { from: 'SW9 (~EI)', to: 'ZIF1 Pin 5', signal: 'Chip enable (active LOW; SW8 blank gap)' },
          { from: 'ZIF1 Pins 9, 7, 6', to: 'LED0, LED1, LED2', signal: 'Encoded outputs ~A0, ~A1, ~A2' },
          { from: 'ZIF1 Pins 14, 15', to: 'LED3, LED4', signal: 'Group Select (~GS) and Enable Out (~EO)' },
        ],
        truthTables: [
          {
            id: 'exp06-74148-tt',
            title: '74148 Priority Encoder Truth Table (Active-Low)',
            inputColumns: [
              { key: 'EI', label: '~EI', sublabel: 'SW9' },
              { key: 'Active', label: 'Highest 0 Input', sublabel: 'SW7..0' },
            ],
            outputColumns: [
              { key: 'A2', label: '~A2', sublabel: 'LED2' },
              { key: 'A1', label: '~A1', sublabel: 'LED1' },
              { key: 'A0', label: '~A0', sublabel: 'LED0' },
              { key: 'GS', label: '~GS', sublabel: 'LED3' },
              { key: 'EO', label: '~EO', sublabel: 'LED4' },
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
        aim: 'Route one of four data inputs (SW3–SW6) to the output LED0 using two select switches (SW1, SW0).',
        requiredICs: ['74153'],
        mode: 'combinational',
        controlKey: [
          { control: 'SW1, SW0', label: 'Select Lines S1 (SW1), S0 (SW0)', role: 'input' },
          { control: 'SW3–SW6', label: 'Data Inputs a0..a3 (SW2 blank gap)', role: 'input' },
          { control: 'LED0', label: 'Selected Output Y', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74153 circuit onto the trainer.',
          'Pick a channel with SW1 and SW0 (00 → a0, 01 → a1, 10 → a2, 11 → a3; SW2 is left blank).',
          'Toggle that channel\'s data switch (SW3..SW6) and verify LED0 follows only the selected channel.',
        ],
        pinConnections: [
          { from: 'SW0 (S0), SW1 (S1)', to: 'ZIF1 Pins 14 (S0) & 2 (S1)', signal: 'Select lines' },
          { from: 'SW3..SW6 (D0..D3)', to: 'ZIF1 Pins 6, 5, 4, 3', signal: 'MUX 1 data inputs 1D0..1D3 (SW2 blank gap)' },
          { from: 'GND / +5V', to: 'Pin 1 (~E1) = GND; Pin 15 (~E2) = +5V', signal: 'Enable MUX 1 only' },
          { from: 'ZIF1 Pin 7 (1Y)', to: 'LED0', signal: 'MUX output' },
        ],
        truthTables: [
          {
            id: 'exp07-mux4-tt',
            title: '4:1 MUX Channel Selection Table',
            inputColumns: [
              { key: 'S1', label: 'S1', sublabel: 'SW1' },
              { key: 'S0', label: 'S0', sublabel: 'SW0' },
              { key: 'Data', label: 'Active Input', sublabel: 'SW3..6' },
            ],
            outputColumns: [{ key: 'Y', label: 'Y', sublabel: 'LED0' }],
            rows: [
              { id: 'c0', values: { S1: '0', S0: '0', Data: 'a0 (SW3) = 1', Y: '1' }, testInputs: { SW1: 0, SW0: 0, SW3: 1, SW4: 0, SW5: 0, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c1', values: { S1: '0', S0: '1', Data: 'a1 (SW4) = 1', Y: '1' }, testInputs: { SW1: 0, SW0: 1, SW3: 0, SW4: 1, SW5: 0, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c2', values: { S1: '1', S0: '0', Data: 'a2 (SW5) = 1', Y: '1' }, testInputs: { SW1: 1, SW0: 0, SW3: 0, SW4: 0, SW5: 1, SW6: 0 }, testExpected: { LED0: 1 } },
              { id: 'c3', values: { S1: '1', S0: '1', Data: 'a3 (SW6) = 1', Y: '1' }, testInputs: { SW1: 1, SW0: 1, SW3: 0, SW4: 0, SW5: 0, SW6: 1 }, testExpected: { LED0: 1 } },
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
          { control: 'SW2, SW1, SW0', label: 'Inputs A (SW2), B (SW1), Cin (SW0)', role: 'input' },
          { control: 'LED0', label: 'Sum', role: 'output' },
          { control: 'LED1', label: 'Carry', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74153 + 7404 Full Adder onto the trainer.',
          'Switch SW2 (A), SW1 (B), and SW0 (Cin) across all 8 rows.',
          'Confirm LED0 (Sum) and LED1 (Carry) match the Full Adder table.',
        ],
        pinConnections: [
          { from: 'SW2 (A), SW1 (B)', to: 'ZIF1 Pins 2 (S1) & 14 (S0)', signal: 'MUX select lines; ~E1, ~E2 = GND' },
          { from: 'SW0 (Cin)', to: 'ZIF2 (7404) Pin 1 → Pin 2 (Cin\')', signal: 'Invert Cin for Sum inputs' },
          { from: 'Cin, Cin\', Cin\', Cin', to: 'ZIF1 Pins 6, 5, 4, 3 → Pin 7 to LED0', signal: 'MUX 1 produces Sum' },
          { from: '0, Cin, Cin, 1', to: 'ZIF1 Pins 10, 11, 12, 13 → Pin 9 to LED1', signal: 'MUX 2 produces Carry' },
        ],
        truthTables: [
          {
            id: 'exp07-fa-tt',
            title: 'Full Adder Truth Table (via 74153)',
            inputColumns: [
              { key: 'A', label: 'A', sublabel: 'SW2' },
              { key: 'B', label: 'B', sublabel: 'SW1' },
              { key: 'Cin', label: 'Cin', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'Sum', label: 'Sum', sublabel: 'LED0' },
              { key: 'Carry', label: 'Carry', sublabel: 'LED1' },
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
          { control: 'SW3–SW0', label: 'Inputs a (SW3), b (SW2), c (SW1), d (SW0)', role: 'input' },
          { control: 'LED0', label: 'Function Output f(a,b,c,d)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74151 + 7404 circuit onto the trainer.',
          'Set any 4-bit binary number on SW3..SW0 (0 to 15).',
          'LED0 turns ON for minterms 1, 2, 6, 7, 9, 11, 12, 14, and 15.',
        ],
        pinConnections: [
          { from: 'SW3 (a), SW2 (b), SW1 (c)', to: 'ZIF1 Pins 9, 10, 11', signal: 'Select lines S2, S1, S0; ~EN (Pin 7) = GND' },
          { from: 'SW0 (d)', to: 'ZIF2 (7404) Pin 1 → Pin 2 (d\')', signal: 'Generate d\' for D1 and D6' },
          { from: 'd, d\', 0, 1, d, d, d\', 1', to: 'ZIF1 D0..D7 (4,3,2,1,15,14,13,12)', signal: 'Folded truth-table inputs' },
          { from: 'ZIF1 Pin 5 (Y)', to: 'LED0', signal: 'Boolean function output f' },
        ],
        truthTables: [
          {
            id: 'exp07-mux8-tt',
            title: 'f(a,b,c,d) = Σm(1,2,6,7,9,11,12,14,15) Truth Table',
            inputColumns: [
              { key: 'a', label: 'a', sublabel: 'SW3' },
              { key: 'b', label: 'b', sublabel: 'SW2' },
              { key: 'c', label: 'c', sublabel: 'SW1' },
              { key: 'd', label: 'd', sublabel: 'SW0' },
            ],
            outputColumns: [{ key: 'f', label: 'f', sublabel: 'LED0' }],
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
        aim: 'Route one active-low data input (SW3) to one of four outputs (LED0–LED3) chosen by SW1 and SW0.',
        requiredICs: ['74139'],
        mode: 'combinational',
        controlKey: [
          { control: 'SW1, SW0', label: 'Select Lines S1 (SW1), S0 (SW0)', role: 'input' },
          { control: 'SW3', label: 'Data Input D0 (0 = Active — SW2 blank gap)', role: 'input' },
          { control: 'LED0–LED3', label: 'Active-Low Outputs ~Y0..~Y3', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 74139 Demultiplexer onto the trainer.',
          'Keep SW3 (D0) at 0 so the selected output goes LOW (0) while the other three stay HIGH (1); SW2 is left blank as a separator.',
          'Step SW1, SW0 through 00, 01, 10, 11 and watch the 0 move across LED0 → LED1 → LED2 → LED3.',
        ],
        pinConnections: [
          { from: 'SW0 (S0), SW1 (S1)', to: 'ZIF1 Pins 14 (2S0) & 13 (2S1)', signal: 'Decoder 2 select lines' },
          { from: 'SW3 (D0)', to: 'ZIF1 Pin 15 (~E2)', signal: 'Data input on active-low enable (SW2 blank gap)' },
          { from: 'ZIF1 Pins 12, 11, 10, 9', to: 'LED0, LED1, LED2, LED3', signal: 'Active-low outputs ~Y0..~Y3' },
        ],
        truthTables: [
          {
            id: 'exp07-demux-tt',
            title: '1:4 Demultiplexer Truth Table (Active-Low)',
            inputColumns: [
              { key: 'D0', label: 'D0', sublabel: 'SW3' },
              { key: 'S1', label: 'S1', sublabel: 'SW1' },
              { key: 'S0', label: 'S0', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'Y0', label: '~Y0', sublabel: 'LED0' },
              { key: 'Y1', label: '~Y1', sublabel: 'LED1' },
              { key: 'Y2', label: '~Y2', sublabel: 'LED2' },
              { key: 'Y3', label: '~Y3', sublabel: 'LED3' },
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
        aim: 'Make a 7476 JK flip-flop behave like a D flip-flop by connecting J = D and K = D\'.',
        requiredICs: ['7476', '7404'],
        mode: 'sequential',
        controlKey: [
          { control: 'SW0', label: 'Data Input D', role: 'input' },
          { control: 'CLK', label: 'Manual Clock Pulse (press & release)', role: 'clock' },
          { control: 'LED0, LED1', label: 'Q (LED0) and Q\' (LED1)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt JK → D circuit onto the trainer.',
          'Set SW0 (D) to 1, then press and release the board\'s CLOCK button — LED0 (Q) becomes 1.',
          'Set SW0 (D) to 0, then press and release CLOCK — LED0 (Q) becomes 0.',
        ],
        pinConnections: [
          { from: 'CLK:OUT', to: 'ZIF1 Pin 1 (1CLK)', signal: 'Negative-edge clock pulse' },
          { from: '+5V', to: 'ZIF1 Pins 2 (~1PRE) & 3 (~1CLR)', signal: 'Keep preset & clear inactive' },
          { from: 'SW0 (D)', to: 'ZIF1 Pin 4 (1J) & ZIF2 (7404) Pin 1', signal: 'J = D and feed inverter' },
          { from: 'ZIF2 Pin 2 (D\')', to: 'ZIF1 Pin 16 (1K)', signal: 'K = D\'' },
          { from: 'ZIF1 Pins 15 & 14', to: 'LED0 (Q) & LED1 (Q\')', signal: 'Flip-flop outputs' },
        ],
        truthTables: [
          {
            id: 'exp08-jk2d-tt',
            title: 'D Flip-Flop Characteristic Table',
            inputColumns: [
              { key: 'CLK', label: 'CLK', sublabel: 'Pulse' },
              { key: 'D', label: 'D', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'Q', label: 'Q(next)', sublabel: 'LED0' },
              { key: 'Qn', label: 'Q\'(next)', sublabel: 'LED1' },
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
          { control: 'SW0, SW1', label: 'Inputs J (SW0) and K (SW1)', role: 'input' },
          { control: 'CLK', label: 'Manual Clock Pulse', role: 'clock' },
          { control: 'LED0, LED1', label: 'Q (LED0) and Q\' (LED1)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt T → JK circuit onto the trainer.',
          'Set J=1, K=0 and pulse CLOCK → Q sets to 1. Set J=0, K=0 and pulse CLOCK → Q holds.',
          'Set J=1, K=1 and pulse CLOCK repeatedly → Q toggles every pulse. Set J=0, K=1 → Q resets to 0.',
        ],
        pinConnections: [
          { from: 'SW0 (J) & Q\' (ZIF1:14)', to: 'ZIF2 (7408) Pins 1 & 2 → Pin 3', signal: 'Compute J · Q\'' },
          { from: 'SW1 (K) & Q (ZIF1:15)', to: 'ZIF2 (7408) Pins 4 & 5 → Pin 6', signal: 'Compute K · Q' },
          { from: 'ZIF2 Pins 3 & 6', to: 'ZIF3 (7432) Pins 1 & 2 → Pin 3 to ZIF1:4 & 16', signal: 'T = J·Q\' + K·Q' },
          { from: 'CLK:OUT', to: 'ZIF1 Pin 1 (1CLK)', signal: 'Clock pulse (~PRE, ~CLR = +5V)' },
        ],
        truthTables: [
          {
            id: 'exp08-t2jk-tt',
            title: 'JK Flip-Flop Truth Table',
            inputColumns: [
              { key: 'J', label: 'J', sublabel: 'SW0' },
              { key: 'K', label: 'K', sublabel: 'SW1' },
            ],
            outputColumns: [{ key: 'Q', label: 'Q(next)', sublabel: 'LED0' }],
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
          { control: 'SW0, SW1', label: 'Inputs J (SW0) and K (SW1)', role: 'input' },
          { control: 'CLK', label: 'Manual Clock Pulse (positive edge)', role: 'clock' },
          { control: 'LED0, LED1', label: 'Q (LED0) and Q\' (LED1)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt D → JK circuit onto the trainer.',
          'Test Set (J=1, K=0), Hold (J=0, K=0), Toggle (J=1, K=1), and Reset (J=0, K=1).',
          'Press CLOCK after each input change and watch LED0 (Q) update on the rising edge.',
        ],
        pinConnections: [
          { from: 'SW0 (J) & Q\' (ZIF1:6)', to: 'ZIF2 (7408) Pins 1 & 2 → Pin 3', signal: 'Compute J · Q\'' },
          { from: 'SW1 (K) → ZIF4 (7404) → K\' & Q', to: 'ZIF2 (7408) Pins 4 & 5 → Pin 6', signal: 'Compute K\' · Q' },
          { from: 'ZIF2 Pins 3 & 6', to: 'ZIF3 (7432) → ZIF1 Pin 2 (D)', signal: 'D = J·Q\' + K\'·Q' },
          { from: 'CLK:OUT', to: 'ZIF1 Pin 3 (1CLK)', signal: 'Rising-edge clock (~CLR, ~PRE = +5V)' },
        ],
        truthTables: [
          {
            id: 'exp08-d2jk-tt',
            title: 'JK Flip-Flop Truth Table (via 7474)',
            inputColumns: [
              { key: 'J', label: 'J', sublabel: 'SW0' },
              { key: 'K', label: 'K', sublabel: 'SW1' },
            ],
            outputColumns: [{ key: 'Q', label: 'Q(next)', sublabel: 'LED0' }],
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
          { control: 'LED0–LED3', label: 'Binary Count Q0..Q3 (0 to 15)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 4-Bit Ripple Counter onto the trainer.',
          'Press and release CLOCK (or switch CLOCK to AUTO) to step the counter.',
          'Watch LED3..LED0 count smoothly in binary from 0000 (0) up to 1111 (15), then wrap to 0000.',
        ],
        pinConnections: [
          { from: 'CLK:OUT', to: 'ZIF1 Pin 1 (1CLK)', signal: 'External clock drives Stage 0' },
          { from: 'Q0 (ZIF1:15) → 2CLK (ZIF1:6)', to: 'Q1 (ZIF1:11) → 3CLK (ZIF2:1) → Q2 (ZIF2:15) → 4CLK (ZIF2:6)', signal: 'Ripple clock chain' },
          { from: '+5V', to: 'All J, K, ~PRE, ~CLR pins', signal: 'Toggle mode (J=K=1)' },
          { from: 'Q0, Q1, Q2, Q3', to: 'LED0, LED1, LED2, LED3', signal: '4-bit count output' },
        ],
        truthTables: [
          {
            id: 'exp09-ripple-tt',
            title: '4-Bit Ripple Up Counter Sequence (0–15)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
          { control: 'CLK', label: 'Manual or Auto Clock', role: 'clock' },
          { control: 'LED0–LED3', label: 'BCD Count Q0..Q3 (0 to 9)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7490 Decade Counter onto the trainer.',
          'Pulse the CLOCK button (or enable AUTO clock) 10 times.',
          'Observe LED3..LED0 count 0000 (0) through 1001 (9), then immediately reset to 0000 on pulse 10.',
        ],
        pinConnections: [
          { from: 'CLK:OUT', to: 'ZIF1 Pin 14 (CKA)', signal: 'Clock input A' },
          { from: 'ZIF1 Pin 12 (Q0)', to: 'ZIF1 Pin 1 (CKB)', signal: 'Cascade ÷2 stage into ÷5 stage' },
          { from: 'GND', to: 'ZIF1 Pins 2, 3, 6, 7', signal: 'Keep reset pins R0 and R9 inactive' },
          { from: 'ZIF1 Pins 12, 9, 8, 11', to: 'LED0, LED1, LED2, LED3', signal: 'BCD outputs Q0..Q3' },
        ],
        truthTables: [
          {
            id: 'exp09-7490-tt',
            title: '7490 Decade Counter Sequence (0–9)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
          { control: 'CLK', label: 'Common Clock for all 3 stages', role: 'clock' },
          { control: 'LED0–LED2', label: 'Count QA, QB, QC (0 to 7)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 3-Bit Synchronous Up Counter onto the trainer.',
          'Pulse CLOCK (or enable AUTO clock) to step through the count.',
          'Verify LED2..LED0 count 000 (0) through 111 (7) and wrap back to 000.',
        ],
        pinConnections: [
          { from: 'CLK:OUT', to: 'ZIF1:1, ZIF1:6, ZIF2:1', signal: 'Shared synchronous clock' },
          { from: '+5V', to: 'ZIF1:4, ZIF1:16 (+ all ~PRE, ~CLR)', signal: 'Stage A toggles every clock (JA=KA=1)' },
          { from: 'QA (ZIF1:15)', to: 'ZIF1:9 (2J) & ZIF1:12 (2K)', signal: 'Stage B toggles when QA=1' },
          { from: 'QA · QB via ZIF3 (7408)', to: 'ZIF2:4 (3J) & ZIF2:16 (3K)', signal: 'Stage C toggles when QA·QB=1' },
          { from: 'QA, QB, QC', to: 'LED0, LED1, LED2', signal: '3-bit binary output' },
        ],
        truthTables: [
          {
            id: 'exp10-3bit-tt',
            title: '3-Bit Synchronous Counter Table (0–7)',
            inputColumns: [{ key: 'Pulse', label: 'Clock Pulse' }],
            outputColumns: [
              { key: 'QC', label: 'QC', sublabel: 'LED2' },
              { key: 'QB', label: 'QB', sublabel: 'LED1' },
              { key: 'QA', label: 'QA', sublabel: 'LED0' },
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
          { control: 'LED0–LED3', label: 'Counter Output Q0..Q3 (cycles 5–9)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Mod-5 Up Counter — it starts automatically at 0101 (5)!',
          'Press CLOCK repeatedly (or switch to AUTO clock).',
          'Watch LED3..LED0 cycle cleanly: 5 → 6 → 7 → 8 → 9 → 5.',
        ],
        pinConnections: [
          { from: '+5V / GND', to: 'Preset D,C,B,A = 0101 (5); CLR=0; DOWN=+5V', signal: 'Preload value = 5' },
          { from: 'CLK:OUT', to: 'ZIF1 Pin 5 (UP)', signal: 'Count up on rising edge' },
          { from: 'Q0..Q3 → ZIF2 (7404) → ZIF3 (7420)', to: 'ZIF1 Pin 11 (~LOAD)', signal: 'When count wraps to 0000, reload 0101' },
          { from: 'ZIF1 Pins 3, 2, 6, 7', to: 'LED0, LED1, LED2, LED3', signal: 'Current count' },
        ],
        truthTables: [
          {
            id: 'exp10-mod5-tt',
            title: 'Mod-5 Up Counter Sequence (5 → 9 → 5)',
            inputColumns: [{ key: 'Step', label: 'Step' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
          { control: 'LED0–LED3', label: 'Counter Output Q0..Q3 (cycles 8 → 5)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Mod-4 Down Counter onto the trainer.',
          'Pulse CLOCK twice from power-on (0 → 9 → 8) to enter the loop, then keep pulsing.',
          'Watch LED3..LED0 repeat 8 → 7 → 6 → 5 → 8.',
        ],
        pinConnections: [
          { from: '+5V / GND', to: 'Preset D,C,B,A = 1000 (8); CLR=0; UP=+5V', signal: 'Preload value = 8' },
          { from: 'CLK:OUT', to: 'ZIF1 Pin 4 (DOWN)', signal: 'Count down on rising edge' },
          { from: 'Q3\', Q2, Q1\', Q0\' → ZIF3 (7420)', to: 'ZIF1 Pin 11 (~LOAD)', signal: 'When count hits 0100 (4), reload 1000 (8)' },
          { from: 'ZIF1 Pins 3, 2, 6, 7', to: 'LED0, LED1, LED2, LED3', signal: 'Current count' },
        ],
        truthTables: [
          {
            id: 'exp10-mod4-tt',
            title: 'Mod-4 Down Counter Loop (8 → 7 → 6 → 5 → 8)',
            inputColumns: [{ key: 'Step', label: 'Loop Step' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
          { control: 'SW0', label: 'Serial Input DS (used when Mode = 0)', role: 'input' },
          { control: 'SW2–SW5', label: 'Parallel Data D3..D0 (SW1 blank gap)', role: 'input' },
          { control: 'SW7', label: 'Mode M (0 = Shift Right, 1 = Load — SW6 blank)', role: 'input' },
          { control: 'CLK', label: 'Manual Clock Pulse (negative edge)', role: 'clock' },
          { control: 'LED3–LED0', label: 'Register Outputs Q3..Q0', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 7495 Shift Right / Parallel Load circuit onto the trainer (SW1 and SW6 are left blank to separate groups).',
          'Parallel Load: Set SW7 (Mode) = 1, set any pattern on SW2–SW5 (D3..D0), and pulse CLOCK once — it loads instantly.',
          'Shift Right: Set SW7 (Mode) = 0, pick a serial bit on SW0, and pulse CLOCK — bits shift right from LED3 toward LED0.',
        ],
        pinConnections: [
          { from: 'SW0 (DS)', to: 'ZIF1 Pin 1 (DS)', signal: 'Serial right-shift input' },
          { from: 'SW2, SW3, SW4, SW5', to: 'ZIF1 Pins 2, 3, 4, 5', signal: 'Parallel inputs D3, D2, D1, D0 (SW1 blank gap)' },
          { from: 'SW7 (M)', to: 'ZIF1 Pin 6 (M)', signal: 'Mode: 0 = Shift Right, 1 = Parallel Load (SW6 gap)' },
          { from: 'CLK:OUT', to: 'ZIF1 Pins 9 (~CLK1) & 8 (~CLK2)', signal: 'Clock both modes from one button' },
          { from: 'ZIF1 Pins 13, 12, 11, 10', to: 'LED3, LED2, LED1, LED0', signal: 'Outputs Q3, Q2, Q1, Q0' },
        ],
        truthTables: [
          {
            id: 'exp11-right-tt',
            title: 'Shift-Right Example (Shifting 1, 0, 1, 1 with Mode = 0)',
            inputColumns: [
              { key: 'M', label: 'Mode', sublabel: 'SW7' },
              { key: 'DS', label: 'DS', sublabel: 'SW0' },
            ],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
        aim: 'Wire Q0 → D1, Q1 → D2, Q2 → D3 with Mode = 1 so bits shift left from LED0 toward LED3 on every clock pulse.',
        requiredICs: ['7495'],
        mode: 'sequential',
        controlKey: [
          { control: 'SW0', label: 'Serial Left Input (D0)', role: 'input' },
          { control: 'CLK', label: 'Manual Clock Pulse (~CLK2)', role: 'clock' },
          { control: 'LED3–LED0', label: 'Register Outputs Q3..Q0', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Shift-Left circuit onto the trainer (Mode is pre-tied to +5V).',
          'Set SW0 to 1 or 0 and press CLOCK.',
          'Watch each new bit enter at LED0 (Q0) and shift left toward LED3 (Q3) on every pulse.',
        ],
        pinConnections: [
          { from: 'SW0', to: 'ZIF1 Pin 5 (D0)', signal: 'Serial input enters from the right' },
          { from: 'Q0(10)→D1(4), Q1(11)→D2(3), Q2(12)→D3(2)', to: 'Internal left-shift jumpers', signal: 'Each stage feeds the stage to its left' },
          { from: '+5V', to: 'ZIF1 Pin 6 (M)', signal: 'Enable parallel inputs for left shift' },
          { from: 'CLK:OUT', to: 'ZIF1 Pin 8 (~CLK2)', signal: 'Shift-left clock' },
          { from: 'ZIF1 Pins 13, 12, 11, 10', to: 'LED3, LED2, LED1, LED0', signal: 'Outputs Q3..Q0' },
        ],
        truthTables: [
          {
            id: 'exp11-left-tt',
            title: 'Shift-Left Example (Shifting 1, 0, 1, 1)',
            inputColumns: [{ key: 'D0', label: 'Input D0', sublabel: 'SW0' }],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
        aim: 'Feed output Q0 back into serial input DS so a single "1" circulates forever around the 4 LEDs.',
        requiredICs: ['7495'],
        mode: 'sequential',
        controlKey: [
          { control: 'SW0', label: 'Mode M (1 = Load Seed 0001, 0 = Run Ring)', role: 'input' },
          { control: 'CLK', label: 'Manual or Auto Clock', role: 'clock' },
          { control: 'LED3–LED0', label: 'Circulating "1" Output (Q3..Q0)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt Ring Counter (SW0 starts at 1 so seed 0001 is ready to load).',
          'Step 1: Press CLOCK once while SW0 = 1 → LED0 lights up (0001).',
          'Step 2: Flip SW0 to 0, then press CLOCK repeatedly → the lit LED circulates 1000 → 0100 → 0010 → 0001!',
        ],
        pinConnections: [
          { from: 'Q0 (ZIF1 Pin 10)', to: 'ZIF1 Pin 1 (DS)', signal: 'Ring feedback loop' },
          { from: 'GND, GND, GND, +5V', to: 'ZIF1 Pins 2, 3, 4, 5', signal: 'Hardwired seed 0001' },
          { from: 'SW0 (M)', to: 'ZIF1 Pin 6 (M)', signal: 'Mode: 1 = load 0001, 0 = circulate ring' },
          { from: 'CLK:OUT', to: 'ZIF1 Pins 8 & 9', signal: 'Clock pulse' },
          { from: 'ZIF1 Pins 13, 12, 11, 10', to: 'LED3, LED2, LED1, LED0', signal: 'Ring outputs' },
        ],
        truthTables: [
          {
            id: 'exp11-ring-tt',
            title: '4-Bit Ring Counter Sequence',
            inputColumns: [
              { key: 'M', label: 'Mode', sublabel: 'SW0' },
              { key: 'Step', label: 'Clock' },
            ],
            outputColumns: [
              { key: 'Q3', label: 'Q3', sublabel: 'LED3' },
              { key: 'Q2', label: 'Q2', sublabel: 'LED2' },
              { key: 'Q1', label: 'Q1', sublabel: 'LED1' },
              { key: 'Q0', label: 'Q0', sublabel: 'LED0' },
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
        title: 'Programming 6116 Static RAM (ZIF-5 24-Pin Socket)',
        aim: 'Write a 4-bit binary number into four different memory locations (00, 01, 10, 11) and verify you can read each one back.',
        requiredICs: ['6116'],
        mode: 'memory',
        controlKey: [
          { control: 'SW1, SW0', label: '2-Bit Address: A1 (SW1), A0 (SW0)', role: 'input' },
          { control: 'SW3', label: 'Read Enable ~RD (0 = Read — SW2 blank gap)', role: 'input' },
          { control: 'SW4', label: 'Write Enable ~WR (0 = Write, 1 = Off)', role: 'input' },
          { control: 'SW6–SW9', label: '4-Bit Data Inputs D0..D3 (SW5 blank gap)', role: 'input' },
          { control: 'LED0–LED3', label: '4-Bit Stored Data Outputs (D0..D3)', role: 'output' },
        ],
        steps: [
          'Load the prebuilt 6116 RAM circuit onto ZIF-5 (SW2 and SW5 are left empty to cleanly separate Address, Read/Write Controls, and Data; ~RD and ~WR start at 1).',
          'To WRITE: select a 2-bit address on SW1, SW0 (e.g. 00), set 4-bit data on SW6–SW9 (D0–D3, e.g. 1111), flip SW4 (~WR) to 0 to save, then return SW4 to 1.',
          'Repeat writing sample data for addresses 01 (0001), 10 (0100), and 11 (0111).',
          'To READ: keep SW4 (~WR) = 1, set SW3 (~RD) = 0, and step SW1, SW0 through 00–11 to verify the saved data on LED0–LED3 (D0–D3)!',
        ],
        tip: 'Keep ~WR (SW4) = 1 before enabling ~RD (SW3) = 0 so you never read and write at the same time. Unused address pins A2..A10 remain open (default 0).',
        pinConnections: [
          { from: 'SW0 (A0), SW1 (A1)', to: 'ZIF5 Pins 8 & 7', signal: '2-bit address lines (4 locations: 00–11; A2..A10 left open)' },
          { from: 'GND', to: 'ZIF5 Pin 18 (~CE)', signal: 'Enable 6116 RAM chip (active-low)' },
          { from: 'SW3 (~RD), SW4 (~WR)', to: 'ZIF5 Pins 20 (~RD) & 21 (~WR)', signal: 'Read Enable and Write Enable controls (SW2 blank gap)' },
          { from: 'SW6..SW9 & LED0..LED3', to: 'ZIF5 Pins 9, 10, 11, 13 (D0..D3)', signal: '4-bit bidirectional data bus (SW5 blank gap)' },
        ],
        truthTables: [
          {
            id: 'exp12-ram-tt',
            title: '6116 RAM Write & Read Verification (Manual Tables 1 & 2)',
            inputColumns: [
              { key: 'RD', label: '~RD', sublabel: 'SW3' },
              { key: 'WR', label: '~WR', sublabel: 'SW4' },
              { key: 'Addr', label: 'A1 A0', sublabel: 'SW1,0' },
              { key: 'Din', label: 'Data D3..D0', sublabel: 'SW9..6' },
            ],
            outputColumns: [{ key: 'Out', label: 'D3..D0 (LED3..0)', sublabel: 'Result' }],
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
