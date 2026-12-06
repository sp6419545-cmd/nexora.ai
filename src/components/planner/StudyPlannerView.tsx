import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FastForward,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import { SubjectId } from '../../types';
import {
  analyzeWeakTopics,
  computeDaysUntilExam,
  computeSmartPlanStats,
  generateSmartStudyPlan,
  getDefaultExamDateISO,
  getDefaultSubjectsForGoal,
  getTodayDayIndex,
  markSessionAndRebalance,
  rebalanceSmartStudyPlan,
  SmartExamGoal,
  SmartPlannerConfig,
  SmartSessionType,
  SmartStudyPlanState,
  SmartTimetableSession,
  StudyTimeWindow,
} from '../../utils/studyPlannerEngine';
import {
  fetchSmartStudyPlanFromFirestore,
  saveSmartStudyPlanInFirestore,
} from '../../services/studyService';

const DAY_SHORT_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const EXAM_GOALS: SmartExamGoal[] = [
  'JEE Advanced',
  'JEE Main',
  'JEE Foundation',
  'NEET',
  'ICSE Board',
  'CBSE Board',
];

const STUDY_WINDOWS: StudyTimeWindow[] = [
  'Morning',
  'Afternoon',
  'Evening',
  'Split Morning + Evening',
];

const SESSION_TYPE_LABELS: Record<SmartSessionType, string> = {
  chapter: 'Chapter Study',
  quiz: 'Practice Quiz',
  revision: 'Revision Session',
};

function mapProfileExamToSmartGoal(grade: string, targetExam?: string): SmartExamGoal {
  if (targetExam === 'JEE Advanced') return 'JEE Advanced';
  if (targetExam === 'JEE Main') return 'JEE Main';
  if (targetExam === 'JEE Foundation' || grade === 'jee_foundation') return 'JEE Foundation';
  if (grade === 'jee_prep') return 'JEE Main';
  return 'ICSE Board';
}

function getStorageKey(uid?: string | null): string {
  const safeUid = uid && uid.trim() ? uid.trim() : 'guest';
  return `nexora_smart_study_plan_v2_${safeUid}`;
}

export const StudyPlannerView: React.FC = () => {
  const {
    tasks,
    addTask,
    setTaskStatus,
    deleteTask,
    user,
    activeClass,
    quizAttempts,
    learningMemory,
    completedChapterIds,
    openAiTutorWithContext,
    setActiveView,
    setSelectedSubjectId,
  } = useApp();

  const userKey = user.uid || user.id || 'guest';
  const todayDayIndex = getTodayDayIndex();

  const weakTopics = useMemo(
    () =>
      analyzeWeakTopics({
        quizAttempts,
        practiceHistory: learningMemory?.practiceHistory || [],
        completedChapterIds,
        classLevel: activeClass || user.grade,
        chapters: CHAPTERS_DATA,
        subjects: SUBJECTS,
      }),
    [quizAttempts, learningMemory?.practiceHistory, completedChapterIds, activeClass, user.grade]
  );

  const defaultGoal = useMemo(
    () => mapProfileExamToSmartGoal(user.grade, user.targetExam),
    [user.grade, user.targetExam]
  );

  const buildInitialPlan = (goal: SmartExamGoal): SmartStudyPlanState =>
    generateSmartStudyPlan({
      config: {
        examGoal: goal,
        examDate: getDefaultExamDateISO(75),
        dailyHours: [2.5, 2.5, 2.5, 2.5, 2.5, 5, 4],
        preferredSlot: 'Evening',
        focusSubjects: getDefaultSubjectsForGoal(goal),
        customNote: '',
      },
      weakTopics,
      chapters: CHAPTERS_DATA,
      completedChapterIds,
      subjects: SUBJECTS,
    });

  const [smartPlan, setSmartPlan] = useState<SmartStudyPlanState>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(getStorageKey(userKey));
        if (raw) {
          const parsed = JSON.parse(raw) as SmartStudyPlanState;
          if (parsed && parsed.config && Array.isArray(parsed.sessions)) {
            return {
              ...parsed,
              daysUntilExam: computeDaysUntilExam(parsed.config.examDate),
            };
          }
        }
      } catch {
        // Fallback to generated default
      }
    }
    return buildInitialPlan(defaultGoal);
  });

  // Draft form controls synced with current plan config
  const [draftGoal, setDraftGoal] = useState<SmartExamGoal>(smartPlan.config.examGoal);
  const [draftExamDate, setDraftExamDate] = useState<string>(smartPlan.config.examDate);
  const [draftDailyHours, setDraftDailyHours] = useState<number[]>(smartPlan.config.dailyHours);
  const [draftSlot, setDraftSlot] = useState<StudyTimeWindow>(smartPlan.config.preferredSlot);
  const [draftSubjects, setDraftSubjects] = useState<SubjectId[]>(smartPlan.config.focusSubjects);
  const [draftNote, setDraftNote] = useState<string>(smartPlan.config.customNote || '');

  // Timetable filters
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | 'all'>('all');
  const [sessionTypeFilter, setSessionTypeFilter] = useState<'all' | SmartSessionType>('all');
  const [addedTaskIds, setAddedTaskIds] = useState<Record<string, boolean>>({});
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Task manager state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState<SubjectId>('physics');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('high');

  const cloudLoadedUidRef = useRef<string | null>(null);

  const persistPlan = (nextPlan: SmartStudyPlanState) => {
    setSmartPlan(nextPlan);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(getStorageKey(userKey), JSON.stringify(nextPlan));
      } catch {
        // Ignore quota warnings
      }
    }
    if (user.uid) {
      saveSmartStudyPlanInFirestore(user.uid, nextPlan).catch((err) => {
        console.warn('Firestore smart plan save skipped:', err);
      });
    }
  };

  // Load saved plan from Firestore when signed in
  useEffect(() => {
    const uid = user.uid;
    if (!uid || cloudLoadedUidRef.current === uid) return;
    cloudLoadedUidRef.current = uid;
    let active = true;

    fetchSmartStudyPlanFromFirestore(uid)
      .then((cloudPlan) => {
        if (!active || !cloudPlan) return;
        const hydrated: SmartStudyPlanState = {
          ...cloudPlan,
          daysUntilExam: computeDaysUntilExam(cloudPlan.config.examDate),
        };
        setSmartPlan(hydrated);
        setDraftGoal(hydrated.config.examGoal);
        setDraftExamDate(hydrated.config.examDate);
        setDraftDailyHours(hydrated.config.dailyHours);
        setDraftSlot(hydrated.config.preferredSlot);
        setDraftSubjects(hydrated.config.focusSubjects);
        setDraftNote(hydrated.config.customNote || '');
        try {
          window.localStorage.setItem(getStorageKey(uid), JSON.stringify(hydrated));
        } catch {
          // Ignore storage error
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user.uid]);

  const stats = useMemo(() => computeSmartPlanStats(smartPlan), [smartPlan]);
  const draftWeeklyHours = useMemo(
    () => draftDailyHours.reduce((sum, h) => sum + (Number(h) || 0), 0),
    [draftDailyHours]
  );
  const draftDaysLeft = useMemo(() => computeDaysUntilExam(draftExamDate), [draftExamDate]);

  const pastDueCount = useMemo(
    () =>
      smartPlan.sessions.filter(
        (s) => s.status === 'pending' && s.dayIndex < todayDayIndex
      ).length,
    [smartPlan.sessions, todayDayIndex]
  );

  const handleGoalChange = (goal: SmartExamGoal) => {
    setDraftGoal(goal);
    setDraftSubjects(getDefaultSubjectsForGoal(goal));
  };

  const handleDayHourChange = (dayIdx: number, rawVal: number) => {
    const clamped = Math.max(0, Math.min(10, Math.round(rawVal * 2) / 2));
    setDraftDailyHours((prev) => prev.map((h, i) => (i === dayIdx ? clamped : h)));
  };

  const applyAvailabilityPreset = (preset: 'balanced' | 'weekend' | 'sprint') => {
    if (preset === 'balanced') {
      setDraftDailyHours([2.5, 2.5, 2.5, 2.5, 2.5, 5, 4]);
    } else if (preset === 'weekend') {
      setDraftDailyHours([2, 2, 0, 2, 2, 6, 6]);
    } else {
      setDraftDailyHours([6, 6, 6, 6, 6, 7, 5]);
    }
  };

  const toggleSubject = (subjectId: SubjectId) => {
    setDraftSubjects((prev) => {
      if (prev.includes(subjectId)) {
        return prev.length > 1 ? prev.filter((id) => id !== subjectId) : prev;
      }
      return [...prev, subjectId];
    });
  };

  const handleGenerateTimetable = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const config: SmartPlannerConfig = {
      examGoal: draftGoal,
      examDate: draftExamDate,
      dailyHours: draftDailyHours,
      preferredSlot: draftSlot,
      focusSubjects: draftSubjects,
      customNote: draftNote.trim(),
    };
    const nextPlan = generateSmartStudyPlan({
      config,
      weakTopics,
      chapters: CHAPTERS_DATA,
      completedChapterIds,
      subjects: SUBJECTS,
    });
    setAddedTaskIds({});
    setSelectedDayFilter('all');
    setSessionTypeFilter('all');
    persistPlan(nextPlan);
    setSyncNotice(
      `Generated ${nextPlan.sessions.length} ${config.examGoal} sessions across ${
        draftDailyHours.filter((h) => h > 0).length
      } active day(s).`
    );
  };

  const handleSessionStatus = (sessionId: string, nextStatus: 'completed' | 'missed' | 'pending') => {
    const updated = markSessionAndRebalance(smartPlan, sessionId, nextStatus, {
      currentDayIndex: todayDayIndex,
      maxExtraMinutesPerDay: 45,
    });
    persistPlan(updated);
    if (nextStatus === 'missed' && updated.rebalanceSummary) {
      setSyncNotice(updated.rebalanceSummary);
    }
  };

  const handleAutoRebalanceCatchUp = () => {
    const updated = rebalanceSmartStudyPlan(smartPlan, {
      currentDayIndex: todayDayIndex,
      maxExtraMinutesPerDay: 45,
    });
    persistPlan(updated);
    if (updated.rebalanceSummary) {
      setSyncNotice(updated.rebalanceSummary);
    }
  };

  // Allows students (or demos) to test what happens if earlier sessions fall behind
  const handleSimulateBehindSchedule = () => {
    const firstPending = smartPlan.sessions.find((s) => s.status === 'pending');
    if (!firstPending) return;
    const targetDay = Math.min(6, firstPending.dayIndex + 1);
    const updated = markSessionAndRebalance(smartPlan, firstPending.id, 'missed', {
      currentDayIndex: targetDay,
      maxExtraMinutesPerDay: 45,
    });
    persistPlan(updated);
    setSyncNotice(
      updated.rebalanceSummary || 'Simulated missed session and dynamically balanced upcoming days.'
    );
  };

  const handleAddSessionToTasks = (sess: SmartTimetableSession) => {
    addTask(
      `[${sess.dayLabel} · ${SESSION_TYPE_LABELS[sess.sessionType]}] ${sess.topicTitle} (${sess.durationMinutes}m)`,
      sess.subjectId,
      sess.priority,
      'not_started'
    );
    setAddedTaskIds((prev) => ({ ...prev, [sess.id]: true }));
  };

  const handleOpenSessionAction = (sess: SmartTimetableSession) => {
    if (sess.sessionType === 'quiz') {
      setSelectedSubjectId(sess.subjectId);
      setActiveView('quiz');
      return;
    }
    openAiTutorWithContext({
      module:
        smartPlan.config.examGoal.startsWith('JEE') ? 'jee_tutor' : 'revision_assistant',
      subjectId: sess.subjectId,
      chapterTitle: sess.topicTitle,
      classLevel: activeClass,
      prompt: `Guide me through my ${SESSION_TYPE_LABELS[sess.sessionType]} for ${smartPlan.config.examGoal}: "${sess.topicTitle}" (${sess.subjectName}). Include key formulas and 2 practice questions.`,
      autoSend: true,
    });
  };

  const handleEnableStudyNotifications = async () => {
    const nextSess =
      smartPlan.sessions.find((s) => s.status === 'pending' && s.dayIndex >= todayDayIndex) ||
      smartPlan.sessions[0];
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus(
        'In-app session reminders enabled (browser desktop notifications unavailable in this frame).'
      );
      return;
    }
    try {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification('NEXORA Smart Study Reminder', {
          body: nextSess
            ? `${nextSess.dayLabel} ${nextSess.timeSlot}: ${nextSess.subjectName} — ${nextSess.topicTitle} (${nextSess.durationMinutes}m)`
            : 'Daily study reminders activated for your timetable!',
        });
        setNotifStatus('Desktop push notifications enabled & next study session reminder scheduled.');
      } else {
        setNotifStatus(
          'Browser notifications blocked — in-app session reminders remain active.'
        );
      }
    } catch {
      setNotifStatus(
        'In-app study reminders active (desktop push prompt restricted in embedded frame).'
      );
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask(newTaskTitle.trim(), newTaskSubject, newTaskPriority, 'not_started');
    setNewTaskTitle('');
  };

  const visibleSessions = useMemo(() => {
    return smartPlan.sessions.filter((s) => {
      if (selectedDayFilter !== 'all' && s.dayIndex !== selectedDayFilter) return false;
      if (sessionTypeFilter !== 'all' && s.sessionType !== sessionTypeFilter) return false;
      return true;
    });
  }, [smartPlan.sessions, selectedDayFilter, sessionTypeFilter]);

  const dayTotalMinutes = useMemo(() => {
    const totals = [0, 0, 0, 0, 0, 0, 0];
    smartPlan.sessions.forEach((s) => {
      if (s.dayIndex >= 0 && s.dayIndex < 7) totals[s.dayIndex] += s.durationMinutes;
    });
    return totals;
  }, [smartPlan.sessions]);

  return (
    <div className="space-y-6 pb-12" data-testid="smart-study-planner-view">
      {/* 1. Header & Exam Countdown / Pace Summary */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Adaptive Study Timetable · Auto-Rebalancing Engine</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Smart Study Planner
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Set your target exam, exam date, and per-day study hours. NEXORA automatically schedules chapters, practice quizzes, and spaced-repetition revisions—and dynamically reschedules if you fall behind.
            </p>
          </div>

          <button
            type="button"
            data-testid="planner-enable-notifications-btn"
            onClick={handleEnableStudyNotifications}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
          >
            <BellRing className="w-4 h-4" />
            <span>Schedule Reminder</span>
          </button>
        </div>

        {/* Clean Typographic Metric Strip (Single Elevation, Tabular Numerals) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Target
            </span>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
              {smartPlan.config.examGoal}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span data-testid="smart-plan-days-left">{smartPlan.daysUntilExam}</span> days left · {smartPlan.examPhase}
            </p>
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Weekly Mix
            </span>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {Math.round((stats.plannedMinutes / 60) * 10) / 10}h / week
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.byType.chapter} Chapters · {stats.byType.quiz} Quizzes · {stats.byType.revision} Revisions
            </p>
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Weekly Completion
            </span>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {stats.completedCount}/{stats.totalSessions} ({stats.completionPct}%)
            </p>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-1.5 overflow-hidden">
              <div
                className="h-full bg-indigo-600 dark:bg-sky-400 transition-all"
                style={{ width: `${Math.min(100, stats.completionPct)}%` }}
              />
            </div>
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Schedule Pace
            </span>
            <p
              data-testid="smart-plan-pace-status"
              className={`text-lg font-extrabold mt-0.5 ${
                stats.paceStatus === 'Completed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : stats.paceStatus === 'Catch-Up Active'
                  ? 'text-amber-600 dark:text-amber-400'
                  : stats.paceStatus === 'Behind Schedule'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-indigo-600 dark:text-sky-400'
              }`}
            >
              {stats.paceStatus}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.rescheduledCount} rescheduled · {pastDueCount} past-due
            </p>
          </div>
        </div>

        {(notifStatus || syncNotice || smartPlan.rebalanceSummary) && (
          <div className="space-y-2">
            {notifStatus && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200">
                {notifStatus}
              </div>
            )}
            {(syncNotice || smartPlan.rebalanceSummary) && (
              <div
                data-testid="smart-plan-rebalance-banner"
                className="px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{syncNotice || smartPlan.rebalanceSummary}</span>
                {smartPlan.deferredTopics.length > 0 && (
                  <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
                    Next-week carryover: {smartPlan.deferredTopics.length} topic(s)
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Goal & Weekly Availability Configurator */}
      <form
        onSubmit={handleGenerateTimetable}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Exam Goal &amp; Availability Setup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set 0h on any day for an automatic rest day — sessions are never scheduled on off days.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyAvailabilityPreset('balanced')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              School + Prep (2.5h / 5h)
            </button>
            <button
              type="button"
              onClick={() => applyAvailabilityPreset('weekend')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Wed Rest + Weekend Focus
            </button>
            <button
              type="button"
              onClick={() => applyAvailabilityPreset('sprint')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Full Sprint (6h/day)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          <div>
            <label
              htmlFor="smart-exam-goal-select"
              className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1"
            >
              Exam Goal
            </label>
            <select
              id="smart-exam-goal-select"
              data-testid="smart-exam-goal-select"
              value={draftGoal}
              onChange={(e) => handleGoalChange(e.target.value as SmartExamGoal)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            >
              {EXAM_GOALS.map((goal) => (
                <option key={goal} value={goal}>
                  {goal}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="smart-exam-date-input"
              className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1"
            >
              Target Exam Date ({draftDaysLeft}d left)
            </label>
            <input
              id="smart-exam-date-input"
              data-testid="smart-exam-date-input"
              type="date"
              value={draftExamDate}
              onChange={(e) => setDraftExamDate(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white font-mono outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="smart-slot-select"
              className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1"
            >
              Preferred Study Window
            </label>
            <select
              id="smart-slot-select"
              data-testid="smart-slot-select"
              value={draftSlot}
              onChange={(e) => setDraftSlot(e.target.value as StudyTimeWindow)}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            >
              {STUDY_WINDOWS.map((win) => (
                <option key={win} value={win}>
                  {win}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="smart-custom-note-input"
              className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1"
            >
              Priority Focus Note (Optional)
            </label>
            <input
              id="smart-custom-note-input"
              data-testid="smart-custom-note-input"
              type="text"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="e.g. Rotational Mechanics & Organic"
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none"
            />
          </div>
        </div>

        {/* Per-Day Availability (Mon..Sun) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              Weekly Availability (Hours per Day)
            </span>
            <span className="font-mono font-bold text-indigo-600 dark:text-sky-400 tabular-nums">
              Total Weekly Budget: {draftWeeklyHours}h
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {DAY_SHORT_LABELS.map((day, idx) => {
              const hrs = draftDailyHours[idx] ?? 0;
              return (
                <div
                  key={day}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-700 dark:text-slate-200">{day}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        hrs === 0
                          ? 'text-slate-400'
                          : 'text-indigo-600 dark:text-sky-400'
                      }`}
                    >
                      {hrs === 0 ? 'Rest' : `${hrs}h`}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    aria-label={`${day} study hours`}
                    data-testid={`smart-day-hours-${idx}`}
                    value={hrs}
                    onChange={(e) => handleDayHourChange(idx, Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Focus Subjects + Generate CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Focus Subjects:</span>
            {SUBJECTS.map((subj) => {
              const selected = draftSubjects.includes(subj.id);
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => toggleSubject(subj.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {subj.name}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            data-testid="generate-smart-plan-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Generate Smart Timetable</span>
          </button>
        </div>
      </form>

      {/* 3. Dynamic Weekly Timetable & Catch-Up Controls */}
      <section
        data-testid="adaptive-weekly-planner"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Weekly Study Timetable
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Weighted by weak-topic quiz performance ({quizAttempts.length} attempt(s)) and {smartPlan.config.examGoal} priorities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="simulate-behind-btn"
              onClick={handleSimulateBehindSchedule}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Simulate Missed Session</span>
            </button>
            <button
              type="button"
              data-testid="rebalance-schedule-btn"
              onClick={handleAutoRebalanceCatchUp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Rebalance Catch-Up Plan</span>
            </button>
          </div>
        </div>

        {/* Filter Bar: Days + Session Types */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDayFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                selectedDayFilter === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              All 7 Days
            </button>
            {DAY_SHORT_LABELS.map((shortDay, idx) => {
              const mins = dayTotalMinutes[idx];
              const isRest = (smartPlan.config.dailyHours[idx] ?? 0) === 0;
              return (
                <button
                  key={shortDay}
                  type="button"
                  onClick={() => setSelectedDayFilter(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer tabular-nums ${
                    selectedDayFilter === idx
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {shortDay} {isRest ? '(Off)' : `· ${Math.round((mins / 60) * 10) / 10}h`}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'chapter', 'quiz', 'revision'] as const).map((typeKey) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => setSessionTypeFilter(typeKey)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  sessionTypeFilter === typeKey
                    ? 'bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {typeKey === 'all' ? 'All Types' : SESSION_TYPE_LABELS[typeKey]}
              </button>
            ))}
          </div>
        </div>

        {/* Sessions List (Hairline-divided inside single container) */}
        <div
          data-testid="smart-timetable-grid"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          {visibleSessions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No sessions scheduled for this filter. Rest days stay clear automatically — choose &quot;All 7 Days&quot; or adjust your daily hours above.
            </div>
          ) : (
            visibleSessions.map((sess) => {
              const isDone = sess.status === 'completed';
              const isTaskAdded = Boolean(addedTaskIds[sess.id]);
              const SessionIcon =
                sess.sessionType === 'quiz'
                  ? ClipboardCheck
                  : sess.sessionType === 'revision'
                  ? RotateCcw
                  : BookOpen;

              return (
                <div
                  key={sess.id}
                  data-testid={`smart-session-row-${sess.id}`}
                  className={`py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    isDone ? 'opacity-70' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {sess.dayLabel}
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums text-indigo-600 dark:text-sky-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {sess.timeSlot}
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{sess.durationMinutes}m</span>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          sess.sessionType === 'quiz'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : sess.sessionType === 'revision'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        <SessionIcon className="w-3 h-3" />
                        {SESSION_TYPE_LABELS[sess.sessionType]}
                      </span>
                      {sess.wasRescheduled && (
                        <>
                          <span>·</span>
                          <span
                            data-testid="session-rescheduled-tag"
                            className="font-bold text-amber-600 dark:text-amber-400"
                          >
                            Rescheduled from {sess.rescheduledFromDay}
                          </span>
                        </>
                      )}
                    </div>

                    <p
                      className={`text-sm font-bold ${
                        isDone
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {sess.subjectName}: {sess.topicTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{sess.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`session-done-${sess.id}`}
                      onClick={() =>
                        handleSessionStatus(sess.id, isDone ? 'pending' : 'completed')
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isDone ? 'Completed' : 'Done'}</span>
                    </button>

                    {!isDone && (
                      <button
                        type="button"
                        data-testid={`session-missed-${sess.id}`}
                        onClick={() => handleSessionStatus(sess.id, 'missed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 text-xs font-bold cursor-pointer transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Missed</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenSessionAction(sess)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
                    >
                      {sess.sessionType === 'quiz' ? 'Open Quiz' : 'Study'}
                    </button>

                    <button
                      type="button"
                      disabled={isTaskAdded}
                      onClick={() => handleAddSessionToTasks(sess)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        isTaskAdded
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {isTaskAdded ? 'Saved Task' : '+ Task'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 4. Weak Topics Insight Strip */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Quiz Performance &amp; Weak-Topic Signals
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Topics below 75% accuracy automatically receive higher priority in your Smart Timetable.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {weakTopics.slice(0, 4).map((wt) => (
            <div
              key={wt.id}
              className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 ${
                      wt.severity === 'critical'
                        ? 'text-rose-500'
                        : wt.severity === 'moderate'
                        ? 'text-amber-500'
                        : 'text-indigo-500'
                    }`}
                  />
                  <span>
                    {wt.severity} · {wt.track} ·{' '}
                    {wt.accuracyPct !== null ? `${wt.accuracyPct}% Avg` : 'Unattempted'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {wt.subjectName}: {wt.topicTitle}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{wt.reason}</p>
              </div>

              <button
                type="button"
                onClick={() =>
                  openAiTutorWithContext({
                    module: wt.track === 'JEE' ? 'jee_tutor' : 'revision_assistant',
                    subjectId: wt.subjectId,
                    chapterTitle: wt.topicTitle,
                    classLevel: activeClass,
                    prompt: `Help me strengthen my weak topic: ${wt.topicTitle} (${wt.subjectName}). Give crisp concept notes and 2 practice numericals.`,
                    autoSend: true,
                  })
                }
                className="text-xs font-bold text-indigo-600 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
              >
                Practice with AI Tutor →
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Personal Task Tracker & Add Task Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Today&apos;s Revision Tasks &amp; Homework
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track progress across Not Started, In Progress, and Completed
              </p>
            </div>
            <span className="text-xs font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {
                tasks.filter(
                  (t) => (t.status || (t.completed ? 'completed' : 'not_started')) === 'completed'
                ).length
              }{' '}
              of {tasks.length} Done
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tasks.map((task) => {
              const currentStatus =
                task.status || (task.completed ? 'completed' : 'not_started');
              return (
                <div
                  key={task.id}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1 ${
                    currentStatus === 'completed' ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs font-bold ${
                        currentStatus === 'completed'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="capitalize font-semibold text-indigo-600 dark:text-sky-400">
                        {task.subjectId.replace('_', ' ')}
                      </span>
                      <span>·</span>
                      <span>{task.dueDate}</span>
                      <span>·</span>
                      <span
                        className={`font-bold uppercase ${
                          task.priority === 'high'
                            ? 'text-rose-500'
                            : task.priority === 'medium'
                            ? 'text-amber-500'
                            : 'text-sky-500'
                        }`}
                      >
                        {task.priority} priority
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${task.title}`}
                      value={currentStatus}
                      onChange={(e) => setTaskStatus(task.id, e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold outline-none"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>

                    <button
                      type="button"
                      aria-label={`Delete task ${task.title}`}
                      onClick={() => deleteTask(task.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-600" />
            Add New Study Goal
          </h3>

          <form onSubmit={handleCreateTask} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Task Title</label>
              <input
                type="text"
                required
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="e.g. Solve 15 numericals on Faraday's Law"
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Subject</label>
              <select
                value={newTaskSubject}
                onChange={(e) => setNewTaskSubject(e.target.value as any)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Priority</label>
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as any)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
              >
                <option value="high">High (Exam High-Yield)</option>
                <option value="medium">Medium (Regular Practice)</option>
                <option value="low">Low (General Reading)</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
            >
              Add Task to Timetable
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
