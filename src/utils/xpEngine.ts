import type { AchievementBadge, LeaderboardEntry, SubjectId, UserRole, XpActivityType } from '../types/index.ts';

export const MAX_XP_PER_EVENT = 200;

export const XP_BASE_REWARDS: Record<XpActivityType, number> = {
  correct_answer: 15,
  quiz_completed: 40,
  daily_task_completed: 30,
  chapter_test_completed: 50,
  math_practice: 25,
  chapter_completed: 45,
  study_session_completed: 20,
  daily_streak: 25,
  gaming_reward: 20,
};

export const ACHIEVEMENT_BADGES: AchievementBadge[] = [
  {
    id: 'first_quiz',
    title: 'Quiz Initiator',
    description: 'Complete your first timed quiz attempt.',
    thresholdLabel: '1 Quiz',
    colorClass: 'text-sky-600 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/40 dark:border-sky-800',
  },
  {
    id: 'quiz_champion',
    title: 'Quiz Champion',
    description: 'Complete at least 5 quizzes across any track.',
    thresholdLabel: '5 Quizzes',
    colorClass: 'text-indigo-600 bg-indigo-50 border-indigo-200 dark:text-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-800',
  },
  {
    id: 'streak_7',
    title: '7-Day Streak',
    description: 'Maintain an uninterrupted 7-day learning streak.',
    thresholdLabel: '7d Streak',
    colorClass: 'text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-800',
  },
  {
    id: 'xp_500',
    title: 'Rising Scholar',
    description: 'Reach 500 Knowledge XP through real learning tasks.',
    thresholdLabel: '500 XP',
    colorClass: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800',
  },
  {
    id: 'xp_1500',
    title: 'ICSE Honor Roll',
    description: 'Accumulate 1,500+ Knowledge XP.',
    thresholdLabel: '1,500 XP',
    colorClass: 'text-purple-600 bg-purple-50 border-purple-200 dark:text-purple-300 dark:bg-purple-950/40 dark:border-purple-800',
  },
  {
    id: 'chapter_master',
    title: 'Chapter Finisher',
    description: 'Complete 3 or more full syllabus chapters.',
    thresholdLabel: '3 Chapters',
    colorClass: 'text-rose-600 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-800',
  },
];

export function getWeekKey(date: Date = new Date()): string {
  // ISO-8601 week key YYYY-Www
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeEventId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || `evt_${Date.now()}`).slice(0, 120);
}

export function buildXpEventId(activityType: XpActivityType, referenceId: string): string {
  return sanitizeEventId(`${activityType}__${referenceId}`);
}

export function calculateQuizXpReward(correctCount: number, percentage: number): number {
  const safeCorrect = Math.max(0, Math.floor(correctCount));
  const safePct = Math.max(0, Math.min(100, Math.round(percentage)));
  const bonus = safePct >= 80 ? 25 : safePct >= 50 ? 10 : 0;
  const raw = XP_BASE_REWARDS.quiz_completed + safeCorrect * 10 + bonus;
  return Math.min(MAX_XP_PER_EVENT, Math.max(10, raw));
}

export function calculateActivityXpPoints(
  activityType: XpActivityType,
  opts?: { correctCount?: number; percentage?: number; streakDays?: number }
): number {
  if (activityType === 'quiz_completed' || activityType === 'chapter_test_completed') {
    const base = XP_BASE_REWARDS[activityType];
    const correct = Math.max(0, Math.floor(opts?.correctCount ?? 0));
    const pct = Math.max(0, Math.min(100, Math.round(opts?.percentage ?? 0)));
    const bonus = pct >= 80 ? 25 : pct >= 50 ? 10 : 0;
    return Math.min(MAX_XP_PER_EVENT, Math.max(10, base + correct * 10 + bonus));
  }
  if (activityType === 'daily_streak') {
    const streak = Math.max(1, Math.min(5, Math.floor(opts?.streakDays ?? 1)));
    return Math.min(MAX_XP_PER_EVENT, XP_BASE_REWARDS.daily_streak + streak * 5);
  }
  return XP_BASE_REWARDS[activityType];
}

export function evaluateAchievementBadges(stats: {
  totalXp: number;
  quizzesCompleted: number;
  streakDays: number;
  chaptersCompleted?: number;
}): string[] {
  const unlocked: string[] = [];
  if (stats.quizzesCompleted >= 1) unlocked.push('first_quiz');
  if (stats.quizzesCompleted >= 5) unlocked.push('quiz_champion');
  if (stats.streakDays >= 7) unlocked.push('streak_7');
  if (stats.totalXp >= 500) unlocked.push('xp_500');
  if (stats.totalXp >= 1500) unlocked.push('xp_1500');
  if ((stats.chaptersCompleted || 0) >= 3) unlocked.push('chapter_master');
  return unlocked;
}

export function applyXpToLeaderboardRecord(
  existing: LeaderboardEntry | null,
  profile: {
    uid: string;
    name: string;
    username?: string;
    photoURL?: string;
    grade: string;
    role?: UserRole;
    xp: number;
    streakDays: number;
    quizzesTaken: number;
    totalCorrectAnswers?: number;
    totalActivitiesCompleted?: number;
    completedChapters?: number;
  },
  pointsToAdd: number,
  activityType: XpActivityType,
  now: Date = new Date(),
  correctAnswersAdded: number = 0
): LeaderboardEntry {
  const safePoints = Math.max(0, Math.min(MAX_XP_PER_EVENT, Math.round(pointsToAdd)));
  const weekKey = getWeekKey(now);
  const monthKey = getMonthKey(now);
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const prevTotal = existing ? existing.totalXp : Math.max(0, profile.xp);
  const nextTotal = prevTotal + safePoints;

  const prevWeekly = existing && existing.weekKey === weekKey ? existing.weeklyXp : 0;
  const prevMonthly = existing && existing.monthKey === monthKey ? existing.monthlyXp : 0;

  const isQuiz = activityType === 'quiz_completed' || activityType === 'chapter_test_completed';
  const nextQuizzes = Math.max(
    profile.quizzesTaken || 0,
    (existing?.quizzesCompleted || 0) + (isQuiz ? 1 : 0)
  );
  const resolvedCorrectAdd =
    activityType === 'correct_answer'
      ? Math.max(1, correctAnswersAdded)
      : isQuiz
      ? Math.max(0, Math.floor(correctAnswersAdded))
      : 0;
  const nextCorrect = Math.max(
    profile.totalCorrectAnswers || 0,
    (existing?.totalCorrectAnswers || 0) + resolvedCorrectAdd
  );
  const nextActivities = Math.max(
    profile.totalActivitiesCompleted || 0,
    (existing?.totalActivitiesCompleted || 0) + (safePoints > 0 ? 1 : 0)
  );
  const nextChapters = Math.max(
    profile.completedChapters || 0,
    (existing?.chaptersCompleted || 0) +
      (activityType === 'chapter_completed' || activityType === 'chapter_test_completed' ? 1 : 0)
  );
  const nextStreak = Math.max(profile.streakDays || 1, existing?.streakDays || 1);

  // Tie-break timestamp ONLY updates when total XP actually increases
  const xpAchievedAtMs =
    safePoints > 0
      ? nowMs
      : existing?.xpAchievedAtMs || existing?.updatedAtMs || nowMs;

  return {
    uid: profile.uid,
    name: profile.name.trim() || 'NEXORA Scholar',
    ...(profile.username ? { username: profile.username.slice(0, 40) } : {}),
    ...(profile.photoURL ? { photoURL: profile.photoURL.slice(0, 500) } : {}),
    grade: profile.grade || '10',
    ...(profile.role || existing?.role ? { role: profile.role || existing?.role } : {}),
    totalXp: nextTotal,
    weeklyXp: prevWeekly + safePoints,
    monthlyXp: prevMonthly + safePoints,
    weekKey,
    monthKey,
    streakDays: nextStreak,
    quizzesCompleted: nextQuizzes,
    totalCorrectAnswers: nextCorrect,
    totalActivitiesCompleted: nextActivities,
    chaptersCompleted: nextChapters,
    xpAchievedAtMs,
    lastActiveAt: nowIso,
    lastActiveAtMs: nowMs,
    unlockedBadges: evaluateAchievementBadges({
      totalXp: nextTotal,
      quizzesCompleted: nextQuizzes,
      streakDays: nextStreak,
      chaptersCompleted: nextChapters,
    }),
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };
}

export type LeaderboardPeriodFilter = 'global' | 'weekly' | 'monthly' | 'class';

export interface RankedLeaderboardEntry extends LeaderboardEntry {
  rank: number;
  displayXp: number;
}

/**
 * Ranks all scholars (including admin, without any artificial boosting) in strict descending order of XP.
 * Tie-breaker order:
 * 1. Higher displayXp
 * 2. Higher totalCorrectAnswers
 * 3. Earlier xpAchievedAtMs (earlier achievement of that XP wins)
 * 4. Higher quizzesCompleted
 * 5. Deterministic name / uid order
 */
export function rankLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
  period: LeaderboardPeriodFilter,
  classFilter: string = 'all',
  now: Date = new Date()
): RankedLeaderboardEntry[] {
  const currentWeek = getWeekKey(now);
  const currentMonth = getMonthKey(now);

  const filtered = entries.filter((entry) => {
    if (!entry || !entry.uid) return false;
    if (period === 'class' && classFilter !== 'all') {
      return entry.grade === classFilter;
    }
    return true;
  });

  const withDisplay = filtered.map((entry) => {
    let displayXp = Math.max(0, entry.totalXp || 0);
    if (period === 'weekly') {
      displayXp = entry.weekKey === currentWeek ? Math.max(0, entry.weeklyXp || 0) : 0;
    } else if (period === 'monthly') {
      displayXp = entry.monthKey === currentMonth ? Math.max(0, entry.monthlyXp || 0) : 0;
    }
    return { entry, displayXp };
  });

  withDisplay.sort((a, b) => {
    if (b.displayXp !== a.displayXp) return b.displayXp - a.displayXp;

    const bCorrect = b.entry.totalCorrectAnswers || 0;
    const aCorrect = a.entry.totalCorrectAnswers || 0;
    if (bCorrect !== aCorrect) return bCorrect - aCorrect;

    const aAchieved = a.entry.xpAchievedAtMs || a.entry.updatedAtMs || Number.MAX_SAFE_INTEGER;
    const bAchieved = b.entry.xpAchievedAtMs || b.entry.updatedAtMs || Number.MAX_SAFE_INTEGER;
    if (aAchieved !== bAchieved) return aAchieved - bAchieved;

    if ((b.entry.quizzesCompleted || 0) !== (a.entry.quizzesCompleted || 0)) {
      return (b.entry.quizzesCompleted || 0) - (a.entry.quizzesCompleted || 0);
    }

    const nameCmp = (a.entry.name || '').localeCompare(b.entry.name || '');
    if (nameCmp !== 0) return nameCmp;
    return (a.entry.uid || '').localeCompare(b.entry.uid || '');
  });

  return withDisplay.map(({ entry, displayXp }, idx) => ({
    ...entry,
    displayXp,
    rank: idx + 1,
  }));
}

export function paginateLeaderboardEntries<T>(
  entries: readonly T[],
  page: number,
  pageSize: number
): {
  items: T[];
  page: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
} {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.max(1, Math.min(totalPages, Math.floor(page)));
  const start = (currentPage - 1) * safeSize;
  return {
    items: entries.slice(start, start + safeSize),
    page: currentPage,
    currentPage,
    pageSize: safeSize,
    totalPages,
    totalItems,
  };
}

export function filterRankedLeaderboardEntries(
  ranked: readonly RankedLeaderboardEntry[],
  searchQuery: string
): RankedLeaderboardEntry[] {
  const q = (searchQuery || '').trim().toLowerCase();
  if (!q) return [...ranked];
  return ranked.filter(
    (entry) =>
      (entry.name || '').toLowerCase().includes(q) ||
      (entry.username || '').toLowerCase().includes(q) ||
      formatClassTrackLabel(entry.grade).toLowerCase().includes(q) ||
      String(entry.rank) === q.replace(/^#/, '')
  );
}

export function getXpLevelProgress(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safe = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(safe / 250) + 1;
  const currentLevelXp = safe % 250;
  const nextLevelXp = 250;
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPct: Math.round((currentLevelXp / nextLevelXp) * 100),
  };
}

export function formatClassTrackLabel(grade: string): string {
  switch (grade) {
    case '8':
      return 'Class 8 ICSE';
    case '9':
      return 'Class 9 ICSE';
    case '10':
      return 'Class 10 ICSE';
    case 'jee_foundation':
      return 'JEE Foundation';
    case 'jee_prep':
    case '11':
    case '12':
      return 'JEE Preparation';
    default:
      return `Class ${grade}`;
  }
}

export function formatSubjectLabel(subjectId: SubjectId): string {
  switch (subjectId) {
    case 'physics':
      return 'Physics';
    case 'chemistry':
      return 'Chemistry';
    case 'biology':
      return 'Biology';
    case 'mathematics':
      return 'Mathematics';
    case 'english_language':
    case 'english_literature':
    case 'english':
      return 'English';
    case 'hindi':
      return 'Hindi';
    case 'computer_science':
    case 'computer_applications':
      return 'Computer Science';
    case 'history_civics':
      return 'History & Civics';
    case 'geography':
      return 'Geography';
    default:
      return String(subjectId);
  }
}

export interface ChapterQuizEvaluationResult {
  totalCount: number;
  correctCount: number;
  percentage: number;
  passed: boolean;
  passThresholdPct: number;
  earnedXp: number;
}

export function evaluateChapterQuizSubmission(
  questions: ReadonlyArray<{ id: string; correctIndex?: number; correctAnswer?: string | number }>,
  answers: Record<string, string | number>,
  passThresholdPct: number = 60
): ChapterQuizEvaluationResult {
  const totalCount = questions.length;
  if (totalCount === 0) {
    return {
      totalCount: 0,
      correctCount: 0,
      percentage: 0,
      passed: false,
      passThresholdPct,
      earnedXp: 0,
    };
  }

  let correctCount = 0;
  for (const q of questions) {
    const userVal = answers[q.id];
    if (userVal === undefined || userVal === null || String(userVal).trim() === '') continue;
    const expected = q.correctIndex !== undefined ? String(q.correctIndex) : String(q.correctAnswer ?? '');
    if (String(userVal).trim().toLowerCase() === expected.trim().toLowerCase()) {
      correctCount += 1;
    }
  }

  const percentage = Math.round((correctCount / totalCount) * 100);
  const passed = percentage >= passThresholdPct;
  const earnedXp = passed
    ? Math.max(
        50,
        calculateActivityXpPoints('chapter_test_completed', {
          correctCount,
          percentage,
        })
      )
    : 0;

  return {
    totalCount,
    correctCount,
    percentage,
    passed,
    passThresholdPct,
    earnedXp,
  };
}

