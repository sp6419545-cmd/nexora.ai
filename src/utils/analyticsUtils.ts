import { Chapter, Notice, QuizAttempt, StudySession, StudyTask, SubjectId, SubjectInfo, XpEventRecord } from '../types';

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDaysKeys(n: number, refDate: Date = new Date()): Array<{ dateKey: string; label: string }> {
  const days: Array<{ dateKey: string; label: string }> = [];
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(refDate);
    dt.setDate(refDate.getDate() - i);
    const dateKey = getDateKey(dt);
    const label = dt.toLocaleDateString('en-US', { weekday: 'short' });
    days.push({ dateKey, label });
  }
  return days;
}

export interface DailyStudyPoint {
  dateKey: string;
  label: string;
  minutes: number;
}

export function aggregateDailyStudyMinutes(
  sessions: StudySession[],
  days: number = 7,
  refDate: Date = new Date()
): DailyStudyPoint[] {
  const buckets = getLastNDaysKeys(days, refDate);
  const totals = new Map<string, number>();
  for (const s of sessions) {
    const key = s.dateKey || (s.startedAt ? s.startedAt.slice(0, 10) : '');
    if (!key) continue;
    totals.set(key, (totals.get(key) || 0) + (s.durationSeconds || 0));
  }
  return buckets.map((b) => ({
    dateKey: b.dateKey,
    label: b.label,
    minutes: Math.round(((totals.get(b.dateKey) || 0) / 60) * 10) / 10,
  }));
}

export interface WeeklyStudyPoint {
  weekLabel: string;
  minutes: number;
}

export function aggregateWeeklyStudyMinutes(
  sessions: StudySession[],
  weeks: number = 4,
  refDate: Date = new Date()
): WeeklyStudyPoint[] {
  const result: WeeklyStudyPoint[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const endDt = new Date(refDate);
    endDt.setHours(23, 59, 59, 999);
    endDt.setDate(refDate.getDate() - w * 7);

    const startDt = new Date(endDt);
    startDt.setHours(0, 0, 0, 0);
    startDt.setDate(endDt.getDate() - 6);

    const startKey = getDateKey(startDt);
    const endKey = getDateKey(endDt);

    let seconds = 0;
    for (const s of sessions) {
      const key = s.dateKey || (s.startedAt ? s.startedAt.slice(0, 10) : '');
      if (key >= startKey && key <= endKey) {
        seconds += s.durationSeconds || 0;
      }
    }

    const weekLabel = w === 0 ? 'This Wk' : `${startDt.getMonth() + 1}/${startDt.getDate()}`;
    result.push({
      weekLabel,
      minutes: Math.round((seconds / 60) * 10) / 10,
    });
  }
  return result;
}

export interface SubjectStudyPoint {
  subjectId: SubjectId;
  name: string;
  minutes: number;
  color: string;
}

export function aggregateSubjectStudyMinutes(
  sessions: StudySession[],
  subjects: SubjectInfo[]
): SubjectStudyPoint[] {
  const totals = new Map<SubjectId, number>();
  for (const s of sessions) {
    totals.set(s.subjectId, (totals.get(s.subjectId) || 0) + (s.durationSeconds || 0));
  }
  return subjects.map((sub) => ({
    subjectId: sub.id,
    name: sub.name,
    minutes: Math.round(((totals.get(sub.id) || 0) / 60) * 10) / 10,
    color: sub.color,
  }));
}

export interface QuizTrendPoint {
  label: string;
  percentage: number;
  score: number;
  totalMarks: number;
  date: string;
}

export function aggregateQuizPerformanceTrend(
  attempts: QuizAttempt[],
  maxItems: number = 7
): QuizTrendPoint[] {
  // attempts usually newest-first; show chronological left-to-right
  const slice = attempts.slice(0, maxItems).reverse();
  return slice.map((a, idx) => {
    const computedPct =
      typeof a.percentage === 'number'
        ? a.percentage
        : a.totalMarks > 0
        ? Math.round((a.score / a.totalMarks) * 100)
        : Math.round(a.accuracy || 0);
    return {
      label: `Quiz ${idx + 1}`,
      percentage: Math.max(0, Math.min(100, computedPct)),
      score: a.score,
      totalMarks: a.totalMarks,
      date: a.date,
    };
  });
}

export interface TaskStatusSummary {
  total: number;
  notStarted: number;
  inProgress: number;
  completed: number;
  pending: number;
  progressPct: number;
}

export function computeTaskStatusSummary(tasks: StudyTask[]): TaskStatusSummary {
  const total = tasks.length;
  let notStarted = 0;
  let inProgress = 0;
  let completed = 0;

  for (const t of tasks) {
    const status = t.status || (t.completed ? 'completed' : 'not_started');
    if (status === 'completed') completed++;
    else if (status === 'in_progress') inProgress++;
    else notStarted++;
  }

  const pending = notStarted + inProgress;
  // In-progress contributes 50% credit toward overall learning progress
  const progressPct = total > 0 ? Math.round(((completed + inProgress * 0.5) / total) * 100) : 0;

  return {
    total,
    notStarted,
    inProgress,
    completed,
    pending,
    progressPct,
  };
}

export interface DailyGoalSummary {
  todayMinutes: number;
  goalMinutes: number;
  completionPct: number;
  totalMinutesAllTime: number;
  sessionsCount: number;
}

export function computeDailyGoalProgress(
  sessions: StudySession[],
  goalMinutes: number,
  refDate: Date = new Date()
): DailyGoalSummary {
  const todayKey = getDateKey(refDate);
  let todaySeconds = 0;
  let totalSeconds = 0;

  for (const s of sessions) {
    const dur = Math.max(0, s.durationSeconds || 0);
    totalSeconds += dur;
    const key = s.dateKey || (s.startedAt ? s.startedAt.slice(0, 10) : '');
    if (key === todayKey) {
      todaySeconds += dur;
    }
  }

  const safeGoal = Math.max(15, goalMinutes || 120);
  const todayMinutes = Math.round((todaySeconds / 60) * 10) / 10;
  const totalMinutesAllTime = Math.round((totalSeconds / 60) * 10) / 10;
  const completionPct = Math.min(100, Math.round((todayMinutes / safeGoal) * 100));

  return {
    todayMinutes,
    goalMinutes: safeGoal,
    completionPct,
    totalMinutesAllTime,
    sessionsCount: sessions.length,
  };
}

export function sortNoticesForFeed(notices: Notice[], includeUnpublished: boolean = false): Notice[] {
  const filtered = includeUnpublished
    ? [...notices]
    : notices.filter((n) => n.isPublished !== false);

  return filtered.sort((a, b) => {
    const pinA = a.isPinned ? 1 : 0;
    const pinB = b.isPinned ? 1 : 0;
    if (pinA !== pinB) return pinB - pinA;
    const dateA = new Date(a.publishedAt || 0).getTime() || 0;
    const dateB = new Date(b.publishedAt || 0).getTime() || 0;
    return dateB - dateA;
  });
}

export function buildDeterministicChatId(uid1: string, uid2: string): string {
  const clean1 = uid1.trim();
  const clean2 = uid2.trim();
  if (!clean1 || !clean2) {
    throw new Error('Both user IDs are required to create a chat ID');
  }
  return [clean1, clean2].sort().join('_');
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type AnalyticsDateRange = '7d' | '30d' | 'all';

export interface AnalyticsFilterOptions {
  dateRange: AnalyticsDateRange;
  subjectId: SubjectId | 'all';
  chapterTitle: string | 'all';
}

export interface AnalyticsChartDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  color?: string;
  meta?: string;
}

export interface AnalyticsScatterDatum {
  x: number;
  y: number;
  label: string;
  meta: string;
  color: string;
}

export interface AnalyticsSubjectSummary {
  subjectId: SubjectId;
  name: string;
  studyMinutes: number;
  quizCount: number;
  avgScorePct: number | null;
  completedChapters: number;
  totalChapters: number;
  masteryPct: number;
  xpEarned: number;
}

export interface RealAnalyticsBundle {
  summary: {
    xpEarned: number;
    quizzesCompleted: number;
    averageQuizPct: number;
    chaptersCompleted: number;
    totalChaptersInScope: number;
    totalStudyMinutes: number;
  };
  bar3dData: AnalyticsChartDatum[];
  lineData: AnalyticsChartDatum[];
  scatterData: AnalyticsScatterDatum[];
  radarData: Array<{ label: string; value: number }>;
  pieData: AnalyticsChartDatum[];
  doughnutData: AnalyticsChartDatum[];
  areaData: AnalyticsChartDatum[];
  progressData: AnalyticsChartDatum[];
  subjectBreakdown: AnalyticsSubjectSummary[];
  strongSubjects: AnalyticsSubjectSummary[];
  focusSubjects: AnalyticsSubjectSummary[];
}

const CHART_PALETTE = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#6366f1',
];

function inferSubjectFromAttempt(attempt: QuizAttempt, subjects: SubjectInfo[]): SubjectId | null {
  const idLower = (attempt.quizId || '').toLowerCase();
  const titleLower = (attempt.quizTitle || '').toLowerCase();
  for (const s of subjects) {
    if (idLower.includes(s.id) || titleLower.includes(s.name.toLowerCase())) {
      return s.id;
    }
  }
  return null;
}

function resolveSessionTimestampMs(s: StudySession): number {
  if (s.endedAt) {
    const t = new Date(s.endedAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  if (s.startedAt) {
    const t = new Date(s.startedAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  if (s.dateKey) {
    const t = new Date(`${s.dateKey}T12:00:00`).getTime();
    if (Number.isFinite(t)) return t;
  }
  return Date.now();
}

export function buildRealAnalyticsBundle(params: {
  studySessions: StudySession[];
  quizAttempts: QuizAttempt[];
  xpEarnedEvents: XpEventRecord[];
  completedChapterIds: string[];
  chapters: Chapter[];
  subjects: SubjectInfo[];
  filters: AnalyticsFilterOptions;
  refDate?: Date;
}): RealAnalyticsBundle {
  const {
    studySessions,
    quizAttempts,
    xpEarnedEvents,
    completedChapterIds,
    chapters,
    subjects,
    filters,
    refDate = new Date(),
  } = params;

  const cutoffMs =
    filters.dateRange === '7d'
      ? refDate.getTime() - 7 * 86400000
      : filters.dateRange === '30d'
      ? refDate.getTime() - 30 * 86400000
      : 0;

  const completedSet = new Set(completedChapterIds);

  const scopedChapters = chapters.filter((c) => {
    if (filters.subjectId !== 'all' && c.subjectId !== filters.subjectId) return false;
    if (filters.chapterTitle !== 'all' && c.title !== filters.chapterTitle) return false;
    return true;
  });

  const filteredSessions = studySessions.filter((s) => {
    if (filters.subjectId !== 'all' && s.subjectId !== filters.subjectId) return false;
    if (filters.chapterTitle !== 'all' && s.note && !s.note.toLowerCase().includes(filters.chapterTitle.toLowerCase())) {
      return false;
    }
    if (cutoffMs > 0 && resolveSessionTimestampMs(s) < cutoffMs) return false;
    return true;
  });

  const filteredQuizzes = quizAttempts.filter((q) => {
    const subId = inferSubjectFromAttempt(q, subjects);
    if (filters.subjectId !== 'all' && subId !== filters.subjectId) return false;
    if (
      filters.chapterTitle !== 'all' &&
      !(q.quizTitle || '').toLowerCase().includes(filters.chapterTitle.toLowerCase())
    ) {
      return false;
    }
    if (cutoffMs > 0 && q.date && q.date !== 'Today') {
      const parsed = new Date(q.date).getTime();
      if (Number.isFinite(parsed) && parsed < cutoffMs) return false;
    }
    return true;
  });

  const filteredXpEvents = xpEarnedEvents.filter((e) => {
    if (filters.subjectId !== 'all' && e.subjectId && e.subjectId !== filters.subjectId) return false;
    if (
      filters.chapterTitle !== 'all' &&
      !(e.description || '').toLowerCase().includes(filters.chapterTitle.toLowerCase())
    ) {
      return false;
    }
    if (cutoffMs > 0 && (e.createdAtMs || 0) < cutoffMs) return false;
    return true;
  });

  const activeSubjects =
    filters.subjectId === 'all' ? subjects : subjects.filter((s) => s.id === filters.subjectId);

  const subjectBreakdown: AnalyticsSubjectSummary[] = activeSubjects.map((sub) => {
    const subChapters = scopedChapters.filter((c) => c.subjectId === sub.id);
    const doneChapters = subChapters.filter(
      (c) => completedSet.has(c.id) || (c.topics.length > 0 && c.topics.every((t) => t.isCompleted))
    ).length;

    const subMins =
      Math.round(
        (filteredSessions
          .filter((s) => s.subjectId === sub.id)
          .reduce((acc, s) => acc + (s.durationSeconds || 0), 0) /
          60) *
          10
      ) / 10;

    const subQuizzes = filteredQuizzes.filter((q) => inferSubjectFromAttempt(q, subjects) === sub.id);
    const avgScorePct =
      subQuizzes.length > 0
        ? Math.round(
            subQuizzes.reduce(
              (acc, q) =>
                acc +
                (typeof q.percentage === 'number'
                  ? q.percentage
                  : q.totalMarks > 0
                  ? (q.score / q.totalMarks) * 100
                  : q.accuracy || 0),
              0
            ) / subQuizzes.length
          )
        : null;

    const chapterPct =
      subChapters.length > 0 ? Math.round((doneChapters / subChapters.length) * 100) : 0;
    const masteryPct =
      avgScorePct !== null
        ? Math.round(chapterPct * 0.4 + avgScorePct * 0.6)
        : chapterPct;

    const subXp = filteredXpEvents
      .filter((e) => e.subjectId === sub.id)
      .reduce((sum, e) => sum + (e.points || 0), 0);

    return {
      subjectId: sub.id,
      name: sub.name,
      studyMinutes: subMins,
      quizCount: subQuizzes.length,
      avgScorePct,
      completedChapters: doneChapters,
      totalChapters: subChapters.length,
      masteryPct,
      xpEarned: subXp,
    };
  });

  const totalStudyMinutes =
    Math.round(
      (filteredSessions.reduce((sum, s) => sum + Math.max(0, s.durationSeconds || 0), 0) / 60) * 10
    ) / 10;

  const averageQuizPct =
    filteredQuizzes.length > 0
      ? Math.round(
          filteredQuizzes.reduce(
            (sum, q) =>
              sum +
              (typeof q.percentage === 'number'
                ? q.percentage
                : q.totalMarks > 0
                ? (q.score / q.totalMarks) * 100
                : q.accuracy || 0),
            0
          ) / filteredQuizzes.length
        )
      : 0;

  const xpEarned = filteredXpEvents.reduce((sum, e) => sum + (e.points || 0), 0);
  const chaptersCompleted = scopedChapters.filter(
    (c) => completedSet.has(c.id) || (c.topics.length > 0 && c.topics.every((t) => t.isCompleted))
  ).length;

  // 1. 3D-style Bar Data: Subject Quiz / Study comparison
  const bar3dData: AnalyticsChartDatum[] = subjectBreakdown.map((s, idx) => ({
    label: s.name.split(' ')[0].slice(0, 7),
    value: s.avgScorePct !== null ? s.avgScorePct : Math.round(s.studyMinutes),
    secondaryValue: s.studyMinutes,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
    meta: `${s.name}: ${s.avgScorePct !== null ? `${s.avgScorePct}% quiz avg` : 'No quizzes'} · ${s.studyMinutes}m study`,
  }));

  // 2. Line Chart Data: Quiz % trend chronologically
  const lineData: AnalyticsChartDatum[] = filteredQuizzes
    .slice(0, 10)
    .reverse()
    .map((q, idx) => {
      const pct =
        typeof q.percentage === 'number'
          ? q.percentage
          : q.totalMarks > 0
          ? Math.round((q.score / q.totalMarks) * 100)
          : Math.round(q.accuracy || 0);
      return {
        label: `Q${idx + 1}`,
        value: Math.max(0, Math.min(100, pct)),
        meta: `${q.quizTitle}: ${pct}% (${q.score}/${q.totalMarks})`,
      };
    });

  // 3. Scatter Plot: Quizzes (Time minutes on X vs Score % on Y) or study sessions (day index vs minutes)
  const scatterData: AnalyticsScatterDatum[] =
    filteredQuizzes.length > 0
      ? filteredQuizzes.slice(0, 15).map((q, idx) => {
          const mins = Math.max(1, Math.round(((q.timeTakenSeconds || 120) / 60) * 10) / 10);
          const pct =
            typeof q.percentage === 'number'
              ? q.percentage
              : q.totalMarks > 0
              ? Math.round((q.score / q.totalMarks) * 100)
              : Math.round(q.accuracy || 0);
          return {
            x: mins,
            y: Math.max(0, Math.min(100, pct)),
            label: q.quizTitle.slice(0, 14),
            meta: `${q.quizTitle}: ${mins}m · ${pct}%`,
            color: CHART_PALETTE[idx % CHART_PALETTE.length],
          };
        })
      : filteredSessions.slice(0, 15).map((s, idx) => {
          const mins = Math.round(((s.durationSeconds || 0) / 60) * 10) / 10;
          return {
            x: idx + 1,
            y: mins,
            label: s.subjectId.replace(/_/g, ' '),
            meta: `${s.dateKey}: ${mins}m`,
            color: CHART_PALETTE[idx % CHART_PALETTE.length],
          };
        });

  // 4. Radar Chart: Multi-subject mastery profile
  const radarData = subjectBreakdown.slice(0, 8).map((s) => ({
    label: s.name.split(' ')[0].slice(0, 8),
    value: s.masteryPct > 0 ? s.masteryPct : s.studyMinutes > 0 ? Math.min(100, Math.round(s.studyMinutes)) : 0,
  }));

  // 5. Pie Chart: Study time share per subject (or chapter counts when zero study time yet)
  const pieDataRaw = subjectBreakdown
    .filter((s) => s.studyMinutes > 0 || s.xpEarned > 0 || s.quizCount > 0)
    .map((s, idx) => ({
      label: s.name,
      value: s.studyMinutes > 0 ? s.studyMinutes : s.xpEarned > 0 ? s.xpEarned : s.quizCount,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      meta: `${s.name}: ${s.studyMinutes}m · ${s.xpEarned} XP`,
    }));
  const pieData: AnalyticsChartDatum[] = pieDataRaw;

  // 6. Doughnut Chart: Real quiz answer outcomes across attempts (correct vs incorrect vs unattempted)
  const totalCorrect = filteredQuizzes.reduce((acc, q) => acc + (q.correctCount ?? 0), 0);
  const totalIncorrect = filteredQuizzes.reduce((acc, q) => acc + (q.incorrectCount ?? 0), 0);
  const totalQs = filteredQuizzes.reduce((acc, q) => acc + (q.totalQuestions ?? 0), 0);
  const totalUnattempted = Math.max(0, totalQs - totalCorrect - totalIncorrect);
  const doughnutData: AnalyticsChartDatum[] =
    totalCorrect + totalIncorrect + totalUnattempted > 0
      ? [
          { label: 'Correct', value: totalCorrect, color: '#10b981' },
          { label: 'Incorrect', value: totalIncorrect, color: '#f43f5e' },
          { label: 'Skipped', value: totalUnattempted, color: '#94a3b8' },
        ].filter((d) => d.value > 0)
      : chaptersCompleted > 0 || scopedChapters.length > 0
      ? [
          { label: 'Completed Ch', value: chaptersCompleted, color: '#10b981' },
          { label: 'Remaining Ch', value: Math.max(0, scopedChapters.length - chaptersCompleted), color: '#6366f1' },
        ].filter((d) => d.value > 0)
      : [];

  // 7. Area Chart: Daily study minutes across window
  const windowDays = filters.dateRange === '7d' ? 7 : filters.dateRange === '30d' ? 14 : 10;
  const dailySeries = aggregateDailyStudyMinutes(filteredSessions, windowDays, refDate);
  const areaData: AnalyticsChartDatum[] = dailySeries.map((d) => ({
    label: d.label,
    value: d.minutes,
    meta: `${d.dateKey}: ${d.minutes} mins`,
  }));

  // 8. Progress Bars: Subject syllabus + quiz mastery
  const progressData: AnalyticsChartDatum[] = subjectBreakdown.map((s, idx) => ({
    label: s.name,
    value: s.masteryPct,
    secondaryValue: s.completedChapters,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
    meta: `${s.completedChapters}/${s.totalChapters} chapters · ${s.avgScorePct !== null ? `${s.avgScorePct}% quiz avg` : 'No quiz yet'}`,
  }));

  const sortedByPerf = [...subjectBreakdown].sort((a, b) => b.masteryPct - a.masteryPct);
  const strongSubjects = sortedByPerf
    .filter((s) => s.masteryPct >= 40 || (s.avgScorePct !== null && s.avgScorePct >= 65))
    .slice(0, 3);
  const focusSubjects = [...subjectBreakdown]
    .sort((a, b) => a.masteryPct - b.masteryPct)
    .filter((s) => !strongSubjects.some((st) => st.subjectId === s.subjectId))
    .slice(0, 3);

  return {
    summary: {
      xpEarned,
      quizzesCompleted: filteredQuizzes.length,
      averageQuizPct,
      chaptersCompleted,
      totalChaptersInScope: scopedChapters.length,
      totalStudyMinutes,
    },
    bar3dData,
    lineData,
    scatterData,
    radarData,
    pieData,
    doughnutData,
    areaData,
    progressData,
    subjectBreakdown,
    strongSubjects,
    focusSubjects,
  };
}

