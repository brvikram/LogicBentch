import test from 'node:test';
import assert from 'node:assert/strict';
import { getICDefinition } from '../src/ic-library';
import { computeICThermalProfile } from '../src/trainer/icThermal';
import { DiagnosticIssue, ICInstanceRuntimeState } from '../src/types/circuit';

test('computeICThermalProfile returns cold when trainer power is off or IC lacks power rails', () => {
  const def7400 = getICDefinition('7400');
  assert.ok(def7400);

  const poweredRuntime: ICInstanceRuntimeState = {
    instanceId: 'ic_1',
    partNumber: '7400',
    powered: true,
    hasVcc: true,
    hasGnd: true,
    pinStates: { 1: 1, 2: 1, 3: 0, 7: 0, 14: 1 },
  };

  const powerOffProfile = computeICThermalProfile(false, def7400, poweredRuntime, [], 'ic_1');
  assert.equal(powerOffProfile.state, 'cold');
  assert.equal(powerOffProfile.intensity, 0);
  assert.equal(powerOffProfile.coreOpacity, 0);

  const unpoweredRuntime: ICInstanceRuntimeState = {
    ...poweredRuntime,
    powered: false,
    hasVcc: false,
  };
  const noVccProfile = computeICThermalProfile(true, def7400, unpoweredRuntime, [], 'ic_1');
  assert.equal(noVccProfile.state, 'cold');
  assert.equal(noVccProfile.intensity, 0);
});

test('computeICThermalProfile computes realistic subtle nominal thermal warmth scaled by family and active pin load', () => {
  const def7400 = getICDefinition('7400');
  const def4077 = getICDefinition('4077');
  const def6116 = getICDefinition('6116');
  assert.ok(def7400 && def4077 && def6116);

  const idleTTL = computeICThermalProfile(
    true,
    def7400,
    {
      instanceId: 'ic_ttl',
      partNumber: '7400',
      powered: true,
      hasVcc: true,
      hasGnd: true,
      pinStates: { 7: 0, 14: 1 },
    },
    [],
    'ic_ttl'
  );

  const activeTTL = computeICThermalProfile(
    true,
    def7400,
    {
      instanceId: 'ic_ttl',
      partNumber: '7400',
      powered: true,
      hasVcc: true,
      hasGnd: true,
      pinStates: {
        1: 1,
        2: 0,
        3: 1,
        4: 0,
        5: 0,
        6: 1,
        7: 0,
        8: 1,
        9: 0,
        10: 1,
        11: 1,
        12: 0,
        13: 1,
        14: 1,
      },
    },
    [],
    'ic_ttl'
  );

  const idleCMOS = computeICThermalProfile(
    true,
    def4077,
    {
      instanceId: 'ic_cmos',
      partNumber: '4077',
      powered: true,
      hasVcc: true,
      hasGnd: true,
      pinStates: { 7: 0, 14: 1 },
    },
    [],
    'ic_cmos'
  );

  const activeSRAM = computeICThermalProfile(
    true,
    def6116,
    {
      instanceId: 'ic_sram',
      partNumber: '6116',
      powered: true,
      hasVcc: true,
      hasGnd: true,
      pinStates: { 12: 0, 24: 1, 9: 1, 10: 1, 11: 1, 13: 1 },
    },
    [],
    'ic_sram'
  );

  assert.equal(idleTTL.state, 'nominal');
  assert.equal(activeTTL.state, 'nominal');
  assert.ok(activeTTL.intensity > idleTTL.intensity, 'Active driving pins should increase thermal dissipation');
  assert.ok(idleTTL.intensity > idleCMOS.intensity, 'Bipolar TTL quiescent warmth should exceed CMOS');
  assert.ok(activeSRAM.intensity > idleTTL.intensity, 'Active 6116 SRAM should run warmer than idle TTL');
  assert.ok(activeTTL.coreOpacity > 0.18 && activeTTL.coreOpacity < 0.45, 'Nominal thermal glow must remain subtle');
});

test('computeICThermalProfile flags stressed thermal hotspot on real electrical faults', () => {
  const def7400 = getICDefinition('7400');
  assert.ok(def7400);

  const faultDiag: DiagnosticIssue[] = [
    {
      id: 'diag_1',
      severity: 'error',
      code: 'POWER_REVERSED',
      title: 'Reversed Supply',
      detail: 'VCC and GND are swapped on 7400',
      targetId: 'ic_fault',
    },
  ];

  const stressed = computeICThermalProfile(
    true,
    def7400,
    {
      instanceId: 'ic_fault',
      partNumber: '7400',
      powered: false,
      hasVcc: true,
      hasGnd: true,
      pinStates: {},
    },
    faultDiag,
    'ic_fault'
  );

  assert.equal(stressed.state, 'stressed');
  assert.ok(stressed.intensity >= 0.85);
  assert.ok(stressed.coreOpacity > 0.45);
});
