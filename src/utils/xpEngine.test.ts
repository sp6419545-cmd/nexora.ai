import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWeekKey,
  getMonthKey,
  buildXpEventId,
  calculateActivityXpPoints,
  evaluateAchievementBadges,
  applyXpToLeaderboardRecord,
  rankLeaderboardEntries,
  filterRankedLeaderboardEntries,
  paginateLeaderboardEntries,
  getXpLevelProgress,
  evaluateChapterQuizSubmission,
} from './xpEngine';
import { LeaderboardEntry } from '../types';

test('week and month keys format cleanly in ISO format', () => {
  const date = new Date('2026-11-14T12:00:00Z');
  assert.equal(getMonthKey(date), '2026-11');
  assert.match(getWeekKey(date), /^\d{4}-W\d{2}$/);
});

test('buildXpEventId produces deterministic, safe Firestore IDs for idempotency', () => {
  assert.equal(
    buildXpEventId('quiz_completed', 'attempt/123 45'),
    'quiz_completed__attempt_123_45'
  );
  assert.equal(
    buildXpEventId('daily_streak', '2026-11-14'),
    'daily_streak__2026-11-14'
  );
});

test('calculateActivityXpPoints computes bounded rewards across activities', () => {
  const highQuiz = calculateActivityXpPoints('quiz_completed', {
    correctCount: 8,
    percentage: 100,
  });
  assert.equal(highQuiz, 145);

  const taskXp = calculateActivityXpPoints('daily_task_completed');
  assert.equal(taskXp, 30);

  const hugeQuiz = calculateActivityXpPoints('chapter_test_completed', {
    correctCount: 100,
    percentage: 100,
  });
  assert.equal(hugeQuiz, 200);
});

test('applyXpToLeaderboardRecord updates correctAnswers, activitiesCompleted, and xpAchievedAtMs only when XP increases', () => {
  const oldDate = new Date('2026-10-01T10:00:00Z');
  const newDate = new Date('2026-11-14T10:00:00Z');
  const existing: LeaderboardEntry = {
    uid: 'u1',
    name: 'Aarav',
    grade: '8',
    totalXp: 300,
    weeklyXp: 120,
    monthlyXp: 200,
    weekKey: getWeekKey(oldDate),
    monthKey: getMonthKey(oldDate),
    streakDays: 3,
    quizzesCompleted: 2,
    totalCorrectAnswers: 10,
    totalActivitiesCompleted: 4,
    chaptersCompleted: 1,
    xpAchievedAtMs: oldDate.getTime(),
    unlockedBadges: ['first_quiz'],
    updatedAt: oldDate.toISOString(),
    updatedAtMs: oldDate.getTime(),
  };

  const next = applyXpToLeaderboardRecord(
    existing,
    {
      uid: 'u1',
      name: 'Aarav',
      grade: '8',
      xp: 300,
      streakDays: 7,
      quizzesTaken: 5,
      completedChapters: 3,
    },
    50,
    'quiz_completed',
    newDate,
    4
  );

  assert.equal(next.totalXp, 350);
  assert.equal(next.weeklyXp, 50);
  assert.equal(next.monthlyXp, 50);
  assert.equal(next.totalCorrectAnswers, 14);
  assert.equal(next.totalActivitiesCompleted, 5);
  assert.equal(next.xpAchievedAtMs, newDate.getTime());
  assert.ok(next.unlockedBadges.includes('quiz_champion'));
  assert.ok(next.unlockedBadges.includes('streak_7'));
  assert.ok(next.unlockedBadges.includes('chapter_master'));
});

test('5-account leaderboard scenario ranks strictly by XP, respects equal-XP tie-breakers, and never boosts admin', () => {
  const now = new Date('2026-11-14T10:00:00Z');
  const wk = getWeekKey(now);
  const mo = getMonthKey(now);

  const accounts: LeaderboardEntry[] = [
    // Admin has less XP than top students -> MUST NOT be Rank 1
    {
      uid: 'admin_1',
      name: 'Admin Santosh',
      grade: '10',
      role: 'admin',
      totalXp: 600,
      weeklyXp: 600,
      monthlyXp: 600,
      weekKey: wk,
      monthKey: mo,
      streakDays: 10,
      quizzesCompleted: 4,
      totalCorrectAnswers: 20,
      totalActivitiesCompleted: 8,
      xpAchievedAtMs: 1000,
      unlockedBadges: [],
      updatedAt: '',
      updatedAtMs: 1000,
    },
    // Student with highest XP -> Rank 1
    {
      uid: 'stu_top',
      name: 'Friend Topper',
      grade: '9',
      role: 'student',
      totalXp: 1200,
      weeklyXp: 500,
      monthlyXp: 900,
      weekKey: wk,
      monthKey: mo,
      streakDays: 5,
      quizzesCompleted: 8,
      totalCorrectAnswers: 55,
      totalActivitiesCompleted: 14,
      xpAchievedAtMs: 3000,
      unlockedBadges: [],
      updatedAt: '',
      updatedAtMs: 3000,
    },
    // Student tied at 800 XP with more correct answers -> wins tiebreak (#2)
    {
      uid: 'stu_tie_correct',
      name: 'Kabir Accuracy',
      grade: '10',
      role: 'student',
      totalXp: 800,
      weeklyXp: 200,
      monthlyXp: 400,
      weekKey: wk,
      monthKey: mo,
      streakDays: 3,
      quizzesCompleted: 6,
      totalCorrectAnswers: 40,
      totalActivitiesCompleted: 10,
      xpAchievedAtMs: 9000,
      unlockedBadges: [],
      updatedAt: '',
      updatedAtMs: 9000,
    },
    // Student tied at 800 XP & 30 correct answers, achieved XP EARLIER -> beats later achiever (#3)
    {
      uid: 'stu_tie_early',
      name: 'Meera Early',
      grade: '8',
      role: 'student',
      totalXp: 800,
      weeklyXp: 200,
      monthlyXp: 400,
      weekKey: wk,
      monthKey: mo,
      streakDays: 2,
      quizzesCompleted: 5,
      totalCorrectAnswers: 30,
      totalActivitiesCompleted: 9,
      xpAchievedAtMs: 2000,
      unlockedBadges: [],
      updatedAt: '',
      updatedAtMs: 99999, // profile edit timestamp does not corrupt tie-breaking
    },
    // Student tied at 800 XP & 30 correct answers, achieved XP LATER -> (#4)
    {
      uid: 'stu_tie_late',
      name: 'Zoya Later',
      grade: '8',
      role: 'student',
      totalXp: 800,
      weeklyXp: 200,
      monthlyXp: 400,
      weekKey: wk,
      monthKey: mo,
      streakDays: 2,
      quizzesCompleted: 5,
      totalCorrectAnswers: 30,
      totalActivitiesCompleted: 9,
      xpAchievedAtMs: 5000,
      unlockedBadges: [],
      updatedAt: '',
      updatedAtMs: 5000,
    },
  ];

  const ranked = rankLeaderboardEntries(accounts, 'global', 'all', now);
  assert.deepEqual(
    ranked.map((r) => ({ uid: r.uid, rank: r.rank })),
    [
      { uid: 'stu_top', rank: 1 },
      { uid: 'stu_tie_correct', rank: 2 },
      { uid: 'stu_tie_early', rank: 3 },
      { uid: 'stu_tie_late', rank: 4 },
      { uid: 'admin_1', rank: 5 },
    ]
  );

  // Admin receives realistic rank after real XP gain overtakes others
  const boostedAdminAccounts = accounts.map((a) =>
    a.uid === 'admin_1' ? { ...a, totalXp: 1500 } : a
  );
  const reranked = rankLeaderboardEntries(boostedAdminAccounts, 'global', 'all', now);
  assert.equal(reranked[0].uid, 'admin_1');
  assert.equal(reranked[0].rank, 1);

  // Search and pagination preserve global rank numbers
  const filtered = filterRankedLeaderboardEntries(reranked, 'Meera');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].rank, 4);

  const page2 = paginateLeaderboardEntries(reranked, 2, 2);
  assert.equal(page2.totalPages, 3);
  assert.equal(page2.currentPage, 2);
  assert.deepEqual(page2.items.map((x) => x.rank), [3, 4]);
});

test('getXpLevelProgress computes level and progress percentage', () => {
  const prog = getXpLevelProgress(550);
  assert.equal(prog.level, 3);
  assert.equal(prog.currentLevelXp, 50);
  assert.equal(prog.progressPct, 20);
});

test('evaluateAchievementBadges unlocks thresholds deterministically', () => {
  assert.deepEqual(
    evaluateAchievementBadges({ totalXp: 1600, quizzesCompleted: 5, streakDays: 8, chaptersCompleted: 3 }),
    ['first_quiz', 'quiz_champion', 'streak_7', 'xp_500', 'xp_1500', 'chapter_master']
  );
});

test('evaluateChapterQuizSubmission requires >= 60% to pass and awards 50+ XP only on pass', () => {
  const questions = [
    { id: 'q1', correctIndex: 0 },
    { id: 'q2', correctIndex: 1 },
    { id: 'q3', correctIndex: 2 },
    { id: 'q4', correctIndex: 3 },
  ];

  // Failing attempt: 1 / 4 = 25% -> 0 XP
  const failRes = evaluateChapterQuizSubmission(questions, { q1: '0', q2: '0', q3: '0', q4: '0' });
  assert.equal(failRes.correctCount, 1);
  assert.equal(failRes.percentage, 25);
  assert.equal(failRes.passed, false);
  assert.equal(failRes.earnedXp, 0);

  // Passing attempt: 3 / 4 = 75% -> >= 50 XP
  const passRes = evaluateChapterQuizSubmission(questions, { q1: '0', q2: '1', q3: '2', q4: '0' });
  assert.equal(passRes.correctCount, 3);
  assert.equal(passRes.percentage, 75);
  assert.equal(passRes.passed, true);
  assert.ok(passRes.earnedXp >= 50);

  // Empty question set fails safely
  const emptyRes = evaluateChapterQuizSubmission([], {});
  assert.equal(emptyRes.passed, false);
  assert.equal(emptyRes.earnedXp, 0);
});

