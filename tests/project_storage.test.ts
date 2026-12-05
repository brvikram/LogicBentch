import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNewProject,
  deleteProjectById,
  listStoredProjects,
  loadProjectById,
  MAX_PROJECT_FILE_BYTES,
  parseAndValidateProject,
  prepareImportedProjectAsCopy,
  saveProjectToStorage,
  serializeProject,
  validateImportFileMeta,
} from '../src/storage/projectStorage';
import { DigitalSimulationEngine } from '../src/simulation/engine';
import { SimulationRunner } from '../src/simulation/runner';
import { useLabStore } from '../src/store/useLabStore';

test('Test 8: Project serialization and validation preserves exact ICs, wires, switches, and notes', () => {
  const proj = createNewProject('Counter Verification', '7490 + 7447 test');
  proj.circuit.powerOn = true;
  proj.circuit.switches[0] = 1;
  proj.circuit.switches[3] = 1;
  proj.circuit.placedICs = [
    { instanceId: 'ic_1', partNumber: '7490', placement: { kind: 'zif', socketId: 'ZIF1' } },
    { instanceId: 'ic_2', partNumber: '6116', placement: { kind: 'breadboard', startCol: 4 } },
  ];
  proj.circuit.wires = [
    {
      id: 'w1',
      from: 'PWR:+5V:0',
      to: 'ZIF1:5',
      color: 'red',
      kind: 'patch-cord',
      controlOffset: { dx: 12, dy: -8 },
    },
  ];
  proj.experimentNotes = {
    'exp-example-7490-decade': {
      observedNotes: 'Counted 0..9 accurately',
      finalResult: 'Passed',
    },
  };

  const json = serializeProject(proj);
  const parsed = parseAndValidateProject(json);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.project);
  assert.equal(parsed.project.name, 'Counter Verification');
  assert.equal(parsed.project.circuit.powerOn, true);
  assert.equal(parsed.project.circuit.switches[0], 1);
  assert.equal(parsed.project.circuit.switches[3], 1);
  assert.equal(parsed.project.circuit.placedICs.length, 2);
  assert.equal(parsed.project.circuit.placedICs[1].placement.kind, 'breadboard');
  assert.deepEqual(parsed.project.circuit.wires[0].controlOffset, { dx: 12, dy: -8 });
  assert.equal(
    parsed.project.experimentNotes?.['exp-example-7490-decade']?.finalResult,
    'Passed'
  );
});

test('Project parser rejects malformed or unsupported schemas', () => {
  const bad1 = parseAndValidateProject('not json');
  assert.equal(bad1.ok, false);

  const bad2 = parseAndValidateProject(JSON.stringify({ schema: 'other/v0' }));
  assert.equal(bad2.ok, false);
});

test('Pre-read file size validation and payload size ceiling reject empty or oversized files', () => {
  assert.equal(validateImportFileMeta({ name: 'empty.json', size: 0 }).ok, false);
  assert.equal(
    validateImportFileMeta({ name: 'too_big.json', size: MAX_PROJECT_FILE_BYTES + 1 }).ok,
    false
  );
  assert.equal(validateImportFileMeta({ name: 'valid.json', size: 4096 }).ok, true);

  const oversizedText = 'x'.repeat(MAX_PROJECT_FILE_BYTES + 10);
  const parsedOversized = parseAndValidateProject(oversizedText);
  assert.equal(parsedOversized.ok, false);
  assert.match(parsedOversized.error ?? '', /exceeds maximum limit/i);
});

test('Strict schema validation rejects invalid device placements, wire endpoints, timing values, and metadata', () => {
  const makeBase = () => createNewProject('Valid Project', 'Baseline');

  // 1. Unknown IC partNumber
  {
    const p = makeBase();
    p.circuit.placedICs = [
      { instanceId: 'ic_bad', partNumber: '9999', placement: { kind: 'zif', socketId: 'ZIF1' } },
    ];
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /Unknown or unsupported IC part number/i);
  }

  // 2. Incompatible ZIF socket (24-pin 6116 in 16-pin ZIF1)
  {
    const p = makeBase();
    p.circuit.placedICs = [
      { instanceId: 'ic_ram', partNumber: '6116', placement: { kind: 'zif', socketId: 'ZIF1' } },
    ];
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
  }

  // 3. Duplicate ZIF socket occupancy
  {
    const p = makeBase();
    p.circuit.placedICs = [
      { instanceId: 'ic_1', partNumber: '7400', placement: { kind: 'zif', socketId: 'ZIF1' } },
      { instanceId: 'ic_2', partNumber: '7408', placement: { kind: 'zif', socketId: 'ZIF1' } },
    ];
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /Multiple ICs are assigned to the same socket/i);
  }

  // 4. Invalid wire endpoint
  {
    const p = makeBase();
    p.circuit.wires = [
      {
        id: 'w_bad',
        from: 'SW:0',
        to: 'ZIF99:999',
        color: 'yellow',
        kind: 'patch-cord',
      },
    ];
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /invalid destination terminal endpoint/i);
  }

  // 5. Self-loop wire endpoint
  {
    const p = makeBase();
    p.circuit.wires = [
      {
        id: 'w_self',
        from: 'SW:0',
        to: 'SW:0',
        color: 'yellow',
        kind: 'patch-cord',
      },
    ];
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /cannot connect terminal.*to itself/i);
  }

  // 6. Out-of-range timing values
  {
    const p = makeBase();
    p.circuit.clock.frequencyHz = 9999;
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /Clock frequencyHz/i);
  }

  // 7. Invalid metadata timestamp
  {
    const p = makeBase();
    p.createdAt = 'not-a-date';
    const res = parseAndValidateProject(JSON.stringify(p));
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /createdAt/i);
  }
});

test('prepareImportedProjectAsCopy assigns a fresh ID and disambiguates colliding names so older exports never overwrite newer work', () => {
  const existing = createNewProject('4-Bit Adder', 'Newer student work');
  const importedOlder = {
    ...createNewProject('4-Bit Adder', 'Older exported snapshot'),
    id: existing.id, // Same ID as existing project
  };

  const importedCopy = prepareImportedProjectAsCopy(importedOlder, [existing]);
  assert.notEqual(importedCopy.id, existing.id, 'Imported copy must receive a new project ID');
  assert.equal(importedCopy.importedFromId, existing.id);
  assert.equal(importedCopy.name, '4-Bit Adder (Imported Copy)');
});

test('DigitalSimulationEngine caches netlist across switch and clock steps when wire topology is unchanged', () => {
  const engine = new DigitalSimulationEngine();
  const proj = createNewProject('Netlist Cache Check', 'Verify netlist reuse');
  proj.circuit.placedICs = [
    { instanceId: 'ic_7404', partNumber: '7404', placement: { kind: 'zif', socketId: 'ZIF1' } },
  ];
  proj.circuit.wires = [
    { id: 'w_vcc', from: 'PWR:+5V:0', to: 'ZIF1:16', color: 'red', kind: 'patch-cord' },
    { id: 'w_gnd', from: 'PWR:GND:0', to: 'ZIF1:7', color: 'black', kind: 'patch-cord' },
    { id: 'w_in', from: 'SW:0', to: 'ZIF1:1', color: 'yellow', kind: 'patch-cord' },
    { id: 'w_out', from: 'ZIF1:2', to: 'LED:0', color: 'green', kind: 'patch-cord' },
  ];

  const snap0 = engine.step(proj.circuit);
  assert.equal(snap0.ledStates[0], 1);
  assert.equal(engine.getNetlistBuildCount(), 1);

  // Toggle switch and clock level multiple times without changing wire topology
  proj.circuit.switches[0] = 1;
  const snap1 = engine.step(proj.circuit);
  assert.equal(snap1.ledStates[0], 0);
  assert.equal(engine.getNetlistBuildCount(), 1, 'Netlist must be reused when wires do not change');

  proj.circuit.clock.level = 1;
  engine.step(proj.circuit);
  assert.equal(engine.getNetlistBuildCount(), 1);

  // Add a wire -> netlist rebuilds once
  proj.circuit.wires = [
    ...proj.circuit.wires,
    { id: 'w_extra', from: 'SW:1', to: 'ZIF1:3', color: 'blue', kind: 'patch-cord' },
  ];
  engine.step(proj.circuit);
  assert.equal(engine.getNetlistBuildCount(), 2);
});

test('useLabStore updateWireOffset updates wire bend geometry with zero electrical simulation steps, and signal toggles preserve placedICs/wires references', async () => {
  const store = useLabStore.getState();
  store.resetCircuit();
  store.insertIC('7404', { kind: 'zif', socketId: 'ZIF1' });
  store.startOrCompleteWiring('PWR:+5V:0');
  store.startOrCompleteWiring('ZIF1:14');
  store.startOrCompleteWiring('PWR:GND:0');
  store.startOrCompleteWiring('ZIF1:9');
  store.startOrCompleteWiring('SW:0');
  store.startOrCompleteWiring('ZIF1:1');

  await store.setSwitchesBatch({ 0: 1 });
  const beforeBendSimTime = useLabStore.getState().simulation.simTimeNs;
  const targetWireId = useLabStore.getState().project.circuit.wires[0].id;

  // Adjust wire bend offset -> must NOT advance simTimeNs
  useLabStore.getState().updateWireOffset(targetWireId, 34, -22);
  const afterBendState = useLabStore.getState();
  assert.deepEqual(
    afterBendState.project.circuit.wires[0].controlOffset,
    { dx: 34, dy: -22 }
  );
  assert.equal(
    afterBendState.simulation.simTimeNs,
    beforeBendSimTime,
    'Wire bend offset adjustment must not trigger an electrical simulation step'
  );

  // Signal-only toggle preserves placedICs and wires array references
  const wiresRefBefore = afterBendState.project.circuit.wires;
  const icsRefBefore = afterBendState.project.circuit.placedICs;
  await useLabStore.getState().triggerSingleStepClock();
  const afterClockState = useLabStore.getState();
  assert.equal(
    afterClockState.project.circuit.wires,
    wiresRefBefore,
    'Clock step must preserve wires array reference so memoized wire routing is not invalidated'
  );
  assert.equal(
    afterClockState.project.circuit.placedICs,
    icsRefBefore,
    'Clock step must preserve placedICs array reference'
  );
});

test('SimulationRunner handleWorkerFailure settles all in-flight step and reset promises via fallback engine without hanging', async () => {
  const runner = new SimulationRunner();
  const proj = createNewProject('Runner Failover', 'Test worker error recovery');
  // Inject a mock unresponsive worker that never replies to postMessage
  (runner as unknown as { worker: { postMessage: () => void; terminate: () => void } | null }).worker = {
    postMessage: () => {
      // Simulate worker silence followed by error
    },
    terminate: () => {},
  };

  const stepPromise = runner.step(proj.circuit);
  const resetPromise = runner.reset();

  // Trigger worker failure while stepPromise and resetPromise are in flight
  runner.handleWorkerFailure();

  const [snap] = await Promise.all([stepPromise, resetPromise]);
  assert.ok(snap, 'In-flight step() promise must resolve via fallback engine when worker errors');
  assert.equal(snap.powerOn, true);
});

test('Storage fallback saves, lists, loads, and deletes projects cleanly without silent 25-project truncation', async () => {
  const storeMap = new Map<string, string>();
  const prevLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return storeMap.size;
    },
    clear() {
      storeMap.clear();
    },
    getItem(key: string) {
      return storeMap.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(storeMap.keys())[index] ?? null;
    },
    removeItem(key: string) {
      storeMap.delete(key);
    },
    setItem(key: string, value: string) {
      storeMap.set(key, value);
    },
  };

  try {
    for (let i = 1; i <= 28; i++) {
      const p = createNewProject(`Bench ${i}`, `Test project ${i}`);
      const res = await saveProjectToStorage(p);
      assert.equal(res.ok, true);
      assert.equal(res.backend, 'localstorage');
    }

    const all = await listStoredProjects();
    assert.equal(all.length, 28, 'Fallback storage must retain all 28 projects without truncating at 25');

    const sampleId = all[0].id;
    const loaded = await loadProjectById(sampleId);
    assert.ok(loaded);
    assert.equal(loaded.id, sampleId);

    const deleted = await deleteProjectById(sampleId);
    assert.equal(deleted, true);
    const afterDelete = await loadProjectById(sampleId);
    assert.equal(afterDelete, null);
  } finally {
    if (prevLocalStorage) {
      (globalThis as unknown as { localStorage: Storage }).localStorage = prevLocalStorage;
    } else {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    }
  }
});
