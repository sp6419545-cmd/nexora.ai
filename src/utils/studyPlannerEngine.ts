import {
  Chapter,
  PracticeHistoryEntry,
  QuizAttempt,
  SubjectId,
  SubjectInfo,
} from '../types';

export interface WeakTopicInsight {
  id: string;
  subjectId: SubjectId;
  subjectName: string;
  topicTitle: string;
  accuracyPct: number | null;
  attemptsCount: number;
  severity: 'critical' | 'moderate' | 'recommended';
  track: 'ICSE' | 'JEE';
  reason: string;
}

export interface AdaptiveStudySession {
  id: string;
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayLabel: string;
  timeSlot: string;
  subjectId: SubjectId;
  subjectName: string;
  topicTitle: string;
  targetMinutes: number;
  focusType: 'Concept Repair' | 'Numerical Drill' | 'Active Recall' | 'Timed Mock Review';
  priority: 'high' | 'medium' | 'low';
  track: 'ICSE' | 'JEE';
  reason: string;
}

export interface AdaptiveWeeklyPlan {
  weakTopics: WeakTopicInsight[];
  sessions: AdaptiveStudySession[];
  totalWeeklyMinutes: number;
  dailyTargetMinutes: number;
}

const WEEK_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const JEE_SUBJECTS: SubjectId[] = ['physics', 'chemistry', 'mathematics'];

function getSubjectName(subjects: SubjectInfo[], subjectId: SubjectId): string {
  return (
    subjects.find((s) => s.id === subjectId)?.name ||
    subjectId.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

export function inferSubjectFromQuizTitle(title: string, quizId?: string): SubjectId {
  const combined = `${title || ''} ${quizId || ''}`.toLowerCase();
  if (/chem|acid|base|mole|periodic|organic|reaction|stoich/.test(combined)) return 'chemistry';
  if (/math|algebra|quadrat|trig|calc|geometry|calculus|matrix|matrices|integral/.test(combined)) {
    return 'mathematics';
  }
  if (/bio|cell|heart|digest|plant|genetics|respir|nervous|enzyme/.test(combined)) return 'biology';
  if (/comp|java|python|code|algorithm|binary|array/.test(combined)) return 'computer_science';
  if (/hist|civic|parliament|revolution|mughal/.test(combined)) return 'history_civics';
  if (/geo|climate|river|soil|map|toposheet/.test(combined)) return 'geography';
  if (/hindi|sahitya|vyakaran/.test(combined)) return 'hindi';
  if (/eng|grammar|literature|comprehension/.test(combined)) return 'english';
  return 'physics';
}

function getAttemptAccuracyPct(attempt: QuizAttempt): number {
  if (typeof attempt.percentage === 'number' && Number.isFinite(attempt.percentage)) {
    return Math.max(0, Math.min(100, Math.round(attempt.percentage)));
  }
  if (typeof attempt.accuracy === 'number' && Number.isFinite(attempt.accuracy)) {
    return Math.max(0, Math.min(100, Math.round(attempt.accuracy)));
  }
  const denom = attempt.totalQuestions ?? attempt.totalMarks ?? 0;
  const num = attempt.correctCount ?? attempt.score ?? 0;
  if (denom > 0) {
    return Math.max(0, Math.min(100, Math.round((num / denom) * 100)));
  }
  return 0;
}

export function analyzeWeakTopics(input: {
  quizAttempts: QuizAttempt[];
  practiceHistory?: PracticeHistoryEntry[];
  completedChapterIds?: string[];
  classLevel?: string;
  chapters: Chapter[];
  subjects: SubjectInfo[];
}): WeakTopicInsight[] {
  const {
    quizAttempts,
    practiceHistory = [],
    completedChapterIds = [],
    classLevel = '8',
    chapters,
    subjects,
  } = input;

  interface Bucket {
    subjectId: SubjectId;
    topicTitle: string;
    totalPct: number;
    count: number;
    track: 'ICSE' | 'JEE';
  }

  const buckets = new Map<string, Bucket>();

  for (const attempt of quizAttempts) {
    const title = String(attempt.quizTitle || 'Practice Quiz').trim();
    const subjId = inferSubjectFromQuizTitle(title, attempt.quizId);
    const isJee =
      /jee|nta|main|advanced|cbt/i.test(title) ||
      (JEE_SUBJECTS.includes(subjId) && classLevel.startsWith('jee'));
    const key = `${subjId}::${title.toLowerCase()}`;
    const pct = getAttemptAccuracyPct(attempt);

    const prev = buckets.get(key);
    if (prev) {
      prev.totalPct += pct;
      prev.count += 1;
    } else {
      buckets.set(key, {
        subjectId: subjId,
        topicTitle: title,
        totalPct: pct,
        count: 1,
        track: isJee ? 'JEE' : 'ICSE',
      });
    }
  }

  for (const entry of practiceHistory) {
    const subjId = (entry.subjectId || 'physics') as SubjectId;
    const title = String(entry.chapterTitle || `${getSubjectName(subjects, subjId)} Practice`).trim();
    const key = `${subjId}::${title.toLowerCase()}`;
    const pct =
      entry.questionCount > 0
        ? Math.max(0, Math.min(100, Math.round((entry.correctCount / entry.questionCount) * 100)))
        : 0;
    const isJee = /jee|foundation|main|advanced/i.test(title);
    const prev = buckets.get(key);
    if (prev) {
      prev.totalPct += pct;
      prev.count += 1;
    } else {
      buckets.set(key, {
        subjectId: subjId,
        topicTitle: title,
        totalPct: pct,
        count: 1,
        track: isJee ? 'JEE' : 'ICSE',
      });
    }
  }

  const scoredInsights: WeakTopicInsight[] = [];
  for (const [key, bucket] of buckets.entries()) {
    const avgPct = Math.round(bucket.totalPct / bucket.count);
    const severity: WeakTopicInsight['severity'] =
      avgPct < 55 ? 'critical' : avgPct < 75 ? 'moderate' : 'recommended';

    const subjectName = getSubjectName(subjects, bucket.subjectId);
    const reason =
      avgPct < 55
        ? `Average quiz accuracy is ${avgPct}% across ${bucket.count} attempt(s) — needs core concept repair & solved numericals.`
        : avgPct < 75
        ? `Accuracy is ${avgPct}% (${bucket.count} attempt(s)) — targeted formula drill can push this above 85%.`
        : `Scoring ${avgPct}% — schedule a quick spaced-repetition revision to lock retention.`;

    scoredInsights.push({
      id: `weak_${key.replace(/[^a-z0-9_]/gi, '_')}`,
      subjectId: bucket.subjectId,
      subjectName,
      topicTitle: bucket.topicTitle,
      accuracyPct: avgPct,
      attemptsCount: bucket.count,
      severity,
      track: bucket.track,
      reason,
    });
  }

  // Sort weakest first (lowest accuracy first, then most attempts)
  scoredInsights.sort((a, b) => {
    const accA = a.accuracyPct ?? 100;
    const accB = b.accuracyPct ?? 100;
    if (accA !== accB) return accA - accB;
    return b.attemptsCount - a.attemptsCount;
  });

  // Pad with untouched syllabus/JEE chapters so new students also receive actionable study recommendations
  const completedSet = new Set(completedChapterIds);
  const existingTitles = new Set(scoredInsights.map((w) => w.topicTitle.toLowerCase()));
  const normalizedLevel = classLevel.startsWith('jee') ? '10' : classLevel;
  const candidateChapters = [
    ...chapters.filter((c) => c.classLevel === normalizedLevel && !completedSet.has(c.id)),
    ...chapters.filter((c) => c.classLevel !== normalizedLevel && !completedSet.has(c.id)),
  ];

  for (const ch of candidateChapters) {
    if (scoredInsights.length >= 6) break;
    if (existingTitles.has(ch.title.toLowerCase())) continue;
    const isJee =
      JEE_SUBJECTS.includes(ch.subjectId) && (classLevel.startsWith('jee') || ch.classLevel === '10');
    scoredInsights.push({
      id: `unattempted_${ch.id}`,
      subjectId: ch.subjectId,
      subjectName: getSubjectName(subjects, ch.subjectId),
      topicTitle: ch.title,
      accuracyPct: null,
      attemptsCount: 0,
      severity: 'recommended',
      track: isJee ? 'JEE' : 'ICSE',
      reason: `Not completed yet in your Class ${ch.classLevel} syllabus — high-yield foundation chapter.`,
    });
    existingTitles.add(ch.title.toLowerCase());
  }

  return scoredInsights.slice(0, 6);
}

export function generateAdaptiveWeeklySchedule(input: {
  weakTopics: WeakTopicInsight[];
  dailyGoalMinutes: number;
  examTarget?: 'ICSE Board' | 'JEE Foundation' | 'JEE Main & Adv';
  subjects: SubjectInfo[];
}): AdaptiveWeeklyPlan {
  const dailyTarget = Math.max(30, Math.min(480, Math.round(input.dailyGoalMinutes || 120)));
  const weakPool =
    input.weakTopics.length > 0
      ? input.weakTopics
      : [
          {
            id: 'default_phys',
            subjectId: 'physics' as SubjectId,
            subjectName: getSubjectName(input.subjects, 'physics'),
            topicTitle: 'Force, Laws of Motion & Numericals',
            accuracyPct: null,
            attemptsCount: 0,
            severity: 'recommended' as const,
            track: 'JEE' as const,
            reason: 'Core high-weightage mechanics foundation.',
          },
          {
            id: 'default_chem',
            subjectId: 'chemistry' as SubjectId,
            subjectName: getSubjectName(input.subjects, 'chemistry'),
            topicTitle: 'Mole Concept & Chemical Equations',
            accuracyPct: null,
            attemptsCount: 0,
            severity: 'recommended' as const,
            track: 'ICSE' as const,
            reason: 'Essential stoichiometry foundation for ICSE & JEE.',
          },
          {
            id: 'default_math',
            subjectId: 'mathematics' as SubjectId,
            subjectName: getSubjectName(input.subjects, 'mathematics'),
            topicTitle: 'Quadratic Equations & Identities',
            accuracyPct: null,
            attemptsCount: 0,
            severity: 'recommended' as const,
            track: 'JEE' as const,
            reason: 'Key algebra chapter across boards and JEE.',
          },
        ];

  const sessions: AdaptiveStudySession[] = [];
  const primaryDuration = Math.max(25, Math.min(90, Math.round(dailyTarget * 0.55)));
  const secondaryDuration = Math.max(20, dailyTarget - primaryDuration);

  WEEK_DAYS.forEach((dayLabel, dayIdx) => {
    const primaryTopic = weakPool[dayIdx % weakPool.length];
    const secondaryTopic = weakPool[(dayIdx + 1) % weakPool.length];

    const primaryFocus: AdaptiveStudySession['focusType'] =
      dayIdx === 6
        ? 'Timed Mock Review'
        : primaryTopic.severity === 'critical'
        ? 'Concept Repair'
        : 'Numerical Drill';

    const secondaryFocus: AdaptiveStudySession['focusType'] =
      dayIdx % 2 === 0 ? 'Active Recall' : 'Numerical Drill';

    sessions.push({
      id: `adaptive_${dayIdx}_a`,
      dayIndex: dayIdx,
      dayLabel,
      timeSlot: '05:00 PM',
      subjectId: primaryTopic.subjectId,
      subjectName: primaryTopic.subjectName,
      topicTitle:
        dayIdx === 6
          ? `Weekly Cumulative Test Review: ${primaryTopic.topicTitle}`
          : primaryTopic.topicTitle,
      targetMinutes: primaryDuration,
      focusType: primaryFocus,
      priority: primaryTopic.severity === 'critical' ? 'high' : 'medium',
      track:
        input.examTarget &&
        input.examTarget !== 'ICSE Board' &&
        JEE_SUBJECTS.includes(primaryTopic.subjectId)
          ? 'JEE'
          : primaryTopic.track,
      reason: primaryTopic.reason,
    });

    sessions.push({
      id: `adaptive_${dayIdx}_b`,
      dayIndex: dayIdx,
      dayLabel,
      timeSlot: '07:15 PM',
      subjectId: secondaryTopic.subjectId,
      subjectName: secondaryTopic.subjectName,
      topicTitle: secondaryTopic.topicTitle,
      targetMinutes: secondaryDuration,
      focusType: secondaryFocus,
      priority: secondaryTopic.severity === 'critical' ? 'high' : 'medium',
      track: secondaryTopic.track,
      reason: secondaryTopic.reason,
    });
  });

  const totalWeeklyMinutes = sessions.reduce((sum, s) => sum + s.targetMinutes, 0);

  return {
    weakTopics: weakPool,
    sessions,
    totalWeeklyMinutes,
    dailyTargetMinutes: dailyTarget,
  };
}

export function getTodayDayIndex(now = new Date()): number {
  const jsDay = now.getDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

// ============================================================================
// SMART STUDY PLANNER (Exam Goals, Per-Day Availability & Dynamic Rebalancing)
// ============================================================================

export type SmartExamGoal =
  | 'JEE Advanced'
  | 'JEE Main'
  | 'JEE Foundation'
  | 'NEET'
  | 'ICSE Board'
  | 'CBSE Board';

export type StudyTimeWindow =
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Split Morning + Evening';

export type SmartSessionType = 'chapter' | 'quiz' | 'revision';

export type SmartSessionStatus = 'pending' | 'completed' | 'missed';

export interface SmartPlannerConfig {
  examGoal: SmartExamGoal;
  examDate: string; // YYYY-MM-DD
  dailyHours: number[]; // Length 7 (Mon..Sun), 0 = rest day
  preferredSlot: StudyTimeWindow;
  focusSubjects: SubjectId[];
  customNote?: string;
}

export interface SmartTimetableSession {
  id: string;
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayLabel: string;
  timeSlot: string;
  subjectId: SubjectId;
  subjectName: string;
  topicTitle: string;
  chapterId?: string;
  sessionType: SmartSessionType;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  priorityScore: number;
  status: SmartSessionStatus;
  reason: string;
  wasRescheduled?: boolean;
  rescheduledFromDay?: string;
  originalDayIndex?: number;
}

export interface SmartStudyPlanState {
  id: string;
  config: SmartPlannerConfig;
  sessions: SmartTimetableSession[];
  daysUntilExam: number;
  examPhase: 'Sprint (< 30d)' | 'Consolidation (30-90d)' | 'Foundation (90d+)';
  generatedAt: string;
  lastRebalancedAt?: string;
  rebalanceCount: number;
  rebalanceSummary?: string;
  deferredTopics: string[];
}

export interface SmartPlanStats {
  totalSessions: number;
  completedCount: number;
  pendingCount: number;
  missedCount: number;
  rescheduledCount: number;
  completedMinutes: number;
  plannedMinutes: number;
  behindMinutes: number;
  completionPct: number;
  paceStatus: 'On Track' | 'Behind Schedule' | 'Catch-Up Active' | 'Completed';
  byType: Record<SmartSessionType, number>;
}

const SMART_GOAL_SUBJECT_DEFAULTS: Record<SmartExamGoal, SubjectId[]> = {
  'JEE Advanced': ['physics', 'chemistry', 'mathematics'],
  'JEE Main': ['physics', 'chemistry', 'mathematics'],
  'JEE Foundation': ['physics', 'chemistry', 'mathematics'],
  NEET: ['biology', 'chemistry', 'physics'],
  'ICSE Board': ['physics', 'chemistry', 'mathematics', 'biology', 'english'],
  'CBSE Board': ['physics', 'chemistry', 'mathematics', 'biology', 'english'],
};

interface GoalTopicSeed {
  subjectId: SubjectId;
  topicTitle: string;
  chapterId?: string;
  weight: number;
}

const EXAM_GOAL_CURRICULUM_SEEDS: Record<SmartExamGoal, GoalTopicSeed[]> = {
  'JEE Advanced': [
    { subjectId: 'physics', topicTitle: 'Rotational Dynamics & Moment of Inertia', weight: 98 },
    { subjectId: 'mathematics', topicTitle: 'Definite Integration & Area Under Curves', weight: 96 },
    { subjectId: 'chemistry', topicTitle: 'Organic Reaction Mechanisms & Stereochemistry', weight: 95 },
    { subjectId: 'physics', topicTitle: 'Electrostatics, Gauss Law & Capacitors', weight: 93 },
    { subjectId: 'mathematics', topicTitle: 'Conic Sections & Vector 3D Geometry', weight: 91 },
    { subjectId: 'chemistry', topicTitle: 'Chemical Bonding, MOT & Coordination Compounds', weight: 89 },
    { subjectId: 'physics', topicTitle: 'Electromagnetic Induction & AC Circuits', weight: 87 },
    { subjectId: 'mathematics', topicTitle: 'Complex Numbers & Matrices', weight: 85 },
    { subjectId: 'chemistry', topicTitle: 'Electrochemistry & Chemical Kinetics', weight: 83 },
  ],
  'JEE Main': [
    { subjectId: 'physics', topicTitle: 'Kinematics, Laws of Motion & Work-Energy', weight: 96 },
    { subjectId: 'chemistry', topicTitle: 'Mole Concept, Thermodynamics & Equilibrium', weight: 94 },
    { subjectId: 'mathematics', topicTitle: 'Quadratic Equations, Sequences & Binomial', weight: 92 },
    { subjectId: 'physics', topicTitle: 'Current Electricity & Moving Charges', weight: 90 },
    { subjectId: 'mathematics', topicTitle: 'Limits, Continuity & Differential Calculus', weight: 88 },
    { subjectId: 'chemistry', topicTitle: 'Hydrocarbons & Haloalkanes', weight: 86 },
    { subjectId: 'physics', topicTitle: 'Ray & Wave Optics', weight: 84 },
    { subjectId: 'mathematics', topicTitle: 'Probability & Statistics', weight: 82 },
  ],
  'JEE Foundation': [
    { subjectId: 'physics', topicTitle: 'Force, Pressure & Laws of Motion', weight: 95 },
    { subjectId: 'mathematics', topicTitle: 'Linear Equations, Quadratics & Identities', weight: 93 },
    { subjectId: 'chemistry', topicTitle: 'Atomic Structure & Periodic Classification', weight: 91 },
    { subjectId: 'physics', topicTitle: 'Refraction of Light & Curved Lenses', weight: 88 },
    { subjectId: 'mathematics', topicTitle: 'Trigonometric Ratios & Coordinate Basics', weight: 86 },
    { subjectId: 'chemistry', topicTitle: 'Chemical Reactions & Stoichiometry', weight: 84 },
  ],
  NEET: [
    { subjectId: 'biology', topicTitle: 'Human Physiology: Digestion, Circulation & Neural', weight: 98 },
    { subjectId: 'biology', topicTitle: 'Cell Structure, Cell Cycle & Biomolecules', weight: 96 },
    { subjectId: 'chemistry', topicTitle: 'Organic Chemistry: General Principles & Isomerism', weight: 93 },
    { subjectId: 'physics', topicTitle: 'Optics, Semiconductors & Modern Physics', weight: 90 },
    { subjectId: 'biology', topicTitle: 'Genetics, Molecular Inheritance & Evolution', weight: 95 },
    { subjectId: 'chemistry', topicTitle: 'Equilibrium, p-Block & Coordination Chemistry', weight: 88 },
    { subjectId: 'physics', topicTitle: 'Mechanics, Gravitation & Properties of Matter', weight: 86 },
  ],
  'ICSE Board': [
    { subjectId: 'physics', topicTitle: 'Force, Work, Energy & Light Refraction', weight: 94 },
    { subjectId: 'chemistry', topicTitle: 'Periodic Properties, Bonding & Acids-Bases-Salts', weight: 92 },
    { subjectId: 'mathematics', topicTitle: 'GST, Banking, Quadratic Equations & Trigonometry', weight: 91 },
    { subjectId: 'biology', topicTitle: 'Cell Division, Plant Physiology & Nervous System', weight: 88 },
    { subjectId: 'english', topicTitle: 'Essay Writing, Precis & Literature Extract Analysis', weight: 84 },
    { subjectId: 'computer_science', topicTitle: 'Java OOP, Arrays & String Algorithms', weight: 82 },
  ],
  'CBSE Board': [
    { subjectId: 'mathematics', topicTitle: 'Polynomials, Trigonometry & Surface Areas', weight: 94 },
    { subjectId: 'physics', topicTitle: 'Electricity, Magnetic Effects & Light Reflection', weight: 92 },
    { subjectId: 'chemistry', topicTitle: 'Carbon Compounds, Metals & Chemical Equations', weight: 90 },
    { subjectId: 'biology', topicTitle: 'Life Processes, Control & Heredity', weight: 88 },
    { subjectId: 'english', topicTitle: 'Reading Comprehension, Grammar & Analytical Paragraph', weight: 82 },
  ],
};

export function getDefaultSubjectsForGoal(goal: SmartExamGoal): SubjectId[] {
  return [...(SMART_GOAL_SUBJECT_DEFAULTS[goal] || ['physics', 'chemistry', 'mathematics'])];
}

export function getDefaultExamDateISO(daysAhead = 75, now = new Date()): string {
  const target = new Date(now.getTime() + daysAhead * 86400000);
  return target.toISOString().slice(0, 10);
}

export function computeDaysUntilExam(examDateISO: string, now = new Date()): number {
  if (!examDateISO) return 60;
  const parsed = new Date(`${examDateISO.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return 60;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.ceil((parsed.getTime() - todayUtc) / 86400000);
  return Math.max(1, Math.min(1095, diffDays));
}

function formatSlotRange(startMinutesFromMidnight: number, durationMinutes: number): string {
  const fmt = (minsTotal: number) => {
    const clamped = ((Math.round(minsTotal) % 1440) + 1440) % 1440;
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };
  return `${fmt(startMinutesFromMidnight)} - ${fmt(startMinutesFromMidnight + durationMinutes)}`;
}

function getWindowStartMinutes(window: StudyTimeWindow, slotOrdinal: number): number {
  switch (window) {
    case 'Morning':
      return 6 * 60 + slotOrdinal * 70; // 06:00 AM onwards
    case 'Afternoon':
      return 14 * 60 + 30 + slotOrdinal * 70; // 02:30 PM onwards
    case 'Split Morning + Evening':
      return slotOrdinal % 2 === 0
        ? 6 * 60 + 30 + Math.floor(slotOrdinal / 2) * 70
        : 18 * 60 + Math.floor(slotOrdinal / 2) * 70;
    case 'Evening':
    default:
      return 17 * 60 + slotOrdinal * 70; // 05:00 PM onwards
  }
}

function normalizeWeeklyHours(raw: number[]): number[] {
  const base = Array.isArray(raw) ? raw.slice(0, 7) : [];
  while (base.length < 7) base.push(2);
  return base.map((h) => {
    const n = Number(h);
    if (!Number.isFinite(n)) return 2;
    return Math.max(0, Math.min(10, Math.round(n * 2) / 2));
  });
}

function assignTimeSlotsForWeek(
  sessions: SmartTimetableSession[],
  preferredSlot: StudyTimeWindow
): SmartTimetableSession[] {
  const dayCounters = [0, 0, 0, 0, 0, 0, 0];
  const withMinutes = sessions.map((s) => {
    const idx = Math.max(0, Math.min(6, s.dayIndex));
    const ord = dayCounters[idx];
    dayCounters[idx] += 1;
    const startMins = getWindowStartMinutes(preferredSlot, ord);
    return {
      startMins,
      session: {
        ...s,
        dayLabel: WEEK_DAYS[idx],
        timeSlot: formatSlotRange(startMins, s.durationMinutes),
      },
    };
  });

  withMinutes.sort(
    (a, b) => a.session.dayIndex - b.session.dayIndex || a.startMins - b.startMins
  );

  return withMinutes.map((entry) => entry.session);
}

export function generateSmartStudyPlan(input: {
  config: SmartPlannerConfig;
  weakTopics?: WeakTopicInsight[];
  chapters?: Chapter[];
  completedChapterIds?: string[];
  subjects: SubjectInfo[];
  now?: Date;
}): SmartStudyPlanState {
  const now = input.now || new Date();
  const normalizedHours = normalizeWeeklyHours(input.config.dailyHours);
  const focusSubjects: SubjectId[] =
    input.config.focusSubjects.length > 0
      ? input.config.focusSubjects
      : getDefaultSubjectsForGoal(input.config.examGoal);
  const focusSet = new Set<SubjectId>(focusSubjects);
  const daysUntilExam = computeDaysUntilExam(input.config.examDate, now);
  const examPhase: SmartStudyPlanState['examPhase'] =
    daysUntilExam <= 30
      ? 'Sprint (< 30d)'
      : daysUntilExam <= 90
      ? 'Consolidation (30-90d)'
      : 'Foundation (90d+)';

  const completedSet = new Set(input.completedChapterIds || []);
  const weakTopics = input.weakTopics || [];
  const weakBySubjectTitle = new Map<string, WeakTopicInsight>();
  weakTopics.forEach((w) => {
    weakBySubjectTitle.set(`${w.subjectId}::${w.topicTitle.toLowerCase()}`, w);
  });

  // 1. Assemble candidate topics ordered by weak-topic score + exam curriculum + syllabus chapters
  interface CandidateTopic {
    subjectId: SubjectId;
    topicTitle: string;
    chapterId?: string;
    weight: number;
    reason: string;
  }

  const candidates: CandidateTopic[] = [];
  const seenKeys = new Set<string>();

  for (const w of weakTopics) {
    if (!focusSet.has(w.subjectId)) continue;
    const key = `${w.subjectId}::${w.topicTitle.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const boost = w.severity === 'critical' ? 105 : w.severity === 'moderate' ? 92 : 78;
    candidates.push({
      subjectId: w.subjectId,
      topicTitle: w.topicTitle,
      weight: boost,
      reason: w.reason,
    });
  }

  for (const seed of EXAM_GOAL_CURRICULUM_SEEDS[input.config.examGoal] || []) {
    if (!focusSet.has(seed.subjectId)) continue;
    const key = `${seed.subjectId}::${seed.topicTitle.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    candidates.push({
      subjectId: seed.subjectId,
      topicTitle: seed.topicTitle,
      chapterId: seed.chapterId,
      weight: seed.weight,
      reason: `High-weightage ${input.config.examGoal} core module.`,
    });
  }

  for (const ch of input.chapters || []) {
    if (!focusSet.has(ch.subjectId) || completedSet.has(ch.id)) continue;
    const key = `${ch.subjectId}::${ch.title.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    candidates.push({
      subjectId: ch.subjectId,
      topicTitle: ch.title,
      chapterId: ch.id,
      weight: 74,
      reason: `Unfinished Class ${ch.classLevel} syllabus chapter aligned with ${input.config.examGoal}.`,
    });
  }

  if (candidates.length === 0) {
    focusSubjects.forEach((subj, idx) => {
      candidates.push({
        subjectId: subj,
        topicTitle: `${getSubjectName(input.subjects, subj)} Core Foundations & Problem Set`,
        weight: 85 - idx * 3,
        reason: `Core ${input.config.examGoal} focus block.`,
      });
    });
  }

  candidates.sort((a, b) => b.weight - a.weight);

  // 2. Build balanced session queue: Chapter Study -> Practice Quiz -> Spaced Revision
  interface QueuedTask {
    subjectId: SubjectId;
    topicTitle: string;
    chapterId?: string;
    sessionType: SmartSessionType;
    durationMinutes: number;
    priority: 'high' | 'medium' | 'low';
    priorityScore: number;
    reason: string;
    minDayGapFromPrev?: number;
    groupIdx: number;
  }

  const queue: QueuedTask[] = [];
  const sprintBias = daysUntilExam <= 30;
  const maxTopics = Math.min(candidates.length, 8);

  for (let i = 0; i < maxTopics; i++) {
    const cand = candidates[i];
    const basePriority: 'high' | 'medium' | 'low' =
      cand.weight >= 92 ? 'high' : cand.weight >= 82 ? 'medium' : 'low';

    // In sprint mode, prioritize quizzes & revisions before extra chapters
    if (sprintBias) {
      queue.push({
        subjectId: cand.subjectId,
        topicTitle: `${cand.topicTitle} — Timed Mock Quiz`,
        chapterId: cand.chapterId,
        sessionType: 'quiz',
        durationMinutes: 45,
        priority: basePriority,
        priorityScore: cand.weight + 4,
        reason: `${cand.reason} Sprint mode prioritizes timed recall.`,
        groupIdx: i,
      });
      queue.push({
        subjectId: cand.subjectId,
        topicTitle: `${cand.topicTitle} — Formula & Error Revision`,
        chapterId: cand.chapterId,
        sessionType: 'revision',
        durationMinutes: 40,
        priority: basePriority,
        priorityScore: cand.weight + 1,
        reason: 'Spaced-repetition formula lock-in before exam.',
        groupIdx: i,
      });
      if (i < 4) {
        queue.push({
          subjectId: cand.subjectId,
          topicTitle: cand.topicTitle,
          chapterId: cand.chapterId,
          sessionType: 'chapter',
          durationMinutes: 55,
          priority: 'medium',
          priorityScore: cand.weight - 6,
          reason: cand.reason,
          groupIdx: i,
        });
      }
    } else {
      queue.push({
        subjectId: cand.subjectId,
        topicTitle: cand.topicTitle,
        chapterId: cand.chapterId,
        sessionType: 'chapter',
        durationMinutes: 60,
        priority: basePriority,
        priorityScore: cand.weight + 2,
        reason: cand.reason,
        groupIdx: i,
      });
      queue.push({
        subjectId: cand.subjectId,
        topicTitle: `${cand.topicTitle} — Practice Quiz`,
        chapterId: cand.chapterId,
        sessionType: 'quiz',
        durationMinutes: 40,
        priority: basePriority,
        priorityScore: cand.weight,
        reason: `Test speed & accuracy after studying ${cand.topicTitle}.`,
        groupIdx: i,
      });
      queue.push({
        subjectId: cand.subjectId,
        topicTitle: `${cand.topicTitle} — Active Recall Revision`,
        chapterId: cand.chapterId,
        sessionType: 'revision',
        durationMinutes: 35,
        priority: basePriority === 'high' ? 'high' : 'medium',
        priorityScore: cand.weight - 3,
        reason: 'Spaced-repetition revision to prevent forgetting curve drop.',
        groupIdx: i,
      });
    }
  }

  // 3. Allocate sessions across Mon..Sun strictly respecting dailyHours[d] (0h = rest day)
  const dayRemainingMins = normalizedHours.map((h) => Math.round(h * 60));
  const rawSessions: SmartTimetableSession[] = [];
  const activeDayIndices = dayRemainingMins
    .map((m, idx) => (m >= 25 ? idx : -1))
    .filter((idx) => idx >= 0);

  if (activeDayIndices.length > 0) {
    // Track last scheduled day per topic group so chapter -> quiz -> revision naturally spans days
    const lastDayForGroup = new Map<number, number>();
    let seqCounter = 1;

    // Interleave by cycle: round 0 chapters, round 1 quizzes, round 2 revisions so each day gets variety
    const orderedQueue = [...queue].sort((a, b) => {
      const typeOrder = (t: SmartSessionType) => (t === 'chapter' ? 0 : t === 'quiz' ? 1 : 2);
      if (a.groupIdx !== b.groupIdx) return a.groupIdx - b.groupIdx;
      return typeOrder(a.sessionType) - typeOrder(b.sessionType);
    });

    // Two-pass placement: first respect spaced day gaps, then pack any remaining active minutes cleanly
    const unplaced: QueuedTask[] = [];
    let rrCursor = 0;

    for (const item of orderedQueue) {
      const prevDay = lastDayForGroup.get(item.groupIdx);
      const minPreferredDay = prevDay !== undefined ? prevDay + 1 : 0;

      let chosenDay = -1;
      for (let offset = 0; offset < 7; offset++) {
        const candidateDay = (minPreferredDay + offset) % 7;
        if (dayRemainingMins[candidateDay] >= item.durationMinutes) {
          chosenDay = candidateDay;
          break;
        }
      }

      if (chosenDay === -1) {
        // Fallback: fit partial block >= 30 mins on any day with space
        for (let offset = 0; offset < 7; offset++) {
          const candidateDay = (rrCursor + offset) % 7;
          if (dayRemainingMins[candidateDay] >= 30) {
            chosenDay = candidateDay;
            break;
          }
        }
      }

      if (chosenDay !== -1) {
        const allocDuration = Math.min(item.durationMinutes, dayRemainingMins[chosenDay]);
        dayRemainingMins[chosenDay] -= allocDuration;
        lastDayForGroup.set(item.groupIdx, chosenDay);
        rrCursor = (chosenDay + 1) % 7;

        rawSessions.push({
          id: `ssp_${now.getTime().toString(36)}_${seqCounter++}`,
          dayIndex: chosenDay,
          dayLabel: WEEK_DAYS[chosenDay],
          timeSlot: '',
          subjectId: item.subjectId,
          subjectName: getSubjectName(input.subjects, item.subjectId),
          topicTitle: item.topicTitle,
          chapterId: item.chapterId,
          sessionType: item.sessionType,
          durationMinutes: allocDuration,
          priority: item.priority,
          priorityScore: item.priorityScore,
          status: 'pending',
          reason:
            input.config.customNote?.trim() && seqCounter === 2
              ? `${item.reason} Note: ${input.config.customNote.trim().slice(0, 70)}`
              : item.reason,
          originalDayIndex: chosenDay,
        });
      } else {
        unplaced.push(item);
      }
    }

    // If high-hour days still have unused >=30m capacity, fill with extra revision/quiz drills
    let safetySpin = 0;
    while (safetySpin < 14) {
      safetySpin += 1;
      const openDay = dayRemainingMins.findIndex((m) => m >= 35);
      if (openDay === -1) break;
      const extraTask =
        unplaced.shift() ||
        candidates[safetySpin % candidates.length];
      if (!extraTask) break;
      const dur = Math.min(45, dayRemainingMins[openDay]);
      dayRemainingMins[openDay] -= dur;
      const extraType: SmartSessionType =
        'sessionType' in extraTask
          ? extraTask.sessionType
          : safetySpin % 2 === 0
          ? 'quiz'
          : 'revision';
      rawSessions.push({
        id: `ssp_${now.getTime().toString(36)}_${seqCounter++}`,
        dayIndex: openDay,
        dayLabel: WEEK_DAYS[openDay],
        timeSlot: '',
        subjectId: extraTask.subjectId,
        subjectName: getSubjectName(input.subjects, extraTask.subjectId),
        topicTitle:
          'sessionType' in extraTask
            ? extraTask.topicTitle
            : `${extraTask.topicTitle} — ${extraType === 'quiz' ? 'Practice Quiz' : 'Revision Drill'}`,
        chapterId: extraTask.chapterId,
        sessionType: extraType,
        durationMinutes: dur,
        priority: 'medium',
        priorityScore: 'priorityScore' in extraTask ? extraTask.priorityScore : extraTask.weight,
        status: 'pending',
        reason: extraTask.reason,
        originalDayIndex: openDay,
      });
    }
  }

  rawSessions.sort((a, b) => a.dayIndex - b.dayIndex || b.priorityScore - a.priorityScore);
  const slotted = assignTimeSlotsForWeek(rawSessions, input.config.preferredSlot);

  return {
    id: `plan_${now.getTime().toString(36)}`,
    config: {
      ...input.config,
      dailyHours: normalizedHours,
      focusSubjects,
    },
    sessions: slotted,
    daysUntilExam,
    examPhase,
    generatedAt: now.toISOString(),
    rebalanceCount: 0,
    deferredTopics: [],
  };
}

export function rebalanceSmartStudyPlan(
  plan: SmartStudyPlanState,
  options?: {
    currentDayIndex?: number;
    maxExtraMinutesPerDay?: number;
    now?: Date;
  }
): SmartStudyPlanState {
  const now = options?.now || new Date();
  const currentDay = Math.max(0, Math.min(6, options?.currentDayIndex ?? getTodayDayIndex(now)));
  const maxExtraBuffer = Math.max(0, Math.min(90, options?.maxExtraMinutesPerDay ?? 45));
  const dailyHours = normalizeWeeklyHours(plan.config.dailyHours);

  // Auto-flag any earlier-day pending sessions as missed if user invokes catch-up for past days
  const prepared = plan.sessions.map((s) =>
    s.status === 'pending' && s.dayIndex < currentDay ? { ...s, status: 'missed' as const } : { ...s }
  );

  const missedBacklog = prepared
    .filter((s) => s.status === 'missed')
    .sort((a, b) => b.priorityScore - a.priorityScore);

  if (missedBacklog.length === 0) {
    return {
      ...plan,
      rebalanceSummary: 'No missed sessions detected — you are right on pace!',
    };
  }

  const keptFixed = prepared.filter((s) => s.status === 'completed');
  const upcomingPending = prepared.filter((s) => s.status === 'pending' && s.dayIndex >= currentDay);

  // Remaining base capacity on days [currentDay .. 6] (respecting 0h rest days!)
  const usedBaseMins = [0, 0, 0, 0, 0, 0, 0];
  for (const s of [...keptFixed, ...upcomingPending]) {
    usedBaseMins[s.dayIndex] += s.durationMinutes;
  }

  const baseOpenCap = dailyHours.map((hrs, idx) =>
    idx < currentDay || hrs <= 0 ? 0 : Math.max(0, Math.round(hrs * 60) - usedBaseMins[idx])
  );
  const bufferCap = dailyHours.map((hrs, idx) =>
    idx < currentDay || hrs <= 0 ? 0 : maxExtraBuffer
  );

  const placedBacklog: SmartTimetableSession[] = [];
  const deferredTopics: string[] = [...(plan.deferredTopics || [])];
  const workingUpcoming = [...upcomingPending];
  let catchUpMinutesAdded = 0;

  for (const missed of missedBacklog) {
    let targetDay = -1;

    // 1. Look for existing free capacity on upcoming active days (currentDay .. 6)
    for (let d = currentDay; d < 7; d++) {
      if (baseOpenCap[d] >= missed.durationMinutes) {
        targetDay = d;
        baseOpenCap[d] -= missed.durationMinutes;
        break;
      }
    }

    // 2. Use controlled catch-up buffer on active days (+maxExtraBuffer mins max, never on 0h rest days)
    if (targetDay === -1) {
      for (let d = currentDay; d < 7; d++) {
        const combinedCap = baseOpenCap[d] + bufferCap[d];
        if (dailyHours[d] > 0 && combinedCap >= missed.durationMinutes) {
          targetDay = d;
          const fromBase = Math.min(baseOpenCap[d], missed.durationMinutes);
          baseOpenCap[d] -= fromBase;
          const fromBuf = missed.durationMinutes - fromBase;
          bufferCap[d] -= fromBuf;
          catchUpMinutesAdded += fromBuf;
          break;
        }
      }
    }

    // 3. Preempt lowest-priority future pending item if missed item is higher priority
    if (targetDay === -1) {
      const lowestIdx = workingUpcoming.reduce((bestIdx, cand, idx, arr) => {
        if (bestIdx === -1) return idx;
        return cand.priorityScore < arr[bestIdx].priorityScore ? idx : bestIdx;
      }, -1);

      if (
        lowestIdx !== -1 &&
        missed.priorityScore >= workingUpcoming[lowestIdx].priorityScore
      ) {
        const bumped = workingUpcoming.splice(lowestIdx, 1)[0];
        deferredTopics.push(`${bumped.subjectName}: ${bumped.topicTitle}`);
        targetDay = bumped.dayIndex;
      }
    }

    if (targetDay !== -1) {
      placedBacklog.push({
        ...missed,
        dayIndex: targetDay,
        dayLabel: WEEK_DAYS[targetDay],
        status: 'pending',
        wasRescheduled: true,
        rescheduledFromDay: missed.rescheduledFromDay || missed.dayLabel,
      });
    } else {
      deferredTopics.push(`${missed.subjectName}: ${missed.topicTitle}`);
    }
  }

  const combined = [...keptFixed, ...workingUpcoming, ...placedBacklog].sort(
    (a, b) => a.dayIndex - b.dayIndex || b.priorityScore - a.priorityScore
  );

  const reslotted = assignTimeSlotsForWeek(combined, plan.config.preferredSlot);

  const rescheduledLen = placedBacklog.length;
  const deferredLen = Math.max(0, deferredTopics.length - (plan.deferredTopics?.length || 0));
  const summaryParts = [
    `Dynamically rescheduled ${rescheduledLen} missed session${rescheduledLen === 1 ? '' : 's'} into upcoming study slots`,
  ];
  if (catchUpMinutesAdded > 0) {
    summaryParts.push(`with +${catchUpMinutesAdded}m catch-up buffer across active days`);
  }
  if (deferredLen > 0) {
    summaryParts.push(`(${deferredLen} lower-priority item(s) rolled cleanly to next week)`);
  }

  return {
    ...plan,
    sessions: reslotted,
    lastRebalancedAt: now.toISOString(),
    rebalanceCount: (plan.rebalanceCount || 0) + 1,
    rebalanceSummary: `${summaryParts.join(' ')}.`,
    deferredTopics: Array.from(new Set(deferredTopics)).slice(0, 12),
  };
}

export function markSessionAndRebalance(
  plan: SmartStudyPlanState,
  sessionId: string,
  status: SmartSessionStatus,
  options?: { currentDayIndex?: number; maxExtraMinutesPerDay?: number; now?: Date }
): SmartStudyPlanState {
  const updatedSessions = plan.sessions.map((s) =>
    s.id === sessionId ? { ...s, status } : s
  );
  const nextPlan: SmartStudyPlanState = {
    ...plan,
    sessions: updatedSessions,
  };
  if (status === 'missed') {
    return rebalanceSmartStudyPlan(nextPlan, options);
  }
  return nextPlan;
}

export function computeSmartPlanStats(plan: SmartStudyPlanState): SmartPlanStats {
  const totalSessions = plan.sessions.length;
  let completedCount = 0;
  let pendingCount = 0;
  let missedCount = 0;
  let rescheduledCount = 0;
  let completedMinutes = 0;
  let plannedMinutes = 0;
  let behindMinutes = 0;
  const byType: Record<SmartSessionType, number> = {
    chapter: 0,
    quiz: 0,
    revision: 0,
  };

  for (const s of plan.sessions) {
    plannedMinutes += s.durationMinutes;
    byType[s.sessionType] += 1;
    if (s.wasRescheduled) rescheduledCount += 1;
    if (s.status === 'completed') {
      completedCount += 1;
      completedMinutes += s.durationMinutes;
    } else if (s.status === 'missed') {
      missedCount += 1;
      behindMinutes += s.durationMinutes;
    } else {
      pendingCount += 1;
    }
  }

  const completionPct =
    plannedMinutes > 0 ? Math.round((completedMinutes / plannedMinutes) * 100) : 0;

  let paceStatus: SmartPlanStats['paceStatus'] = 'On Track';
  if (totalSessions > 0 && completedCount === totalSessions) {
    paceStatus = 'Completed';
  } else if (missedCount > 0) {
    paceStatus = 'Behind Schedule';
  } else if (rescheduledCount > 0) {
    paceStatus = 'Catch-Up Active';
  }

  return {
    totalSessions,
    completedCount,
    pendingCount,
    missedCount,
    rescheduledCount,
    completedMinutes,
    plannedMinutes,
    behindMinutes,
    completionPct,
    paceStatus,
    byType,
  };
}

