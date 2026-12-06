import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeServerSideGameReward, getDailyGamingMissions } from './gamingRewards.ts';

describe('gamingRewards (Server-Verified XP & Coin Calculation)', () => {
  it('computes bounded XP and Coins for Racing wins and ignores absurd inputs', () => {
    const win = computeServerSideGameReward({
      game: 'racing',
      mode: 'online',
      rank: 1,
      totalRacers: 4,
      distanceMeters: 2400,
      lapsCompleted: 2,
      coinsCollected: 20,
      completedChallenge: false,
      durationSec: 65,
    });
    assert.ok(win.xpEarned >= 45 && win.xpEarned <= 95);
    assert.ok(win.coinsEarned >= 50 && win.coinsEarned <= 120);

    const inflated = computeServerSideGameReward({
      game: 'racing',
      mode: 'solo',
      rank: 1,
      totalRacers: 1,
      distanceMeters: 9999999,
      lapsCompleted: 999,
      coinsCollected: 999999,
      durationSec: 2,
    });
    assert.equal(inflated.xpEarned, 8);
    assert.equal(inflated.coinsEarned, 5);
  });

  it('computes bounded XP and Coins for Carrom 2P/3P and Endless Runner', () => {
    const carromWin = computeServerSideGameReward({
      game: 'carrom',
      mode: 'online_3p',
      won: true,
      playerScore: 140,
      queenCovered: true,
      durationSec: 180,
    });
    assert.ok(carromWin.xpEarned > 50 && carromWin.xpEarned <= 110);
    assert.ok(carromWin.coinsEarned > 70 && carromWin.coinsEarned <= 130);

    const runnerWin = computeServerSideGameReward({
      game: 'runner',
      mode: 'bot_race',
      score: 950,
      distanceMeters: 800,
      coinsCollected: 45,
      maxCombo: 12,
      beatBot: true,
      durationSec: 75,
    });
    assert.ok(runnerWin.xpEarned >= 40 && runnerWin.xpEarned <= 90);
    assert.ok(runnerWin.coinsEarned >= 55 && runnerWin.coinsEarned <= 140);
  });

  it('computes bounded XP and Coins for 3D Mini Football matches and tournaments', () => {
    const fbWin = computeServerSideGameReward({
      game: 'football',
      mode: 'tournament',
      format: '3v3',
      difficulty: 'hard',
      goalsScored: 4,
      goalsConceded: 1,
      passesCompleted: 12,
      tacklesWon: 4,
      won: true,
      tournamentWon: true,
      durationSec: 90,
    });
    assert.ok(fbWin.xpEarned >= 80 && fbWin.xpEarned <= 140);
    assert.ok(fbWin.coinsEarned >= 110 && fbWin.coinsEarned <= 200);
  });

  it('builds 3 daily gaming missions keyed by date', () => {
    const missions = getDailyGamingMissions('2026-11-23');
    assert.equal(missions.length, 3);
    assert.ok(missions.every((m) => m.id.includes('2026-11-23') && m.rewardCoins > 0));
  });

  it('computes bounded XP and Coins for Tic-Tac-Toe, Snake & Ladder, Puzzle, Memory, and Math Challenge', () => {
    for (const g of ['tictactoe', 'snakeladder', 'puzzle', 'memory', 'math_challenge'] as const) {
      const reward = computeServerSideGameReward({
        game: g,
        difficulty: 'hard',
        won: true,
        score: 90,
        durationSec: 45,
      });
      assert.equal(reward.game, g);
      assert.ok(reward.xpEarned >= 20 && reward.xpEarned <= 75);
      assert.ok(reward.coinsEarned >= 25 && reward.coinsEarned <= 95);
    }
  });
});
