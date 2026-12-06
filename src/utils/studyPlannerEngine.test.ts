import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeWeakTopics,
  computeSmartPlanStats,
  generateAdaptiveWeeklySchedule,
  generateSmartStudyPlan,
  getDefaultSubjectsForGoal,
  getTodayDayIndex,
  markSessionAndRebalance,
  rebalanceSmartStudyPlan,
} from './studyPlannerEngine.ts';
import { CHAPTERS_DATA, SUBJECTS } from '../data/mockData.ts';
import { QuizAttempt } from '../types/index.ts';

test('analyzeWeakTopics ranks lowest-accuracy quiz topics as critical priority', () => {
  const attempts: QuizAttempt[] = [
    {
      id: 'q1',
      quizId: 'quiz_optics_1',
      quizTitle: 'Optics & Refraction',
      score: 2,
      totalMarks: 5,
      accuracy: 40,
      percentage: 40,
      timeTakenSeconds: 180,
      date: '2026-11-28T10:00:00Z',
      answers: {},
    },
    {
      id: 'q2',
      quizId: 'quiz_chem_1',
      quizTitle: 'Periodic Table Trends',
      score: 4,
      totalMarks: 5,
      accuracy: 80,
      percentage: 80,
      timeTakenSeconds: 150,
      date: '2026-11-29T10:00:00Z',
      answers: {},
    },
    {
      id: 'q3',
      quizId: 'quiz_math_jee_1',
      quizTitle: 'JEE Quadratic Equations',
      score: 3,
      totalMarks: 5,
      accuracy: 60,
      percentage: 60,
      timeTakenSeconds: 210,
      date: '2026-11-30T10:00:00Z',
      answers: {},
    },
  ];

  const insights = analyzeWeakTopics({
    quizAttempts: attempts,
    classLevel: '8',
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
  });

  assert.ok(insights.length >= 3);
  assert.equal(insights[0].topicTitle, 'Optics & Refraction');
  assert.equal(insights[0].severity, 'critical');
  assert.equal(insights[0].accuracyPct, 40);

  const mathItem = insights.find((w) => w.topicTitle === 'JEE Quadratic Equations');
  assert.ok(mathItem);
  assert.equal(mathItem.severity, 'moderate');
  assert.equal(mathItem.track, 'JEE');
});

test('analyzeWeakTopics provides unattempted syllabus recommendations when no quizzes exist', () => {
  const insights = analyzeWeakTopics({
    quizAttempts: [],
    completedChapterIds: [],
    classLevel: '8',
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
  });

  assert.ok(insights.length >= 3);
  assert.equal(insights[0].accuracyPct, null);
  assert.equal(insights[0].severity, 'recommended');
});

test('generateAdaptiveWeeklySchedule builds 7-day plan totaling weekly goal budget', () => {
  const weakTopics = analyzeWeakTopics({
    quizAttempts: [
      {
        id: 'q1',
        quizId: 'quiz_elec_1',
        quizTitle: 'Electrostatics Practice',
        score: 1,
        totalMarks: 5,
        accuracy: 20,
        percentage: 20,
        timeTakenSeconds: 200,
        date: '2026-11-28T10:00:00Z',
        answers: {},
      },
    ],
    classLevel: 'jee_prep',
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
  });

  const plan = generateAdaptiveWeeklySchedule({
    weakTopics,
    dailyGoalMinutes: 120,
    examTarget: 'JEE Main & Adv',
    subjects: SUBJECTS,
  });

  assert.equal(plan.sessions.length, 14);
  assert.equal(plan.dailyTargetMinutes, 120);
  assert.equal(plan.totalWeeklyMinutes, 840);
  assert.equal(plan.sessions[0].dayLabel, 'Monday');
  assert.equal(plan.sessions[0].priority, 'high');
  assert.equal(plan.sessions[plan.sessions.length - 2].focusType, 'Timed Mock Review');
});

test('getTodayDayIndex maps JS Sunday (0) to index 6 and Monday (1) to index 0', () => {
  const monday = new Date('2026-11-30T12:00:00Z');
  const sunday = new Date('2026-12-06T12:00:00Z');
  assert.equal(getTodayDayIndex(monday), 0);
  assert.equal(getTodayDayIndex(sunday), 6);
});

test('generateSmartStudyPlan schedules chapters, quizzes, and revisions while respecting 0h rest days', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const plan = generateSmartStudyPlan({
    config: {
      examGoal: 'JEE Advanced',
      examDate: '2027-02-20',
      dailyHours: [3, 3, 0, 3, 3, 5, 4], // Wednesday (index 2) is 0h rest day
      preferredSlot: 'Split Morning + Evening',
      focusSubjects: getDefaultSubjectsForGoal('JEE Advanced'),
    },
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
    now,
  });

  assert.ok(plan.sessions.length >= 10);
  assert.equal(plan.sessions.filter((s) => s.dayIndex === 2).length, 0);

  const stats = computeSmartPlanStats(plan);
  assert.ok(stats.byType.chapter > 0, 'should include chapter sessions');
  assert.ok(stats.byType.quiz > 0, 'should include practice quizzes');
  assert.ok(stats.byType.revision > 0, 'should include revision sessions');

  // Ensure each day stays within daily budget
  for (let d = 0; d < 7; d++) {
    const mins = plan.sessions
      .filter((s) => s.dayIndex === d)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    assert.ok(mins <= plan.config.dailyHours[d] * 60, `Day ${d} exceeded availability`);
  }
});

test('markSessionAndRebalance dynamically moves missed Monday sessions forward without breaking rest day', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const initial = generateSmartStudyPlan({
    config: {
      examGoal: 'JEE Main',
      examDate: '2027-01-25',
      dailyHours: [2, 2, 0, 3, 3, 4, 4], // Wed (2) = 0h rest day
      preferredSlot: 'Evening',
      focusSubjects: ['physics', 'chemistry', 'mathematics'],
    },
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
    now,
  });

  const mondaySession = initial.sessions.find((s) => s.dayIndex === 0);
  assert.ok(mondaySession, 'expected Monday session');

  const rebalanced = markSessionAndRebalance(initial, mondaySession.id, 'missed', {
    currentDayIndex: 1, // Tuesday onwards
    now,
  });

  assert.equal(rebalanced.rebalanceCount, 1);
  assert.ok(rebalanced.rebalanceSummary && rebalanced.rebalanceSummary.includes('rescheduled'));

  const moved = rebalanced.sessions.find((s) => s.id === mondaySession.id);
  assert.ok(moved, 'missed session should remain in timetable or deferred cleanly');
  if (moved) {
    assert.equal(moved.status, 'pending');
    assert.equal(moved.wasRescheduled, true);
    assert.equal(moved.rescheduledFromDay, 'Monday');
    assert.ok(moved.dayIndex >= 1);
    assert.notEqual(moved.dayIndex, 2, 'must not place missed session on 0h rest day');
  }

  const stats = computeSmartPlanStats(rebalanced);
  assert.equal(stats.missedCount, 0);
  assert.equal(stats.paceStatus, 'Catch-Up Active');
});

test('rebalanceSmartStudyPlan detects past-day incomplete sessions when currentDayIndex advances', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const initial = generateSmartStudyPlan({
    config: {
      examGoal: 'NEET',
      examDate: '2026-12-28', // Sprint (< 30d)
      dailyHours: [2, 2, 2, 2, 2, 4, 4],
      preferredSlot: 'Morning',
      focusSubjects: getDefaultSubjectsForGoal('NEET'),
    },
    chapters: CHAPTERS_DATA,
    subjects: SUBJECTS,
    now,
  });

  assert.equal(initial.examPhase, 'Sprint (< 30d)');

  // Student is now on Wednesday (dayIndex 2) and hasn't done Mon/Tue yet
  const caughtUp = rebalanceSmartStudyPlan(initial, { currentDayIndex: 2, now });
  assert.ok(caughtUp.rebalanceCount >= 1);
  const pastIncomplete = caughtUp.sessions.filter((s) => s.dayIndex < 2 && s.status !== 'completed');
  assert.equal(pastIncomplete.length, 0, 'all past incomplete sessions must be moved or deferred');
});

