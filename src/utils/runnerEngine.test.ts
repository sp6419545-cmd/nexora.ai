import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RUNNER_GROUND_Y,
  type RunnerState,
  createInitialRunnerState,
  getDailyChallengeConfig,
  getRunnerPlayerHitbox,
  stepRunnerSimulation,
  triggerRunnerJump,
  triggerRunnerSlide,
} from './runnerEngine';

test('triggerRunnerJump supports jump and double-jump then clamps landing at ground', () => {
  let state: RunnerState = { ...createInitialRunnerState('classic', '2026-11-23'), status: 'playing' };
  state = triggerRunnerJump(state);
  assert.equal(state.jumpsRemaining, 1);
  assert.equal(state.isGrounded, false);

  const step1 = stepRunnerSimulation(state, 0.05);
  state = step1.state;
  assert.ok(state.playerY < RUNNER_GROUND_Y);

  // Double jump mid-air
  state = triggerRunnerJump(state);
  assert.equal(state.jumpsRemaining, 0);

  // Third jump ignored mid-air
  const ignored = triggerRunnerJump(state);
  assert.equal(ignored.jumpsRemaining, 0);

  // Step until landed
  for (let i = 0; i < 60; i++) {
    state = stepRunnerSimulation(state, 0.03).state;
  }
  assert.equal(state.playerY, RUNNER_GROUND_Y);
  assert.equal(state.isGrounded, true);
  assert.equal(state.jumpsRemaining, 2);
});

test('triggerRunnerSlide shrinks player hitbox height to pass under high_drone', () => {
  let state: RunnerState = { ...createInitialRunnerState('classic', '2026-11-23'), status: 'playing' };
  const standingHb = getRunnerPlayerHitbox(state);
  state = triggerRunnerSlide(state);
  const slidingHb = getRunnerPlayerHitbox(state);
  assert.ok(slidingHb.height < standingHb.height);
});

test('shield absorbs obstacle collision without ending run, whereas unshielded triggers gameover', () => {
  const base = createInitialRunnerState('classic', '2026-11-23');
  const obs = {
    id: 99,
    kind: 'low_barrier' as const,
    x: base.playerX - 10,
    y: RUNNER_GROUND_Y - 48,
    width: 34,
    height: 48,
    passed: false,
  };

  // With shield active
  const shielded = { ...base, status: 'playing' as const, shieldActive: true, obstacles: [obs] };
  const res1 = stepRunnerSimulation(shielded, 0.016);
  assert.equal(res1.shieldUsedNow, true);
  assert.equal(res1.crashedNow, false);
  assert.equal(res1.state.status, 'playing');
  assert.equal(res1.state.shieldActive, false);

  // Without shield
  const vulnerable = { ...base, status: 'playing' as const, shieldActive: false, obstacles: [{ ...obs }] };
  const res2 = stepRunnerSimulation(vulnerable, 0.016);
  assert.equal(res2.crashedNow, true);
  assert.equal(res2.state.status, 'gameover');
});

test('daily challenge config is deterministic per date and bot race advances botDistanceMeters', () => {
  const c1 = getDailyChallengeConfig('2026-11-23');
  const c2 = getDailyChallengeConfig('2026-11-23');
  assert.deepEqual(c1, c2);

  let state: RunnerState = { ...createInitialRunnerState('bot_race', '2026-11-23'), status: 'playing' };
  state = stepRunnerSimulation(state, 0.5).state;
  assert.ok(state.botDistanceMeters > 0);
  assert.ok(state.distanceMeters > 0);
});
