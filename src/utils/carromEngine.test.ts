import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARROM_BASELINE_X_LEFT,
  CARROM_BASELINE_X_RIGHT,
  CARROM_BASELINE_Y_BOTTOM,
  CARROM_BASELINE_Y_TOP,
  CARROM_POCKETS,
  computeBotCarromShot,
  createInitialCarromCoins,
  createStrikerForSeat,
  createStrikerForSide,
  evaluateCarromShotResult,
  getBaselineCoordsForSide,
  getSideSequenceStartingAt,
  stepCarromPhysics,
  type CarromGameState,
  type CarromPlayer,
} from './carromEngine';

const PLAYERS_2P: CarromPlayer[] = [
  { uid: 'u1', name: 'White Player', avatar: '', team: 'w', seat: 0, side: 'south', isComputer: false },
  { uid: 'u2', name: 'Black Player', avatar: '', team: 'b', seat: 1, side: 'north', isComputer: true },
];

test('createInitialCarromCoins sets 19 coins (9 white, 9 black, 1 red queen)', () => {
  const coins = createInitialCarromCoins();
  assert.equal(coins.length, 19);
  assert.equal(coins.filter((c) => c.type === 'w').length, 9);
  assert.equal(coins.filter((c) => c.type === 'b').length, 9);
  assert.equal(coins.filter((c) => c.type === 'q').length, 1);
});

test('getSideSequenceStartingAt rotates clockwise and supports 2P/3P edge seating', () => {
  assert.deepEqual(getSideSequenceStartingAt('south', 2), ['south', 'north']);
  assert.deepEqual(getSideSequenceStartingAt('east', 2), ['east', 'west']);
  assert.deepEqual(getSideSequenceStartingAt('south', 3), ['south', 'west', 'north']);
  assert.deepEqual(getSideSequenceStartingAt('west', 3), ['west', 'north', 'east']);
});

test('createStrikerForSide aligns horizontal and vertical baselines accurately across all 4 board edges', () => {
  const south = createStrikerForSide('south', 350);
  const north = createStrikerForSide('north', 350);
  const west = createStrikerForSide('west', 350);
  const east = createStrikerForSide('east', 350);

  assert.equal(south.y, CARROM_BASELINE_Y_BOTTOM);
  assert.equal(north.y, CARROM_BASELINE_Y_TOP);
  assert.equal(west.x, CARROM_BASELINE_X_LEFT);
  assert.equal(east.x, CARROM_BASELINE_X_RIGHT);

  assert.equal(getBaselineCoordsForSide('west', 100).y, 148);
  assert.equal(getBaselineCoordsForSide('east', 900).y, 552);
});

test('stepCarromPhysics detects corner pocketing and striker wall rebound', () => {
  const coins = createInitialCarromCoins();
  coins[1].x = CARROM_POCKETS[0].x + 25;
  coins[1].y = CARROM_POCKETS[0].y + 25;
  coins[1].vx = -600;
  coins[1].vy = -600;

  let striker = createStrikerForSeat(0, 350, 'south');
  striker.vx = 0;
  striker.vy = -500;

  let pocketed: string[] = [];
  let workingCoins = coins;
  for (let i = 0; i < 15; i++) {
    const res = stepCarromPhysics(workingCoins, striker, 1 / 60);
    workingCoins = res.coins;
    striker = res.striker;
    pocketed = pocketed.concat(res.newlyPocketedIds);
  }

  assert.ok(pocketed.includes(coins[1].id));
  assert.equal(workingCoins[1].pocketed, true);
});

test('evaluateCarromShotResult enforces Queen pending cover & bonus points in 2P', () => {
  const coins = createInitialCarromCoins();
  const queen = coins.find((c) => c.type === 'q')!;
  queen.pocketed = true;

  const baseState: CarromGameState = {
    mode: '2p',
    players: PLAYERS_2P,
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins,
    queenState: 'on_board',
    queenPendingTeam: null,
    scoreW: 0,
    scoreB: 0,
    status: 'active',
    lastAction: 'Break',
    shotCount: 0,
  };

  const afterQueen = evaluateCarromShotResult(baseState, coins, [queen.id], false);
  assert.equal(afterQueen.queenState, 'pending_cover');
  assert.equal(afterQueen.queenPendingTeam, 'w');
  assert.equal(afterQueen.activePlayerIndex, 0);

  const whiteCoin = afterQueen.coins.find((c) => c.type === 'w')!;
  const updatedCoins = afterQueen.coins.map((c) =>
    c.id === whiteCoin.id ? { ...c, pocketed: true } : c
  );
  const afterCover = evaluateCarromShotResult(afterQueen, updatedCoins, [whiteCoin.id], false);
  assert.equal(afterCover.queenState, 'covered_w');
  assert.equal(afterCover.scoreW, 4);
  assert.equal(afterCover.activePlayerIndex, 0);
});

test('evaluateCarromShotResult returns a coin on striker foul and rotates turn', () => {
  const coins = createInitialCarromCoins();
  coins[1].pocketed = true;

  const state: CarromGameState = {
    mode: '2p',
    players: PLAYERS_2P,
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins,
    queenState: 'on_board',
    queenPendingTeam: null,
    scoreW: 1,
    scoreB: 0,
    status: 'active',
    lastAction: 'Active',
    shotCount: 1,
  };

  const next = evaluateCarromShotResult(state, coins, [], true);
  assert.equal(next.scoreW, 0);
  assert.equal(next.activePlayerIndex, 1);
  assert.equal(next.turnTeam, 'b');
});

test('computeBotCarromShot returns valid finite baseline position and velocity vector for all 4 sides', () => {
  const coins = createInitialCarromCoins();
  const state: CarromGameState = {
    mode: '3p',
    players: PLAYERS_2P,
    activePlayerIndex: 1,
    turnTeam: 'b',
    coins,
    queenState: 'on_board',
    queenPendingTeam: null,
    scoreW: 0,
    scoreB: 0,
    status: 'active',
    lastAction: 'Bot turn',
    shotCount: 2,
  };

  for (const side of ['south', 'west', 'north', 'east'] as const) {
    const shot = computeBotCarromShot(state, side, 'b');
    assert.ok(Number.isFinite(shot.sliderPos));
    assert.ok(Number.isFinite(shot.vx));
    assert.ok(Number.isFinite(shot.vy));
    assert.ok(Math.hypot(shot.vx, shot.vy) > 500);
  }
});

test('practice mode retains seat 0 turn, covers Queen with any coin, and wins when all 19 coins are cleared', () => {
  const coins = createInitialCarromCoins();
  const queen = coins.find((c) => c.type === 'q')!;
  queen.pocketed = true;

  const practiceBase: CarromGameState = {
    mode: 'practice',
    players: [{ uid: 'u1', name: 'Solo Scholar', avatar: '', team: 'w', seat: 0, side: 'south', isComputer: false }],
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins,
    queenState: 'on_board',
    queenPendingTeam: null,
    scoreW: 0,
    scoreB: 0,
    status: 'active',
    lastAction: 'Practice started',
    shotCount: 0,
  };

  const afterQueen = evaluateCarromShotResult(practiceBase, coins, [queen.id], false);
  assert.equal(afterQueen.activePlayerIndex, 0);
  assert.equal(afterQueen.queenState, 'pending_cover');

  const blackCoin = afterQueen.coins.find((c) => c.type === 'b')!;
  const afterBlackUpdate = afterQueen.coins.map((c) => (c.id === blackCoin.id ? { ...c, pocketed: true } : c));
  const afterCover = evaluateCarromShotResult(afterQueen, afterBlackUpdate, [blackCoin.id], false);
  assert.equal(afterCover.queenState, 'covered_w');
  assert.equal(afterCover.scoreW, 4);

  const clearedCoins = afterCover.coins.map((c) => ({ ...c, pocketed: true }));
  const finalState = evaluateCarromShotResult(afterCover, clearedCoins, ['w_0'], false);
  assert.equal(finalState.status, 'won');
  assert.equal(finalState.winnerTeam, 'w');
});

test('3P Carrom rotates strictly clockwise across seats 0 -> 1 -> 2 -> 0 and awards per-player points', () => {
  const players3p: CarromPlayer[] = [
    { uid: 'p0', name: 'S0', avatar: '', team: 'w', seat: 0, side: 'south', isComputer: false },
    { uid: 'p1', name: 'S1', avatar: '', team: 'b', seat: 1, side: 'west', isComputer: false },
    { uid: 'p2', name: 'S2', avatar: '', team: 'w', seat: 2, side: 'north', isComputer: false },
  ];
  let state: CarromGameState = {
    mode: '3p',
    players: players3p,
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins: createInitialCarromCoins(),
    queenState: 'on_board',
    queenPendingTeam: null,
    scoreW: 0,
    scoreB: 0,
    playerScores: { p0: 0, p1: 0, p2: 0 },
    status: 'active',
    lastAction: 'Break',
    shotCount: 0,
  };

  // Dry shot rotates 0 -> 1 -> 2 -> 0
  state = evaluateCarromShotResult(state, state.coins, [], false);
  assert.equal(state.activePlayerIndex, 1);

  // Player 1 sinks coin w_0 -> gains +1 point & keeps turn
  const w0 = state.coins.find((c) => c.id === 'w_0')!;
  const coinsAfterHit = state.coins.map((c) => (c.id === w0.id ? { ...c, pocketed: true } : c));
  state = evaluateCarromShotResult(state, coinsAfterHit, [w0.id], false);
  assert.equal(state.activePlayerIndex, 1);
  assert.equal(state.playerScores?.p1, 1);

  // Dry shot rotates 1 -> 2
  state = evaluateCarromShotResult(state, state.coins, [], false);
  assert.equal(state.activePlayerIndex, 2);

  // Dry shot rotates 2 -> 0
  state = evaluateCarromShotResult(state, state.coins, [], false);
  assert.equal(state.activePlayerIndex, 0);
});
