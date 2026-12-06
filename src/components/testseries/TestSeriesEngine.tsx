import React, { useState, useEffect } from 'react';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  FileText,
  RotateCcw,
  Sparkles,
  Award,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  Play,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useApp } from '../../context/AppContext';
import { JEE_QUESTIONS } from '../../data/mockData';
import { Question, SubjectId } from '../../types';
import { MathRenderer } from '../common/MathRenderer';

type QuestionStatus = 'not_visited' | 'not_answered' | 'answered' | 'marked_for_review' | 'answered_marked_for_review';

interface Section {
  id: SubjectId;
  name: string;
  questions: Question[];
}

export const TestSeriesEngine: React.FC = () => {
  const { user, setActiveView, openAiTutorWithContext, recordQuizAttempt } = useApp();

  const [testActive, setTestActive] = useState<boolean>(false);
  const [testSubmitted, setTestSubmitted] = useState<boolean>(false);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0);
  const [currentQIdx, setCurrentQIdx] = useState<number>(0);

  // Test state
  const [initialDurationSeconds, setInitialDurationSeconds] = useState<number>(60 * 60);
  const [timeRemaining, setTimeRemaining] = useState<number>(180 * 60); // 3 hours (or quick test)
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, QuestionStatus>>({});
  const [showQuestionPaper, setShowQuestionPaper] = useState<boolean>(false);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);

  // Construct sections from real questions
  const sections: Section[] = [
    {
      id: 'physics',
      name: 'Physics',
      questions: JEE_QUESTIONS.filter((q) => q.subjectId === 'physics'),
    },
    {
      id: 'chemistry',
      name: 'Chemistry',
      questions: JEE_QUESTIONS.filter((q) => q.subjectId === 'chemistry'),
    },
    {
      id: 'mathematics',
      name: 'Mathematics',
      questions: JEE_QUESTIONS.filter((q) => q.subjectId === 'mathematics'),
    },
  ];

  const currentSection = sections[activeSectionIdx] || sections[0];
  const currentQuestion = currentSection.questions[currentQIdx] || currentSection.questions[0];

  // Timer
  useEffect(() => {
    if (!testActive || testSubmitted) return;

    if (timeRemaining <= 0) {
      handleSubmitTest();
      return;
    }

    const timer = setInterval(() => {
      setTimeRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [testActive, testSubmitted, timeRemaining]);

  const startTest = (durationMinutes: number = 60) => {
    setInitialDurationSeconds(durationMinutes * 60);
    setTimeRemaining(durationMinutes * 60);
    setAnswers({});
    const initialStatuses: Record<string, QuestionStatus> = {};
    sections.forEach((sec) => {
      sec.questions.forEach((q) => {
        initialStatuses[q.id] = 'not_visited';
      });
    });
    // Mark first question as not answered (visited)
    if (sections[0]?.questions[0]) {
      initialStatuses[sections[0].questions[0].id] = 'not_answered';
    }
    setStatusMap(initialStatuses);
    setActiveSectionIdx(0);
    setCurrentQIdx(0);
    setTestActive(true);
    setTestSubmitted(false);
  };

  const navigateToQuestion = (secIdx: number, qIdx: number) => {
    setActiveSectionIdx(secIdx);
    setCurrentQIdx(qIdx);
    const targetQ = sections[secIdx]?.questions[qIdx];
    if (targetQ && statusMap[targetQ.id] === 'not_visited') {
      setStatusMap((prev) => ({ ...prev, [targetQ.id]: 'not_answered' }));
    }
  };

  const handleSelectOption = (optIdx: string) => {
    if (testSubmitted || !currentQuestion) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIdx }));
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    const hasAnswer = answers[currentQuestion.id] !== undefined && answers[currentQuestion.id] !== '';

    setStatusMap((prev) => ({
      ...prev,
      [currentQuestion.id]: hasAnswer ? 'answered' : 'not_answered',
    }));

    advanceQuestion();
  };

  const handleMarkForReviewAndNext = () => {
    if (!currentQuestion) return;
    const hasAnswer = answers[currentQuestion.id] !== undefined && answers[currentQuestion.id] !== '';

    setStatusMap((prev) => ({
      ...prev,
      [currentQuestion.id]: hasAnswer ? 'answered_marked_for_review' : 'marked_for_review',
    }));

    advanceQuestion();
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setStatusMap((prev) => ({
      ...prev,
      [currentQuestion.id]: 'not_answered',
    }));
  };

  const advanceQuestion = () => {
    if (currentQIdx < currentSection.questions.length - 1) {
      navigateToQuestion(activeSectionIdx, currentQIdx + 1);
    } else if (activeSectionIdx < sections.length - 1) {
      navigateToQuestion(activeSectionIdx + 1, 0);
    }
  };

  const handleSubmitTest = () => {
    setTestSubmitted(true);
    setTestActive(false);
    const flatQuestions = sections.flatMap((s) => s.questions);
    let qCorrect = 0;
    let qIncorrect = 0;
    flatQuestions.forEach((q) => {
      const userAns = answers[q.id];
      if (userAns !== undefined && userAns !== '') {
        if (String(userAns).trim() === String(q.correctAnswer).trim()) {
          qCorrect += 1;
        } else {
          qIncorrect += 1;
        }
      }
    });
    const qAttempted = qCorrect + qIncorrect;
    if (qAttempted > 0) {
      const qAccuracy = Math.round((qCorrect / qAttempted) * 100);
      recordQuizAttempt({
        quizId: 'testseries_mock',
        quizTitle: 'NEXORA Mock Test Series',
        score: qCorrect * 4,
        totalMarks: flatQuestions.length * 4,
        accuracy: qAccuracy,
        correctCount: qCorrect,
        incorrectCount: qIncorrect,
        totalQuestions: flatQuestions.length,
        percentage: qAccuracy,
        timeTakenSeconds: Math.max(0, initialDurationSeconds - timeRemaining),
        answers,
      });
    }
    try {
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.5 },
      });
    } catch {}
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs > 0 ? `${hrs}:` : ''}${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Result Calculations
  const allQuestions = sections.flatMap((s) => s.questions);
  let correctCount = 0;
  let incorrectCount = 0;
  let totalScore = 0;

  allQuestions.forEach((q) => {
    const userAns = answers[q.id];
    if (userAns !== undefined && userAns !== '') {
      if (String(userAns).trim() === String(q.correctAnswer).trim()) {
        correctCount += 1;
        totalScore += 4;
      } else {
        incorrectCount += 1;
        totalScore -= 1;
      }
    }
  });

  const attemptedCount = correctCount + incorrectCount;
  const unattemptedCount = allQuestions.length - attemptedCount;
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
  const maxPossibleScore = allQuestions.length * 4;
  const percentile = Math.min(99.9, Math.max(50, Math.round(75 + (totalScore / maxPossibleScore) * 24.8)));

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Pre-Test Selector or Result View */}
      {!testActive && !testSubmitted && (
        <div className="space-y-6">
          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
            <div className="relative z-10 max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-300 text-xs font-semibold backdrop-blur-md">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                <span>Simulated NTA CBT Computer-Based Testing</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                NEXORA All-India Test Series
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                Standardized full-syllabus examinations matching the exact National Testing Agency (NTA) JEE Main and Advanced interface with sectional clocks, review palette, and percentile analysis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Full Syllabus Mock
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                  JEE Main All-India Grand Test #1
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Physics, Chemistry, and Mathematics. Complete paper with negative marking scheme.
                </p>
                <div className="mt-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <p>• Duration: 180 Minutes (Full) or 30 Mins (Sprint)</p>
                  <p>• Marking: +4 for Correct, -1 for Incorrect</p>
                  <p>• Difficulty: Authentic JEE Main Pattern</p>
                </div>
              </div>
              <div className="mt-6 flex items-center gap-2">
                <button
                  onClick={() => startTest(30)}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start 30m Sprint</span>
                </button>
                <button
                  onClick={() => startTest(180)}
                  className="py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all"
                >
                  Full 3hr
                </button>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  IIT Advanced Level
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                  JEE Advanced Paper 1 Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Numerical value problems, multi-correct MCQs, and integer types.
                </p>
                <div className="mt-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <p>• Multi-concept analytical problems</p>
                  <p>• Integer & decimal precision</p>
                </div>
              </div>
              <button
                onClick={() => startTest(45)}
                className="mt-6 w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-600/20 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Start Advanced Test</span>
              </button>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Board & Foundation
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                  Class 8–10 ICSE Board Sprint
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  ICSE curriculum aligned objective tests with instant performance index.
                </p>
                <div className="mt-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <p>• Standard ICSE Concise &amp; JEE Foundation coverage</p>
                  <p>• Assertion &amp; reasoning practice</p>
                </div>
              </div>
              <button
                onClick={() => startTest(20)}
                className="mt-6 w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Start Board Sprint</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Test Result Scorecard */}
      {testSubmitted && (
        <div className="space-y-6">
          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                  Test Submitted Successfully
                </span>
                <h2 className="text-2xl sm:text-3xl font-black mt-2">
                  All-India Performance Scorecard
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  NTA CBT Simulation • Candidate: {user.name} ({user.email})
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => startTest(30)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-xs shadow-md hover:bg-slate-100"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retake Test
                </button>
                <button
                  onClick={() => setActiveView('analytics')}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700"
                >
                  View Performance History
                </button>
              </div>
            </div>

            {/* Scorecard Metric Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-center">
                <span className="text-xs text-slate-300 font-semibold block">Total Marks</span>
                <span className="text-3xl font-black mt-1 block text-white font-mono">
                  {totalScore} / {maxPossibleScore}
                </span>
                <span className="text-[10px] text-indigo-200 mt-1 block">Marks Obtained</span>
              </div>
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-center">
                <span className="text-xs text-slate-300 font-semibold block">Predicted Percentile</span>
                <span className="text-3xl font-black mt-1 block text-amber-300 font-mono">
                  {percentile}%ile
                </span>
                <span className="text-[10px] text-amber-200 mt-1 block">AIR Rank Prediction</span>
              </div>
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-center">
                <span className="text-xs text-slate-300 font-semibold block">Accuracy</span>
                <span className="text-3xl font-black mt-1 block text-emerald-300 font-mono">
                  {accuracy}%
                </span>
                <span className="text-[10px] text-emerald-200 mt-1 block">{correctCount} of {attemptedCount} Correct</span>
              </div>
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-center">
                <span className="text-xs text-slate-300 font-semibold block">Unattempted</span>
                <span className="text-3xl font-black mt-1 block text-rose-300 font-mono">
                  {unattemptedCount}
                </span>
                <span className="text-[10px] text-rose-200 mt-1 block">Questions Skipped</span>
              </div>
            </div>
          </div>

          {/* Question-by-Question Solution Review */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Detailed Question-by-Question Solutions & Explanations
            </h3>

            <div className="space-y-6">
              {allQuestions.map((q, idx) => {
                const userAns = answers[q.id];
                const isAttempted = userAns !== undefined && userAns !== '';
                const isCorrect = isAttempted && String(userAns).trim() === String(q.correctAnswer).trim();

                return (
                  <div
                    key={q.id}
                    className={`p-5 rounded-2xl border ${
                      !isAttempted
                        ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                        : isCorrect
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800 text-xs font-bold">
                      <span className="text-indigo-600 dark:text-indigo-400">
                        Q{idx + 1} • {q.subjectId.toUpperCase()} • {q.chapterTitle}
                      </span>
                      <span>
                        {!isAttempted ? (
                          <span className="text-slate-500">Unattempted (0 Marks)</span>
                        ) : isCorrect ? (
                          <span className="text-emerald-600 dark:text-emerald-400">+4 Marks (Correct)</span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400">-1 Mark (Incorrect)</span>
                        )}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <MathRenderer content={q.text} />
                    </div>

                    <div className="mt-4 p-4 rounded-xl bg-slate-100/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span>Your Answer: {userAns !== undefined ? (q.type === 'mcq' ? String.fromCharCode(65 + Number(userAns)) : userAns) : 'None'}</span>
                        <span className="text-emerald-600 dark:text-emerald-400">Correct Answer: {q.type === 'mcq' && q.options ? String.fromCharCode(65 + Number(q.correctAnswer)) : q.correctAnswer}</span>
                      </div>
                      <div className="mt-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                        <MathRenderer content={q.explanation} />
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const correctDisplay =
                            q.type === 'mcq' && q.options
                              ? `${String.fromCharCode(65 + Number(q.correctAnswer))}) ${q.options[Number(q.correctAnswer)] || q.correctAnswer}`
                              : String(q.correctAnswer);
                          const selectedDisplay =
                            userAns !== undefined && userAns !== ''
                              ? q.type === 'mcq' && q.options
                                ? `${String.fromCharCode(65 + Number(userAns))}) ${q.options[Number(userAns)] || userAns}`
                                : String(userAns)
                              : 'Unattempted';
                          openAiTutorWithContext({
                            module: 'jee_tutor',
                            subjectId: q.subjectId,
                            chapterTitle: q.chapterTitle,
                            classLevel: q.classLevel,
                            questionText: q.text,
                            options: q.options,
                            selectedAnswer: selectedDisplay,
                            correctAnswer: correctDisplay,
                            difficulty: q.difficulty,
                            examType: q.examType,
                            prompt: `Explain this NTA CBT test question (${q.chapterTitle}) step-by-step:\n\n${q.text}`,
                            autoSend: true,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Ask JEE Tutor About This Question</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Real Active NTA CBT Test Screen */}
      {testActive && currentQuestion && (
        <div className="space-y-4">
          {/* NTA Top Bar */}
          <div className="flex items-center justify-between p-3.5 bg-slate-900 text-white rounded-2xl shadow-md">
            <div className="flex items-center gap-3">
              <span className="font-extrabold text-sm tracking-wider text-indigo-400">
                NEXORA CBT EXAM
              </span>
              <span className="hidden sm:inline text-xs text-slate-400">|</span>
              <span className="hidden sm:inline text-xs font-semibold text-slate-300">
                JEE Main Simulated Paper
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 font-mono text-sm font-bold bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
                <Clock className="w-4 h-4 text-amber-400" />
                <span>Time Left: {formatTime(timeRemaining)}</span>
              </div>
              <button
                onClick={handleSubmitTest}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all"
              >
                Submit Paper
              </button>
            </div>
          </div>

          {/* Section Tabs (Physics, Chemistry, Math) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {sections.map((sec, sIdx) => {
              const isSelected = activeSectionIdx === sIdx;
              return (
                <button
                  key={sec.id}
                  onClick={() => navigateToQuestion(sIdx, 0)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sec.name} ({sec.questions.length})
                </button>
              );
            })}
          </div>

          {/* Main Question + Palette Split */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
            {/* Left 3 cols: Question Surface */}
            <div className="lg:col-span-3 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between min-h-[500px]">
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    Question No. {currentQIdx + 1}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-500">
                    Marks: +4 / -1
                  </span>
                </div>

                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                  <MathRenderer content={currentQuestion.text} />
                </div>

                {/* MCQ Options */}
                {currentQuestion.type === 'mcq' && currentQuestion.options && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-6">
                    {currentQuestion.options.map((opt, optIdx) => {
                      const isSelected = answers[currentQuestion.id] === String(optIdx);

                      return (
                        <button
                          key={optIdx}
                          onClick={() => handleSelectOption(String(optIdx))}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-semibold transition-all ${
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                              : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                              isSelected
                                ? 'bg-indigo-600 text-white'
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

                {/* Numerical Answer */}
                {currentQuestion.type !== 'mcq' && (
                  <div className="mt-6 flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-500">Numerical Input:</span>
                    <input
                      type="text"
                      placeholder="Enter integer answer"
                      value={answers[currentQuestion.id] || ''}
                      onChange={(e) => handleSelectOption(e.target.value)}
                      className="w-48 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-mono outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Action Buttons: Save & Next, Mark for Review, Clear */}
              <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleMarkForReviewAndNext}
                    className="px-3.5 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-bold hover:bg-purple-200 transition-colors"
                  >
                    Mark for Review & Next
                  </button>
                  <button
                    onClick={handleClearResponse}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 transition-colors"
                  >
                    Clear Response
                  </button>
                </div>

                <button
                  onClick={handleSaveAndNext}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
                >
                  <span>Save & Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right col: Question Palette */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Question Status Palette
              </h4>

              {/* Legend */}
              <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-emerald-500 shrink-0" />
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-rose-500 shrink-0" />
                  <span>Not Answered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-purple-600 shrink-0" />
                  <span>Marked Review</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-slate-300 dark:bg-slate-700 shrink-0" />
                  <span>Not Visited</span>
                </div>
              </div>

              {/* Numbered Palette */}
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {currentSection.name} Questions:
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {currentSection.questions.map((q, idx) => {
                    const status = statusMap[q.id] || 'not_visited';
                    const isSelected = currentQIdx === idx;

                    let bgClass = 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
                    if (status === 'answered') bgClass = 'bg-emerald-500 text-white';
                    if (status === 'not_answered') bgClass = 'bg-rose-500 text-white';
                    if (status === 'marked_for_review') bgClass = 'bg-purple-600 text-white';
                    if (status === 'answered_marked_for_review') bgClass = 'bg-purple-600 text-white ring-2 ring-emerald-400';

                    return (
                      <button
                        key={q.id}
                        onClick={() => navigateToQuestion(activeSectionIdx, idx)}
                        className={`h-9 rounded-lg font-bold text-xs flex items-center justify-center transition-all ${bgClass} ${
                          isSelected ? 'ring-2 ring-indigo-500 scale-105' : ''
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
