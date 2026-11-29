import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTournamentBracket,
  createFootballMatchState,
  createTournamentBracket,
  EMPTY_FOOTBALL_INPUT,
  FOOTBALL_SPECIAL_CHALLENGES,
  FootballSimEvent,
  getFootballDailyMissions,
  getFootballWeeklyMissions,
  stepFootballEngine,
  triggerRefereePass,
} from './footballEngine.ts';

test('creates proper player counts and pitch specs across 1v1, 2v2, 3v3, 5v5, and 11v11', () => {
  const f1 = createFootballMatchState({ mode: 'quick_match', format: '1v1', difficulty: 'easy' });
  const f2 = createFootballMatchState({ mode: 'quick_match', format: '2v2', difficulty: 'medium' });
  const f3 = createFootballMatchState({ mode: 'quick_match', format: '3v3', difficulty: 'hard' });
  const f5 = createFootballMatchState({ mode: 'quick_match', format: '5v5', difficulty: 'expert' });
  const f11 = createFootballMatchState({ mode: 'quick_match', format: '11v11', difficulty: 'medium' });

  assert.equal(f1.players.length, 2);
  assert.equal(f2.players.length, 4);
  assert.equal(f3.players.length, 6);
  assert.equal(f5.players.length, 10);
  assert.equal(f11.players.length, 22);
  assert.equal(f11.players.filter((p) => p.team === 'A').length, 11);
  assert.equal(f11.players.filter((p) => p.team === 'B').length, 11);
  assert.ok(
    f11.pitch.length > f5.pitch.length &&
      f5.pitch.length > f3.pitch.length &&
      f3.pitch.length > f2.pitch.length &&
      f2.pitch.length > f1.pitch.length
  );
});

test('handles sprinting stamina, jump kinematics, and slide tackle transitions', () => {
  const state = createFootballMatchState({
    mode: 'bot_match',
    format: '2v2',
    difficulty: 'medium',
  });
  const p1 = state.players.find((p) => p.id === state.activeP1Id)!;
  state.ball.x = 7.5;
  state.ball.z = 7.5;
  const startZ = p1.z;

  for (let i = 0; i < 20; i++) {
    stepFootballEngine(state, 0.03, {
      ...EMPTY_FOOTBALL_INPUT,
      moveZ: 1,
      sprint: true,
    });
  }
  assert.ok(p1.z > startZ + 1.5, 'Player should advance along +Z when sprinting');
  assert.ok(p1.stamina < 100, 'Sprinting should drain stamina');
  assert.equal(p1.animState, 'sprint');

  stepFootballEngine(state, 0.03, {
    ...EMPTY_FOOTBALL_INPUT,
    jumpPressed: true,
  });
  assert.ok(p1.y > 0 && p1.vy > 0, 'Jumping should elevate player above pitch');

  p1.y = 0;
  p1.vy = 0;
  const events = stepFootballEngine(state, 0.03, {
    ...EMPTY_FOOTBALL_INPUT,
    moveZ: 1,
    tacklePressed: true,
  });
  assert.ok(
    events.some((e) => e.type === 'slide' || e.type === 'tackle'),
    'Tackle input should emit slide or tackle event'
  );
});

test('detects goal scoring, updates stats, and triggers goal_celebration phase', () => {
  const state = createFootballMatchState({
    mode: 'quick_match',
    format: '1v1',
    difficulty: 'easy',
  });
  const p1 = state.players.find((p) => p.id === 'A_0')!;
  p1.x = 0;
  p1.z = state.pitch.length / 2 - 2.4;
  p1.hasBall = true;
  state.ball.x = 0;
  state.ball.z = state.pitch.length / 2 - 1.9;
  state.ball.y = state.ball.radius;

  // Release a shot directly toward +Z goal mouth
  const kickEvents = stepFootballEngine(state, 0.02, {
    ...EMPTY_FOOTBALL_INPUT,
    moveZ: 1,
    shootReleased: true,
    shootChargeRatio: 0.9,
  });
  assert.ok(kickEvents.some((e) => e.type === 'power_kick'));

  let goalDetected = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepFootballEngine(state, 0.02, EMPTY_FOOTBALL_INPUT);
    if (ev.some((e) => e.type === 'goal')) {
      goalDetected = true;
      break;
    }
  }
  assert.equal(goalDetected, true);
  assert.equal(state.scoreA, 1);
  assert.equal(state.phase, 'goal_celebration');
  assert.equal(state.stats.teamAPowerGoalCount, 1);
});

test('goalpost collision emits post_hit event and rebounds ball', () => {
  const state = createFootballMatchState({
    mode: 'quick_match',
    format: '1v1',
    difficulty: 'easy',
  });
  const postX = state.pitch.goalWidth / 2;
  const goalZ = state.pitch.length / 2;
  state.ball.x = postX;
  state.ball.z = goalZ - 0.34;
  state.ball.y = 0.8;
  state.ball.vx = 0;
  state.ball.vz = 15;

  const events = stepFootballEngine(state, 0.02, EMPTY_FOOTBALL_INPUT);
  assert.ok(events.some((e) => e.type === 'post_hit'));
  assert.ok(state.ball.vz < 0, 'Ball should rebound backward off goalpost');
});

test('triggers halftime at 50% duration and advances to period 2', () => {
  const state = createFootballMatchState({
    mode: 'quick_match',
    format: '5v5',
    difficulty: 'medium',
    matchDurationSec: 60,
  });
  assert.equal(state.period, 1);
  state.elapsedSec = 29.98;
  const htEvents = stepFootballEngine(state, 0.04, EMPTY_FOOTBALL_INPUT);
  assert.equal(state.phase, 'halftime');
  assert.equal(state.restartLabel, 'HALF TIME');
  assert.ok(htEvents.some((e) => e.type === 'whistle_halftime'));

  // Advance through halftime break into 2nd half
  for (let i = 0; i < 60; i++) {
    stepFootballEngine(state, 0.04, EMPTY_FOOTBALL_INPUT);
  }
  assert.equal(state.period, 2);
  assert.equal(state.phase, 'playing');
});

test('detects reckless foul and offside free kick restarts', () => {
  // 1) Foul free kick when tackling opponent without winning the ball
  const foulState = createFootballMatchState({
    mode: 'quick_match',
    format: '3v3',
    difficulty: 'medium',
  });
  const p1 = foulState.players.find((p) => p.id === foulState.activeP1Id)!;
  const opp = foulState.players.find((p) => p.team === 'B' && p.role !== 'gk')!;
  p1.x = 0;
  p1.z = 0;
  p1.yaw = 0;
  opp.x = 0;
  opp.z = 0.85;
  foulState.ball.x = 8;
  foulState.ball.z = 8;

  const foulEv = stepFootballEngine(foulState, 0.02, {
    ...EMPTY_FOOTBALL_INPUT,
    moveZ: 1,
    tacklePressed: true,
  });
  assert.ok(foulEv.some((e) => e.type === 'foul'));
  assert.equal(foulState.phase, 'restart_pause');
  assert.equal(foulState.restartLabel, 'FOUL · FREE KICK');
  assert.equal(foulState.restartTeam, 'B');

  // 2) Offside detection when passing forward to an attacker beyond 2nd-last defender
  const offState = createFootballMatchState({
    mode: 'quick_match',
    format: '5v5',
    difficulty: 'easy',
  });
  const passer = offState.players.find((p) => p.id === 'A_0')!;
  const wing = offState.players.find((p) => p.id === 'A_1')!;
  passer.x = 0;
  passer.z = 2;
  passer.hasBall = true;
  offState.ball.x = 0;
  offState.ball.z = 2.4;

  // Move all Team B defenders deeper toward z=5 except GK at z=24, put wing ahead at z=16
  for (const bp of offState.players) {
    if (bp.team === 'B' && bp.role !== 'gk') {
      bp.z = 5;
      bp.x = -8;
    }
  }
  wing.x = 0;
  wing.z = 16;

  stepFootballEngine(offState, 0.02, {
    ...EMPTY_FOOTBALL_INPUT,
    moveZ: 1,
    passPressed: true,
  });
  assert.ok(offState.offsideTrack?.offsidePlayerIds.includes('A_1'));

  // Simulate wing touching the ball while flagged offside
  offState.ball.x = wing.x;
  offState.ball.z = wing.z;
  offState.ball.y = 0.28;
  const offEv = stepFootballEngine(offState, 0.02, EMPTY_FOOTBALL_INPUT);
  assert.ok(offEv.some((e) => e.type === 'offside'));
  assert.equal(offState.phase, 'restart_pause');
  assert.equal(offState.restartLabel, 'OFFSIDE · FREE KICK');
  assert.equal(offState.restartTeam, 'B');
});

test('tournament bracket progression and daily/weekly/special missions count checks', () => {
  let bracket = createTournamentBracket('NEXORA Strikers');
  assert.equal(bracket.length, 7);

  const qf = advanceTournamentBracket(bracket, 'QF', 3, 1, 'NEXORA Strikers');
  assert.equal(qf.nextRound, 'SF');
  const sf = advanceTournamentBracket(qf.nextBracket, 'SF', 2, 0, 'NEXORA Strikers');
  assert.equal(sf.nextRound, 'FINAL');
  const fin = advanceTournamentBracket(sf.nextBracket, 'FINAL', 4, 2, 'NEXORA Strikers');
  assert.equal(fin.nextRound, 'CHAMPION');

  assert.equal(getFootballDailyMissions('2026-11-24').length, 5);
  assert.equal(getFootballWeeklyMissions('2026-W47').length, 5);
  assert.equal(FOOTBALL_SPECIAL_CHALLENGES.length, 6);
});

test('supports 3 players choosing Team A/B with custom team and player names', () => {
  const state = createFootballMatchState({
    mode: 'local_3p',
    format: '3v3',
    difficulty: 'medium',
    playerName: 'Aarav',
    player2Name: 'Riya',
    player3Name: 'Kabir',
    player1Team: 'B',
    player2Team: 'A',
    player3Team: 'B',
    teamAName: 'Blue Hawks',
    teamBName: 'Crimson Wolves',
    teamAPlayerNames: ['A. Captain', 'M. Mid'],
    teamBPlayerNames: ['B. Ace', 'K. Striker'],
  });

  assert.equal(state.teamAName, 'Blue Hawks');
  assert.equal(state.teamBName, 'Crimson Wolves');

  const p1 = state.players.find((p) => p.id === state.activeP1Id)!;
  const p2 = state.players.find((p) => p.id === state.activeP2Id)!;
  const p3 = state.players.find((p) => p.id === state.activeP3Id)!;

  assert.equal(p1.team, 'B');
  assert.equal(p1.name, 'Aarav');
  assert.equal(p2.team, 'A');
  assert.equal(p2.name, 'Riya');
  assert.equal(p3.team, 'B');
  assert.equal(p3.name, 'Kabir');

  const startX1 = p1.x;
  const startX2 = p2.x;
  const startZ3 = p3.z;

  for (let i = 0; i < 12; i++) {
    stepFootballEngine(
      state,
      0.03,
      { ...EMPTY_FOOTBALL_INPUT, moveX: 1 },
      { ...EMPTY_FOOTBALL_INPUT, moveX: -1 },
      { ...EMPTY_FOOTBALL_INPUT, moveZ: 1 }
    );
  }

  assert.ok(p1.x > startX1 + 0.5, 'P1 moves simultaneously');
  assert.ok(p2.x < startX2 - 0.5, 'P2 moves simultaneously');
  assert.ok(p3.z > startZ3 + 0.5, 'P3 moves simultaneously');
});

test('referee passes ball cleanly to players on either opposing team on command and on stall', () => {
  const state = createFootballMatchState({
    mode: 'local_3p',
    format: '3v3',
    difficulty: 'medium',
    playerName: 'Dev',
    player2Name: 'Neha',
    player3Name: 'Vikram',
  });

  // Pass explicitly to Team A
  const eventsA: FootballSimEvent[] = [];
  const resA = triggerRefereePass(state, 'A', eventsA);
  assert.equal(resA?.team, 'A');
  assert.ok(eventsA.some((e) => e.type === 'referee_pass' && e.team === 'A'));
  assert.equal(state.referee.lastRecipientTeam, 'A');
  assert.ok(Math.hypot(state.ball.vx, state.ball.vz) > 4.0, 'Referee pass gives ball clean velocity');

  // Alternate passes to Team B
  const eventsB: FootballSimEvent[] = [];
  const resB = triggerRefereePass(state, 'B', eventsB);
  assert.equal(resB?.team, 'B');
  assert.ok(eventsB.some((e) => e.type === 'referee_pass' && e.team === 'B'));
  assert.equal(state.referee.lastRecipientTeam, 'B');

  // Reset cooldown & simulate stalled ball so referee auto-triggers drop ball pass
  state.referee.passCooldown = 0;
  state.elapsedSec = 5.0;
  state.ball.vx = 0;
  state.ball.vz = 0;
  state.ball.x = 0;
  state.ball.z = 0;
  for (const p of state.players) {
    p.hasBall = false;
    p.x = p.team === 'A' ? -6 : 6;
    p.z = p.homeZ;
  }

  let autoRefPass = false;
  for (let i = 0; i < 120; i++) {
    state.ball.vx = 0;
    state.ball.vz = 0;
    const evs = stepFootballEngine(state, 0.04, EMPTY_FOOTBALL_INPUT);
    if (evs.some((e) => e.type === 'referee_pass')) {
      autoRefPass = true;
      break;
    }
  }
  assert.equal(autoRefPass, true, 'Referee should automatically pass when live ball stalls');
});

