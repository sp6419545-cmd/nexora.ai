import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDailyStudyMinutes,
  aggregateWeeklyStudyMinutes,
  aggregateSubjectStudyMinutes,
  aggregateQuizPerformanceTrend,
  buildRealAnalyticsBundle,
  computeTaskStatusSummary,
  computeDailyGoalProgress,
  sortNoticesForFeed,
  buildDeterministicChatId,
  formatDurationClock,
} from './analyticsUtils';
import { Chapter, Notice, QuizAttempt, StudySession, StudyTask, SubjectInfo, XpEventRecord } from '../types';

const TEST_SUBJECTS: SubjectInfo[] = [
  { id: 'physics', name: 'Physics', icon: 'Atom', color: 'from-blue-600 to-indigo-600', totalChapters: 28, description: '' },
  { id: 'chemistry', name: 'Chemistry', icon: 'FlaskConical', color: 'from-emerald-600 to-teal-600', totalChapters: 26, description: '' },
  { id: 'mathematics', name: 'Mathematics', icon: 'SquareSigma', color: 'from-purple-600 to-pink-600', totalChapters: 30, description: '' },
];

test('aggregateDailyStudyMinutes accurately aggregates real sessions per day', () => {
  const ref = new Date(2026, 10, 13); // Nov 13, 2026
  const sessions: StudySession[] = [
    { id: 's1', userId: 'u1', subjectId: 'physics', durationSeconds: 1800, startedAt: '2026-11-13T10:00:00Z', endedAt: '2026-11-13T10:30:00Z', dateKey: '2026-11-13' },
    { id: 's2', userId: 'u1', subjectId: 'chemistry', durationSeconds: 900, startedAt: '2026-11-13T11:00:00Z', endedAt: '2026-11-13T11:15:00Z', dateKey: '2026-11-13' },
    { id: 's3', userId: 'u1', subjectId: 'mathematics', durationSeconds: 3600, startedAt: '2026-11-11T09:00:00Z', endedAt: '2026-11-11T10:00:00Z', dateKey: '2026-11-11' },
  ];

  const daily = aggregateDailyStudyMinutes(sessions, 7, ref);
  assert.equal(daily.length, 7);
  assert.equal(daily[daily.length - 1].dateKey, '2026-11-13');
  assert.equal(daily[daily.length - 1].minutes, 45);
  const nov11 = daily.find((d) => d.dateKey === '2026-11-11');
  assert.equal(nov11?.minutes, 60);
  const nov12 = daily.find((d) => d.dateKey === '2026-11-12');
  assert.equal(nov12?.minutes, 0);
});

test('aggregateWeeklyStudyMinutes groups sessions across 4 rolling weeks', () => {
  const ref = new Date(2026, 10, 13);
  const sessions: StudySession[] = [
    { id: 's1', userId: 'u1', subjectId: 'physics', durationSeconds: 3600, startedAt: '', endedAt: '', dateKey: '2026-11-13' },
    { id: 's2', userId: 'u1', subjectId: 'physics', durationSeconds: 1800, startedAt: '', endedAt: '', dateKey: '2026-11-04' },
  ];
  const weekly = aggregateWeeklyStudyMinutes(sessions, 4, ref);
  assert.equal(weekly.length, 4);
  assert.equal(weekly[3].weekLabel, 'This Wk');
  assert.equal(weekly[3].minutes, 60);
  assert.equal(weekly[2].minutes, 30);
});

test('aggregateSubjectStudyMinutes breaks down real duration by subject', () => {
  const sessions: StudySession[] = [
    { id: 's1', userId: 'u1', subjectId: 'physics', durationSeconds: 2400, startedAt: '', endedAt: '', dateKey: '2026-11-13' },
    { id: 's2', userId: 'u1', subjectId: 'mathematics', durationSeconds: 1200, startedAt: '', endedAt: '', dateKey: '2026-11-13' },
  ];
  const bySub = aggregateSubjectStudyMinutes(sessions, TEST_SUBJECTS);
  assert.equal(bySub.find((s) => s.subjectId === 'physics')?.minutes, 40);
  assert.equal(bySub.find((s) => s.subjectId === 'chemistry')?.minutes, 0);
  assert.equal(bySub.find((s) => s.subjectId === 'mathematics')?.minutes, 20);
});

test('aggregateQuizPerformanceTrend maps real attempts chronologically', () => {
  const attempts: QuizAttempt[] = [
    { id: 'a2', quizId: 'q2', quizTitle: 'Chem', score: 24, totalMarks: 32, accuracy: 75, percentage: 75, timeTakenSeconds: 100, date: 'Today', answers: {} },
    { id: 'a1', quizId: 'q1', quizTitle: 'Phy', score: 16, totalMarks: 32, accuracy: 50, percentage: 50, timeTakenSeconds: 120, date: 'Yesterday', answers: {} },
  ];
  const trend = aggregateQuizPerformanceTrend(attempts, 7);
  assert.equal(trend.length, 2);
  assert.equal(trend[0].percentage, 50);
  assert.equal(trend[1].percentage, 75);
});

test('computeTaskStatusSummary counts Not Started, In Progress, Completed and calculates weighted progress', () => {
  const tasks: StudyTask[] = [
    { id: 't1', title: 'Electrostatics', subjectId: 'physics', dueDate: 'Today', completed: true, status: 'completed', priority: 'high' },
    { id: 't2', title: 'Optics', subjectId: 'physics', dueDate: 'Today', completed: false, status: 'in_progress', priority: 'medium' },
    { id: 't3', title: 'Thermodynamics', subjectId: 'chemistry', dueDate: 'Tomorrow', completed: false, status: 'not_started', priority: 'low' },
    { id: 't4', title: 'Calculus', subjectId: 'mathematics', dueDate: 'Tomorrow', completed: false, status: 'not_started', priority: 'high' },
  ];
  const summary = computeTaskStatusSummary(tasks);
  assert.equal(summary.total, 4);
  assert.equal(summary.completed, 1);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.notStarted, 2);
  assert.equal(summary.pending, 3);
  assert.equal(summary.progressPct, 38); // (1 + 0.5) / 4 = 37.5 -> 38
});

test('computeDailyGoalProgress calculates today minutes and caps completion at 100%', () => {
  const ref = new Date(2026, 10, 13);
  const sessions: StudySession[] = [
    { id: 's1', userId: 'u1', subjectId: 'physics', durationSeconds: 3600, startedAt: '', endedAt: '', dateKey: '2026-11-13' },
    { id: 's2', userId: 'u1', subjectId: 'physics', durationSeconds: 3600, startedAt: '', endedAt: '', dateKey: '2026-11-12' },
  ];
  const goal = computeDailyGoalProgress(sessions, 120, ref);
  assert.equal(goal.todayMinutes, 60);
  assert.equal(goal.completionPct, 50);
  assert.equal(goal.totalMinutesAllTime, 120);
  assert.equal(goal.sessionsCount, 2);
});

test('sortNoticesForFeed puts pinned notices first, hides unpublished for students, and sorts newest first', () => {
  const notices: Notice[] = [
    { id: 'n1', title: 'Old Notice', content: 'x', priority: 'normal', category: 'Academic', publishedAt: '2026-11-01', isPinned: false, isPublished: true },
    { id: 'n2', title: 'Draft Notice', content: 'x', priority: 'normal', category: 'Academic', publishedAt: '2026-11-15', isPinned: true, isPublished: false },
    { id: 'n3', title: 'Pinned Older', content: 'x', priority: 'high', category: 'Important', publishedAt: '2026-11-05', isPinned: true, isPublished: true },
    { id: 'n4', title: 'Newest Regular', content: 'x', priority: 'normal', category: 'Announcement', publishedAt: '2026-11-12', isPinned: false, isPublished: true },
  ];

  const studentFeed = sortNoticesForFeed(notices, false);
  assert.deepEqual(
    studentFeed.map((n) => n.id),
    ['n3', 'n4', 'n1']
  );

  const adminFeed = sortNoticesForFeed(notices, true);
  assert.deepEqual(
    adminFeed.map((n) => n.id),
    ['n2', 'n3', 'n4', 'n1']
  );
});

test('buildDeterministicChatId is symmetric and valid for Firestore document IDs', () => {
  assert.equal(buildDeterministicChatId('uidB', 'uidA'), 'uidA_uidB');
  assert.equal(buildDeterministicChatId('uidA', 'uidB'), 'uidA_uidB');
});

test('formatDurationClock formats seconds to HH:MM:SS cleanly', () => {
  assert.equal(formatDurationClock(0), '00:00:00');
  assert.equal(formatDurationClock(65), '00:01:05');
  assert.equal(formatDurationClock(3661), '01:01:01');
});

test('buildRealAnalyticsBundle computes all 8 real-data charts, honors filters, and returns zero when empty', () => {
  const refDate = new Date('2026-11-15T12:00:00Z');
  const chapters: Chapter[] = [
    {
      id: 'phy-ch1',
      subjectId: 'physics',
      title: 'Laws of Motion',
      description: '',
      classLevel: '9',
      topics: [{ id: 't1', title: 'Inertia', durationMinutes: 15, content: '...', isCompleted: true }],
    },
    {
      id: 'chem-ch1',
      subjectId: 'chemistry',
      title: 'Atomic Structure',
      description: '',
      classLevel: '9',
      topics: [{ id: 't2', title: 'Orbitals', durationMinutes: 15, content: '...', isCompleted: false }],
    },
  ];
  const sessions: StudySession[] = [
    { id: 's1', userId: 'u1', subjectId: 'physics', durationSeconds: 1800, startedAt: '2026-11-14T10:00:00Z', endedAt: '2026-11-14T10:30:00Z', dateKey: '2026-11-14', note: 'Laws of Motion' },
    { id: 's2', userId: 'u1', subjectId: 'chemistry', durationSeconds: 900, startedAt: '2026-10-01T10:00:00Z', endedAt: '2026-10-01T10:15:00Z', dateKey: '2026-10-01', note: 'Atomic Structure' },
  ];
  const attempts: QuizAttempt[] = [
    { id: 'qa1', quizId: 'physics_ch1', quizTitle: 'Laws of Motion Quiz', score: 16, totalMarks: 20, accuracy: 80, percentage: 80, correctCount: 4, incorrectCount: 1, totalQuestions: 5, timeTakenSeconds: 180, date: '2026-11-14', answers: {} },
  ];
  const xpEvents: XpEventRecord[] = [
    { id: 'xp1', userId: 'u1', activityType: 'quiz_completed', points: 90, referenceId: 'qa1', description: 'Laws of Motion', subjectId: 'physics', createdAt: '2026-11-14T10:30:00Z', createdAtMs: new Date('2026-11-14T10:30:00Z').getTime() },
  ];

  // Filter: 7d + physics
  const filtered = buildRealAnalyticsBundle({
    studySessions: sessions,
    quizAttempts: attempts,
    xpEarnedEvents: xpEvents,
    completedChapterIds: ['phy-ch1'],
    chapters,
    subjects: TEST_SUBJECTS,
    filters: { dateRange: '7d', subjectId: 'physics', chapterTitle: 'Laws of Motion' },
    refDate,
  });

  assert.equal(filtered.summary.xpEarned, 90);
  assert.equal(filtered.summary.quizzesCompleted, 1);
  assert.equal(filtered.summary.averageQuizPct, 80);
  assert.equal(filtered.summary.chaptersCompleted, 1);
  assert.equal(filtered.summary.totalStudyMinutes, 30);
  assert.equal(filtered.bar3dData.length, 1);
  assert.equal(filtered.lineData.length, 1);
  assert.equal(filtered.scatterData.length, 1);
  assert.equal(filtered.radarData.length, 1);
  assert.equal(filtered.pieData.length, 1);
  assert.equal(filtered.doughnutData.length, 2); // 4 correct, 1 incorrect
  assert.equal(filtered.areaData.length, 7);
  assert.equal(filtered.progressData.length, 1);

  // Empty user records must yield real zeros (never fake/mock values)
  const emptyBundle = buildRealAnalyticsBundle({
    studySessions: [],
    quizAttempts: [],
    xpEarnedEvents: [],
    completedChapterIds: [],
    chapters,
    subjects: TEST_SUBJECTS,
    filters: { dateRange: 'all', subjectId: 'all', chapterTitle: 'all' },
    refDate,
  });
  assert.equal(emptyBundle.summary.xpEarned, 0);
  assert.equal(emptyBundle.summary.quizzesCompleted, 0);
  assert.equal(emptyBundle.summary.averageQuizPct, 0);
  assert.equal(emptyBundle.summary.totalStudyMinutes, 0);
  assert.equal(emptyBundle.lineData.length, 0);
  assert.equal(emptyBundle.pieData.length, 0);
});

