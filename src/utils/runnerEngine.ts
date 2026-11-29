/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RunnerMode = 'classic' | 'daily_challenge' | 'bot_race';
export type RunnerPowerupType = 'magnet' | 'shield' | 'double_coins' | 'jet';
export type RunnerObstacleKind = 'low_barrier' | 'spike_hurdle' | 'high_drone';

export interface RunnerObstacle {
  id: number;
  kind: RunnerObstacleKind;
  x: number;
  y: number;
  width: number;
  height: number;
  passed: boolean;
}

export interface RunnerCollectible {
  id: number;
  kind: 'coin' | RunnerPowerupType;
  x: number;
  y: number;
  radius: number;
  collected: boolean;
}

export interface RunnerDailyChallenge {
  dateKey: string;
  seed: number;
  targetDistanceM: number;
  targetCoins: number;
  title: string;
}

export interface RunnerState {
  mode: RunnerMode;
  status: 'title' | 'playing' | 'gameover';
  playerX: number;
  playerY: number; // bottom Y of player feet
  vy: number;
  isGrounded: boolean;
  jumpsRemaining: number;
  slideTimerSec: number;
  speedPxPerSec: number;
  distanceMeters: number;
  score: number;
  coinsCollected: number;
  combo: number;
  maxCombo: number;
  shieldActive: boolean;
  magnetTimerSec: number;
  doubleCoinsTimerSec: number;
  jetTimerSec: number;
  obstacles: RunnerObstacle[];
  collectibles: RunnerCollectible[];
  nextSpawnDistPx: number;
  nextEntityId: number;
  seedState: number;
  elapsedSec: number;
  botDistanceMeters: number;
  botSpeedMps: number;
  dailyChallenge: RunnerDailyChallenge;
  challengeCompleted: boolean;
}

export const RUNNER_STAGE_W = 900;
export const RUNNER_STAGE_H = 420;
export const RUNNER_GROUND_Y = 342;
export const RUNNER_PLAYER_X = 148;
export const RUNNER_STAND_W = 40;
export const RUNNER_STAND_H = 64;
export const RUNNER_SLIDE_W = 48;
export const RUNNER_SLIDE_H = 30;
export const RUNNER_GRAVITY = 1980;
export const RUNNER_JUMP_VELOCITY = -690;

function nextSeededRandom(seed: number): { value: number; nextSeed: number } {
  const next = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return { value: next / 4294967296, nextSeed: next };
}

export function getDailyChallengeConfig(dateKey: string): RunnerDailyChallenge {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const targetDistanceM = 450 + (hash % 5) * 75;
  const targetCoins = 18 + (hash % 4) * 5;
  return {
    dateKey,
    seed: hash || 987654,
    targetDistanceM,
    targetCoins,
    title: `Sprint ${targetDistanceM}m & Collect ${targetCoins} Coins`,
  };
}

export function createInitialRunnerState(
  mode: RunnerMode = 'classic',
  dateKey = new Date().toISOString().slice(0, 10)
): RunnerState {
  const dailyChallenge = getDailyChallengeConfig(dateKey);
  const seed = mode === 'daily_challenge' ? dailyChallenge.seed : ((Date.now() & 0xffffffff) >>> 0) || 424242;

  return {
    mode,
    status: 'title',
    playerX: RUNNER_PLAYER_X,
    playerY: RUNNER_GROUND_Y,
    vy: 0,
    isGrounded: true,
    jumpsRemaining: 2,
    slideTimerSec: 0,
    speedPxPerSec: 380,
    distanceMeters: 0,
    score: 0,
    coinsCollected: 0,
    combo: 0,
    maxCombo: 0,
    shieldActive: false,
    magnetTimerSec: 0,
    doubleCoinsTimerSec: 0,
    jetTimerSec: 0,
    obstacles: [],
    collectibles: [],
    nextSpawnDistPx: 260,
    nextEntityId: 1,
    seedState: seed,
    elapsedSec: 0,
    botDistanceMeters: 0,
    botSpeedMps: 14.5,
    dailyChallenge,
    challengeCompleted: false,
  };
}

export function triggerRunnerJump(state: RunnerState): RunnerState {
  if (state.status !== 'playing') return state;
  if (state.jumpsRemaining <= 0) return state;
  return {
    ...state,
    vy: RUNNER_JUMP_VELOCITY,
    isGrounded: false,
    jumpsRemaining: state.jumpsRemaining - 1,
    slideTimerSec: 0,
  };
}

export function triggerRunnerSlide(state: RunnerState): RunnerState {
  if (state.status !== 'playing') return state;
  // Fast-fall if mid-air, otherwise ground slide
  return {
    ...state,
    vy: state.isGrounded ? state.vy : Math.max(state.vy, 540),
    slideTimerSec: 0.65,
  };
}

export function getRunnerPlayerHitbox(state: RunnerState): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const isSliding = state.slideTimerSec > 0 && state.isGrounded;
  const w = isSliding ? RUNNER_SLIDE_W : RUNNER_STAND_W;
  const h = isSliding ? RUNNER_SLIDE_H : RUNNER_STAND_H;
  return {
    x: state.playerX - w / 2 + 4,
    y: state.playerY - h + 4,
    width: w - 8,
    height: h - 6,
  };
}

export function stepRunnerSimulation(
  state: RunnerState,
  dtRaw: number
): {
  state: RunnerState;
  coinsPickedNow: number;
  powerupPickedNow: RunnerPowerupType | null;
  crashedNow: boolean;
  shieldUsedNow: boolean;
} {
  if (state.status !== 'playing') {
    return {
      state,
      coinsPickedNow: 0,
      powerupPickedNow: null,
      crashedNow: false,
      shieldUsedNow: false,
    };
  }

  const dt = Math.min(0.05, Math.max(0.004, dtRaw));
  let seed = state.seedState;
  let nextId = state.nextEntityId;
  const nextElapsed = state.elapsedSec + dt;

  // Progressive speed curve + Jet boost
  const jetActive = state.jetTimerSec > 0;
  const baseTargetSpeed = Math.min(820, 380 + state.distanceMeters * 0.42);
  const effectiveSpeed = jetActive ? Math.max(baseTargetSpeed * 1.4, 720) : baseTargetSpeed;

  const magnetTimerSec = Math.max(0, state.magnetTimerSec - dt);
  const doubleCoinsTimerSec = Math.max(0, state.doubleCoinsTimerSec - dt);
  const jetTimerSec = Math.max(0, state.jetTimerSec - dt);
  const slideTimerSec = Math.max(0, state.slideTimerSec - dt);

  // Vertical motion (hover slightly during jet boost!)
  let playerY = state.playerY;
  let vy = state.vy;
  let isGrounded = state.isGrounded;
  let jumpsRemaining = state.jumpsRemaining;

  if (jetActive) {
    const targetHoverY = RUNNER_GROUND_Y - 110;
    playerY += (targetHoverY - playerY) * Math.min(1, dt * 8);
    vy = 0;
    isGrounded = false;
  } else {
    vy += RUNNER_GRAVITY * dt;
    playerY += vy * dt;
    if (playerY >= RUNNER_GROUND_Y) {
      playerY = RUNNER_GROUND_Y;
      vy = 0;
      isGrounded = true;
      jumpsRemaining = 2;
    } else {
      isGrounded = false;
    }
  }

  const movePx = effectiveSpeed * dt;
  const distGainM = movePx / 28;
  const nextDistance = state.distanceMeters + distGainM;

  // Move existing obstacles & collectibles
  const obstacles: RunnerObstacle[] = [];
  for (const obs of state.obstacles) {
    const nx = obs.x - movePx;
    if (nx + obs.width > -80) {
      obstacles.push({ ...obs, x: nx });
    }
  }

  const collectibles: RunnerCollectible[] = [];
  for (const col of state.collectibles) {
    if (col.collected) continue;
    let nx = col.x - movePx;
    let ny = col.y;
    if (magnetTimerSec > 0 && col.kind === 'coin') {
      const dx = state.playerX - nx;
      const dy = playerY - 30 - ny;
      const d = Math.hypot(dx, dy);
      if (d > 1 && d < 260) {
        nx += (dx / d) * 520 * dt;
        ny += (dy / d) * 520 * dt;
      }
    }
    if (nx + col.radius > -60) {
      collectibles.push({ ...col, x: nx, y: ny });
    }
  }

  // Spawn new waves
  let nextSpawnDistPx = state.nextSpawnDistPx - movePx;
  if (nextSpawnDistPx <= 0) {
    const r1 = nextSeededRandom(seed);
    seed = r1.nextSeed;
    const r2 = nextSeededRandom(seed);
    seed = r2.nextSeed;
    const r3 = nextSeededRandom(seed);
    seed = r3.nextSeed;

    const kind: RunnerObstacleKind =
      r1.value < 0.42 ? 'low_barrier' : r1.value < 0.74 ? 'spike_hurdle' : 'high_drone';

    const obsX = RUNNER_STAGE_W + 60;
    const obs: RunnerObstacle =
      kind === 'low_barrier'
        ? { id: nextId++, kind, x: obsX, y: RUNNER_GROUND_Y - 48, width: 34, height: 48, passed: false }
        : kind === 'spike_hurdle'
        ? { id: nextId++, kind, x: obsX, y: RUNNER_GROUND_Y - 36, width: 56, height: 36, passed: false }
        : { id: nextId++, kind, x: obsX, y: RUNNER_GROUND_Y - 82, width: 54, height: 34, passed: false };

    obstacles.push(obs);

    // Spawn coin arc or line
    const coinCount = 3 + Math.floor(r2.value * 3);
    for (let i = 0; i < coinCount; i++) {
      const cx = obsX + 12 + i * 36;
      const cy =
        kind === 'high_drone'
          ? RUNNER_GROUND_Y - 22
          : RUNNER_GROUND_Y - 88 - Math.sin((i / Math.max(1, coinCount - 1)) * Math.PI) * 44;
      collectibles.push({
        id: nextId++,
        kind: 'coin',
        x: cx,
        y: cy,
        radius: 13,
        collected: false,
      });
    }

    // Occasional powerup spawn
    if (r3.value < 0.24) {
      const pTypes: RunnerPowerupType[] = ['magnet', 'shield', 'double_coins', 'jet'];
      const pIdx = Math.floor((r3.value / 0.24) * pTypes.length) % pTypes.length;
      collectibles.push({
        id: nextId++,
        kind: pTypes[pIdx],
        x: obsX + 210,
        y: RUNNER_GROUND_Y - 96,
        radius: 17,
        collected: false,
      });
    }

    const gapBase = Math.max(255, 390 - nextDistance * 0.14);
    nextSpawnDistPx = gapBase + r2.value * 165;
  }

  // Player hitbox check
  const nextStatePre: RunnerState = {
    ...state,
    playerY,
    vy,
    isGrounded,
    jumpsRemaining,
    slideTimerSec,
    speedPxPerSec: effectiveSpeed,
    distanceMeters: nextDistance,
    elapsedSec: nextElapsed,
    magnetTimerSec,
    doubleCoinsTimerSec,
    jetTimerSec,
    obstacles,
    collectibles,
    nextSpawnDistPx,
    nextEntityId: nextId,
    seedState: seed,
  };

  const hb = getRunnerPlayerHitbox(nextStatePre);
  let coinsPickedNow = 0;
  let powerupPickedNow: RunnerPowerupType | null = null;
  let combo = state.combo;
  let maxCombo = state.maxCombo;
  let shieldActive = state.shieldActive;
  let nextMag = magnetTimerSec;
  let nextDouble = doubleCoinsTimerSec;
  let nextJet = jetTimerSec;

  // Collectible pickups
  const playerCenterX = hb.x + hb.width / 2;
  const playerCenterY = hb.y + hb.height / 2;
  for (const col of collectibles) {
    if (col.collected) continue;
    const hitDist = col.radius + Math.max(hb.width, hb.height) * 0.48;
    if (Math.hypot(col.x - playerCenterX, col.y - playerCenterY) <= hitDist) {
      col.collected = true;
      if (col.kind === 'coin') {
        const gain = nextDouble > 0 ? 2 : 1;
        coinsPickedNow += gain;
        combo += 1;
        maxCombo = Math.max(maxCombo, combo);
      } else {
        powerupPickedNow = col.kind;
        if (col.kind === 'shield') shieldActive = true;
        if (col.kind === 'magnet') nextMag = 7.5;
        if (col.kind === 'double_coins') nextDouble = 8.5;
        if (col.kind === 'jet') nextJet = 3.5;
      }
    }
  }

  // Obstacle collisions
  let crashedNow = false;
  let shieldUsedNow = false;
  let status: RunnerState['status'] = 'playing';

  for (const obs of obstacles) {
    const overlaps =
      hb.x < obs.x + obs.width &&
      hb.x + hb.width > obs.x &&
      hb.y < obs.y + obs.height &&
      hb.y + hb.height > obs.y;

    if (overlaps && !obs.passed) {
      obs.passed = true;
      if (jetActive || nextJet > 0) {
        // Jet flies right over / smashes through safely
        continue;
      }
      if (shieldActive) {
        shieldActive = false;
        shieldUsedNow = true;
        combo = 0;
      } else {
        crashedNow = true;
        status = 'gameover';
        break;
      }
    }
  }

  const totalCoins = state.coinsCollected + coinsPickedNow;
  const score = Math.round(nextDistance * 2 + totalCoins * 15 + maxCombo * 5);

  // Rival Bot / Ghost pace
  const botPaceMps =
    state.mode === 'bot_race'
      ? Math.min(27, state.botSpeedMps + dt * 0.28 + Math.sin(nextElapsed * 1.3) * 0.4)
      : state.botSpeedMps;
  const botDistanceMeters =
    state.mode === 'bot_race' ? state.botDistanceMeters + botPaceMps * dt : state.botDistanceMeters;

  const challengeCompleted =
    state.mode === 'daily_challenge' &&
    nextDistance >= state.dailyChallenge.targetDistanceM &&
    totalCoins >= state.dailyChallenge.targetCoins;

  return {
    state: {
      ...nextStatePre,
      status,
      score,
      coinsCollected: totalCoins,
      combo,
      maxCombo,
      shieldActive,
      magnetTimerSec: nextMag,
      doubleCoinsTimerSec: nextDouble,
      jetTimerSec: nextJet,
      botSpeedMps: botPaceMps,
      botDistanceMeters,
      challengeCompleted: state.challengeCompleted || challengeCompleted,
    },
    coinsPickedNow,
    powerupPickedNow,
    crashedNow,
    shieldUsedNow,
  };
}
