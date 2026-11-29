/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CarColorId = 'crimson' | 'emerald' | 'cobalt' | 'amber';
export type RacingPlayMode = 'solo' | 'bot' | 'challenge' | 'time_trial' | 'online';
export type RacingCircuitId = 'coastal' | 'hairpin' | 'speedway';
export type RacingDifficulty = 'easy' | 'medium' | 'hard';

export interface RacingCircuitSpec {
  id: RacingCircuitId;
  name: string;
  tagline: string;
  lapDistanceMeters: number;
  curveAmplitudePx: number;
  curveFrequency: number;
  shoulderColor: string;
  shoulderAltColor: string;
  roadTint: string;
  curbPrimary: string;
  curbSecondary: string;
}

export const RACING_CIRCUITS: Record<RacingCircuitId, RacingCircuitSpec> = {
  coastal: {
    id: 'coastal',
    name: 'Emerald Coast Circuit',
    tagline: 'Sweeping ocean bends & fast straightaways',
    lapDistanceMeters: 800,
    curveAmplitudePx: 54,
    curveFrequency: 0.011,
    shoulderColor: '#15803d',
    shoulderAltColor: '#16a34a',
    roadTint: '#1e293b',
    curbPrimary: '#ef4444',
    curbSecondary: '#f8fafc',
  },
  hairpin: {
    id: 'hairpin',
    name: 'Mountain Hairpin Pass',
    tagline: 'Technical S-curves & chicanes for precision steering',
    lapDistanceMeters: 900,
    curveAmplitudePx: 72,
    curveFrequency: 0.0155,
    shoulderColor: '#3f6212',
    shoulderAltColor: '#4d7c0f',
    roadTint: '#27272a',
    curbPrimary: '#f59e0b',
    curbSecondary: '#0f172a',
  },
  speedway: {
    id: 'speedway',
    name: 'Neon Night Speedway',
    tagline: 'High-speed midnight circuit with glowing curbs',
    lapDistanceMeters: 1000,
    curveAmplitudePx: 46,
    curveFrequency: 0.0095,
    shoulderColor: '#0f172a',
    shoulderAltColor: '#1e1b4b',
    roadTint: '#090d16',
    curbPrimary: '#06b6d4',
    curbSecondary: '#f43f5e',
  },
};

export interface RacingChallengeLevel {
  id: string;
  title: string;
  circuitId: RacingCircuitId;
  difficulty: RacingDifficulty;
  laps: number;
  targetMaxSeconds: number;
  targetMaxHits?: number;
  requireFirstPlace: boolean;
  botCount: number;
  description: string;
}

export const RACING_CHALLENGE_LEVELS: RacingChallengeLevel[] = [
  {
    id: 'chall_1',
    title: 'Level 1: Coastal Qualifier',
    circuitId: 'coastal',
    difficulty: 'easy',
    laps: 1,
    targetMaxSeconds: 28,
    requireFirstPlace: true,
    botCount: 2,
    description: 'Beat 2 rivals on Emerald Coast (1 Lap) in under 28s.',
  },
  {
    id: 'chall_2',
    title: 'Level 2: Clean Hairpin Run',
    circuitId: 'hairpin',
    difficulty: 'medium',
    laps: 2,
    targetMaxSeconds: 46,
    targetMaxHits: 2,
    requireFirstPlace: false,
    botCount: 3,
    description: 'Complete 2 Laps of Mountain Pass with at most 2 hits under 46s.',
  },
  {
    id: 'chall_3',
    title: 'Level 3: Neon Grand Prix',
    circuitId: 'speedway',
    difficulty: 'hard',
    laps: 2,
    targetMaxSeconds: 42,
    requireFirstPlace: true,
    botCount: 3,
    description: 'Win 1st Place against 3 Pro Bots on Neon Speedway in under 42s!',
  },
];

export interface CarDesignPreset {
  id: CarColorId;
  label: string;
  body: string;
  hood: string;
  stripe: string;
  accent: string;
  glow: string;
}

export const CAR_DESIGNS: Record<CarColorId, CarDesignPreset> = {
  crimson: {
    id: 'crimson',
    label: 'Crimson GT',
    body: '#ef4444',
    hood: '#b91c1c',
    stripe: '#fef2f2',
    accent: '#fca5a5',
    glow: 'rgba(239, 68, 68, 0.45)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Viper',
    body: '#10b981',
    hood: '#047857',
    stripe: '#ecfdf5',
    accent: '#6ee7b7',
    glow: 'rgba(16, 185, 129, 0.45)',
  },
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt Apex',
    body: '#3b82f6',
    hood: '#1d4ed8',
    stripe: '#eff6ff',
    accent: '#93c5fd',
    glow: 'rgba(59, 130, 246, 0.45)',
  },
  amber: {
    id: 'amber',
    label: 'Amber Blaze',
    body: '#f59e0b',
    hood: '#b45309',
    stripe: '#fffbeb',
    accent: '#fde68a',
    glow: 'rgba(245, 158, 11, 0.45)',
  },
};

export const CAR_COLOR_ORDER: CarColorId[] = ['crimson', 'emerald', 'cobalt', 'amber'];

export const RACING_LANE_COUNT = 4;
export const RACE_DISTANCE_METERS = 1200;
export const LANE_CENTERS_X = [0.125, 0.375, 0.625, 0.875] as const;
export const ROAD_MIN_X = 0.085;
export const ROAD_MAX_X = 0.915;

export const BASE_CRUISE_MPS = 44; // ~158 km/h
export const THROTTLE_MAX_MPS = 56; // ~202 km/h
export const BOOST_MAX_MPS = 76; // ~274 km/h
export const BRAKE_MIN_MPS = 24; // ~86 km/h
export const HIT_SPEED_MPS = 16; // ~58 km/h

export type TrackItemKind =
  | 'gold_coin'
  | 'nitro_star'
  | 'traffic_cone'
  | 'oil_slick'
  | 'road_barrier';

export interface TrackItem {
  id: string;
  kind: TrackItemKind;
  lane: 0 | 1 | 2 | 3;
  x: number; // normalized [0..1]
  distance: number; // meters from start [0..totalDistance]
  isObstacle: boolean;
}

export interface RacingPlayerMeta {
  uid: string;
  name: string;
  avatar: string;
  avatarKey?: string;
  color: CarColorId;
  seat: 0 | 1 | 2 | 3;
  isReady: boolean;
  joinedAtMs: number;
  isBot?: boolean;
}

export interface RacerLiveState {
  uid: string;
  name: string;
  avatar: string;
  avatarKey?: string;
  color: CarColorId;
  seat: 0 | 1 | 2 | 3;
  x: number; // normalized road X [ROAD_MIN_X..ROAD_MAX_X]
  distance: number; // meters [0..totalDistance]
  speedMps: number;
  coins: number;
  hits: number;
  nitroCharge?: number; // 0..100
  boostUntilMs: number;
  stunUntilMs: number;
  finishedAtMs: number | null;
  lastHeartbeatMs: number;
  isBot?: boolean;
}

export interface RaceControlInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  nitro?: boolean;
}

export interface RaceStepEvents {
  collectedCoin: boolean;
  collectedTurbo: boolean;
  hitObstacle: boolean;
  justFinished: boolean;
  triggeredNitro: boolean;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes deterministic smooth curved road horizontal offset in pixels
 * as a function of distance along the circuit.
 * Keeps straightaways near distance=0 so the starting grid lines up cleanly.
 */
export function getRoadCenterOffset(
  distanceMeters: number,
  circuitId: RacingCircuitId = 'coastal',
  trackSeed: number = 104729
): number {
  const spec = RACING_CIRCUITS[circuitId] || RACING_CIRCUITS.coastal;
  const phase = ((trackSeed % 997) / 997) * Math.PI * 2;
  // Ramp smoothly in first 55m so start grid stays straight
  const ramp = Math.max(0, Math.min(1, (distanceMeters - 15) / 50));
  const primary = Math.sin(distanceMeters * spec.curveFrequency + phase);
  const secondary = 0.42 * Math.cos(distanceMeters * spec.curveFrequency * 1.7 + phase * 0.5);
  return ramp * spec.curveAmplitudePx * (primary + secondary) * 0.72;
}

export function getCheckpointDistances(totalDistance: number, totalLaps: number = 1): number[] {
  const stepCount = Math.max(2, totalLaps * 2 + 1);
  const out: number[] = [];
  for (let i = 1; i < stepCount; i++) {
    out.push(Math.round((totalDistance * i) / stepCount));
  }
  return out;
}

export function computeLapProgress(
  distance: number,
  totalDistance: number,
  totalLaps: number = 1
): { currentLap: number; totalLaps: number; lapPct: number } {
  const laps = Math.max(1, totalLaps);
  const lapLen = Math.max(1, totalDistance / laps);
  const clamped = Math.max(0, Math.min(totalDistance, distance));
  const rawLap = Math.floor(clamped / lapLen) + 1;
  const currentLap = Math.min(laps, rawLap);
  const intoLap = clamped >= totalDistance ? lapLen : clamped % lapLen;
  const lapPct = Math.round((intoLap / lapLen) * 100);
  return { currentLap, totalLaps: laps, lapPct };
}

/**
 * Generates an identical deterministic stream of coins, nitro boosts, and obstacles
 * from the room's trackSeed so every player in the race sees the exact same track.
 */
export function generateTrackItems(
  seed: number,
  totalDistance: number = RACE_DISTANCE_METERS,
  difficulty: RacingDifficulty = 'medium'
): TrackItem[] {
  const rand = mulberry32(seed || 104729);
  const items: TrackItem[] = [];
  let idx = 0;

  const spacing = difficulty === 'hard' ? 28 : difficulty === 'easy' ? 38 : 33;
  const obstacleChance = difficulty === 'hard' ? 0.8 : difficulty === 'easy' ? 0.58 : 0.7;

  // Keep first 70m obstacle-free so players settle in smoothly after GO!
  for (let d = 55; d < totalDistance - 45; d += spacing) {
    const bandDistance = d + Math.round((rand() - 0.5) * 8);
    const obstacleAllowed = d >= 75;

    if (obstacleAllowed && rand() < obstacleChance) {
      const twoObsThreshold = difficulty === 'hard' ? 0.56 : difficulty === 'easy' ? 0.22 : 0.42;
      const obsCount = d > 350 && rand() < twoObsThreshold ? 2 : 1;
      const lanes: Array<0 | 1 | 2 | 3> = [0, 1, 2, 3];
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }

      const obstacleKinds: TrackItemKind[] = ['traffic_cone', 'oil_slick', 'road_barrier'];
      for (let k = 0; k < obsCount; k++) {
        const lane = lanes[k];
        const kind = obstacleKinds[Math.floor(rand() * obstacleKinds.length)];
        items.push({
          id: `obs_${idx++}`,
          kind,
          lane,
          x: LANE_CENTERS_X[lane],
          distance: bandDistance + k * 4,
          isObstacle: true,
        });
      }

      // Place a coin or nitro star in one of the open safe lanes
      const safeLane = lanes[obsCount];
      const rewardKind: TrackItemKind = rand() < 0.24 ? 'nitro_star' : 'gold_coin';
      items.push({
        id: `rew_${idx++}`,
        kind: rewardKind,
        lane: safeLane,
        x: LANE_CENTERS_X[safeLane],
        distance: bandDistance + 6,
        isObstacle: false,
      });
    } else {
      const lane = Math.floor(rand() * RACING_LANE_COUNT) as 0 | 1 | 2 | 3;
      const rewardKind: TrackItemKind = rand() < 0.28 ? 'nitro_star' : 'gold_coin';
      items.push({
        id: `rew_${idx++}`,
        kind: rewardKind,
        lane,
        x: LANE_CENTERS_X[lane],
        distance: bandDistance,
        isObstacle: false,
      });
    }
  }

  return items;
}

export function createInitialRacerState(
  player: RacingPlayerMeta,
  nowMs: number = Date.now()
): RacerLiveState {
  const lane = (player.seat % RACING_LANE_COUNT) as 0 | 1 | 2 | 3;
  return {
    uid: player.uid,
    name: player.name,
    avatar: player.avatar,
    ...(player.avatarKey ? { avatarKey: player.avatarKey } : {}),
    color: player.color,
    seat: player.seat,
    x: LANE_CENTERS_X[lane],
    distance: 0,
    speedMps: 0,
    coins: 0,
    hits: 0,
    nitroCharge: 100,
    boostUntilMs: 0,
    stunUntilMs: 0,
    finishedAtMs: null,
    lastHeartbeatMs: nowMs,
    ...(player.isBot ? { isBot: true } : {}),
  };
}

export function triggerManualNitro(
  car: RacerLiveState,
  nowMs: number
): { nextCar: RacerLiveState; activated: boolean } {
  const charge = car.nitroCharge ?? 100;
  if (charge < 35 || car.boostUntilMs > nowMs || car.finishedAtMs !== null) {
    return { nextCar: car, activated: false };
  }
  return {
    activated: true,
    nextCar: {
      ...car,
      nitroCharge: Math.max(0, charge - 50),
      boostUntilMs: nowMs + 2200,
      speedMps: Math.max(car.speedMps, BOOST_MAX_MPS - 3),
    },
  };
}

export function stepCarSimulation(params: {
  car: RacerLiveState;
  input: RaceControlInput;
  trackItems: TrackItem[];
  collectedIds: Set<string>;
  hitIds: Set<string>;
  dt: number;
  nowMs: number;
  totalDistance?: number;
}): { nextCar: RacerLiveState; events: RaceStepEvents } {
  const {
    car,
    input,
    trackItems,
    collectedIds,
    hitIds,
    dt: rawDt,
    nowMs,
    totalDistance = RACE_DISTANCE_METERS,
  } = params;

  const events: RaceStepEvents = {
    collectedCoin: false,
    collectedTurbo: false,
    hitObstacle: false,
    justFinished: false,
    triggeredNitro: false,
  };

  if (car.finishedAtMs !== null) {
    return {
      nextCar: { ...car, speedMps: Math.max(0, car.speedMps - 28 * Math.min(rawDt, 0.05)) },
      events,
    };
  }

  const dt = Math.max(0.001, Math.min(rawDt, 0.05));
  let workingCar = car;
  if (input.nitro) {
    const res = triggerManualNitro(car, nowMs);
    if (res.activated) {
      workingCar = res.nextCar;
      events.triggeredNitro = true;
    }
  }

  const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const steerSpeed = 1.12;
  let nextX = workingCar.x + steerDir * steerSpeed * dt;
  nextX = Math.max(ROAD_MIN_X, Math.min(ROAD_MAX_X, nextX));

  const isBoosted = workingCar.boostUntilMs > nowMs;
  const isStunned = workingCar.stunUntilMs > nowMs;

  let targetSpeed = BASE_CRUISE_MPS;
  if (input.up) targetSpeed = THROTTLE_MAX_MPS;
  if (input.down && !input.up) targetSpeed = BRAKE_MIN_MPS;
  if (isBoosted) targetSpeed = BOOST_MAX_MPS;
  if (isStunned) targetSpeed = HIT_SPEED_MPS;

  const accelRate = isStunned ? 48 : input.down ? 44 : 36;
  let nextSpeed = workingCar.speedMps;
  if (nextSpeed < targetSpeed) {
    nextSpeed = Math.min(targetSpeed, nextSpeed + accelRate * dt);
  } else if (nextSpeed > targetSpeed) {
    nextSpeed = Math.max(targetSpeed, nextSpeed - accelRate * dt);
  }

  const prevDistance = workingCar.distance;
  let nextDistance = Math.min(totalDistance, prevDistance + nextSpeed * dt);
  let nextCoins = workingCar.coins;
  let nextHits = workingCar.hits;
  let nextBoostUntil = workingCar.boostUntilMs;
  let nextStunUntil = workingCar.stunUntilMs;
  let nextNitroCharge = Math.min(100, (workingCar.nitroCharge ?? 100) + dt * 9);

  const hitHalfWidth = 0.082;
  const collectHalfWidth = 0.11;
  const longitudinalWindowMin = prevDistance - 1.4;
  const longitudinalWindowMax = nextDistance + 2.0;

  for (let i = 0; i < trackItems.length; i++) {
    const item = trackItems[i];
    if (item.distance < longitudinalWindowMin || item.distance > longitudinalWindowMax) {
      continue;
    }
    const dx = Math.abs(nextX - item.x);
    if (!item.isObstacle) {
      if (!collectedIds.has(item.id) && dx <= collectHalfWidth) {
        collectedIds.add(item.id);
        if (item.kind === 'nitro_star') {
          nextCoins += 3;
          nextNitroCharge = Math.min(100, nextNitroCharge + 35);
          nextBoostUntil = Math.max(nextBoostUntil, nowMs + 2200);
          nextSpeed = Math.max(nextSpeed, BOOST_MAX_MPS - 4);
          events.collectedTurbo = true;
        } else {
          nextCoins += 1;
          nextNitroCharge = Math.min(100, nextNitroCharge + 6);
          events.collectedCoin = true;
        }
      }
    } else if (!hitIds.has(item.id) && dx <= hitHalfWidth) {
      hitIds.add(item.id);
      nextHits += 1;
      nextBoostUntil = 0;
      nextStunUntil = nowMs + 900;
      nextSpeed = HIT_SPEED_MPS;
      events.hitObstacle = true;
    }
  }

  let nextFinishedAtMs: number | null = workingCar.finishedAtMs;
  if (nextDistance >= totalDistance && nextFinishedAtMs === null) {
    nextDistance = totalDistance;
    nextFinishedAtMs = nowMs;
    events.justFinished = true;
  }

  return {
    nextCar: {
      ...workingCar,
      x: nextX,
      distance: nextDistance,
      speedMps: nextSpeed,
      coins: nextCoins,
      hits: nextHits,
      nitroCharge: Math.round(nextNitroCharge * 10) / 10,
      boostUntilMs: nextBoostUntil,
      stunUntilMs: nextStunUntil,
      finishedAtMs: nextFinishedAtMs,
      lastHeartbeatMs: nowMs,
    },
    events,
  };
}

/**
 * Autonomous AI opponent driver controller for Bot Race & Challenge modes.
 */
export function stepAiBotRacer(params: {
  bot: RacerLiveState;
  trackItems: TrackItem[];
  botCollectedIds: Set<string>;
  botHitIds: Set<string>;
  difficulty: RacingDifficulty;
  dt: number;
  nowMs: number;
  totalDistance: number;
}): RacerLiveState {
  const { bot, trackItems, botCollectedIds, botHitIds, difficulty, dt, nowMs, totalDistance } = params;
  if (bot.finishedAtMs !== null) {
    return { ...bot, speedMps: Math.max(0, bot.speedMps - 28 * dt) };
  }

  // Inspect upcoming hazards 4m..36m ahead across lanes
  const blockedLanes = new Set<number>();
  let preferredRewardX: number | null = null;
  for (let i = 0; i < trackItems.length; i++) {
    const item = trackItems[i];
    const rel = item.distance - bot.distance;
    if (rel < 2 || rel > 34) continue;
    if (item.isObstacle) {
      blockedLanes.add(item.lane);
    } else if (preferredRewardX === null && !botCollectedIds.has(item.id)) {
      preferredRewardX = item.x;
    }
  }

  let targetX: number = LANE_CENTERS_X[bot.seat % 4];
  const currentLaneIdx = LANE_CENTERS_X.reduce(
    (bestIdx, lx, idx) => (Math.abs(bot.x - lx) < Math.abs(bot.x - LANE_CENTERS_X[bestIdx]) ? idx : bestIdx),
    0
  );

  if (blockedLanes.has(currentLaneIdx)) {
    const safeLane = ([0, 1, 2, 3] as const).find((l) => !blockedLanes.has(l));
    if (safeLane !== undefined) {
      targetX = LANE_CENTERS_X[safeLane];
    }
  } else if (preferredRewardX !== null && difficulty !== 'easy') {
    const rewardLane = LANE_CENTERS_X.findIndex((lx) => Math.abs(lx - preferredRewardX!) < 0.05);
    if (rewardLane >= 0 && !blockedLanes.has(rewardLane)) {
      targetX = preferredRewardX;
    } else {
      targetX = LANE_CENTERS_X[currentLaneIdx];
    }
  } else {
    targetX = LANE_CENTERS_X[currentLaneIdx];
  }

  const diff = targetX - bot.x;
  const botInput: RaceControlInput = {
    left: diff < -0.025,
    right: diff > 0.025,
    up: difficulty === 'hard' || (difficulty === 'medium' && bot.seat % 2 === 0),
    down: false,
    nitro: difficulty === 'hard' && (bot.nitroCharge ?? 0) >= 90 && !blockedLanes.has(currentLaneIdx),
  };

  const { nextCar } = stepCarSimulation({
    car: bot,
    input: botInput,
    trackItems,
    collectedIds: botCollectedIds,
    hitIds: botHitIds,
    dt,
    nowMs,
    totalDistance,
  });

  // Modulate easy/medium bot top pace slightly so players can win cleanly with skill
  const capMps =
    difficulty === 'easy' ? 46 : difficulty === 'medium' ? 53 : BOOST_MAX_MPS;
  return {
    ...nextCar,
    speedMps: Math.min(nextCar.speedMps, capMps),
  };
}

export function computeRaceStandings(racers: RacerLiveState[]): RacerLiveState[] {
  return [...racers].sort((a, b) => {
    const aDone = a.finishedAtMs !== null;
    const bDone = b.finishedAtMs !== null;
    if (aDone && bDone) {
      if ((a.finishedAtMs as number) !== (b.finishedAtMs as number)) {
        return (a.finishedAtMs as number) - (b.finishedAtMs as number);
      }
      return b.coins - a.coins;
    }
    if (aDone) return -1;
    if (bDone) return 1;
    if (Math.abs(b.distance - a.distance) > 0.05) {
      return b.distance - a.distance;
    }
    if (b.coins !== a.coins) {
      return b.coins - a.coins;
    }
    return a.seat - b.seat;
  });
}

export function mpsToKmh(mps: number): number {
  return Math.max(0, Math.round(mps * 3.6));
}

export function formatOrdinalRank(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

export function validateRaceRoomJoin(params: {
  uid: string;
  participantUids: string[];
  maxPlayers: number;
  status: 'waiting' | 'countdown' | 'racing' | 'completed';
}): { allowed: boolean; isReconnect: boolean; error?: string } {
  const { uid, participantUids, maxPlayers, status } = params;
  if (!uid) {
    return { allowed: false, isReconnect: false, error: 'Sign in required to join race rooms.' };
  }
  if (participantUids.includes(uid)) {
    return { allowed: true, isReconnect: true };
  }
  if (status !== 'waiting') {
    return {
      allowed: false,
      isReconnect: false,
      error: 'This race has already started or finished.',
    };
  }
  if (participantUids.length >= maxPlayers) {
    return {
      allowed: false,
      isReconnect: false,
      error: 'This race room is already full.',
    };
  }
  return { allowed: true, isReconnect: false };
}
