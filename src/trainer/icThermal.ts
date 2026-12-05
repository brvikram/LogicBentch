import { DiagnosticIssue, ICDefinition, ICInstanceRuntimeState } from '../types/circuit';

export type ICThermalState = 'cold' | 'nominal' | 'stressed';

export interface ICThermalProfile {
  state: ICThermalState;
  /** Normalized thermal dissipation intensity in [0, 1]. 0 = ambient/cold. */
  intensity: number;
  /** Estimated die package surface rise above ambient (°C) for proportional optical tuning. */
  deltaTempC: number;
  /** Core die overlay opacity (subtle warm burnt-orange shift on black phenolic epoxy). */
  coreOpacity: number;
  /** Ambient thermal halo opacity radiating softly beneath the IC edges. */
  haloOpacity: number;
}

const COLD_PROFILE: ICThermalProfile = {
  state: 'cold',
  intensity: 0,
  deltaTempC: 0,
  coreOpacity: 0,
  haloOpacity: 0,
};

/**
 * Pure deterministic calculation of an IC's visual heat-dissipation signature
 * derived strictly from real simulation state (mains power, VCC/GND rails,
 * semiconductor family, active driving pins, and real electrical fault diagnostics).
 */
export function computeICThermalProfile(
  powerOn: boolean,
  icDef: ICDefinition | undefined,
  runtime: ICInstanceRuntimeState | undefined,
  diagnostics: DiagnosticIssue[],
  instanceId: string
): ICThermalProfile {
  if (!powerOn || !icDef || !runtime) {
    return COLD_PROFILE;
  }

  const hasThermalFault = diagnostics.some(
    (d) =>
      d.targetId === instanceId &&
      (d.code === 'POWER_REVERSED' || d.code === 'POWER_SHORT' || d.code === 'DRIVER_CONFLICT')
  );

  if (hasThermalFault) {
    return {
      state: 'stressed',
      intensity: 0.92,
      deltaTempC: 48,
      coreOpacity: 0.56,
      haloOpacity: 0.34,
    };
  }

  if (!runtime.powered) {
    return COLD_PROFILE;
  }

  // Authentic semiconductor quiescent thermal baseline by logic family / device class:
  // SRAM (6116 memory) runs warmest, bipolar TTL (74LS) runs moderately warm, CMOS (40xx) runs coolest.
  const familyBaseline =
    icDef.category === 'memory' ? 0.52 : icDef.family === 'TTL' ? 0.36 : 0.24;

  // Dynamic switching / output-sourcing load contribution from real pin logic states
  let activeLogicPins = 0;
  let highOutputPins = 0;
  let signalPinCount = 0;
  for (const pin of icDef.pins) {
    if (pin.direction === 'power-vcc' || pin.direction === 'power-gnd' || pin.direction === 'nc') {
      continue;
    }
    signalPinCount++;
    const lvl = runtime.pinStates[pin.pin];
    if (lvl === 1 || lvl === 0) {
      activeLogicPins++;
      if (
        lvl === 1 &&
        (pin.direction === 'output' ||
          pin.direction === 'open-collector' ||
          pin.direction === 'bidirectional')
      ) {
        highOutputPins++;
      }
    }
  }

  const activeRatio = signalPinCount > 0 ? activeLogicPins / signalPinCount : 0;
  const outputBonus = Math.min(0.14, highOutputPins * 0.025);
  const intensity = Math.min(
    0.72,
    Math.max(0.22, Number((familyBaseline + activeRatio * 0.18 + outputBonus).toFixed(3)))
  );
  const deltaTempC = Math.round(10 + intensity * 26);

  // Calibrated subtle warm burnt-orange color shift on dark matte phenolic epoxy:
  // clearly perceptible on close inspection without ever looking neon or cartoonish.
  const coreOpacity = Number((0.18 + intensity * 0.28).toFixed(3));
  const haloOpacity = Number((0.08 + intensity * 0.16).toFixed(3));

  return {
    state: 'nominal',
    intensity,
    deltaTempC,
    coreOpacity,
    haloOpacity,
  };
}
