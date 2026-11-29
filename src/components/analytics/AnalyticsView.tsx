import React, { useMemo, useState } from 'react';
import {
  LineChart,
  TrendingUp,
  Award,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Trophy,
  Clock,
  ArrowRight,
  BookOpen,
  Filter,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import { SubjectId } from '../../types';
import {
  AnalyticsDateRange,
  buildRealAnalyticsBundle,
  computeDailyGoalProgress,
} from '../../utils/analyticsUtils';
import { formatAcademicLevelLabel } from '../../utils/chatPromptBuilder';
import {
  ChartArea,
  ChartBar3D,
  ChartDoughnut,
  ChartLine,
  ChartPie,
  ChartProgress,
  ChartRadar,
  ChartScatter,
} from './AdvancedCharts';

export const AnalyticsView: React.FC = () => {
  const {
    user,
    quizAttempts,
    studySessions,
    xpEarnedEvents,
    completedChapterIds,
    activeClass,
    dailyStudyGoalMinutes,
    setActiveView,
    setSelectedSubjectId,
  } = useApp();

  const [dateRange, setDateRange] = useState<AnalyticsDateRange>('30d');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');

  const effectiveClass = activeClass === '8' || activeClass === '9' || activeClass === '10' ? activeClass : null;

  const scopedChaptersList = useMemo(() => {
    return CHAPTERS_DATA.filter((c) => {
      if (effectiveClass && c.classLevel !== effectiveClass) return false;
      if (subjectFilter !== 'all' && c.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [effectiveClass, subjectFilter]);

  const analyticsBundle = useMemo(
    () =>
      buildRealAnalyticsBundle({
        studySessions,
        quizAttempts,
        xpEarnedEvents,
        completedChapterIds,
        chapters: effectiveClass
          ? CHAPTERS_DATA.filter((c) => c.classLevel === effectiveClass)
          : CHAPTERS_DATA,
        subjects: SUBJECTS,
        filters: {
          dateRange,
          subjectId: subjectFilter,
          chapterTitle: chapterFilter,
        },
      }),
    [studySessions, quizAttempts, xpEarnedEvents, completedChapterIds, effectiveClass, dateRange, subjectFilter, chapterFilter]
  );

  const dailyGoal = useMemo(
    () => computeDailyGoalProgress(studySessions, dailyStudyGoalMinutes),
    [studySessions, dailyStudyGoalMinutes]
  );

  const levelLabel = formatAcademicLevelLabel(activeClass);

  const overallMasteryPct = useMemo(() => {
    if (analyticsBundle.summary.totalChaptersInScope === 0 && analyticsBundle.summary.quizzesCompleted === 0) {
      return 0;
    }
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

  return (
    <div data-testid="analytics-view" className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold">
            <LineChart className="w-3.5 h-3.5" />
            <span>{levelLabel} · Real-Time Learning Diagnostics</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Smart Performance Analytics
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Interactive 8-chart telemetry built strictly from your recorded quizzes, study sessions, chapter completions, and XP events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('leaderboard')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
        >
          <Trophy className="w-4 h-4" />
          <span>View Leaderboard</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 2. Filter Bar (Date Range, Subject, Chapter) */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
          <Filter className="w-4 h-4 text-indigo-500" />
          <span>Filter Analytics Data</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Range Segmented Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'all', label: 'All Time' },
              ] as { id: AnalyticsDateRange; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  dateRange === opt.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Subject Filter */}
          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value as SubjectId | 'all');
              setChapterFilter('all');
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
          >
            <option value="all">All Subjects</option>
            {SUBJECTS.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>

          {/* Chapter Filter */}
          <select
            aria-label="Filter by chapter"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none max-w-[220px]"
          >
            <option value="all">All Chapters</option>
            {scopedChaptersList.map((ch) => (
              <option key={ch.id} value={ch.title}>
                {ch.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Real KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase">XP Balance</span>
            <Zap className="w-4 h-4 text-purple-500 fill-purple-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5 font-mono tabular-nums">
            {user.xp.toLocaleString()}
          </p>
          <span className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold block mt-0.5 tabular-nums">
            +{analyticsBundle.summary.xpEarned} XP in filter
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase">Quizzes Done</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5 font-mono tabular-nums">
            {analyticsBundle.summary.quizzesCompleted}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mt-0.5 tabular-nums">
            {user.quizzesTaken || quizAttempts.length} lifetime total
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase">Avg Score %</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5 font-mono tabular-nums">
            {analyticsBundle.summary.averageQuizPct}%
          </p>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block mt-0.5 tabular-nums">
            {user.accuracy || 0}% overall accuracy
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase">Chapters Done</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5 font-mono tabular-nums">
            {analyticsBundle.summary.chaptersCompleted}/{analyticsBundle.summary.totalChaptersInScope}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mt-0.5">
            Validated by Chapter Quiz
          </span>
        </div>

        <div className="col-span-2 lg:col-span-1 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase">Study Time</span>
            <Clock className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5 font-mono tabular-nums">
            {analyticsBundle.summary.totalStudyMinutes}m
          </p>
          <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold block mt-0.5 tabular-nums">
            Today: {dailyGoal.todayMinutes}m ({dailyGoal.completionPct}% goal)
          </span>
        </div>
      </div>

      {/* 4. All 8 Interactive Real-Data Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: 3D Bar Chart */}
        <section data-testid="chart-card-bar3d" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              1. 3D Subject Performance Bar Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Subject quiz score (%) or logged study minutes across active subjects
            </p>
          </div>
          <ChartBar3D data={analyticsBundle.bar3dData} />
        </section>

        {/* Chart 2: Line Chart */}
        <section data-testid="chart-card-line" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              2. Quiz Score Progression Line Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chronological quiz score trajectory across recent attempts
            </p>
          </div>
          <ChartLine data={analyticsBundle.lineData} unit="%" />
        </section>

        {/* Chart 3: Area Chart */}
        <section data-testid="chart-card-area" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              3. Daily Study Momentum Area Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Focus study duration trend across your selected date range
            </p>
          </div>
          <ChartArea data={analyticsBundle.areaData} unit="m" />
        </section>

        {/* Chart 4: Radar Chart */}
        <section data-testid="chart-card-radar" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              4. Multi-Subject Mastery Radar Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Combined chapter completion and quiz accuracy radar footprint
            </p>
          </div>
          <ChartRadar data={analyticsBundle.radarData} />
        </section>

        {/* Chart 5: Scatter Plot */}
        <section data-testid="chart-card-scatter" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              5. Speed vs Accuracy Scatter Plot
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Quiz time spent (minutes) vs achieved score (%) per attempt
            </p>
          </div>
          <ChartScatter data={analyticsBundle.scatterData} />
        </section>

        {/* Chart 6: Pie Chart */}
        <section data-testid="chart-card-pie" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              6. Subject Effort Share Pie Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Proportional study time, XP, and quiz activity split by subject
            </p>
          </div>
          <ChartPie data={analyticsBundle.pieData} />
        </section>

        {/* Chart 7: Doughnut Chart */}
        <section data-testid="chart-card-doughnut" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              7. Answer Accuracy Doughnut Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Correct vs Incorrect vs Skipped questions across filtered attempts
            </p>
          </div>
          <ChartDoughnut
            data={analyticsBundle.doughnutData}
            centerLabel={`${analyticsBundle.summary.averageQuizPct}%`}
            centerSublabel="Avg Score"
          />
        </section>

        {/* Chart 8: Progress Rings & Bars */}
        <section data-testid="chart-card-progress" className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              8. Syllabus & Mastery Progress Chart
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chapter completion &amp; mastery progress across filtered subjects
            </p>
          </div>
          <ChartProgress data={analyticsBundle.progressData} overallPct={overallMasteryPct} />
        </section>
      </div>

      {/* 5. Strong Subjects vs Recommended Focus Areas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Strongest Subjects ({levelLabel})
          </h3>
          <div className="space-y-2.5">
            {analyticsBundle.strongSubjects.length > 0 ? (
              analyticsBundle.strongSubjects.map((st) => (
                <div
                  key={st.subjectId}
                  className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between"
                >
                  <span>{st.name}</span>
                  <span className="font-mono tabular-nums">
                    {st.masteryPct}% mastery · {st.completedChapters}/{st.totalChapters} ch
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete chapter quizzes to highlight your highest-scoring subjects here.
              </p>
            )}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Recommended Next Focus
          </h3>
          <div className="space-y-2.5">
            {analyticsBundle.focusSubjects.map((wt) => (
              <div
                key={wt.subjectId}
                className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/50 dark:border-rose-800/40 text-xs font-semibold text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  {wt.name} ({wt.completedChapters}/{wt.totalChapters} ch)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(wt.subjectId);
                    setActiveView('classes');
                  }}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                >
                  Study Now
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
