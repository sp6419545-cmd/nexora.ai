/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CarromTeam = 'w' | 'b';
export type CarromSide = 'south' | 'west' | 'north' | 'east';
export type CarromCoinType = 'w' | 'b' | 'q';
export type CarromQueenState = 'on_board' | 'pending_cover' | 'covered_w' | 'covered_b';
export type CarromBoardMode = 'practice' | '2p' | '3p';

export interface CarromCoin {
  id: string;
  type: CarromCoinType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pocketed: boolean;
}

export interface CarromStrikerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pocketed: boolean;
}

export interface CarromPlayer {
  uid: string;
  name: string;
  avatar: string;
  avatarKey?: string;
  team: CarromTeam;
  seat: 0 | 1 | 2;
  side?: CarromSide;
  isComputer: boolean;
}

export interface CarromGameState {
  mode: CarromBoardMode;
  players: CarromPlayer[];
  activePlayerIndex: number;
  turnTeam: CarromTeam;
  coins: CarromCoin[];
  queenState: CarromQueenState;
  queenPendingTeam: CarromTeam | null;
  queenPendingUid?: string | null;
  queenCoveredByUid?: string | null;
  scoreW: number;
  scoreB: number;
  playerScores?: Record<string, number>;
  status: 'waiting' | 'active' | 'won';
  winnerTeam?: CarromTeam;
  winnerUid?: string;
  lastAction: string;
  shotCount: number;
}

export const CARROM_BOARD_SIZE = 700;
export const CARROM_WALL_MARGIN = 44;
export const CARROM_POCKET_RADIUS = 24;
export const CARROM_COIN_RADIUS = 13.5;
export const CARROM_STRIKER_RADIUS = 18.5;

export const CARROM_BASELINE_OFFSET = 132;
export const CARROM_BASELINE_Y_BOTTOM = CARROM_BOARD_SIZE - CARROM_BASELINE_OFFSET; // 568
export const CARROM_BASELINE_Y_TOP = CARROM_BASELINE_OFFSET; // 132
export const CARROM_BASELINE_X_LEFT = CARROM_BASELINE_OFFSET; // 132
export const CARROM_BASELINE_X_RIGHT = CARROM_BOARD_SIZE - CARROM_BASELINE_OFFSET; // 568

export const CARROM_BASELINE_MIN = 148;
export const CARROM_BASELINE_MAX = 552;
export const CARROM_BASELINE_X_MIN = CARROM_BASELINE_MIN;
export const CARROM_BASELINE_X_MAX = CARROM_BASELINE_MAX;

export const CARROM_CLOCKWISE_SIDES: readonly CarromSide[] = ['south', 'west', 'north', 'east'];

export const CARROM_POCKETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 68, y: 68 },
  { x: 632, y: 68 },
  { x: 68, y: 632 },
  { x: 632, y: 632 },
];

export function clampBaselinePos(pos: number): number {
  return Math.max(CARROM_BASELINE_MIN, Math.min(CARROM_BASELINE_MAX, Math.round(pos)));
}

export function getSideSequenceStartingAt(startSide: CarromSide, count: 1 | 2 | 3): CarromSide[] {
  const startIdx = Math.max(0, CARROM_CLOCKWISE_SIDES.indexOf(startSide));
  if (count === 1) return [CARROM_CLOCKWISE_SIDES[startIdx]];
  if (count === 2) {
    // Opposite sides for 2-player Carrom
    return [CARROM_CLOCKWISE_SIDES[startIdx], CARROM_CLOCKWISE_SIDES[(startIdx + 2) % 4]];
  }
  // 3 players seated clockwise around 3 of the 4 sides
  return [
    CARROM_CLOCKWISE_SIDES[startIdx],
    CARROM_CLOCKWISE_SIDES[(startIdx + 1) % 4],
    CARROM_CLOCKWISE_SIDES[(startIdx + 2) % 4],
  ];
}

export function getSideForPlayer(player: Pick<CarromPlayer, 'seat' | 'side'>, totalPlayers = 2): CarromSide {
  if (player.side && CARROM_CLOCKWISE_SIDES.includes(player.side)) {
    return player.side;
  }
  if (totalPlayers <= 2) {
    return player.seat % 2 === 0 ? 'south' : 'north';
  }
  const idx = Math.max(0, Math.min(2, player.seat));
  return (['south', 'west', 'north'] as const)[idx];
}

export function getBaselineCoordsForSide(
  side: CarromSide,
  sliderPos = CARROM_BOARD_SIZE / 2
): {
  x: number;
  y: number;
  axis: 'x' | 'y';
  defaultAngleDeg: number;
  label: string;
} {
  const pos = clampBaselinePos(sliderPos);
  switch (side) {
    case 'south':
      return { x: pos, y: CARROM_BASELINE_Y_BOTTOM, axis: 'x', defaultAngleDeg: -90, label: 'Bottom (South)' };
    case 'north':
      return { x: pos, y: CARROM_BASELINE_Y_TOP, axis: 'x', defaultAngleDeg: 90, label: 'Top (North)' };
    case 'west':
      return { x: CARROM_BASELINE_X_LEFT, y: pos, axis: 'y', defaultAngleDeg: 0, label: 'Left (West)' };
    case 'east':
      return { x: CARROM_BASELINE_X_RIGHT, y: pos, axis: 'y', defaultAngleDeg: 180, label: 'Right (East)' };
  }
}

export function createInitialCarromCoins(): CarromCoin[] {
  const cx = CARROM_BOARD_SIZE / 2;
  const cy = CARROM_BOARD_SIZE / 2;
  const coins: CarromCoin[] = [
    {
      id: 'q_0',
      type: 'q',
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      radius: CARROM_COIN_RADIUS,
      pocketed: false,
    },
  ];

  let wCount = 0;
  let bCount = 0;

  const r1 = CARROM_COIN_RADIUS * 2.15;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const type: CarromCoinType = i % 2 === 0 ? 'w' : 'b';
    const id = type === 'w' ? `w_${wCount++}` : `b_${bCount++}`;
    coins.push({
      id,
      type,
      x: cx + Math.cos(angle) * r1,
      y: cy + Math.sin(angle) * r1,
      vx: 0,
      vy: 0,
      radius: CARROM_COIN_RADIUS,
      pocketed: false,
    });
  }

  const r2 = CARROM_COIN_RADIUS * 4.25;
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const type: CarromCoinType = i % 2 === 0 ? 'w' : 'b';
    const id = type === 'w' ? `w_${wCount++}` : `b_${bCount++}`;
    coins.push({
      id,
      type,
      x: cx + Math.cos(angle) * r2,
      y: cy + Math.sin(angle) * r2,
      vx: 0,
      vy: 0,
      radius: CARROM_COIN_RADIUS,
      pocketed: false,
    });
  }

  return coins;
}

export function getBaselineYForSeat(seat: 0 | 1 | 2): number {
  return seat % 2 === 0 ? CARROM_BASELINE_Y_BOTTOM : CARROM_BASELINE_Y_TOP;
}

export function createStrikerForSide(
  side: CarromSide,
  sliderPos = CARROM_BOARD_SIZE / 2
): CarromStrikerState {
  const coords = getBaselineCoordsForSide(side, sliderPos);
  return {
    x: coords.x,
    y: coords.y,
    vx: 0,
    vy: 0,
    radius: CARROM_STRIKER_RADIUS,
    pocketed: false,
  };
}

export function createStrikerForSeat(
  seat: 0 | 1 | 2,
  sliderPos = CARROM_BOARD_SIZE / 2,
  side?: CarromSide
): CarromStrikerState {
  const resolvedSide = side || (seat % 2 === 0 ? 'south' : 'north');
  return createStrikerForSide(resolvedSide, sliderPos);
}

function findClearCenterPosition(coins: CarromCoin[], radius: number): { x: number; y: number } {
  const cx = CARROM_BOARD_SIZE / 2;
  const cy = CARROM_BOARD_SIZE / 2;
  const offsets = [0, 29, 58];
  for (const r of offsets) {
    const steps = r === 0 ? 1 : 8;
    for (let i = 0; i < steps; i++) {
      const a = (i * Math.PI * 2) / steps;
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r;
      const overlaps = coins.some(
        (c) => !c.pocketed && Math.hypot(c.x - tx, c.y - ty) < c.radius + radius + 2
      );
      if (!overlaps) return { x: tx, y: ty };
    }
  }
  return { x: cx, y: cy };
}

/**
 * Advances coins + striker by `dt` seconds using impulse collision physics & wall damping.
 */
export function stepCarromPhysics(
  coins: CarromCoin[],
  striker: CarromStrikerState,
  dt: number
): {
  coins: CarromCoin[];
  striker: CarromStrikerState;
  newlyPocketedIds: string[];
  strikerPocketedNow: boolean;
  isAtRest: boolean;
} {
  const nextCoins = coins.map((c) => ({ ...c }));
  const nextStriker = { ...striker };
  const newlyPocketedIds: string[] = [];
  let strikerPocketedNow = false;

  const friction = Math.exp(-1.95 * Math.min(0.05, Math.max(0.001, dt)));
  const minBound = CARROM_WALL_MARGIN;
  const maxBound = CARROM_BOARD_SIZE - CARROM_WALL_MARGIN;
  const restitutionWall = 0.84;
  const restitutionBody = 0.9;

  interface BodyRef {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    mass: number;
    pocketed: boolean;
    isStriker: boolean;
    coinIndex?: number;
  }

  const bodies: BodyRef[] = nextCoins.map((c, idx) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    vx: c.vx,
    vy: c.vy,
    radius: c.radius,
    mass: 1,
    pocketed: c.pocketed,
    isStriker: false,
    coinIndex: idx,
  }));

  bodies.push({
    id: 'striker',
    x: nextStriker.x,
    y: nextStriker.y,
    vx: nextStriker.vx,
    vy: nextStriker.vy,
    radius: nextStriker.radius,
    mass: 2.1,
    pocketed: nextStriker.pocketed,
    isStriker: true,
  });

  for (const b of bodies) {
    if (b.pocketed) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= friction;
    b.vy *= friction;

    if (Math.hypot(b.vx, b.vy) < 7.5) {
      b.vx = 0;
      b.vy = 0;
    }

    for (const p of CARROM_POCKETS) {
      if (Math.hypot(b.x - p.x, b.y - p.y) <= CARROM_POCKET_RADIUS - 2) {
        b.pocketed = true;
        b.vx = 0;
        b.vy = 0;
        b.x = p.x;
        b.y = p.y;
        if (b.isStriker) {
          strikerPocketedNow = true;
        } else {
          newlyPocketedIds.push(b.id);
        }
        break;
      }
    }
    if (b.pocketed) continue;

    if (b.x - b.radius < minBound) {
      b.x = minBound + b.radius;
      b.vx = Math.abs(b.vx) * restitutionWall;
    } else if (b.x + b.radius > maxBound) {
      b.x = maxBound - b.radius;
      b.vx = -Math.abs(b.vx) * restitutionWall;
    }

    if (b.y - b.radius < minBound) {
      b.y = minBound + b.radius;
      b.vy = Math.abs(b.vy) * restitutionWall;
    } else if (b.y + b.radius > maxBound) {
      b.y = maxBound - b.radius;
      b.vy = -Math.abs(b.vy) * restitutionWall;
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.pocketed) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.pocketed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        const dist = Math.max(0.0001, Math.sqrt(distSq));
        const nx = dx / dist;
        const ny = dy / dist;

        const overlap = minDist - dist;
        const totalMass = a.mass + b.mass;
        a.x -= nx * overlap * (b.mass / totalMass);
        a.y -= ny * overlap * (b.mass / totalMass);
        b.x += nx * overlap * (a.mass / totalMass);
        b.y += ny * overlap * (a.mass / totalMass);

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = (-(1 + restitutionBody) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
          const ix = impulse * nx;
          const iy = impulse * ny;
          a.vx -= ix / a.mass;
          a.vy -= iy / a.mass;
          b.vx += ix / b.mass;
          b.vy += iy / b.mass;
        }
      }
    }
  }

  let isAtRest = true;
  for (const b of bodies) {
    if (!b.pocketed && (Math.abs(b.vx) > 0.1 || Math.abs(b.vy) > 0.1)) {
      isAtRest = false;
    }
    if (b.isStriker) {
      nextStriker.x = b.x;
      nextStriker.y = b.y;
      nextStriker.vx = b.vx;
      nextStriker.vy = b.vy;
      nextStriker.pocketed = b.pocketed;
    } else if (typeof b.coinIndex === 'number') {
      const target = nextCoins[b.coinIndex];
      target.x = b.x;
      target.y = b.y;
      target.vx = b.vx;
      target.vy = b.vy;
      target.pocketed = b.pocketed;
    }
  }

  return {
    coins: nextCoins,
    striker: nextStriker,
    newlyPocketedIds,
    strikerPocketedNow,
    isAtRest,
  };
}

/**
 * Evaluates Carrom rules at the end of a shot once all discs stop moving.
 * Supports Practice, 2-Player Competitive, and 3-Player Free-For-All Points Carrom.
 */
export function evaluateCarromShotResult(
  state: CarromGameState,
  finalCoins: CarromCoin[],
  pocketedThisShotIds: string[],
  strikerFouled: boolean
): CarromGameState {
  if (state.status !== 'active') return state;

  const currentPlayer = state.players[state.activePlayerIndex] || state.players[0];
  const shooterTeam = currentPlayer.team;
  const oppTeam: CarromTeam = shooterTeam === 'w' ? 'b' : 'w';
  const nextCoins = finalCoins.map((c) => ({ ...c, vx: 0, vy: 0 }));

  const pocketedSet = new Set(pocketedThisShotIds);
  const pocketedCoins = nextCoins.filter((c) => pocketedSet.has(c.id));
  const anyNonQueenPocketed = pocketedCoins.filter((c) => c.type !== 'q');
  const ownPocketed = pocketedCoins.filter((c) => c.type === shooterTeam);
  const queenPocketedNow = pocketedCoins.some((c) => c.type === 'q');

  let queenState = state.queenState;
  let queenPendingTeam = state.queenPendingTeam;
  let queenPendingUid = state.queenPendingUid ?? null;
  let queenCoveredByUid = state.queenCoveredByUid ?? null;
  let keepTurn = false;
  let noteParts: string[] = [];

  const nextPlayerScores: Record<string, number> = { ...(state.playerScores || {}) };
  state.players.forEach((p) => {
    if (typeof nextPlayerScores[p.uid] !== 'number') {
      nextPlayerScores[p.uid] = 0;
    }
  });

  if (state.mode === 'practice') {
    let note = `${currentPlayer.name} took a practice shot.`;

    if (strikerFouled) {
      note = 'Practice Foul: Striker pocketed!';
      if (queenPocketedNow || queenState === 'pending_cover') {
        const queen = nextCoins.find((c) => c.type === 'q');
        if (queen) {
          const qSpot = findClearCenterPosition(nextCoins, queen.radius);
          queen.pocketed = false;
          queen.x = qSpot.x;
          queen.y = qSpot.y;
        }
        queenState = 'on_board';
        queenPendingTeam = null;
        queenPendingUid = null;
        note += ' Queen returned to center.';
      }
    } else if (queenState === 'pending_cover') {
      if (anyNonQueenPocketed.length > 0) {
        queenState = 'covered_w';
        queenPendingTeam = null;
        queenPendingUid = null;
        queenCoveredByUid = currentPlayer.uid;
        note = 'Practice: Red Queen covered (+3 pts)!';
      } else {
        const queen = nextCoins.find((c) => c.type === 'q');
        if (queen) {
          const qSpot = findClearCenterPosition(nextCoins, queen.radius);
          queen.pocketed = false;
          queen.x = qSpot.x;
          queen.y = qSpot.y;
        }
        queenState = 'on_board';
        queenPendingTeam = null;
        queenPendingUid = null;
        note = 'Practice: Queen not covered — returned to center.';
      }
    } else if (queenPocketedNow) {
      if (anyNonQueenPocketed.length > 0) {
        queenState = 'covered_w';
        queenPendingTeam = null;
        queenPendingUid = null;
        queenCoveredByUid = currentPlayer.uid;
        note = 'Practice: Red Queen pocketed & covered (+3 pts)!';
      } else {
        queenState = 'pending_cover';
        queenPendingTeam = 'w';
        queenPendingUid = currentPlayer.uid;
        note = 'Practice: Red Queen pocketed! Sink any coin next to cover it.';
      }
    } else if (anyNonQueenPocketed.length > 0) {
      note = `Practice Shot: Sunk ${anyNonQueenPocketed.length} coin${anyNonQueenPocketed.length > 1 ? 's' : ''}!`;
    }

    const remW = nextCoins.filter((c) => c.type === 'w' && !c.pocketed).length;
    const remB = nextCoins.filter((c) => c.type === 'b' && !c.pocketed).length;
    const practiceScore = 18 - remW - remB + (queenState === 'covered_w' ? 3 : 0);
    nextPlayerScores[currentPlayer.uid] = practiceScore;
    const allCleared =
      remW === 0 && remB === 0 && queenState !== 'on_board' && queenState !== 'pending_cover';

    return {
      ...state,
      coins: nextCoins,
      activePlayerIndex: 0,
      turnTeam: 'w',
      queenState,
      queenPendingTeam,
      queenPendingUid,
      queenCoveredByUid,
      scoreW: practiceScore,
      scoreB: 0,
      playerScores: nextPlayerScores,
      status: allCleared ? 'won' : 'active',
      winnerTeam: allCleared ? 'w' : undefined,
      winnerUid: allCleared ? currentPlayer.uid : undefined,
      lastAction: allCleared
        ? `Practice Complete! All 19 coins cleared (${practiceScore} pts)!`
        : note,
      shotCount: state.shotCount + 1,
    };
  }

  // 3-Player Competitive Carrom (each player scores +1 per coin pocketed & +3 for covering Queen)
  if (state.mode === '3p') {
    if (strikerFouled) {
      noteParts.push(`${currentPlayer.name} pocketed the striker (Foul!)`);
      const returnable = nextCoins.find((c) => c.type !== 'q' && c.pocketed);
      if (returnable) {
        const spot = findClearCenterPosition(nextCoins, returnable.radius);
        returnable.pocketed = false;
        returnable.x = spot.x;
        returnable.y = spot.y;
        nextPlayerScores[currentPlayer.uid] = Math.max(0, (nextPlayerScores[currentPlayer.uid] || 0) - 1);
        noteParts.push('1 coin returned to center (-1 pt)');
      }
      if (queenPocketedNow || (queenState === 'pending_cover' && queenPendingUid === currentPlayer.uid)) {
        const queen = nextCoins.find((c) => c.type === 'q');
        if (queen) {
          const qSpot = findClearCenterPosition(nextCoins, queen.radius);
          queen.pocketed = false;
          queen.x = qSpot.x;
          queen.y = qSpot.y;
        }
        queenState = 'on_board';
        queenPendingTeam = null;
        queenPendingUid = null;
      }
    } else {
      if (queenState === 'pending_cover' && queenPendingUid === currentPlayer.uid) {
        if (anyNonQueenPocketed.length > 0) {
          queenState = shooterTeam === 'w' ? 'covered_w' : 'covered_b';
          queenPendingTeam = null;
          queenPendingUid = null;
          queenCoveredByUid = currentPlayer.uid;
          nextPlayerScores[currentPlayer.uid] = (nextPlayerScores[currentPlayer.uid] || 0) + 3;
          keepTurn = true;
          noteParts.push(`${currentPlayer.name} covered the Red Queen (+3 pts)!`);
        } else {
          const queen = nextCoins.find((c) => c.type === 'q');
          if (queen) {
            const qSpot = findClearCenterPosition(nextCoins, queen.radius);
            queen.pocketed = false;
            queen.x = qSpot.x;
            queen.y = qSpot.y;
          }
          queenState = 'on_board';
          queenPendingTeam = null;
          queenPendingUid = null;
          noteParts.push('Queen not covered — returned to board');
        }
      }

      if (queenPocketedNow) {
        if (anyNonQueenPocketed.length > 0) {
          queenState = shooterTeam === 'w' ? 'covered_w' : 'covered_b';
          queenPendingTeam = null;
          queenPendingUid = null;
          queenCoveredByUid = currentPlayer.uid;
          nextPlayerScores[currentPlayer.uid] = (nextPlayerScores[currentPlayer.uid] || 0) + 3;
          keepTurn = true;
          noteParts.push(`${currentPlayer.name} pocketed & covered the Red Queen (+3 pts)!`);
        } else {
          queenState = 'pending_cover';
          queenPendingTeam = shooterTeam;
          queenPendingUid = currentPlayer.uid;
          keepTurn = true;
          noteParts.push(`${currentPlayer.name} pocketed the Red Queen! Sink any coin next to cover it.`);
        }
      }

      if (anyNonQueenPocketed.length > 0) {
        nextPlayerScores[currentPlayer.uid] =
          (nextPlayerScores[currentPlayer.uid] || 0) + anyNonQueenPocketed.length;
        keepTurn = true;
        noteParts.push(
          `${currentPlayer.name} pocketed ${anyNonQueenPocketed.length} coin${anyNonQueenPocketed.length > 1 ? 's' : ''} (+${anyNonQueenPocketed.length} pt${anyNonQueenPocketed.length > 1 ? 's' : ''})!`
        );
      }
    }

    if (noteParts.length === 0) {
      noteParts.push(`${currentPlayer.name} took a shot.`);
    }

    const remainingBoardCoins = nextCoins.filter((c) => c.type !== 'q' && !c.pocketed).length;
    const allCleared =
      remainingBoardCoins === 0 && queenState !== 'on_board' && queenState !== 'pending_cover';

    let status: CarromGameState['status'] = allCleared ? 'won' : 'active';
    let winnerUid: string | undefined = undefined;
    let winnerTeam: CarromTeam | undefined = undefined;

    if (status === 'won') {
      const sorted = [...state.players].sort(
        (a, b) => (nextPlayerScores[b.uid] || 0) - (nextPlayerScores[a.uid] || 0)
      );
      const champ = sorted[0] || currentPlayer;
      winnerUid = champ.uid;
      winnerTeam = champ.team;
      noteParts = [
        `${champ.name} WON the 3-Player Carrom match (${nextPlayerScores[champ.uid] || 0} pts)!`,
      ];
    }

    let nextPlayerIndex = state.activePlayerIndex;
    if (status === 'active' && !keepTurn) {
      nextPlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
    }

    const nextTeam =
      status === 'won'
        ? winnerTeam || shooterTeam
        : state.players[nextPlayerIndex]?.team || oppTeam;

    const remW = nextCoins.filter((c) => c.type === 'w' && !c.pocketed).length;
    const remB = nextCoins.filter((c) => c.type === 'b' && !c.pocketed).length;

    return {
      ...state,
      coins: nextCoins,
      activePlayerIndex: nextPlayerIndex,
      turnTeam: nextTeam,
      queenState,
      queenPendingTeam,
      queenPendingUid,
      queenCoveredByUid,
      scoreW: 9 - remW + (queenState === 'covered_w' ? 3 : 0),
      scoreB: 9 - remB + (queenState === 'covered_b' ? 3 : 0),
      playerScores: nextPlayerScores,
      status,
      winnerTeam,
      winnerUid,
      lastAction: noteParts.join(' '),
      shotCount: state.shotCount + 1,
    };
  }

  // Standard 2-Player Competitive Carrom (White vs Black)
  if (strikerFouled) {
    noteParts.push(`${currentPlayer.name} pocketed the striker (Foul!)`);
    const returnable = nextCoins.find((c) => c.type === shooterTeam && c.pocketed);
    if (returnable) {
      const spot = findClearCenterPosition(nextCoins, returnable.radius);
      returnable.pocketed = false;
      returnable.x = spot.x;
      returnable.y = spot.y;
      noteParts.push('1 coin returned to center');
    }
    if (queenPocketedNow || (queenState === 'pending_cover' && queenPendingTeam === shooterTeam)) {
      const queen = nextCoins.find((c) => c.type === 'q');
      if (queen) {
        const qSpot = findClearCenterPosition(nextCoins, queen.radius);
        queen.pocketed = false;
        queen.x = qSpot.x;
        queen.y = qSpot.y;
      }
      queenState = 'on_board';
      queenPendingTeam = null;
      queenPendingUid = null;
    }
  } else {
    if (queenState === 'pending_cover' && queenPendingTeam === shooterTeam) {
      if (ownPocketed.length > 0) {
        queenState = shooterTeam === 'w' ? 'covered_w' : 'covered_b';
        queenPendingTeam = null;
        queenPendingUid = null;
        queenCoveredByUid = currentPlayer.uid;
        keepTurn = true;
        noteParts.push(`${currentPlayer.name} covered the Red Queen (+3 pts)!`);
      } else {
        const queen = nextCoins.find((c) => c.type === 'q');
        if (queen) {
          const qSpot = findClearCenterPosition(nextCoins, queen.radius);
          queen.pocketed = false;
          queen.x = qSpot.x;
          queen.y = qSpot.y;
        }
        queenState = 'on_board';
        queenPendingTeam = null;
        queenPendingUid = null;
        noteParts.push('Queen not covered — returned to board');
      }
    }

    if (queenPocketedNow) {
      if (ownPocketed.length > 0) {
        queenState = shooterTeam === 'w' ? 'covered_w' : 'covered_b';
        queenPendingTeam = null;
        queenPendingUid = null;
        queenCoveredByUid = currentPlayer.uid;
        keepTurn = true;
        noteParts.push(`${currentPlayer.name} pocketed & covered the Red Queen (+3 pts)!`);
      } else {
        queenState = 'pending_cover';
        queenPendingTeam = shooterTeam;
        queenPendingUid = currentPlayer.uid;
        keepTurn = true;
        noteParts.push(`${currentPlayer.name} pocketed the Red Queen! Sink an own coin next to cover it.`);
      }
    } else if (ownPocketed.length > 0) {
      keepTurn = true;
      noteParts.push(
        `${currentPlayer.name} pocketed ${ownPocketed.length} ${shooterTeam === 'w' ? 'White' : 'Black'} coin${ownPocketed.length > 1 ? 's' : ''}!`
      );
    }
  }

  if (noteParts.length === 0) {
    noteParts.push(`${currentPlayer.name} took a shot.`);
  }

  const remainingW = nextCoins.filter((c) => c.type === 'w' && !c.pocketed).length;
  const remainingB = nextCoins.filter((c) => c.type === 'b' && !c.pocketed).length;

  const scoreW = 9 - remainingW + (queenState === 'covered_w' ? 3 : 0);
  const scoreB = 9 - remainingB + (queenState === 'covered_b' ? 3 : 0);
  state.players.forEach((p) => {
    nextPlayerScores[p.uid] = p.team === 'w' ? scoreW : scoreB;
  });

  let status: CarromGameState['status'] = 'active';
  let winnerTeam: CarromTeam | undefined = undefined;
  let winnerUid: string | undefined = undefined;

  if (remainingW === 0 && remainingB > 0) {
    status = 'won';
    winnerTeam = 'w';
  } else if (remainingB === 0 && remainingW > 0) {
    status = 'won';
    winnerTeam = 'b';
  } else if (remainingW === 0 && remainingB === 0) {
    status = 'won';
    winnerTeam = scoreW >= scoreB ? 'w' : 'b';
  }

  if (status === 'won' && winnerTeam) {
    winnerUid = state.players.find((p) => p.team === winnerTeam)?.uid;
  }

  let nextPlayerIndex = state.activePlayerIndex;
  if (status === 'active' && !keepTurn) {
    nextPlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  }

  const nextTeam =
    status === 'won'
      ? winnerTeam || shooterTeam
      : state.players[nextPlayerIndex]?.team || oppTeam;

  if (status === 'won') {
    noteParts = [
      `${winnerTeam === 'w' ? 'White' : 'Black'} Team cleared all coins and WON (${scoreW} - ${scoreB})!`,
    ];
  }

  return {
    ...state,
    coins: nextCoins,
    activePlayerIndex: nextPlayerIndex,
    turnTeam: nextTeam,
    queenState,
    queenPendingTeam,
    queenPendingUid,
    queenCoveredByUid,
    scoreW,
    scoreB,
    playerScores: nextPlayerScores,
    status,
    winnerTeam,
    winnerUid,
    lastAction: noteParts.join(' '),
    shotCount: state.shotCount + 1,
  };
}

/**
 * Generates an accurate AI bot aim + power shot from any of the 4 board edges (`south | west | north | east`).
 */
export function computeBotCarromShot(
  state: CarromGameState,
  seatOrSide: 0 | 1 | 2 | CarromSide,
  botTeam: CarromTeam
): { sliderPos: number; strikerX: number; strikerY: number; vx: number; vy: number } {
  const side: CarromSide =
    typeof seatOrSide === 'string'
      ? seatOrSide
      : getSideForPlayer({ seat: seatOrSide }, state.players.length);

  const baselineInfo = getBaselineCoordsForSide(side, CARROM_BOARD_SIZE / 2);
  const allowAnyColor = state.mode === '3p' || state.mode === 'practice';

  const targets = state.coins.filter(
    (c) =>
      !c.pocketed &&
      (allowAnyColor ? c.type !== 'q' : c.type === botTeam || (state.queenState === 'on_board' && c.type === 'q'))
  );

  if (targets.length === 0) {
    const rad = (baselineInfo.defaultAngleDeg * Math.PI) / 180;
    return {
      sliderPos: CARROM_BOARD_SIZE / 2,
      strikerX: baselineInfo.x,
      strikerY: baselineInfo.y,
      vx: Math.cos(rad) * 980,
      vy: Math.sin(rad) * 980,
    };
  }

  let bestScore = -Infinity;
  const radDefault = (baselineInfo.defaultAngleDeg * Math.PI) / 180;
  let bestShot = {
    sliderPos: CARROM_BOARD_SIZE / 2,
    strikerX: baselineInfo.x,
    strikerY: baselineInfo.y,
    vx: Math.cos(radDefault) * 1100,
    vy: Math.sin(radDefault) * 1100,
  };

  const posCandidates = [200, 275, 350, 425, 500];

  for (const coin of targets) {
    for (const pocket of CARROM_POCKETS) {
      const tx = pocket.x - coin.x;
      const ty = pocket.y - coin.y;
      const tDist = Math.max(1, Math.hypot(tx, ty));
      const ux = tx / tDist;
      const uy = ty / tDist;

      const ghostX = coin.x - ux * (coin.radius + CARROM_STRIKER_RADIUS);
      const ghostY = coin.y - uy * (coin.radius + CARROM_STRIKER_RADIUS);

      for (const candidatePos of posCandidates) {
        const origin = getBaselineCoordsForSide(side, candidatePos);
        const sxVec = ghostX - origin.x;
        const syVec = ghostY - origin.y;
        const sDist = Math.max(1, Math.hypot(sxVec, syVec));
        const sux = sxVec / sDist;
        const suy = syVec / sDist;

        const alignment = ux * sux + uy * suy;
        if (alignment < 0.32) continue;

        const queenBonus = coin.type === 'q' ? 0.15 : 0;
        const distPenalty = tDist / 1200 + sDist / 1400;
        const score = alignment + queenBonus - distPenalty;

        if (score > bestScore) {
          bestScore = score;
          const speed = Math.min(1380, Math.max(820, 740 + sDist * 0.85));
          bestShot = {
            sliderPos: candidatePos,
            strikerX: origin.x,
            strikerY: origin.y,
            vx: sux * speed,
            vy: suy * speed,
          };
        }
      }
    }
  }

  if (bestScore === -Infinity) {
    const t = targets[0];
    const origin = getBaselineCoordsForSide(side, CARROM_BOARD_SIZE / 2);
    const dx = t.x - origin.x;
    const dy = t.y - origin.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    return {
      sliderPos: CARROM_BOARD_SIZE / 2,
      strikerX: origin.x,
      strikerY: origin.y,
      vx: (dx / len) * 1100,
      vy: (dy / len) * 1100,
    };
  }

  return bestShot;
}
