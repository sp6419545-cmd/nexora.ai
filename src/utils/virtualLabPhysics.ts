export interface BohrShellInfo {
  shellNumber: number;
  label: 'K' | 'L' | 'M' | 'N' | 'O' | 'P' | 'Q';
  electrons: number;
  capacity: number;
}

export interface BohrAtomStructure {
  atomicNumber: number;
  protons: number;
  neutrons: number;
  electrons: number;
  shells: BohrShellInfo[];
  valenceElectrons: number;
  shellNotation: string;
}

const SHELL_LABELS: ReadonlyArray<'K' | 'L' | 'M' | 'N' | 'O' | 'P' | 'Q'> = [
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
];

const EXPLICIT_SHELL_CONFIGS: Record<number, number[]> = {
  19: [2, 8, 8, 1],
  20: [2, 8, 8, 2],
  21: [2, 8, 9, 2],
  22: [2, 8, 10, 2],
  23: [2, 8, 11, 2],
  24: [2, 8, 13, 1],
  25: [2, 8, 13, 2],
  26: [2, 8, 14, 2],
  27: [2, 8, 15, 2],
  28: [2, 8, 16, 2],
  29: [2, 8, 18, 1],
  30: [2, 8, 18, 2],
  31: [2, 8, 18, 3],
  32: [2, 8, 18, 4],
  33: [2, 8, 18, 5],
  34: [2, 8, 18, 6],
  35: [2, 8, 18, 7],
  36: [2, 8, 18, 8],
};

/**
 * Computes Bohr shell distribution, protons, neutrons, and valence electrons for an element.
 */
export function getBohrAtomStructure(
  atomicNumber: number,
  atomicMass?: number
): BohrAtomStructure {
  const z = Math.max(1, Math.min(118, Math.round(atomicNumber || 1)));
  const massInt =
    typeof atomicMass === 'number' && Number.isFinite(atomicMass) && atomicMass > 0
      ? Math.round(atomicMass)
      : z === 1
      ? 1
      : Math.round(z * 2.1);
  const neutrons = Math.max(0, massInt - z);

  let counts: number[];
  if (EXPLICIT_SHELL_CONFIGS[z]) {
    counts = [...EXPLICIT_SHELL_CONFIGS[z]];
  } else {
    counts = [];
    let remaining = z;
    let shellIdx = 1;
    while (remaining > 0 && shellIdx <= 7) {
      const cap = 2 * shellIdx * shellIdx;
      const take = Math.min(remaining, cap);
      counts.push(take);
      remaining -= take;
      shellIdx += 1;
    }
  }

  const shells: BohrShellInfo[] = counts.map((electrons, idx) => ({
    shellNumber: idx + 1,
    label: SHELL_LABELS[idx] || 'Q',
    electrons,
    capacity: 2 * (idx + 1) * (idx + 1),
  }));

  return {
    atomicNumber: z,
    protons: z,
    neutrons,
    electrons: z,
    shells,
    valenceElectrons: shells[shells.length - 1]?.electrons ?? z,
    shellNotation: counts.join(', '),
  };
}

export interface MotionParams {
  massKg: number;
  appliedForceN: number;
  frictionCoeff: number;
  gravity?: number;
}

export interface MotionDynamicsResult {
  massKg: number;
  appliedForceN: number;
  frictionCoeff: number;
  gravity: number;
  normalForceN: number;
  maxFrictionN: number;
  frictionForceN: number;
  netForceN: number;
  accelerationMs2: number;
  status: 'static_equilibrium' | 'accelerating' | 'constant_velocity' | 'decelerating';
}

export interface MotionSimulationState {
  timeS: number;
  positionM: number;
  velocityMs: number;
  accelerationMs2: number;
  netForceN: number;
  frictionForceN: number;
  normalForceN: number;
  maxFrictionN: number;
  kineticEnergyJ: number;
  momentumKgMs: number;
  status: MotionDynamicsResult['status'];
}

export const MOTION_SURFACE_PRESETS: Array<{ label: string; mu: number }> = [
  { label: 'Ice (μ = 0.05)', mu: 0.05 },
  { label: 'Polished Wood (μ = 0.25)', mu: 0.25 },
  { label: 'Dry Asphalt (μ = 0.50)', mu: 0.5 },
  { label: 'Rough Concrete (μ = 0.75)', mu: 0.75 },
];

export function calculateMotionDynamics(
  params: MotionParams,
  currentVelocityMs = 0
): MotionDynamicsResult {
  const massKg = Math.max(0.5, Number.isFinite(params.massKg) ? params.massKg : 5);
  const appliedForceN = Number.isFinite(params.appliedForceN) ? params.appliedForceN : 0;
  const frictionCoeff = Math.max(
    0,
    Math.min(1.5, Number.isFinite(params.frictionCoeff) ? params.frictionCoeff : 0)
  );
  const gravity =
    typeof params.gravity === 'number' && Number.isFinite(params.gravity) && params.gravity > 0
      ? params.gravity
      : 9.8;

  const normalForceN = Number((massKg * gravity).toFixed(2));
  const maxFrictionN = Number((frictionCoeff * normalForceN).toFixed(2));
  const isMoving = Math.abs(currentVelocityMs) > 0.001;

  let frictionForceN = 0;
  let netForceN = 0;
  let status: MotionDynamicsResult['status'] = 'static_equilibrium';

  if (!isMoving) {
    if (Math.abs(appliedForceN) <= maxFrictionN) {
      frictionForceN = Number((-appliedForceN).toFixed(2));
      netForceN = 0;
      status = 'static_equilibrium';
    } else {
      const dir = appliedForceN >= 0 ? 1 : -1;
      frictionForceN = Number((-dir * maxFrictionN).toFixed(2));
      netForceN = Number((appliedForceN + frictionForceN).toFixed(2));
      status = 'accelerating';
    }
  } else {
    const motionDir = currentVelocityMs >= 0 ? 1 : -1;
    frictionForceN = Number((-motionDir * maxFrictionN).toFixed(2));
    netForceN = Number((appliedForceN + frictionForceN).toFixed(2));
    if (Math.abs(netForceN) < 0.01) {
      netForceN = 0;
      status = 'constant_velocity';
    } else if (netForceN * motionDir > 0) {
      status = 'accelerating';
    } else {
      status = 'decelerating';
    }
  }

  const accelerationMs2 = Number((netForceN / massKg).toFixed(3));

  return {
    massKg,
    appliedForceN,
    frictionCoeff,
    gravity,
    normalForceN,
    maxFrictionN,
    frictionForceN,
    netForceN,
    accelerationMs2,
    status,
  };
}

export function createInitialMotionState(params: MotionParams): MotionSimulationState {
  const dyn = calculateMotionDynamics(params, 0);
  return {
    timeS: 0,
    positionM: 0,
    velocityMs: 0,
    accelerationMs2: dyn.accelerationMs2,
    netForceN: dyn.netForceN,
    frictionForceN: dyn.frictionForceN,
    normalForceN: dyn.normalForceN,
    maxFrictionN: dyn.maxFrictionN,
    kineticEnergyJ: 0,
    momentumKgMs: 0,
    status: dyn.status,
  };
}

export function stepMotionSimulation(
  state: MotionSimulationState,
  params: MotionParams,
  dtSeconds: number
): MotionSimulationState {
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSeconds) ? dtSeconds : 0));
  if (dt === 0) return state;

  const dyn = calculateMotionDynamics(params, state.velocityMs);
  let nextVel = state.velocityMs + dyn.accelerationMs2 * dt;

  // Prevent friction from reversing an object that has come to rest
  if (
    state.velocityMs !== 0 &&
    Math.sign(nextVel) !== Math.sign(state.velocityMs) &&
    Math.abs(params.appliedForceN) <= dyn.maxFrictionN
  ) {
    nextVel = 0;
  }

  const avgVel = (state.velocityMs + nextVel) / 2;
  const nextPos = Math.max(0, state.positionM + avgVel * dt);
  const nextDyn = calculateMotionDynamics(params, nextVel);

  return {
    timeS: Number((state.timeS + dt).toFixed(2)),
    positionM: Number(nextPos.toFixed(2)),
    velocityMs: Number(nextVel.toFixed(2)),
    accelerationMs2: nextDyn.accelerationMs2,
    netForceN: nextDyn.netForceN,
    frictionForceN: nextDyn.frictionForceN,
    normalForceN: nextDyn.normalForceN,
    maxFrictionN: nextDyn.maxFrictionN,
    kineticEnergyJ: Number((0.5 * nextDyn.massKg * nextVel * nextVel).toFixed(2)),
    momentumKgMs: Number((nextDyn.massKg * nextVel).toFixed(2)),
    status: nextDyn.status,
  };
}
