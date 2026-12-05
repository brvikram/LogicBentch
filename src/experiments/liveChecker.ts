import { DigitalSimulationEngine } from '../simulation/engine';
import { buildCircuitFromExperimentPreset, MANUAL_EXPERIMENTS } from './templates';
import {
  CircuitSnapshot,
  ExperimentCircuitPart,
  ExperimentPresetCircuit,
  ExperimentTableRow,
  ExperimentTruthTableSection,
  LogicLevel,
  ManualExperiment,
  SevenSegmentDigitState,
  SimulationSnapshot,
} from '../types/circuit';

const DISPLAY_PATTERN_TO_LABEL: Record<string, string> = {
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

export function decodeSevenSegState(disp: SevenSegmentDigitState): {
  activeKey: string;
  label: string;
} {
  const order = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
  const activeKey = order.filter((k) => disp.segments[k]).join('');
  const label = DISPLAY_PATTERN_TO_LABEL[activeKey] ?? (activeKey || 'Blank');
  return { activeKey, label };
}

export function findLoadedExperimentPart(
  experimentId: string | null | undefined,
  partId: string | null | undefined
): { experiment: ManualExperiment; part: ExperimentCircuitPart } | null {
  if (!experimentId || !partId) return null;
  const experiment = MANUAL_EXPERIMENTS.find((e) => e.id === experimentId);
  if (!experiment) return null;
  const part = experiment.parts.find((p) => p.id === partId);
  if (!part) return null;
  return { experiment, part };
}

export function parseSwitchInputs(testInputs?: Record<string, 0 | 1>): Record<number, 0 | 1> {
  const updates: Record<number, 0 | 1> = {};
  if (!testInputs) return updates;
  for (const [k, v] of Object.entries(testInputs)) {
    if (k.startsWith('SW')) {
      const idx = Number(k.slice(2));
      if (!Number.isNaN(idx) && idx >= 0 && idx < 16) {
        updates[idx] = v === 1 ? 1 : 0;
      }
    }
  }
  return updates;
}

/**
 * Returns the ID of the truth-table row whose `testInputs` exactly match the current
 * live switch positions on the LogicBench trainer board, or null if no testable row matches.
 */
export function findMatchingTruthTableRowId(
  table: ExperimentTruthTableSection,
  switches: (0 | 1)[]
): string | null {
  for (const row of table.rows) {
    if (!row.testInputs) continue;
    const entries = Object.entries(row.testInputs);
    if (entries.length === 0) continue;
    const matches = entries.every(([k, expectedVal]) => {
      if (!k.startsWith('SW')) return true;
      const idx = Number(k.slice(2));
      if (Number.isNaN(idx)) return true;
      return switches[idx] === expectedVal;
    });
    if (matches) return row.id;
  }
  return null;
}

export interface TruthTableRowEvaluation {
  passed: boolean;
  observedSummary: string;
}

/**
 * Evaluates a single truth-table row against an exact SimulationSnapshot (supporting
 * both LED output checks and 7-segment display checks).
 */
export function evaluateTruthTableRow(
  row: ExperimentTableRow,
  simulation: SimulationSnapshot,
  outputColumnLabels?: Array<{ key: string; label: string }>
): TruthTableRowEvaluation {
  if (!simulation.powerOn) {
    return { passed: false, observedSummary: 'Power OFF' };
  }

  if (row.expectedDisplay !== undefined) {
    const decoded = decodeSevenSegState(simulation.displays.DISP1);
    const passed = decoded.label === row.expectedDisplay;
    return {
      passed,
      observedSummary: `Disp=${decoded.label}`,
    };
  }

  const expected = row.testExpected ?? {};
  const entries = Object.entries(expected);
  const observedParts: string[] = [];
  let allMatch = entries.length > 0;

  entries.forEach(([k, expVal], entryIdx) => {
    if (k.startsWith('LED')) {
      const idx = Number(k.slice(3));
      const actual: LogicLevel = simulation.ledStates[idx] ?? 'Z';
      const friendlyName = outputColumnLabels?.[entryIdx]?.label;
      observedParts.push(friendlyName ? `${friendlyName}=${actual}` : `L${idx}=${actual}`);
      if (expVal !== 'X' && actual !== expVal) {
        allMatch = false;
      }
    }
  });

  return {
    passed: allMatch,
    observedSummary: observedParts.join(' ') || 'Applied',
  };
}

/**
 * Deterministically grades a truth-table row on an isolated circuit copy using a dedicated
 * simulation step for that exact input, returning both the evaluation and exact snapshot.
 * Never relies on timers or mutates the caller's live project.
 */
export function gradeTruthTableRowDeterministically(
  row: ExperimentTableRow,
  baseCircuit: CircuitSnapshot,
  outputColumnLabels?: Array<{ key: string; label: string }>,
  engine: DigitalSimulationEngine = new DigitalSimulationEngine()
): TruthTableRowEvaluation & { snapshot: SimulationSnapshot } {
  const swUpdates = parseSwitchInputs(row.testInputs);
  const switchesCopy = [...baseCircuit.switches] as (0 | 1)[];
  for (const [k, v] of Object.entries(swUpdates)) {
    const idx = Number(k);
    if (idx >= 0 && idx < 16) switchesCopy[idx] = v;
  }

  const circuitForInput: CircuitSnapshot = {
    ...baseCircuit,
    switches: switchesCopy,
  };

  const snapshot = engine.step(circuitForInput);
  const evaluation = evaluateTruthTableRow(row, snapshot, outputColumnLabels);
  return {
    ...evaluation,
    snapshot,
  };
}

/**
 * Deterministically grades an entire truth-table against a reference preset in an isolated
 * simulation engine without replacing or mutating the student's current project on the board.
 */
export function gradePresetTruthTableIsolated(
  preset: ExperimentPresetCircuit,
  table: ExperimentTruthTableSection
): Record<string, TruthTableRowEvaluation & { snapshot: SimulationSnapshot }> {
  const engine = new DigitalSimulationEngine();
  const baseCircuit = buildCircuitFromExperimentPreset(preset);
  const results: Record<string, TruthTableRowEvaluation & { snapshot: SimulationSnapshot }> = {};

  for (const row of table.rows) {
    if (!row.testInputs) continue;
    results[row.id] = gradeTruthTableRowDeterministically(
      row,
      baseCircuit,
      table.outputColumns,
      engine
    );
  }
  return results;
}
