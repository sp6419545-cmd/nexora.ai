import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Clock,
  Award,
  RotateCcw,
  Sparkles,
  Play,
  History,
  Shuffle,
  Database,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Layers,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useApp } from '../../context/AppContext';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import { Question, SubjectId, QuizAttempt } from '../../types';
import { calculateQuizScore, computeQuizDetailedAnalysis, ScoreResult } from '../../utils/mathUtils';
import { MathRenderer } from '../common/MathRenderer';
import { ChartBar3D, ChartDoughnut, ChartLine } from '../analytics/AdvancedCharts';
import {
  selectDynamicQuizQuestions,
  matchesLevel,
  matchesChapterFilter,
  QuizDifficultyFilter,
  QuizLevelFilter,
} from '../../utils/quizEngine';
import { matchesSubjectFilter, normalizeSubjectId } from '../../utils/academicUtils';
import { formatSubjectLabel } from '../../utils/xpEngine';
import {
  fetchQuestionsFromFirestore,
  saveQuizAttemptToFirestore,
  fetchUserQuizAttemptsFromFirestore,
} from '../../services/quizService';
import {
  isSchoolClassTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';

interface ActiveDynamicQuiz {
  id: string;
  title: string;
  subtitle: string;
  timeLimitMinutes: number;
  questions: Question[];
  totalMarks: number;
  poolExhaustedReset: boolean;
  exactMatchCount: number;
}

const SESSION_USED_STORAGE_PREFIX = 'nexora_quiz_used_ids_';

function normalizeInitialQuizLevel(
  activeClass: string,
  isAdmin: boolean,
  studentClass: '8' | '9' | '10'
): QuizLevelFilter {
  if (activeClass === 'jee_foundation') return 'jee_foundation';
  if (activeClass === 'jee_prep') return 'jee_main';
  if (isAdmin) {
    if (activeClass === '8' || activeClass === '9' || activeClass === '10') {
      return activeClass;
    }
    return 'all';
  }
  return studentClass;
}

export const QuizLab: React.FC = () => {
  const {
    user,
    isAdmin,
    activeClass,
    firebaseUser,
    isAuthenticated,
    bankQuestions,
    refreshBankQuestions,
    quizAttempts,
    recordQuizAttempt,
    setActiveView,
    openAiTutorWithContext,
  } = useApp();

  const [reviewMistakesOnly, setReviewMistakesOnly] = useState(false);
  const [priorAttemptsSnapshot, setPriorAttemptsSnapshot] = useState<QuizAttempt[]>([]);

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');

  // Strict student isolation: students never draw questions belonging to other school classes
  const accessibleBankQuestions = useMemo(() => {
    if (isAdmin) return bankQuestions;
    return bankQuestions.filter((q) => {
      if (q.classLevel && isSchoolClassTrack(q.classLevel) && q.classLevel !== studentClass) {
        return false;
      }
      return true;
    });
  }, [bankQuestions, isAdmin, studentClass]);

  // Question Bank & Firestore State
  const [bankLoading, setBankLoading] = useState<boolean>(false);
  const [bankSource, setBankSource] = useState<'firestore' | 'firestore-seeded' | 'curated-fallback'>('firestore');
  const [bankError, setBankError] = useState<string | null>(null);
  const [startingQuiz, setStartingQuiz] = useState<boolean>(false);

  // Filter Configuration (synced with activeClass portal)
  const [selectedLevel, setSelectedLevel] = useState<QuizLevelFilter>(() =>
    normalizeInitialQuizLevel(activeClass, isAdmin, studentClass)
  );
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [selectedChapter, setSelectedChapter] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<QuizDifficultyFilter>('all');
  const [questionCount, setQuestionCount] = useState<number>(8);

  useEffect(() => {
    setSelectedLevel(normalizeInitialQuizLevel(activeClass, isAdmin, studentClass));
    setSelectedChapter('all');
  }, [activeClass, isAdmin, studentClass]);

  // Session Used-Question Tracking (prevents repetition across attempts within session)
  const storageKey = `${SESSION_USED_STORAGE_PREFIX}${firebaseUser?.uid || 'guest'}`;
  const [usedQuestionIds, setUsedQuestionIds] = useState<string[]>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Firestore-loaded history
  const [remoteAttempts, setRemoteAttempts] = useState<QuizAttempt[]>([]);

  // Active Quiz Attempt State
  const [activeQuiz, setActiveQuiz] = useState<ActiveDynamicQuiz | null>(null);
  const [currentQIdx, setCurrentQIdx] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string | number>>({});
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null);
  const [startTime, setStartTime] = useState<number>(0);
  const [timeTakenSec, setTimeTakenSec] = useState<number>(0);

  // Sync used IDs to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(usedQuestionIds));
    } catch {}
  }, [usedQuestionIds, storageKey]);

  // Reload session used IDs if user changes
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      setUsedQuestionIds(saved ? JSON.parse(saved) : []);
    } catch {
      setUsedQuestionIds([]);
    }
  }, [storageKey]);

  const loadQuestionBank = useCallback(async () => {
    setBankLoading(true);
    setBankError(null);
    try {
      await refreshBankQuestions();
      const result = await fetchQuestionsFromFirestore();
      setBankSource(result.source);
    } catch (err: any) {
      setBankError(err?.message || 'Unable to load question bank from Firestore.');
    } finally {
      setBankLoading(false);
    }
  }, [refreshBankQuestions]);

  useEffect(() => {
    if (firebaseUser?.uid) {
      fetchUserQuizAttemptsFromFirestore(firebaseUser.uid)
        .then((items) => setRemoteAttempts(items))
        .catch(() => {});
    } else {
      setRemoteAttempts([]);
    }
  }, [firebaseUser?.uid]);

  // Dynamic Chapter list scoped by selectedLevel + selectedSubject
  const availableChapters = useMemo(() => {
    const titles = new Set<string>();
    CHAPTERS_DATA.forEach((c) => {
      if (!isAdmin && c.classLevel !== studentClass) return;
      const lvlOk = selectedLevel === 'all' || c.classLevel === selectedLevel;
      const subOk =
        selectedSubject === 'all' || normalizeSubjectId(c.subjectId) === normalizeSubjectId(selectedSubject);
      if (lvlOk && subOk) titles.add(c.title);
    });
    accessibleBankQuestions.forEach((q) => {
      const lvlOk = matchesLevel(q, selectedLevel);
      const subOk = selectedSubject === 'all' || matchesSubjectFilter(q.subjectId, selectedSubject);
      if (lvlOk && subOk && q.chapterTitle) titles.add(q.chapterTitle);
    });
    return Array.from(titles).sort();
  }, [selectedLevel, selectedSubject, accessibleBankQuestions, isAdmin, studentClass]);

  // Live count of questions matching current filter combination
  const matchingFilterCount = useMemo(() => {
    return accessibleBankQuestions.filter((q) => {
      const subOk = selectedSubject === 'all' || matchesSubjectFilter(q.subjectId, selectedSubject);
      const lvlOk = matchesLevel(q, selectedLevel);
      const chapOk = matchesChapterFilter(q, selectedChapter);
      return subOk && lvlOk && chapOk;
    }).length;
  }, [accessibleBankQuestions, selectedSubject, selectedLevel, selectedChapter]);

  // Combined attempt history (local session + Firestore)
  const combinedAttempts = useMemo(() => {
    const map = new Map<string, QuizAttempt>();
    for (const a of quizAttempts) map.set(a.id, a);
    for (const r of remoteAttempts) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [quizAttempts, remoteAttempts]);

  const usedSet = useMemo(() => new Set(usedQuestionIds), [usedQuestionIds]);
  const remainingUnusedCount = useMemo(
    () => accessibleBankQuestions.filter((q) => !usedSet.has(q.id)).length,
    [accessibleBankQuestions, usedSet]
  );

  const handleSubmitQuiz = useCallback(async () => {
    if (!activeQuiz || quizSubmitted) return;
    const result = calculateQuizScore(activeQuiz.questions, userAnswers, true);
    const elapsed = Math.max(1, Math.round((Date.now() - startTime) / 1000));
    const percentage = result.percentage;

    setPriorAttemptsSnapshot(combinedAttempts);
    setReviewMistakesOnly(false);
    setScoreResult(result);
    setTimeTakenSec(elapsed);
    setQuizSubmitted(true);

    const attemptId = `att-${Date.now()}`;
    const newAttempt: QuizAttempt = {
      id: attemptId,
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      score: result.score,
      totalMarks: result.maxScore,
      accuracy: result.accuracy,
      percentage,
      correctCount: result.correct,
      incorrectCount: result.incorrect,
      totalQuestions: result.totalQuestions,
      timeTakenSeconds: elapsed,
      date: 'Today',
      answers: userAnswers,
    };

    recordQuizAttempt({
      quizId: newAttempt.quizId,
      quizTitle: newAttempt.quizTitle,
      score: newAttempt.score,
      totalMarks: newAttempt.totalMarks,
      accuracy: newAttempt.accuracy,
      percentage: newAttempt.percentage,
      correctCount: newAttempt.correctCount,
      incorrectCount: newAttempt.incorrectCount,
      totalQuestions: newAttempt.totalQuestions,
      timeTakenSeconds: newAttempt.timeTakenSeconds,
      answers: newAttempt.answers,
    });

    if (isAuthenticated && firebaseUser?.uid) {
      const nextQuizzesTaken = user.quizzesTaken + 1;
      const nextAccuracy = Math.round(
        (user.accuracy * user.quizzesTaken + result.accuracy) / nextQuizzesTaken
      );
      await saveQuizAttemptToFirestore(firebaseUser.uid, newAttempt, {
        quizzesTaken: nextQuizzesTaken,
        accuracy: nextAccuracy,
      });
    }

    if (percentage >= 65) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch {}
    }
  }, [activeQuiz, quizSubmitted, userAnswers, startTime, combinedAttempts, recordQuizAttempt, isAuthenticated, firebaseUser, user]);

  const detailedAnalysis = useMemo(() => {
    if (!activeQuiz || !quizSubmitted) return null;
    return computeQuizDetailedAnalysis(
      activeQuiz.questions,
      userAnswers,
      timeTakenSec,
      priorAttemptsSnapshot,
      true
    );
  }, [activeQuiz, quizSubmitted, userAnswers, timeTakenSec, priorAttemptsSnapshot]);

  // Countdown Timer Effect
  useEffect(() => {
    if (!activeQuiz || quizSubmitted) return;

    if (timeRemaining <= 0) {
      handleSubmitQuiz();
      return;
    }

    const timer = setInterval(() => {
      setTimeRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [activeQuiz, quizSubmitted, timeRemaining, handleSubmitQuiz]);

  const handleStartDynamicQuiz = async (overrideFilters?: {
    subjectId?: SubjectId | 'all';
    level?: QuizLevelFilter;
    difficulty?: QuizDifficultyFilter;
    chapter?: string;
    count?: number;
    customTitle?: string;
  }) => {
    setStartingQuiz(true);
    setBankError(null);

    const subj = overrideFilters?.subjectId ?? selectedSubject;
    const lvl = overrideFilters?.level ?? selectedLevel;
    const diff = overrideFilters?.difficulty ?? selectedDifficulty;
    const chap = overrideFilters?.chapter ?? selectedChapter;
    const targetCount = overrideFilters?.count ?? questionCount;

    if (overrideFilters?.subjectId) setSelectedSubject(overrideFilters.subjectId);
    if (overrideFilters?.level) setSelectedLevel(overrideFilters.level);
    if (overrideFilters?.difficulty) setSelectedDifficulty(overrideFilters.difficulty);
    if (overrideFilters?.chapter) setSelectedChapter(overrideFilters.chapter);

    try {
      const fetchResult = await fetchQuestionsFromFirestore();
      const rawPool = fetchResult.questions.length > 0 ? fetchResult.questions : bankQuestions;
      const latestPool = isAdmin
        ? rawPool
        : rawPool.filter(
            (q) =>
              !(q.classLevel && isSchoolClassTrack(q.classLevel) && q.classLevel !== studentClass)
          );
      setBankSource(fetchResult.source);

      const selection = selectDynamicQuizQuestions(latestPool, usedQuestionIds, {
        count: targetCount,
        subjectId: subj,
        level: lvl,
        chapter: chap,
        difficulty: diff,
      });

      if (selection.questions.length === 0) {
        setBankError(
          'No questions exist for this exact Class, Subject, and Chapter combination yet. Try selecting "All Chapters" or another difficulty.'
        );
        return;
      }

      setUsedQuestionIds(selection.nextUsedIds);

      const subjectLabel =
        subj === 'all' ? 'Mixed Subjects' : formatSubjectLabel(subj);
      const levelLabel =
        lvl === 'all'
          ? 'All Levels'
          : lvl.startsWith('jee_')
          ? lvl.replace('_', ' ').toUpperCase()
          : `Class ${lvl} ICSE`;
      const diffLabel =
        diff === 'all' ? 'Adaptive Mix' : diff.charAt(0).toUpperCase() + diff.slice(1);
      const chapterSuffix = chap !== 'all' ? ` • ${chap}` : '';

      const dynamicQuiz: ActiveDynamicQuiz = {
        id: `dyn-${chap !== 'all' ? 'chapter-' : ''}${Date.now()}`,
        title:
          overrideFilters?.customTitle ||
          `${subjectLabel} • ${selection.questions.length}-Question Quiz`,
        subtitle: `${levelLabel}${chapterSuffix} • ${diffLabel}`,
        timeLimitMinutes: Math.max(6, Math.ceil(selection.questions.length * 1.5)),
        questions: selection.questions,
        totalMarks: selection.questions.length * 4,
        poolExhaustedReset: selection.poolExhaustedReset,
        exactMatchCount: selection.exactMatchCount,
      };

      setActiveQuiz(dynamicQuiz);
      setCurrentQIdx(0);
      setUserAnswers({});
      setTimeRemaining(dynamicQuiz.timeLimitMinutes * 60);
      setQuizSubmitted(false);
      setScoreResult(null);
      setTimeTakenSec(0);
      setStartTime(Date.now());
    } catch (err: any) {
      setBankError(err?.message || 'Failed to generate randomized quiz from Firestore.');
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleResetSessionHistory = () => {
    setUsedQuestionIds([]);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
  };

  const handleSelectOption = (questionId: string, optIdx: string) => {
    if (quizSubmitted) return;
    setUserAnswers((prev) => ({ ...prev, [questionId]: optIdx }));
  };

  const handleNumericInput = (questionId: string, val: string) => {
    if (quizSubmitted) return;
    setUserAnswers((prev) => ({ ...prev, [questionId]: val }));
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const answeredCount = activeQuiz
    ? activeQuiz.questions.filter(
        (q) => userAnswers[q.id] !== undefined && String(userAnswers[q.id]).trim() !== ''
      ).length
    : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Quiz Hub Header & Dynamic Generator */}
      {!activeQuiz && (
        <>
          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#0B132B] via-[#1E1B4B] to-purple-900 text-white shadow-xl relative overflow-hidden">
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl space-y-2.5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold backdrop-blur-md">
                  <Shuffle className="w-3.5 h-3.5 text-purple-300" />
                  <span>Subject &amp; Chapter-Wise Quiz Engine</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Interactive Quiz Lab
                </h1>
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                  Practice strictly isolated Class 8, Class 9 &amp; Class 10 ICSE questions by Subject and Chapter, or challenge yourself with JEE Main &amp; Advanced sprints.
                </p>
              </div>

              {/* Session Pool Tracker Card */}
              <div className="p-4 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md min-w-[240px] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-indigo-200 font-semibold flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-emerald-300" />
                    Question Bank Pool
                  </span>
                  <span className="font-mono font-bold text-white">
                    {bankLoading ? '...' : `${remainingUnusedCount}/${accessibleBankQuestions.length} Fresh`}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 to-indigo-400 transition-all duration-300"
                    style={{
                      width: accessibleBankQuestions.length
                        ? `${Math.round((remainingUnusedCount / accessibleBankQuestions.length) * 100)}%`
                        : '100%',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>
                    {bankSource === 'curated-fallback' ? 'Curated Bank Ready' : 'Synced with Firestore'}
                  </span>
                  {usedQuestionIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetSessionHistory}
                      className="text-amber-300 hover:text-amber-200 font-bold underline underline-offset-2 cursor-pointer"
                    >
                      Reset ({usedQuestionIds.length} used)
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {bankError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{bankError}</span>
              </div>
              <button
                type="button"
                onClick={loadQuestionBank}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 shrink-0 cursor-pointer"
              >
                Refresh Pool
              </button>
            </div>
          )}

          {/* Custom Subject & Chapter Quiz Builder */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  Configure Subject &amp; Chapter Quiz
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Zero cross-subject mixing: when a specific Subject is selected, every question comes strictly from that Subject.
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold self-start tabular-nums">
                {matchingFilterCount} Matching Questions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label
                  htmlFor="quiz-level-select"
                  className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Class / Track
                </label>
                <select
                  id="quiz-level-select"
                  value={selectedLevel}
                  onChange={(e) => {
                    setSelectedLevel(e.target.value as QuizLevelFilter);
                    setSelectedChapter('all');
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-indigo-500"
                >
                  {isAdmin ? (
                    <>
                      <option value="all">All ICSE &amp; NAXORA JEE Levels</option>
                      <option value="8">Class 8 (ICSE)</option>
                      <option value="9">Class 9 (ICSE)</option>
                      <option value="10">Class 10 (ICSE)</option>
                      <option value="jee_foundation">NAXORA JEE — Foundation</option>
                      <option value="jee_main">NAXORA JEE — Main</option>
                      <option value="jee_advanced">NAXORA JEE — Advanced</option>
                    </>
                  ) : (
                    <>
                      <option value={studentClass}>Class {studentClass} (ICSE)</option>
                      <option value="jee_foundation">NAXORA JEE — Foundation</option>
                      <option value="jee_main">NAXORA JEE — Main</option>
                      <option value="jee_advanced">NAXORA JEE — Advanced</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quiz-subject-select"
                  className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Subject
                </label>
                <select
                  id="quiz-subject-select"
                  value={selectedSubject}
                  onChange={(e) => {
                    setSelectedSubject(e.target.value as SubjectId | 'all');
                    setSelectedChapter('all');
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-indigo-500"
                >
                  <option value="all">All Subjects</option>
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quiz-chapter-select"
                  className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Chapter
                </label>
                <select
                  id="quiz-chapter-select"
                  value={selectedChapter}
                  onChange={(e) => setSelectedChapter(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-indigo-500"
                >
                  <option value="all">All Chapters</option>
                  {availableChapters.map((chap) => (
                    <option key={chap} value={chap}>
                      {chap}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quiz-difficulty-select"
                  className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Difficulty
                </label>
                <select
                  id="quiz-difficulty-select"
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value as QuizDifficultyFilter)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-indigo-500"
                >
                  <option value="all">All Difficulties</option>
                  <option value="easy">Easy (Foundation / Basic)</option>
                  <option value="medium">Medium (Intermediate)</option>
                  <option value="hard">Hard (Advanced / JEE)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="quiz-count-select"
                  className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Questions Count
                </label>
                <select
                  id="quiz-count-select"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-indigo-500"
                >
                  {[5, 8, 10, 15].map((num) => (
                    <option key={num} value={num}>
                      {num} Questions
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Session deduplication active: <span className="font-bold text-indigo-600 dark:text-indigo-400">{usedQuestionIds.length}</span> question{usedQuestionIds.length === 1 ? '' : 's'} marked as used in this session.
              </p>

              <button
                type="button"
                disabled={bankLoading || startingQuiz || matchingFilterCount === 0}
                onClick={() => handleStartDynamicQuiz()}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-indigo-600/25 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                {startingQuiz ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Fetching Questions...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>
                      {matchingFilterCount === 0
                        ? 'No Questions Match Filter'
                        : `Start ${Math.min(questionCount, matchingFilterCount)}-Question Quiz`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick-Start Randomized Sprint Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: 'Daily Mixed Sprint',
                desc: 'Fresh randomized questions matched to your current active class.',
                badge: `${selectedLevel === 'all' ? 'All Levels' : selectedLevel.startsWith('jee') ? 'JEE' : `Class ${selectedLevel}`}`,
                filters: { subjectId: 'all' as const, level: selectedLevel, difficulty: 'all' as const, chapter: 'all' },
                accent: 'from-indigo-600 to-purple-600',
              },
              {
                title: 'Physics Concept Booster',
                desc: 'Strictly Physics MCQs across Force, Light, Sound & Electricity.',
                badge: 'Physics',
                filters: { subjectId: 'physics' as const, level: selectedLevel, difficulty: 'all' as const, chapter: 'all' },
                accent: 'from-blue-600 to-indigo-600',
              },
              {
                title: 'Chemistry Mastery Set',
                desc: 'Strictly Chemistry MCQs covering Bonding, Acids, Mole Concept & Organic.',
                badge: 'Chemistry',
                filters: { subjectId: 'chemistry' as const, level: selectedLevel, difficulty: 'all' as const, chapter: 'all' },
                accent: 'from-emerald-600 to-teal-600',
              },
              {
                title: 'Mathematics Speed Lab',
                desc: 'Strictly Mathematics problems across Algebra, Geometry & Mensuration.',
                badge: 'Mathematics',
                filters: { subjectId: 'mathematics' as const, level: selectedLevel, difficulty: 'all' as const, chapter: 'all' },
                accent: 'from-purple-600 to-pink-600',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="flex flex-col justify-between p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-xs hover:shadow-md transition-all"
              >
                <div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-bold text-white bg-gradient-to-r ${card.accent} mb-2.5`}
                  >
                    {card.badge}
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {card.desc}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={bankLoading || startingQuiz}
                  onClick={() =>
                    handleStartDynamicQuiz({
                      ...card.filters,
                      customTitle: card.title,
                    })
                  }
                  className="mt-4 w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Launch Quiz</span>
                </button>
              </div>
            ))}
          </div>

          {/* Saved Quiz History */}
          {combinedAttempts.length > 0 && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-500" />
                Recent Quiz History {isAuthenticated ? '(Synced to Firestore)' : '(Session)'}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold">
                    <tr>
                      <th className="pb-3">Quiz Title</th>
                      <th className="pb-3">Score</th>
                      <th className="pb-3">Accuracy</th>
                      <th className="pb-3">Time</th>
                      <th className="pb-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-semibold text-slate-700 dark:text-slate-300">
                    {combinedAttempts.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 font-bold text-slate-900 dark:text-slate-100">
                          {att.quizTitle}
                        </td>
                        <td className="py-3 text-indigo-600 dark:text-indigo-400 font-bold font-mono">
                          {att.score} / {att.totalMarks}
                        </td>
                        <td className="py-3">{att.accuracy}%</td>
                        <td className="py-3">
                          {Math.floor(att.timeTakenSeconds / 60)}m {att.timeTakenSeconds % 60}s
                        </td>
                        <td className="py-3 text-slate-400">{att.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* 2. Active 8-Question Quiz Screen / Scorecard */}
      {activeQuiz && (
        <div className="space-y-5">
          {/* Top Action & Progress Bar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {activeQuiz.subtitle} • {answeredCount}/{activeQuiz.questions.length} Answered
                </span>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeQuiz.title}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                {!quizSubmitted && (
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono text-xs font-bold tabular-nums ${
                      timeRemaining < 120
                        ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 border border-red-300 dark:border-red-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatTime(timeRemaining)}</span>
                  </div>
                )}

                {!quizSubmitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    Submit Quiz
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveQuiz(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Back to Quiz Hub
                  </button>
                )}
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-purple-600 transition-all duration-300"
                style={{
                  width: `${Math.round((answeredCount / activeQuiz.questions.length) * 100)}%`,
                }}
              />
            </div>

            {activeQuiz.poolExhaustedReset && !quizSubmitted && (
              <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1.5">
                <RefreshCw className="w-3 h-3" />
                <span>You completed all unseen questions in this pool! Session tracker rotated for a fresh cycle.</span>
              </p>
            )}
          </div>

          {/* Advanced Quiz Result – Performance Analysis Panel */}
          {quizSubmitted && scoreResult && detailedAnalysis && (
            <div data-testid="quiz-performance-analysis" className="space-y-6 animate-fade-in">
              <div className="p-6 rounded-3xl bg-gradient-to-r from-indigo-950 via-indigo-900 to-purple-900 text-white shadow-xl space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex items-center gap-5">
                    {/* Animated Circular Progress Ring */}
                    <div className="relative w-24 h-24 shrink-0">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        <circle cx={50} cy={50} r={42} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={9} />
                        <circle
                          cx={50}
                          cy={50}
                          r={42}
                          fill="none"
                          stroke={scoreResult.percentage >= 70 ? '#34d399' : scoreResult.percentage >= 45 ? '#fbbf24' : '#fb7185'}
                          strokeWidth={9}
                          strokeLinecap="round"
                          strokeDasharray={`${(scoreResult.percentage / 100) * (2 * Math.PI * 42)} ${2 * Math.PI * 42}`}
                          className="transition-all duration-700"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xl font-black font-mono tabular-nums">
                          {scoreResult.percentage}%
                        </span>
                        <span className="text-[9px] font-bold uppercase text-indigo-200">Marks</span>
                      </div>
                    </div>

                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-400" />
                        Quiz Result &amp; Performance Analysis
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-black mt-1 font-mono tabular-nums">
                        {scoreResult.score} / {scoreResult.maxScore} Marks
                      </h3>
                      <p className="text-xs text-indigo-200 mt-1 tabular-nums">
                        Accuracy on Attempted: <strong className="text-white">{scoreResult.accuracy}%</strong> · Time Taken: <strong className="text-white">{Math.floor(timeTakenSec / 60)}m {timeTakenSec % 60}s</strong>
                        {detailedAnalysis.previousComparison.deltaPercentage !== null && (
                          <>
                            {' '}· vs Previous:{' '}
                            <strong className={detailedAnalysis.previousComparison.deltaPercentage >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {detailedAnalysis.previousComparison.deltaPercentage >= 0 ? '+' : ''}
                              {detailedAnalysis.previousComparison.deltaPercentage}%
                            </strong>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setReviewMistakesOnly((prev) => !prev)}
                      data-testid="review-mistakes-toggle"
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                        reviewMistakesOnly
                          ? 'bg-amber-400 text-slate-950 shadow-lg'
                          : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>
                        {reviewMistakesOnly
                          ? `Showing Mistakes (${scoreResult.incorrect + scoreResult.unattempted})`
                          : `Review My Mistakes (${scoreResult.incorrect + scoreResult.unattempted})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={startingQuiz}
                      onClick={() => handleStartDynamicQuiz()}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-extrabold shadow-lg hover:bg-indigo-50 transition-all cursor-pointer"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${startingQuiz ? 'animate-spin' : ''}`} />
                      <span>New Quiz</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openAiTutorWithContext({
                          module: 'doubt_solver',
                          subjectId: activeQuiz.questions[0]?.subjectId,
                          chapterTitle: activeQuiz.title,
                          prompt: `I just finished "${activeQuiz.title}" scoring ${scoreResult.score}/${scoreResult.maxScore} (${scoreResult.percentage}%). Help me review my weak concepts.`,
                          autoSend: true,
                        })
                      }
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Discuss with AI</span>
                    </button>
                  </div>
                </div>

                {/* Summary Stat Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10 text-center">
                    <span className="text-[11px] text-emerald-300 font-bold flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                    </span>
                    <span className="text-xl font-black mt-0.5 block font-mono tabular-nums">{scoreResult.correct}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10 text-center">
                    <span className="text-[11px] text-rose-300 font-bold flex items-center justify-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Incorrect
                    </span>
                    <span className="text-xl font-black mt-0.5 block font-mono tabular-nums">{scoreResult.incorrect}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10 text-center">
                    <span className="text-[11px] text-slate-300 font-bold block">Unattempted</span>
                    <span className="text-xl font-black mt-0.5 block font-mono tabular-nums">{scoreResult.unattempted}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10 text-center">
                    <span className="text-[11px] text-sky-300 font-bold block">Time Taken</span>
                    <span className="text-xl font-black mt-0.5 block font-mono tabular-nums">
                      {Math.floor(timeTakenSec / 60)}m {timeTakenSec % 60}s
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-white/10 border border-white/10 text-center">
                    <span className="text-[11px] text-amber-300 font-bold block">Accuracy %</span>
                    <span className="text-xl font-black mt-0.5 block font-mono tabular-nums">{scoreResult.accuracy}%</span>
                  </div>
                </div>
              </div>

              {/* Result Charts: Correct vs Incorrect Pie/Doughnut + Subject Bar + Attempt Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Response Breakdown
                  </h4>
                  <ChartDoughnut
                    data={[
                      { label: 'Correct', value: scoreResult.correct, color: '#10b981' },
                      { label: 'Incorrect', value: scoreResult.incorrect, color: '#f43f5e' },
                      { label: 'Unattempted', value: scoreResult.unattempted, color: '#94a3b8' },
                    ]}
                    centerLabel={`${scoreResult.percentage}%`}
                    centerSublabel="Score"
                  />
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Subject Accuracy Bar
                  </h4>
                  <ChartBar3D
                    unit="%"
                    allowZeroValues={true}
                    data={detailedAnalysis.subjectBreakdown.map((sb) => ({
                      label: sb.subjectLabel.slice(0, 7),
                      value: sb.accuracyPct,
                      meta: `${sb.subjectLabel}: ${sb.correct}/${sb.total} correct (${sb.marksObtained}/${sb.maxMarks} marks)`,
                    }))}
                  />
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Comparison With Previous Attempts
                  </h4>
                  <ChartLine
                    unit="%"
                    data={detailedAnalysis.previousComparison.recentSeries.map((pt) => ({
                      label: pt.label,
                      value: pt.percentage,
                      meta: `${pt.label}: ${pt.percentage}%`,
                    }))}
                  />
                </div>
              </div>

              {/* Full Question-by-Question Answer Review */}
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Detailed Answer Review
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Compare your answer, official solution, concept tag, and ask NEXORA AI Tutor on any question
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setReviewMistakesOnly(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        !reviewMistakesOnly
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      All ({detailedAnalysis.reviews.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewMistakesOnly(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        reviewMistakesOnly
                          ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-300 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Mistakes ({scoreResult.incorrect + scoreResult.unattempted})
                    </button>
                  </div>
                </div>

                {detailedAnalysis.reviews.filter((r) => !reviewMistakesOnly || r.status !== 'correct').length === 0 ? (
                  <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    Zero mistakes in this attempt — every question was answered accurately!
                  </div>
                ) : (
                  <div className="space-y-4">
                    {detailedAnalysis.reviews
                      .filter((r) => !reviewMistakesOnly || r.status !== 'correct')
                      .map((item) => (
                        <div
                          key={item.questionId}
                          className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-600 dark:text-slate-300">
                              Q{item.index + 1} · {formatSubjectLabel(item.subjectId)} · {item.chapterTitle} ({item.topic})
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-500 tabular-nums">
                                {item.marksObtained >= 0 ? `+${item.marksObtained}` : item.marksObtained}/{item.maxMarks} marks
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                  item.status === 'correct'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : item.status === 'incorrect'
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                          </div>

                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            <MathRenderer content={item.question} />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">Your Answer</span>
                              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                                <MathRenderer content={item.userAnswerDisplay} />
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                              <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">
                                Correct Answer
                              </span>
                              <div className="font-semibold text-emerald-800 dark:text-emerald-200 mt-0.5">
                                <MathRenderer content={item.correctAnswerDisplay} />
                              </div>
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 block mb-1">
                              Explanation &amp; Concept:
                            </span>
                            <MathRenderer content={item.explanation} />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                const optsText = item.options?.length
                                  ? `\nOptions:\n${item.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join('\n')}`
                                  : '';
                                openAiTutorWithContext({
                                  module: 'doubt_solver',
                                  subjectId: item.subjectId,
                                  chapterTitle: item.chapterTitle,
                                  questionText: item.question,
                                  options: item.options,
                                  selectedAnswer: item.userAnswerDisplay,
                                  correctAnswer: item.correctAnswerDisplay,
                                  prompt: `Please explain this quiz question step-by-step and tell me why my answer was ${item.status}:\n\nQuestion: ${item.question}${optsText}\nMy Answer: ${item.userAnswerDisplay}\nCorrect Answer: ${item.correctAnswerDisplay}\nReference Explanation: ${item.explanation}`,
                                  autoSend: true,
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Ask AI Tutor About This Question</span>
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 8-Question Navigator Pills */}
          <div className="flex items-center gap-2 overflow-x-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            {activeQuiz.questions.map((q, idx) => {
              const isAnswered =
                userAnswers[q.id] !== undefined && String(userAnswers[q.id]).trim() !== '';
              const isSelected = currentQIdx === idx;
              let statusClass =
                'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

              if (quizSubmitted) {
                const isMatch =
                  String(userAnswers[q.id]).trim() === String(q.correctAnswer).trim();
                statusClass = isMatch
                  ? 'bg-emerald-500 text-white'
                  : isAnswered
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-500';
              } else if (isAnswered) {
                statusClass = 'bg-indigo-600 text-white';
              }

              return (
                <button
                  type="button"
                  key={q.id}
                  aria-label={`Question ${idx + 1}`}
                  onClick={() => setCurrentQIdx(idx)}
                  className={`w-9 h-9 rounded-xl font-bold text-xs shrink-0 transition-all cursor-pointer ${statusClass} ${
                    isSelected ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Current Question Card */}
          {activeQuiz.questions[currentQIdx] && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 uppercase">
                    Question {currentQIdx + 1} of {activeQuiz.questions.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {activeQuiz.questions[currentQIdx].subjectId.replace('_', ' ').toUpperCase()} • {activeQuiz.questions[currentQIdx].chapterTitle}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-500 font-mono">
                  {activeQuiz.questions[currentQIdx].difficulty} • +4 / -1
                </span>
              </div>

              {/* Question Text */}
              <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                <MathRenderer content={activeQuiz.questions[currentQIdx].text} />
              </div>

              {/* Shuffled 4 MCQ Options */}
              {activeQuiz.questions[currentQIdx].type === 'mcq' &&
                activeQuiz.questions[currentQIdx].options && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {activeQuiz.questions[currentQIdx].options!.map((opt, optIdx) => {
                      const qId = activeQuiz.questions[currentQIdx].id;
                      const isSelected = userAnswers[qId] === String(optIdx);
                      const isCorrectAnswer =
                        String(optIdx) ===
                        String(activeQuiz.questions[currentQIdx].correctAnswer);

                      return (
                        <button
                          type="button"
                          key={optIdx}
                          disabled={quizSubmitted}
                          onClick={() => handleSelectOption(qId, String(optIdx))}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                            quizSubmitted
                              ? isCorrectAnswer
                                ? 'bg-emerald-500 text-white border-emerald-600'
                                : isSelected
                                ? 'bg-rose-500 text-white border-rose-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 opacity-60'
                              : isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-400'
                              : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                              isSelected || (quizSubmitted && isCorrectAnswer)
                                ? 'bg-white/20 text-current'
                                : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <div className="flex-1">
                            <MathRenderer content={opt} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* Numerical fallback */}
              {activeQuiz.questions[currentQIdx].type !== 'mcq' && (
                <div className="pt-2 flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-500">Your Answer:</span>
                  <input
                    type="text"
                    disabled={quizSubmitted}
                    placeholder="Enter answer"
                    value={userAnswers[activeQuiz.questions[currentQIdx].id] || ''}
                    onChange={(e) =>
                      handleNumericInput(activeQuiz.questions[currentQIdx].id, e.target.value)
                    }
                    className="w-44 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-mono outline-none"
                  />
                </div>
              )}

              {/* Step-by-Step Explanation */}
              {quizSubmitted && (
                <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                  <p className="font-bold text-emerald-600 dark:text-emerald-400">
                    Step-by-Step Explanation:
                  </p>
                  <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    <MathRenderer content={activeQuiz.questions[currentQIdx].explanation} />
                  </div>
                </div>
              )}

              {/* Previous / Next / Submit Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={currentQIdx === 0}
                  onClick={() => setCurrentQIdx((prev) => prev - 1)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  Previous
                </button>

                <div className="flex items-center gap-2">
                  {currentQIdx < activeQuiz.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentQIdx((prev) => prev + 1)}
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      Next Question
                    </button>
                  ) : !quizSubmitted ? (
                    <button
                      type="button"
                      onClick={handleSubmitQuiz}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white shadow-md transition-colors cursor-pointer"
                    >
                      Submit Quiz
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStartDynamicQuiz()}
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      Start New Quiz
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
