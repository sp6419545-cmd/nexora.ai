import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLapProgress,
  createInitialRacerState,
  generateTrackItems,
  getCheckpointDistances,
  getRoadCenterOffset,
  stepAiBotRacer,
  stepCarSimulation,
  triggerManualNitro,
} from './racingEngine.ts';

describe('Racing Engine Upgrades', () => {
  it('computes deterministic curved track offsets that stay centered on start grid', () => {
    const startOffset = getRoadCenterOffset(0, 'coastal', 104729);
    assert.equal(startOffset, 0);

    const midA = getRoadCenterOffset(250, 'hairpin', 555111);
    const midB = getRoadCenterOffset(250, 'hairpin', 555111);
    assert.equal(midA, midB);
    assert.ok(Math.abs(midA) > 1);
  });

  it('triggers manual nitro boost and consumes charge properly', () => {
    const base = createInitialRacerState(
      {
        uid: 'u1',
        name: 'Driver',
        avatar: '',
        color: 'crimson',
        seat: 0,
        isReady: true,
        joinedAtMs: 1000,
      },
      1000
    );

    const { nextCar, activated } = triggerManualNitro(base, 2000);
    assert.equal(activated, true);
    assert.equal(nextCar.nitroCharge, 50);
    assert.ok(nextCar.boostUntilMs > 2000);

    const second = triggerManualNitro(nextCar, 2100);
    assert.equal(second.activated, false);
  });

  it('calculates checkpoints and multi-lap progress cleanly', () => {
    const cps = getCheckpointDistances(1600, 2);
    assert.equal(cps.length, 4);
    assert.ok(cps[0] > 0 && cps[3] < 1600);

    const lap1 = computeLapProgress(400, 1600, 2);
    assert.equal(lap1.currentLap, 1);
    assert.equal(lap1.lapPct, 50);

    const lap2 = computeLapProgress(1200, 1600, 2);
    assert.equal(lap2.currentLap, 2);
    assert.equal(lap2.lapPct, 50);
  });

  it('moves AI bot racers forward and respects total track finish line', () => {
    const bot = createInitialRacerState(
      {
        uid: 'bot_1',
        name: 'TurboBot',
        avatar: '',
        color: 'cobalt',
        seat: 1,
        isReady: true,
        joinedAtMs: 1000,
        isBot: true,
      },
      1000
    );
    const items = generateTrackItems(123456, 800, 'medium');
    const col = new Set<string>();
    const hits = new Set<string>();

    let current = bot;
    for (let i = 0; i < 40; i++) {
      current = stepAiBotRacer({
        bot: current,
        trackItems: items,
        botCollectedIds: col,
        botHitIds: hits,
        difficulty: 'medium',
        dt: 0.05,
        nowMs: 2000 + i * 50,
        totalDistance: 800,
      });
    }
    assert.ok(current.distance > 10);

    // Step player once with nitro
    const { events } = stepCarSimulation({
      car: current,
      input: { left: false, right: false, up: true, down: false, nitro: true },
      trackItems: items,
      collectedIds: new Set(),
      hitIds: new Set(),
      dt: 0.04,
      nowMs: 5000,
      totalDistance: 800,
    });
    assert.equal(events.triggeredNitro, true);
  });
});
