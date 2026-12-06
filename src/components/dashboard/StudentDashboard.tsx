import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  ArrowRight,
  Flame,
  Zap,
  FileText,
  Bell,
  Play,
  Pause,
  Square,
  RotateCcw,
  TrendingUp,
  BarChart3,
  Pin,
  Plus,
  Target,
  X,
  Crown,
  CheckCircle2,
  Activity,
  Dna,
  Sparkles,
  BellRing,
  CalendarDays,
  AlertTriangle,
  Image as ImageIcon,
  Video,
  RefreshCw,
  Loader2,
  Trophy,
  Layers,
  Code2,
  Gamepad2,
} from 'lucide-react';
import { fetchGeminiAiStatus } from '../../services/geminiAiService';
import type { GeminiAiStatusResponse } from '../../types';
import { useApp } from '../../context/AppContext';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import { StudyTaskStatus, SubjectId } from '../../types';
import {
  aggregateDailyStudyMinutes,
  aggregateWeeklyStudyMinutes,
  aggregateSubjectStudyMinutes,
  aggregateQuizPerformanceTrend,
  buildRealAnalyticsBundle,
  computeDailyGoalProgress,
  computeTaskStatusSummary,
  formatDurationClock,
  sortNoticesForFeed,
} from '../../utils/analyticsUtils';
import { formatAcademicLevelLabel } from '../../utils/chatPromptBuilder';
import { getCanonicalSubjects } from '../../utils/academicUtils';
import {
  filterResourcesByClassAccess,
  formatPortalTrackDisplayName,
  getVisibleTracksForUser,
  isJeeTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';
import { getRewardVisualStyles } from '../../utils/xpStoreUtils';
import {
  analyzeWeakTopics,
  generateAdaptiveWeeklySchedule,
  getTodayDayIndex,
} from '../../utils/studyPlannerEngine';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';
import {
  ChartArea,
  ChartBar3D,
  ChartDoughnut,
  ChartLine,
  ChartPie,
  ChartProgress,
  ChartRadar,
  ChartScatter,
} from '../analytics/AdvancedCharts';

type ChartMetricTab = 'bar3d' | 'line' | 'area' | 'radar' | 'scatter' | 'pie' | 'doughnut' | 'progress';

interface RecentActivityEntry {
  id: string;
  kind: 'quiz' | 'study';
  title: string;
  meta: string;
  badgeText: string;
  timestampMs: number;
}

export const StudentDashboard: React.FC = () => {
  const {
    user,
    isAdmin,
    activeClass,
    setActiveClass,
    setActiveView,
    setSelectedSubjectId,
    adminPdfs,
    adminNotes,
    tasks,
    addTask,
    setTaskStatus,
    notices,
    studySessions,
    dailyStudyGoalMinutes,
    updateDailyStudyGoal,
    studyTimer,
    setStudyTimerSubject,
    startStudyTimer,
    pauseStudyTimer,
    resumeStudyTimer,
    stopAndSaveStudyTimer,
    quizAttempts,
    xpEarnedEvents,
    completedChapterIds,
    learningMemory,
    openAiTutorWithContext,
    leaderboardEntries,
    flashcardDecks,
    codingProjects,
  } = useApp();

  const [chartTab, setChartTab] = useState<ChartMetricTab>('bar3d');
  const [statusFilter, setStatusFilter] = useState<'all' | StudyTaskStatus>('all');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState<SubjectId>('physics');
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(dailyStudyGoalMinutes));
  const [timerSavedBanner, setTimerSavedBanner] = useState<string | null>(null);
  const [plannerNotifNote, setPlannerNotifNote] = useState<string | null>(null);
  const [previewNoticeImage, setPreviewNoticeImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<GeminiAiStatusResponse | null>(null);
  const [geminiStatusLoading, setGeminiStatusLoading] = useState<boolean>(true);
  const [geminiStatusError, setGeminiStatusError] = useState<string | null>(null);

  const loadGeminiStatus = async () => {
    setGeminiStatusLoading(true);
    setGeminiStatusError(null);
    try {
      const s = await fetchGeminiAiStatus();
      setGeminiStatus(s);
    } catch (err: any) {
      setGeminiStatusError(err?.message || 'Unable to verify Gemini API status.');
    } finally {
      setGeminiStatusLoading(false);
    }
  };

  React.useEffect(() => {
    void loadGeminiStatus();
  }, []);

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const visibleTracks = useMemo(
    () => getVisibleTracksForUser({ isAdmin, userGrade: studentClass }),
    [isAdmin, studentClass]
  );
  const trackSwitcherOptions = useMemo(
    () =>
      visibleTracks.map((t) =>
        t === 'jee' ? { id: 'jee_prep', label: 'NAXORA JEE' } : { id: t, label: `Class ${t}` }
      ),
    [visibleTracks]
  );
  const effectiveSchoolClass = isJeeTrack(activeClass)
    ? studentClass
    : isAdmin
    ? activeClass
    : studentClass;

  const rewardStyles = useMemo(
    () => getRewardVisualStyles(user.equippedRewards),
    [user.equippedRewards]
  );
  const heroAvatar = user.equippedRewards?.avatarImageUrl || user.avatar;
  const activeTrackDisplay = formatPortalTrackDisplayName(activeClass);

  const userRank = useMemo(() => {
    if (!leaderboardEntries || leaderboardEntries.length === 0) return null;
    const idx = leaderboardEntries.findIndex(
      (entry) => entry.uid === user.uid || entry.uid === user.id
    );
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboardEntries, user.uid, user.id]);

  const recentCodingProjects = useMemo(() => codingProjects.slice(0, 2), [codingProjects]);
  const recentFlashcardDecks = useMemo(() => flashcardDecks.slice(0, 2), [flashcardDecks]);
  const gamingWins =
    (user.gamingStats?.footballWins || 0) +
    (user.gamingStats?.carromWins || 0) +
    (user.gamingStats?.racingWins || 0);
  const gamingMatches = (user.gamingStats?.footballMatches || 0) + gamingWins;

  const canonicalSubjects = useMemo(() => getCanonicalSubjects(SUBJECTS), []);
  const filteredChapters = CHAPTERS_DATA.filter((c) => c.classLevel === effectiveSchoolClass);
  const featuredChapter = filteredChapters[0] || CHAPTERS_DATA[0];
  const selectedMaterialFilter = isJeeTrack(activeClass) ? 'jee' : effectiveSchoolClass;

  const publishedPdfs = useMemo(
    () =>
      filterResourcesByClassAccess(adminPdfs, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: selectedMaterialFilter,
      }),
    [adminPdfs, isAdmin, studentClass, selectedMaterialFilter]
  );
  const publishedNotes = useMemo(
    () =>
      filterResourcesByClassAccess(adminNotes, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: selectedMaterialFilter,
      }),
    [adminNotes, isAdmin, studentClass, selectedMaterialFilter]
  );

  // Live data aggregations
  const dailyData = useMemo(() => aggregateDailyStudyMinutes(studySessions, 7), [studySessions]);
  const weeklyData = useMemo(() => aggregateWeeklyStudyMinutes(studySessions, 4), [studySessions]);
  const subjectData = useMemo(
    () => aggregateSubjectStudyMinutes(studySessions, SUBJECTS),
    [studySessions]
  );
  const quizTrendData = useMemo(
    () => aggregateQuizPerformanceTrend(quizAttempts, 7),
    [quizAttempts]
  );
  const taskSummary = useMemo(() => computeTaskStatusSummary(tasks), [tasks]);
  const goalSummary = useMemo(
    () => computeDailyGoalProgress(studySessions, dailyStudyGoalMinutes),
    [studySessions, dailyStudyGoalMinutes]
  );
  const analyticsBundle = useMemo(
    () =>
      buildRealAnalyticsBundle({
        studySessions,
        quizAttempts,
        xpEarnedEvents,
        completedChapterIds,
        chapters: CHAPTERS_DATA.filter((c) => c.classLevel === effectiveSchoolClass),
        subjects: SUBJECTS,
        filters: { dateRange: '30d', subjectId: 'all', chapterTitle: 'all' },
      }),
    [studySessions, quizAttempts, xpEarnedEvents, completedChapterIds, effectiveSchoolClass]
  );
  const publishedNotices = useMemo(() => sortNoticesForFeed(notices, false), [notices]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return tasks;
    return tasks.filter(
      (t) => (t.status || (t.completed ? 'completed' : 'not_started')) === statusFilter
    );
  }, [tasks, statusFilter]);

  // Unified recent learning activity feed (quizzes + study sessions)
  const recentActivities = useMemo<RecentActivityEntry[]>(() => {
    const items: RecentActivityEntry[] = [];
    for (const q of quizAttempts.slice(0, 6)) {
      const ts = new Date(q.date).getTime() || Date.now();
      const totalItems = q.totalQuestions ?? q.totalMarks ?? 0;
      const pct = Math.round(q.percentage ?? q.accuracy ?? 0);
      items.push({
        id: `quiz_${q.id}`,
        kind: 'quiz',
        title: q.quizTitle || 'Practice Quiz',
        meta: `${q.correctCount ?? q.score}/${totalItems} correct · ${new Date(q.date).toLocaleDateString()}`,
        badgeText: `${pct}%`,
        timestampMs: ts,
      });
    }
    for (const s of studySessions.slice(0, 6)) {
      const mins = Math.max(1, Math.round((s.durationSeconds || 0) / 60));
      const ts = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
      const subjectLabel =
        SUBJECTS.find((sub) => sub.id === s.subjectId)?.name ||
        s.subjectId.replace(/_/g, ' ');
      items.push({
        id: `session_${s.id}`,
        kind: 'study',
        title: `${subjectLabel} Study Session`,
        meta: `${s.dateKey}`,
        badgeText: `${mins} min`,
        timestampMs: ts,
      });
    }
    return items.sort((a, b) => b.timestampMs - a.timestampMs).slice(0, 5);
  }, [quizAttempts, studySessions]);

  const handleStopStudy = async () => {
    const saved = await stopAndSaveStudyTimer();
    if (saved) {
      const mins = Math.max(1, Math.round(saved.durationSeconds / 60));
      setTimerSavedBanner(
        `Saved ${
          saved.durationSeconds < 60 ? `${saved.durationSeconds}s` : `${mins} min`
        } study session to your progress.`
      );
      setTimeout(() => setTimerSavedBanner(null), 4000);
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask(newTaskTitle.trim(), newTaskSubject, 'medium', 'not_started');
    setNewTaskTitle('');
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(goalDraft, 10);
    if (Number.isFinite(parsed) && parsed >= 15) {
      updateDailyStudyGoal(parsed);
    }
    setIsEditingGoal(false);
  };

  const overallDashboardMastery = useMemo(() => {
    const chPct =
      analyticsBundle.summary.totalChaptersInScope > 0
        ? Math.round(
            (analyticsBundle.summary.chaptersCompleted / analyticsBundle.summary.totalChaptersInScope) * 100
          )
        : 0;
    return analyticsBundle.summary.quizzesCompleted > 0
      ? Math.round(chPct * 0.4 + analyticsBundle.summary.averageQuizPct * 0.6)
      : chPct;
  }, [analyticsBundle]);

  const dashboardWeakTopics = useMemo(
    () =>
      analyzeWeakTopics({
        quizAttempts,
        practiceHistory: learningMemory?.practiceHistory || [],
        completedChapterIds,
        classLevel: activeClass || studentClass,
        chapters: CHAPTERS_DATA,
        subjects: SUBJECTS,
      }),
    [quizAttempts, learningMemory?.practiceHistory, completedChapterIds, activeClass, studentClass]
  );

  const dashboardAdaptivePlan = useMemo(
    () =>
      generateAdaptiveWeeklySchedule({
        weakTopics: dashboardWeakTopics,
        dailyGoalMinutes: dailyStudyGoalMinutes || 120,
        examTarget: isJeeTrack(activeClass) ? 'JEE Main & Adv' : 'ICSE Board',
        subjects: SUBJECTS,
      }),
    [dashboardWeakTopics, dailyStudyGoalMinutes, activeClass]
  );

  const todaysAdaptiveSessions = useMemo(() => {
    const todayIdx = getTodayDayIndex();
    return dashboardAdaptivePlan.sessions.filter((s) => s.dayIndex === todayIdx);
  }, [dashboardAdaptivePlan]);

  const handleScheduleStudyReminder = async () => {
    const firstSession = todaysAdaptiveSessions[0];
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPlannerNotifNote(
        firstSession
          ? `Reminder active for ${firstSession.timeSlot}: ${firstSession.subjectName} (${firstSession.topicTitle}).`
          : 'In-app study reminder active for today.'
      );
      return;
    }
    try {
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (permission === 'granted') {
        new Notification('NEXORA AI — Upcoming Study Session', {
          body: firstSession
            ? `${firstSession.timeSlot}: ${firstSession.subjectName} — ${firstSession.topicTitle} (${firstSession.targetMinutes}m)`
            : 'Time for your scheduled NEXORA study block!',
        });
        setPlannerNotifNote('Browser notification reminder enabled & sent for today’s top weak topic.');
      } else {
        setPlannerNotifNote(
          firstSession
            ? `In-app reminder armed for ${firstSession.timeSlot}: ${firstSession.subjectName}.`
            : 'In-app study reminder armed.'
        );
      }
    } catch {
      setPlannerNotifNote(
        firstSession
          ? `In-app reminder armed for ${firstSession.timeSlot}: ${firstSession.subjectName}.`
          : 'In-app study reminder armed.'
      );
    }
  };

  return (
    <div data-testid="student-dashboard" className="space-y-8 pb-12">
      {/* SECTION 1: WELCOME BACK */}
      <section
        aria-label="Welcome Back"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 border border-indigo-500/20 shadow-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center gap-4">
              <DynamicUserAvatar
                src={heroAvatar}
                alt={user.name}
                equipped={user.equippedRewards}
                size="lg"
                showCrown={rewardStyles.hasCrown}
              />

              <div className="min-w-0">
                <p className="text-xs font-semibold text-indigo-300 tracking-wide">
                  {activeTrackDisplay} &middot; {user.targetExam}
                  {rewardStyles.badgeLabel ? ` · ${rewardStyles.badgeLabel}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    Welcome back,{' '}
                    <span className={rewardStyles.usernameClass || 'text-indigo-200'}>
                      {user.name}
                    </span>
                  </h1>
                  {rewardStyles.hasVipTag && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                      VIP
                    </span>
                  )}
                  <button
                    type="button"
                    data-testid="dashboard-rank-badge"
                    onClick={() => setActiveView('leaderboard')}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-300/30 text-indigo-100 text-[11px] font-extrabold hover:bg-indigo-500/40 transition-colors cursor-pointer"
                  >
                    <Trophy className="w-3 h-3 text-amber-300" />
                    <span>{userRank ? `Rank #${userRank}` : 'Rank --'}</span>
                  </button>
                </div>
              </div>
            </div>

            <p className="text-slate-300 text-sm leading-relaxed max-w-xl">
              Stay focused on your Class {studentClass} ICSE syllabus and NAXORA JEE preparation with live study tracking, chapter practice, and clear daily targets.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedSubjectId(featuredChapter.subjectId);
                  setActiveView(isJeeTrack(activeClass) ? 'jee' : 'classes');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-indigo-50 text-xs sm:text-sm font-extrabold shadow-sm transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-indigo-600 text-indigo-600" />
                <span>Continue Learning</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('biolab')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
              >
                <Dna className="w-4 h-4 text-emerald-300" />
                <span>BIO LAB</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  openAiTutorWithContext({
                    module: 'ai_tutor',
                    subjectId: featuredChapter.subjectId,
                    chapterTitle: featuredChapter.title,
                    classLevel: activeClass,
                    prompt: '',
                    autoSend: false,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/30 hover:bg-indigo-500/40 border border-indigo-400/40 text-indigo-100 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-indigo-300" />
                <span>NEXORA AI Tutor</span>
              </button>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/10">
                {trackSwitcherOptions.map((opt) => {
                  const isSelected =
                    opt.id === 'jee_prep' ? isJeeTrack(activeClass) : activeClass === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setActiveClass(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-500 text-white'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Clean 4-Metric Summary Strip */}
          <div className="grid grid-cols-2 gap-3 shrink-0 lg:w-72 bg-white/5 p-4 rounded-2xl border border-white/10">
            <div className="p-3 rounded-xl bg-white/5 border border-white/5">
              <div className="flex items-center gap-1.5 text-orange-400 text-xs font-semibold">
                <Flame className="w-4 h-4 fill-orange-400" />
                <span>Streak</span>
              </div>
              <p className="text-xl font-black text-white mt-1 tabular-nums">
                {user.streakDays} Days
              </p>
              <p className="text-[11px] text-slate-400">Daily consistency</p>
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/5">
              <div className="flex items-center gap-1.5 text-indigo-300 text-xs font-semibold">
                <Zap className="w-4 h-4 fill-indigo-300" />
                <span>Total XP</span>
              </div>
              <p className="text-xl font-black text-white mt-1 tabular-nums">
                {user.xp.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400">Learning balance</p>
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/5">
              <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
                <Clock className="w-4 h-4" />
                <span>Today</span>
              </div>
              <p className="text-xl font-black text-white mt-1 tabular-nums">
                {goalSummary.todayMinutes}m
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Goal: {goalSummary.goalMinutes}m
              </p>
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/5">
              <div className="flex items-center gap-1.5 text-sky-400 text-xs font-semibold">
                <TrendingUp className="w-4 h-4" />
                <span>Accuracy</span>
              </div>
              <p className="text-xl font-black text-white mt-1 tabular-nums">
                {user.accuracy}%
              </p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {quizAttempts.length} quizzes
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1.5: NEXORA GEMINI AI SUITE (3 UNIFIED SERVICE CARDS) */}
      <section aria-label="NEXORA Gemini AI Suite" data-testid="dashboard-gemini-suite" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>NEXORA Gemini AI Suite</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Official Google Gemini API powered Tutor, Image Pro, and Video Studio
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadGeminiStatus()}
            disabled={geminiStatusLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer disabled:opacity-60"
          >
            {geminiStatusLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
            )}
            <span>Refresh Status</span>
          </button>
        </div>

        {(geminiStatusError || (geminiStatus && !geminiStatus.keyConfigured)) && (
          <div
            data-testid="dashboard-gemini-status-alert"
            className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">
                {geminiStatusError ? 'AI Status Check Warning' : 'Gemini API Key Not Configured on Server'}
              </p>
              <p className="mt-0.5 leading-relaxed">
                {geminiStatusError ||
                  'Add GEMINI_API_KEY in server environment secrets to run live cloud Gemini generation. Local Book Intelligence, STEM solvers, Canvas OCR, and saved studios remain ready.'}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              key: 'tutor' as const,
              title: 'AI Tutor',
              description:
                'Step-by-step ICSE, CBSE & JEE problem solving, study notes, revision sheets, Hindi/English & PDF/image Q&A.',
              icon: Sparkles,
              accent: 'from-indigo-600 to-cyan-600',
              onOpen: () =>
                openAiTutorWithContext({
                  module: 'ai_tutor',
                  subjectId: featuredChapter.subjectId,
                  chapterTitle: featuredChapter.title,
                  classLevel: activeClass,
                  prompt: '',
                  autoSend: false,
                }),
            },
            {
              key: 'image' as const,
              title: 'AI Image Pro',
              description:
                'Text-to-Image & reference editing in Realistic, Cinematic, 3D, Educational, Artistic & Cartoon styles plus OCR.',
              icon: ImageIcon,
              accent: 'from-purple-600 to-pink-600',
              onOpen: () => setActiveView('imagestudio'),
            },
            {
              key: 'video' as const,
              title: 'AI Video Studio',
              description:
                'Text-to-Video & Image-to-Video generation with 16:9 / 9:16 framing, durations, async queue & downloads.',
              icon: Video,
              accent: 'from-blue-600 to-indigo-600',
              onOpen: () => setActiveView('studio'),
            },
          ].map((card) => {
            const Icon = card.icon;
            const svc = geminiStatus?.services?.[card.key];
            const badgeText = svc?.connectionLabel
              ? svc.connectionLabel
              : svc?.status === 'ready'
              ? svc.verified === false
                ? 'Temporarily unavailable'
                : 'Connected'
              : svc?.status === 'disabled'
              ? 'Paused'
              : 'Offline';
            const badgeStyle =
              badgeText === 'Connected'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : badgeText === 'Temporarily unavailable'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

            return (
              <div
                key={card.key}
                data-testid={`dashboard-ai-card-${card.key}`}
                className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4 hover:border-indigo-400/70 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${card.accent} text-white flex items-center justify-center shadow-sm shrink-0`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${badgeStyle}`}>
                      {badgeText}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-400 truncate">
                    {svc?.model || 'Google Gemini API'}
                  </span>
                  <button
                    type="button"
                    data-testid={`dashboard-open-ai-${card.key}`}
                    onClick={card.onOpen}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    <span>Open Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 1.75: QUICK STUDIO LAUNCHERS & PERSONAL PROGRESS SNAPSHOT */}
      <section aria-label="Quick Studio Launchers" data-testid="dashboard-quick-launchers" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Studios, Flashcards &amp; Arena
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jump directly into active-recall flashcards, code IDE, and multiplayer arena games
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="quick-launch-flashcards"
              onClick={() => {
                try {
                  sessionStorage.setItem('nexora_workspace_initial_tool', 'flashcards');
                } catch {}
                setActiveView('workspace');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>AI Flashcards</span>
            </button>
            <button
              type="button"
              data-testid="quick-launch-coding"
              onClick={() => setActiveView('coding')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Coding Studio</span>
            </button>
            <button
              type="button"
              data-testid="quick-launch-gaming"
              onClick={() => setActiveView('chess')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Gaming Zone</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Saved Flashcard Decks */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                  <Layers className="w-4 h-4" />
                  <span>Study Flashcards</span>
                </span>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  {flashcardDecks.length} saved
                </span>
              </div>
              {recentFlashcardDecks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Generate front/back flashcards from any chapter or uploaded notes.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {recentFlashcardDecks.map((deck) => (
                    <li
                      key={deck.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {deck.title}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0 tabular-nums">
                        {deck.cards.length} cards
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer w-fit"
            >
              <span>Open Study Library</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Recent Coding Projects */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                  <Code2 className="w-4 h-4" />
                  <span>Coding Projects</span>
                </span>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  {codingProjects.length} projects
                </span>
              </div>
              {recentCodingProjects.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Write, run &amp; debug HTML, CSS, JS, Python, C/C++, Java, or SQL.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {recentCodingProjects.map((proj) => (
                    <li
                      key={proj.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {proj.title}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 shrink-0">
                        {proj.language}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveView('coding')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer w-fit"
            >
              <span>Launch Coding IDE</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Gaming Arena & Rank */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  <Gamepad2 className="w-4 h-4" />
                  <span>Gaming Arena &amp; Rank</span>
                </span>
                <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {userRank ? `Rank #${userRank}` : 'Unranked'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Wins</span>
                  <p className="font-black text-slate-900 dark:text-white">{gamingWins}</p>
                </div>
                <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Matches</span>
                  <p className="font-black text-slate-900 dark:text-white">{gamingMatches}</p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('chess')}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer w-fit"
            >
              <span>Enter 10-Game Arena</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2: TODAY'S LEARNING PROGRESS */}
      <section aria-label="Today's Learning Progress" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Today&apos;s Learning Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record focused study sessions and track real daily progress against your goal
            </p>
          </div>
          <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            Daily Goal: {goalSummary.completionPct}% ({goalSummary.todayMinutes}/{goalSummary.goalMinutes}m)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Study Time Tracker */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Study Time Tracker</span>
                </h3>
                <span
                  className={`text-[11px] font-bold ${
                    studyTimer.status === 'running'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : studyTimer.status === 'paused'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400'
                  }`}
                >
                  {studyTimer.status === 'running'
                    ? 'Active'
                    : studyTimer.status === 'paused'
                    ? 'Paused'
                    : 'Ready'}
                </span>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                  Subject
                </label>
                <select
                  value={studyTimer.subjectId}
                  disabled={studyTimer.status !== 'idle'}
                  onChange={(e) => setStudyTimerSubject(e.target.value as SubjectId)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none disabled:opacity-60"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 text-white text-center border border-slate-800">
                <p className="text-[10px] uppercase tracking-widest text-indigo-300 font-bold">
                  Session Elapsed
                </p>
                <p
                  data-testid="study-stopwatch-display"
                  className="text-3xl sm:text-4xl font-black font-mono tracking-wider mt-1 tabular-nums"
                >
                  {formatDurationClock(studyTimer.elapsedSeconds)}
                </p>
              </div>

              {timerSavedBanner && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {timerSavedBanner}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {studyTimer.status === 'idle' && (
                  <button
                    type="button"
                    onClick={() => startStudyTimer()}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start Study</span>
                  </button>
                )}
                {studyTimer.status === 'running' && (
                  <button
                    type="button"
                    onClick={pauseStudyTimer}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                )}
                {studyTimer.status === 'paused' && (
                  <button
                    type="button"
                    onClick={resumeStudyTimer}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </button>
                )}
                {studyTimer.status !== 'idle' && (
                  <button
                    type="button"
                    onClick={handleStopStudy}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-white" />
                    <span>Stop &amp; Save</span>
                  </button>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>
                  Total Logged:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {goalSummary.totalMinutesAllTime} mins
                  </strong>
                </span>
                <span>{goalSummary.sessionsCount} sessions</span>
              </div>
            </div>
          </div>

          {/* Study Analytics 8-Chart Interactive Panel */}
          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Study Analytics</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Real-data 3D Bar, Line, Area, Radar, Scatter, Pie, Doughnut &amp; Progress charts
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('analytics')}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Open All 8 Charts →
                </button>
              </div>
            </div>

            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-0.5 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'bar3d', label: '3D Bar' },
                  { id: 'line', label: 'Line' },
                  { id: 'area', label: 'Area' },
                  { id: 'radar', label: 'Radar' },
                  { id: 'scatter', label: 'Scatter' },
                  { id: 'pie', label: 'Pie' },
                  { id: 'doughnut', label: 'Doughnut' },
                  { id: 'progress', label: 'Progress' },
                ] as { id: ChartMetricTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                    chartTab === tab.id
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 flex flex-col justify-center min-h-[195px]">
              {chartTab === 'bar3d' && <ChartBar3D data={analyticsBundle.bar3dData} />}
              {chartTab === 'line' && <ChartLine data={analyticsBundle.lineData} unit="%" />}
              {chartTab === 'area' && <ChartArea data={analyticsBundle.areaData} unit="m" />}
              {chartTab === 'radar' && <ChartRadar data={analyticsBundle.radarData} />}
              {chartTab === 'scatter' && <ChartScatter data={analyticsBundle.scatterData} />}
              {chartTab === 'pie' && <ChartPie data={analyticsBundle.pieData} />}
              {chartTab === 'doughnut' && (
                <ChartDoughnut
                  data={analyticsBundle.doughnutData}
                  centerLabel={`${analyticsBundle.summary.averageQuizPct}%`}
                  centerSublabel="Avg Score"
                />
              )}
              {chartTab === 'progress' && (
                <ChartProgress data={analyticsBundle.progressData} overallPct={overallDashboardMastery} />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2B: ADAPTIVE AI STUDY PLANNER & DAILY GOAL WIDGET */}
      <section
        aria-label="Adaptive AI Study Planner"
        data-testid="dashboard-study-planner-widget"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Adaptive Study Planner &amp; Weak-Topic Focus</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-prioritized from your quiz accuracy across Class {effectiveSchoolClass} ICSE &amp; JEE subjects
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="dashboard-enable-reminder-btn"
              onClick={handleScheduleStudyReminder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Enable Session Alert</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('planner')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <span>Full 7-Day Plan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Daily Goal Bar */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700 dark:text-slate-200">
              Today&apos;s Study Goal Progress
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">
              {goalSummary.todayMinutes} / {goalSummary.goalMinutes} mins ({goalSummary.completionPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, Math.max(4, goalSummary.completionPct))}%` }}
            />
          </div>
        </div>

        {plannerNotifNote && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {plannerNotifNote}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Today's Recommended Sessions */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Today&apos;s Adaptive Sessions
            </h3>
            {todaysAdaptiveSessions.map((sess) => (
              <div
                key={sess.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] font-bold">
                    <span className="text-indigo-600 dark:text-indigo-400 font-mono">
                      {sess.timeSlot}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{sess.focusType}</span>
                    <span className="text-slate-400">• {sess.targetMinutes}m</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {sess.subjectName}: {sess.topicTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openAiTutorWithContext({
                      module: sess.track === 'JEE' ? 'jee_tutor' : 'revision_assistant',
                      subjectId: sess.subjectId,
                      chapterTitle: sess.topicTitle,
                      classLevel: activeClass,
                      prompt: `Start today's study session on ${sess.topicTitle} (${sess.subjectName}). Give key concepts and 2 targeted questions.`,
                      autoSend: true,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 shrink-0 cursor-pointer"
                >
                  Start
                </button>
              </div>
            ))}
          </div>

          {/* Detected Weak Topics */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Priority Weak Topics
            </h3>
            <div className="space-y-2">
              {dashboardWeakTopics.slice(0, 2).map((wt) => (
                <div
                  key={wt.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase">
                      <AlertTriangle
                        className={`w-3 h-3 ${
                          wt.severity === 'critical'
                            ? 'text-rose-500'
                            : wt.severity === 'moderate'
                            ? 'text-amber-500'
                            : 'text-indigo-500'
                        }`}
                      />
                      <span className="text-slate-500">
                        {wt.track} ·{' '}
                        {wt.accuracyPct !== null ? `${wt.accuracyPct}% Quiz Avg` : 'High-Yield Chapter'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {wt.subjectName}: {wt.topicTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectId(wt.subjectId);
                      setActiveView('quiz');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 shrink-0 cursor-pointer"
                  >
                    Quiz Drill
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: CONTINUE LEARNING */}
      <section aria-label="Continue Learning" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Continue Learning
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick up your active chapter and review latest uploaded study materials
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Active Chapter Card */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  Class {featuredChapter.classLevel} &middot; Recommended Next Chapter
                </span>
                <span className="text-slate-400 capitalize">
                  {featuredChapter.subjectId.replace(/_/g, ' ')}
                </span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {featuredChapter.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                {featuredChapter.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedSubjectId(featuredChapter.subjectId);
                  setActiveView(isJeeTrack(activeClass) ? 'jee' : 'classes');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <span>Resume Chapter</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveView('quiz')}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Practice Chapter Quiz
              </button>
            </div>
          </div>

          {/* Class Study Materials Snapshot */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>{activeTrackDisplay} Study Materials</span>
              </h3>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Open Library
              </button>
            </div>

            {publishedPdfs.length === 0 && publishedNotes.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 space-y-1.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <FileText className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="font-semibold text-slate-500 dark:text-slate-400">
                  No new materials uploaded for {activeTrackDisplay} yet.
                </p>
                <p className="text-[11px] max-w-xs mx-auto">
                  Official PDFs and chapter notes uploaded for your class appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {publishedPdfs.slice(0, 2).map((pdf) => (
                  <div
                    key={pdf.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold text-xs shrink-0">
                        PDF
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {pdf.title}
                        </h4>
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatAcademicLevelLabel(pdf.classLevel)} &middot;{' '}
                          {pdf.subjectId.replace(/_/g, ' ')} &middot; {pdf.fileSize}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('library')}
                      className="px-3 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 rounded-lg hover:bg-indigo-100 shrink-0 ml-2 cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                ))}
                {publishedNotes.slice(0, 2).map((note) => (
                  <div
                    key={note.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-[10px] shrink-0">
                        NOTE
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {note.title}
                        </h4>
                        <p className="text-[11px] text-slate-400 truncate">
                          {note.chapter} &middot; {formatAcademicLevelLabel(note.classLevel)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('library')}
                      className="px-3 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 rounded-lg hover:bg-indigo-100 shrink-0 ml-2 cursor-pointer"
                    >
                      Read
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 4: MY SUBJECTS */}
      <section aria-label="My Subjects" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              My Subjects
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isJeeTrack(activeClass)
                ? 'NAXORA JEE Core Subjects — Physics, Chemistry & Mathematics'
                : `Class ${effectiveSchoolClass} ICSE syllabus chapters, notes, and formulas`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView(isJeeTrack(activeClass) ? 'jee' : 'classes')}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            {isJeeTrack(activeClass) ? 'Open NAXORA JEE' : 'View Full Syllabus'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
          {canonicalSubjects.map((subject) => (
            <button
              key={subject.id}
              type="button"
              onClick={() => {
                setSelectedSubjectId(subject.id);
                setActiveView(isJeeTrack(activeClass) ? 'jee' : 'classes');
              }}
              className="flex flex-col items-center text-center p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-md transition-all group cursor-pointer"
            >
              <div
                className={`w-11 h-11 rounded-xl bg-gradient-to-tr ${subject.color} flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform mb-3`}
              >
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                {subject.name}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {subject.totalChapters} Chapters
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 5 & SECTION 6: RECENT ACTIVITIES + UPCOMING TASKS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SECTION 5: RECENT ACTIVITIES (Learning Feed + Official Notices) */}
        <section
          aria-label="Recent Activities"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Recent Activities</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest quiz results, study logs, and official notices
              </p>
            </div>
          </div>

          {/* Learning Activity Feed */}
          <div className="space-y-2">
            {recentActivities.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
                No quizzes or study sessions recorded yet. Start studying above to track your progress.
              </div>
            ) : (
              recentActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        act.kind === 'quiz'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {act.kind === 'quiz' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {act.meta}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                    {act.badgeText}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Official Notices Subsection */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-indigo-500" />
                <span>Official Notices</span>
              </h3>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {publishedNotices.length} updates
              </span>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {publishedNotices.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  No notices published right now.
                </p>
              ) : (
                publishedNotices.slice(0, 4).map((notice) => (
                  <div
                    key={notice.id}
                    className={`p-3 rounded-xl border space-y-1.5 ${
                      notice.isPinned
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300/70 dark:border-amber-800/60'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                        {notice.isPinned && <Pin className="w-3 h-3 text-amber-500" />}
                        {notice.category}
                      </span>
                      <span className="text-slate-400 font-semibold">{notice.publishedAt}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      {notice.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewNoticeImage({
                              url: notice.imageUrl!,
                              title: notice.title,
                            })
                          }
                          className="shrink-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <img
                            src={notice.imageUrl}
                            alt={notice.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-14 object-cover"
                          />
                        </button>
                      )}
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {notice.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                          {notice.content}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* SECTION 6: UPCOMING TASKS */}
        <section
          aria-label="Upcoming Tasks"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-emerald-500" />
                <span>Upcoming Tasks</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Organize chapter revisions and daily study targets
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(dailyStudyGoalMinutes));
                setIsEditingGoal((prev) => !prev);
              }}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer tabular-nums"
            >
              Daily Goal: {goalSummary.goalMinutes}m
            </button>
          </div>

          {isEditingGoal && (
            <form
              onSubmit={handleSaveGoal}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <label className="font-bold text-slate-600 dark:text-slate-300 shrink-0">
                Goal (mins/day):
              </label>
              <input
                type="number"
                min={15}
                max={720}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="w-24 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold outline-none tabular-nums"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
              >
                Save
              </button>
            </form>
          )}

          {/* Task KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                Completed
              </span>
              <p className="text-lg font-black text-slate-900 dark:text-white">
                {taskSummary.completed}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
                Pending
              </span>
              <p className="text-lg font-black text-slate-900 dark:text-white">
                {taskSummary.pending}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                Progress
              </span>
              <p className="text-lg font-black text-slate-900 dark:text-white">
                {taskSummary.progressPct}%
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                Goal Done
              </span>
              <p className="text-lg font-black text-slate-900 dark:text-white">
                {goalSummary.completionPct}%
              </p>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${tasks.length})` },
                { id: 'not_started', label: `Not Started (${taskSummary.notStarted})` },
                { id: 'in_progress', label: `In Progress (${taskSummary.inProgress})` },
                { id: 'completed', label: `Completed (${taskSummary.completed})` },
              ] as { id: 'all' | StudyTaskStatus; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Quick Add Task */}
          <form onSubmit={handleCreateTask} className="flex items-center gap-2 text-xs">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add chapter or study task..."
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
            />
            <select
              value={newTaskSubject}
              onChange={(e) => setNewTaskSubject(e.target.value as SubjectId)}
              className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold outline-none"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 cursor-pointer"
              title="Add task"
              aria-label="Add study task"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {/* Task List */}
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredTasks.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No tasks in this status yet.
              </p>
            ) : (
              filteredTasks.map((task) => {
                const currentStatus: StudyTaskStatus =
                  task.status || (task.completed ? 'completed' : 'not_started');

                return (
                  <div
                    key={task.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <p
                        className={`font-bold truncate ${
                          currentStatus === 'completed'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <span className="text-[11px] text-slate-400 capitalize">
                        {task.subjectId.replace(/_/g, ' ')}{' '}
                        {task.chapter ? `· ${task.chapter}` : ''}
                      </span>
                    </div>

                    <select
                      value={currentStatus}
                      onChange={(e) =>
                        setTaskStatus(task.id, e.target.value as StudyTaskStatus)
                      }
                      aria-label={`Status for ${task.title}`}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border outline-none cursor-pointer shrink-0 ${
                        currentStatus === 'completed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : currentStatus === 'in_progress'
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* In-app Notice Image Preview Modal */}
      {previewNoticeImage && (
        <div
          onClick={() => setPreviewNoticeImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-2xl w-full bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                {previewNoticeImage.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewNoticeImage(null)}
                aria-label="Close notice image preview"
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewNoticeImage.url}
              alt={previewNoticeImage.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[70vh] object-contain rounded-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
