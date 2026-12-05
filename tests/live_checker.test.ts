import test from 'node:test';
import assert from 'node:assert/strict';
import { DigitalSimulationEngine } from '../src/simulation/engine';
import { buildCircuitFromExperimentPreset } from '../src/experiments/templates';
import {
  decodeSevenSegState,
  evaluateTruthTableRow,
  findLoadedExperimentPart,
  findMatchingTruthTableRowId,
  gradePresetTruthTableIsolated,
  gradeTruthTableRowDeterministically,
  parseSwitchInputs,
} from '../src/experiments/liveChecker';

test('findLoadedExperimentPart resolves valid experiment/part IDs and rejects missing or unknown ones', () => {
  const found = findLoadedExperimentPart('exp-05', 'exp-05-fa');
  assert.ok(found, 'Expected Exp 5 Full Adder part to be resolved');
  assert.equal(found.experiment.number, 5);
  assert.equal(found.part.id, 'exp-05-fa');

  assert.equal(findLoadedExperimentPart(null, 'exp-05-fa'), null);
  assert.equal(findLoadedExperimentPart('exp-05', null), null);
  assert.equal(findLoadedExperimentPart('exp-99', 'exp-05-fa'), null);
  assert.equal(findLoadedExperimentPart('exp-05', 'unknown-part'), null);
});

test('parseSwitchInputs maps SW0..SW15 keys to numeric switch indices and ignores invalid keys', () => {
  assert.deepEqual(
    parseSwitchInputs({ SW0: 1, SW2: 0, SW15: 1, SW16: 1, CLK: 1, bad: 0 }),
    { 0: 1, 2: 0, 15: 1 }
  );
  assert.deepEqual(parseSwitchInputs(undefined), {});
});

test('findMatchingTruthTableRowId matches live trainer switch states to the active truth-table row', () => {
  const found = findLoadedExperimentPart('exp-05', 'exp-05-fa')!;
  const table = found.part.truthTables[0];
  const switches = Array<0 | 1>(16).fill(0);

  // Test every row's inputs and verify the matcher returns that exact row ID
  for (const row of table.rows) {
    const parsed = parseSwitchInputs(row.testInputs);
    switches.fill(0);
    for (const [idx, val] of Object.entries(parsed)) {
      switches[Number(idx)] = val;
    }
    assert.equal(
      findMatchingTruthTableRowId(table, switches),
      row.id,
      `Expected switches for ${row.id} to match row ${row.id}`
    );
  }
});

test('evaluateTruthTableRow evaluates combinational LED outputs and Power OFF cleanly', () => {
  const found = findLoadedExperimentPart('exp-05', 'exp-05-fa')!;
  const table = found.part.truthTables[0];
  const engine = new DigitalSimulationEngine();
  const circuit = buildCircuitFromExperimentPreset(found.part.preset);

  const outputCols = table.outputColumns;

  // Verify every row of Full Adder passes when its inputs are applied
  for (const row of table.rows) {
    const parsed = parseSwitchInputs(row.testInputs);
    for (const [idx, val] of Object.entries(parsed)) {
      circuit.switches[Number(idx)] = val;
    }
    const snap = engine.step(circuit);
    const result = evaluateTruthTableRow(row, snap, outputCols);
    assert.equal(result.passed, true, `Row ${row.id} should pass: ${result.observedSummary}`);
    assert.ok(result.observedSummary.includes('Sum='), 'Should use friendly output labels');
  }

  // Verify Power OFF fails with clear summary
  circuit.powerOn = false;
  const offSnap = engine.step(circuit);
  const offResult = evaluateTruthTableRow(table.rows[0], offSnap, outputCols);
  assert.equal(offResult.passed, false);
  assert.equal(offResult.observedSummary, 'Power OFF');
});

test('evaluateTruthTableRow and decodeSevenSegState verify 7-segment display experiment rows (Exp 5 7447)', () => {
  const found = findLoadedExperimentPart('exp-05', 'exp-05-7seg')!;
  const table = found.part.truthTables[0];
  const engine = new DigitalSimulationEngine();
  const circuit = buildCircuitFromExperimentPreset(found.part.preset);

  let checkedDisplayRows = 0;
  for (const row of table.rows) {
    if (row.expectedDisplay === undefined) continue;
    const parsed = parseSwitchInputs(row.testInputs);
    for (const [idx, val] of Object.entries(parsed)) {
      circuit.switches[Number(idx)] = val;
    }
    const snap = engine.step(circuit);
    const decoded = decodeSevenSegState(snap.displays.DISP1);
    assert.equal(decoded.label, row.expectedDisplay);

    const evalRes = evaluateTruthTableRow(row, snap);
    assert.equal(evalRes.passed, true, `7-seg row ${row.id} should pass`);
    assert.equal(evalRes.observedSummary, `Disp=${row.expectedDisplay}`);
    checkedDisplayRows++;
  }
  assert.ok(checkedDisplayRows >= 10, 'Expected at least digits 0-9 to be verified');
});
