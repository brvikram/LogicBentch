import { MANUAL_EXPERIMENTS } from './templates';
import {
  ExperimentCircuitPart,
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
        updates[idx] = v;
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
 * Evaluates a single truth-table row against the live SimulationSnapshot (supporting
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
