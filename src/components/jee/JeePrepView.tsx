import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Zap,
  Target,
  BookOpen,
  Filter,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Sparkles,
  TrendingUp,
  FileText,
  Image as ImageIcon,
  FolderOpen,
  Download,
  Eye,
  ZoomIn,
  Play,
  BarChart3,
  Atom,
  FlaskConical,
  Binary,
  Layers,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { JEE_QUESTIONS } from '../../data/mockData';
import { AdminNote, AdminPdf, Question } from '../../types';
import { MathRenderer } from '../common/MathRenderer';
import { ImageZoomViewerModal, ZoomableImageItem } from '../common/ImageZoomViewerModal';
import {
  filterResourcesByClassAccess,
  isJeeTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';
import { downloadImageFile, downloadNoteAsText, downloadPdfFile } from '../../utils/downloadUtils';
import { resolveMediaPlayableUrl } from '../../utils/imageUpload';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';

type JeeTrackMode = 'all_prep' | 'foundation' | 'main' | 'advanced';
type JeeWorkspaceTab = 'practice' | 'mocks' | 'materials' | 'performance';
type JeeSubjectFilter = 'all' | 'physics' | 'chemistry' | 'mathematics';

export const JeePrepView: React.FC = () => {
  const {
    user,
    isAdmin,
    setActiveView,
    openAiTutorWithContext,
    activeClass,
    setActiveClass,
    awardXp,
    adminPdfs,
    adminNotes,
    adminImages,
    bankQuestions,
    quizAttempts,
  } = useApp();

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');

  const [workspaceTab, setWorkspaceTab] = useState<JeeWorkspaceTab>('practice');
  const [activeTrack, setActiveTrack] = useState<JeeTrackMode>(() =>
    activeClass === 'jee_foundation' ? 'foundation' : 'all_prep'
  );
  const [selectedSubject, setSelectedSubject] = useState<JeeSubjectFilter>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [submittedQuestions, setSubmittedQuestions] = useState<Record<string, boolean>>({});
  const [hintsVisible, setHintsVisible] = useState<Record<string, boolean>>({});

  // Study Materials preview state
  const [zoomImage, setZoomImage] = useState<ZoomableImageItem | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{ pdf: AdminPdf; url: string } | null>(null);
  const [previewNote, setPreviewNote] = useState<AdminNote | null>(null);

  useEffect(() => {
    if (activeClass === 'jee_foundation') {
      setActiveTrack('foundation');
    }
  }, [activeClass]);

  // Combine curated JEE questions + any Admin-added JEE questions from Firestore question bank (strictly JEE-scoped, deduped by id)
  const unifiedJeeQuestions: Question[] = useMemo(() => {
    const isJeeQuestion = (q: Question): boolean =>
      Boolean(q.classLevel && isJeeTrack(q.classLevel)) ||
      q.examType === 'JEE Foundation' ||
      q.examType === 'JEE Main' ||
      q.examType === 'JEE Advanced';

    const map = new Map<string, Question>();
    for (const q of JEE_QUESTIONS) {
      if (isJeeQuestion(q)) {
        map.set(q.id, q);
      }
    }
    for (const q of bankQuestions) {
      if (isJeeQuestion(q) && !map.has(q.id)) {
        map.set(q.id, q);
      }
    }
    return Array.from(map.values());
  }, [bankQuestions]);

  // Filtered Practice Questions
  const filteredQuestions = useMemo(() => {
    return unifiedJeeQuestions.filter((q) => {
      if (activeTrack === 'foundation') {
        if (q.examType !== 'JEE Foundation' && q.classLevel !== 'jee_foundation') return false;
      } else if (activeTrack === 'main') {
        if (q.examType !== 'JEE Main') return false;
      } else if (activeTrack === 'advanced') {
        if (q.examType !== 'JEE Advanced') return false;
      }
      // activeTrack === 'all_prep' (JEE Preparation) shows unified Foundation + Main + Advanced

      if (selectedSubject !== 'all' && q.subjectId !== selectedSubject) return false;
      if (selectedDifficulty !== 'all' && q.difficulty !== selectedDifficulty) return false;

      return true;
    });
  }, [unifiedJeeQuestions, activeTrack, selectedSubject, selectedDifficulty]);

  // Preserved JEE Foundation + JEE Preparation Study Materials (strictly JEE-scoped)
  const jeePdfs = useMemo(
    () =>
      filterResourcesByClassAccess(adminPdfs, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: 'jee',
      }).filter((item) => selectedSubject === 'all' || item.subjectId === selectedSubject),
    [adminPdfs, isAdmin, studentClass, selectedSubject]
  );

  const jeeNotes = useMemo(
    () =>
      filterResourcesByClassAccess(adminNotes, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: 'jee',
      }).filter((item) => selectedSubject === 'all' || item.subjectId === selectedSubject),
    [adminNotes, isAdmin, studentClass, selectedSubject]
  );

  const jeeImages = useMemo(
    () =>
      filterResourcesByClassAccess(adminImages, {
        isAdmin,
        userGrade: studentClass,
        selectedClassFilter: 'jee',
      }).filter((item) => selectedSubject === 'all' || !item.subjectId || item.subjectId === selectedSubject),
    [adminImages, isAdmin, studentClass, selectedSubject]
  );

  const totalJeeMaterials = jeePdfs.length + jeeNotes.length + jeeImages.length;

  // Performance Tracking calculations
  const performanceStats = useMemo(() => {
    const submittedIds = Object.keys(submittedQuestions).filter((id) => submittedQuestions[id]);
    let sessionCorrect = 0;
    const bySubject: Record<'physics' | 'chemistry' | 'mathematics', { total: number; solved: number; correct: number }> = {
      physics: { total: 0, solved: 0, correct: 0 },
      chemistry: { total: 0, solved: 0, correct: 0 },
      mathematics: { total: 0, solved: 0, correct: 0 },
    };

    for (const q of unifiedJeeQuestions) {
      if (q.subjectId === 'physics' || q.subjectId === 'chemistry' || q.subjectId === 'mathematics') {
        bySubject[q.subjectId].total += 1;
        if (submittedQuestions[q.id]) {
          bySubject[q.subjectId].solved += 1;
          const ok = String(userAnswers[q.id] || '').trim() === String(q.correctAnswer).trim();
          if (ok) {
            sessionCorrect += 1;
            bySubject[q.subjectId].correct += 1;
          }
        }
      }
    }

    const jeeAttempts = quizAttempts.filter((a) => /jee/i.test(a.quizTitle || ''));
    const sessionAccuracy =
      submittedIds.length > 0 ? Math.round((sessionCorrect / submittedIds.length) * 100) : user.accuracy || 0;

    return {
      totalBank: unifiedJeeQuestions.length,
      sessionAttempted: submittedIds.length,
      sessionCorrect,
      sessionAccuracy,
      bySubject,
      jeeAttempts,
    };
  }, [unifiedJeeQuestions, submittedQuestions, userAnswers, quizAttempts, user.accuracy]);

  const handleSelectOption = (questionId: string, optionIdx: string) => {
    if (submittedQuestions[questionId]) return;
    setUserAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
  };

  const handleNumericInput = (questionId: string, value: string) => {
    if (submittedQuestions[questionId]) return;
    setUserAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleSubmitQuestion = async (question: Question) => {
    const userAns = userAnswers[question.id];
    if (!userAns || submittedQuestions[question.id]) return;
    setSubmittedQuestions((prev) => ({ ...prev, [question.id]: true }));
    if (String(userAns).trim() === String(question.correctAnswer).trim()) {
      await awardXp(
        'correct_answer',
        `jee_${question.id}`,
        `Solved ${question.examType || 'NAXORA JEE'} problem (${question.chapterTitle})`,
        {
          subjectId: question.subjectId,
          classLevel: activeTrack === 'foundation' ? 'jee_foundation' : 'jee_prep',
        }
      );
    }
  };

  const toggleHint = (questionId: string) => {
    setHintsVisible((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleOpenPdf = async (pdf: AdminPdf) => {
    try {
      const res = await resolveMediaPlayableUrl(pdf.fileUrl);
      setPreviewPdf({ pdf, url: res.url || pdf.fileUrl });
    } catch {
      setPreviewPdf({ pdf, url: pdf.fileUrl });
    }
  };

  const countsByTrack = useMemo(() => {
    let foundation = 0;
    let main = 0;
    let advanced = 0;
    for (const q of unifiedJeeQuestions) {
      if (q.examType === 'JEE Foundation' || q.classLevel === 'jee_foundation') foundation++;
      if (q.examType === 'JEE Main') main++;
      if (q.examType === 'JEE Advanced') advanced++;
    }
    return {
      all_prep: unifiedJeeQuestions.length,
      foundation,
      main,
      advanced,
    };
  }, [unifiedJeeQuestions]);

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Unified NAXORA JEE Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-500/20 border border-purple-400/30 text-purple-200 text-xs font-bold">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Unified JEE Hub • Open to Class 8, Class 9 &amp; Class 10</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              NAXORA JEE
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Your complete all-in-one IIT-JEE command centre combining JEE Foundation, JEE Preparation, JEE Main, and JEE Advanced across Physics, Chemistry, and Mathematics — with Mock Tests, Study Materials, and live Performance Tracking.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveView('testseries')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                <Target className="w-4 h-4" />
                <span>Launch NTA CBT Mock Test</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveClass('jee_prep');
                  setActiveView('quiz');
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-slate-900" />
                <span>Start JEE Sprint Quiz</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openAiTutorWithContext({
                    module: 'jee_tutor',
                    subjectId: selectedSubject === 'all' ? 'physics' : selectedSubject,
                    classLevel: 'jee_prep',
                    prompt: `Help me solve JEE ${selectedSubject === 'all' ? 'PCM' : selectedSubject} doubts with formulas and key problem-solving tricks.`,
                    autoSend: false,
                  })
                }
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-purple-300" />
                <span>AI Doubt Resolution</span>
              </button>
            </div>
          </div>

          {/* Unified Quick Stats */}
          <div className="grid grid-cols-2 gap-3 shrink-0 lg:w-64 bg-white/5 border border-white/10 rounded-2xl p-4">
            <div>
              <p className="text-[11px] text-slate-300 font-semibold">JEE Archive</p>
              <p className="text-xl font-black text-white tabular-nums">{unifiedJeeQuestions.length} Qs</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-300 font-semibold">Study Resources</p>
              <p className="text-xl font-black text-emerald-300 tabular-nums">{totalJeeMaterials}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-300 font-semibold">Your Class</p>
              <p className="text-sm font-extrabold text-indigo-200 mt-0.5">Class {studentClass} ICSE</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-300 font-semibold">Session Accuracy</p>
              <p className="text-xl font-black text-amber-300 tabular-nums">{performanceStats.sessionAccuracy}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Primary NAXORA JEE Workspace Tabs (Practice Questions, Mock Tests, Study Materials, Performance Tracking) */}
      <div
        role="tablist"
        aria-label="NAXORA JEE sections"
        className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
      >
        {(
          [
            {
              id: 'practice',
              label: 'Practice Questions',
              count: filteredQuestions.length,
              icon: BookOpen,
            },
            {
              id: 'mocks',
              label: 'Mock Tests',
              count: 4,
              icon: Target,
            },
            {
              id: 'materials',
              label: 'Study Materials',
              count: totalJeeMaterials,
              icon: FolderOpen,
            },
            {
              id: 'performance',
              label: 'Performance Tracking',
              count: performanceStats.sessionAttempted + performanceStats.jeeAttempts.length,
              icon: BarChart3,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = workspaceTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setWorkspaceTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Four Unified JEE Track Cards: JEE Foundation, JEE Preparation, JEE Main, JEE Advanced */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              id: 'foundation',
              title: 'JEE Foundation',
              eyebrow: 'Class 8–10 Olympiad',
              desc: 'Analytical reasoning, PRMO/NSEJS & early ICSE-to-JEE bridge sets.',
              count: countsByTrack.foundation,
              activeStyle: 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700',
              eyebrowColor: 'text-amber-600 dark:text-amber-400',
              icon: Target,
            },
            {
              id: 'all_prep',
              title: 'JEE Preparation',
              eyebrow: 'All-in-One Roadmap',
              desc: 'Unified Foundation + Main + Advanced problems in one continuous stream.',
              count: countsByTrack.all_prep,
              activeStyle: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700',
              eyebrowColor: 'text-emerald-600 dark:text-emerald-400',
              icon: Layers,
            },
            {
              id: 'main',
              title: 'JEE Main',
              eyebrow: 'NTA Pattern PYQs',
              desc: 'High-yield chapter MCQs, speed drills, and NTA pattern numericals.',
              count: countsByTrack.main,
              activeStyle: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-700',
              eyebrowColor: 'text-indigo-600 dark:text-indigo-400',
              icon: Zap,
            },
            {
              id: 'advanced',
              title: 'JEE Advanced',
              eyebrow: 'IIT Rank Decider',
              desc: 'Multi-concept integer matrix problems and rigorous analytical proofs.',
              count: countsByTrack.advanced,
              activeStyle: 'bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-700',
              eyebrowColor: 'text-purple-600 dark:text-purple-400',
              icon: Award,
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const isSelected = activeTrack === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setActiveTrack(card.id);
                setWorkspaceTab('practice');
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? `${card.activeStyle} shadow-sm`
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-black uppercase tracking-wider ${card.eyebrowColor}`}>
                  {card.eyebrow}
                </span>
                <Icon className={`w-4 h-4 ${card.eyebrowColor}`} />
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                {card.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                {card.desc}
              </p>
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-2 tabular-nums">
                {card.count} Questions
              </p>
            </button>
          );
        })}
      </div>

      {/* 4. Core PCM Subject Selector (Physics, Chemistry, Mathematics) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mr-1">
            <Filter className="w-3.5 h-3.5 text-indigo-600" />
            Subjects:
          </span>
          {(
            [
              { id: 'all', label: 'All PCM', icon: Layers },
              { id: 'physics', label: 'Physics', icon: Atom },
              { id: 'chemistry', label: 'Chemistry', icon: FlaskConical },
              { id: 'mathematics', label: 'Mathematics', icon: Binary },
            ] as const
          ).map((subj) => {
            const Icon = subj.icon;
            const active = selectedSubject === subj.id;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => setSelectedSubject(subj.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{subj.label}</span>
              </button>
            );
          })}
        </div>

        {workspaceTab === 'practice' && (
          <div className="flex items-center gap-2.5">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              aria-label="Filter JEE questions by difficulty"
              className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl px-3 py-1.5 border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="all">All Difficulties</option>
              <option value="Basic">Basic</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="JEE Advanced">JEE Advanced</option>
            </select>
            <span className="text-xs font-bold text-slate-400 tabular-nums">
              {filteredQuestions.length} Questions
            </span>
          </div>
        )}
      </div>

      {/* TAB 1: PRACTICE QUESTIONS */}
      {workspaceTab === 'practice' && (
        <div className="space-y-5">
          {filteredQuestions.length === 0 ? (
            <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <BookOpen className="w-9 h-9 mx-auto text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                No questions match this subject &amp; difficulty filter
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch to &ldquo;JEE Preparation&rdquo; or &ldquo;All Difficulties&rdquo; to explore the full curated archive.
              </p>
            </div>
          ) : (
            filteredQuestions.map((q, qIdx) => {
              const isSubmitted = submittedQuestions[q.id];
              const userAns = userAnswers[q.id];
              const isCorrect =
                isSubmitted && String(userAns).trim() === String(q.correctAnswer).trim();

              return (
                <div
                  key={q.id}
                  className={`p-6 rounded-2xl border transition-all ${
                    isSubmitted
                      ? isCorrect
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 uppercase">
                        Q{qIdx + 1} • {q.examType || 'NAXORA JEE'} {q.year && `(${q.year})`}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {formatSubjectLabel(q.subjectId)} • {q.chapterTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                          q.difficulty === 'JEE Advanced'
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                            : q.difficulty === 'Advanced'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}
                      >
                        {q.difficulty}
                      </span>
                    </div>

                    <span className="text-xs font-bold text-slate-500 font-mono tabular-nums">
                      +{q.marks} Marks / -1 Negative
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                    <MathRenderer content={q.text} />
                  </div>

                  {q.type === 'mcq' && q.options && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = userAns === String(optIdx);
                        const isAnswerCorrect = String(optIdx) === String(q.correctAnswer);

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isSubmitted}
                            onClick={() => handleSelectOption(q.id, String(optIdx))}
                            className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                              isSubmitted
                                ? isAnswerCorrect
                                  ? 'bg-emerald-500 text-white border-emerald-600'
                                  : isSelected
                                  ? 'bg-rose-500 text-white border-rose-600'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 opacity-60'
                                : isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-300'
                                : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                                isSelected || (isSubmitted && isAnswerCorrect)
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

                  {(q.type === 'numerical' || q.type === 'integer') && (
                    <div className="mt-4 flex items-center gap-3">
                      <span className="text-xs font-bold text-slate-500">Your Answer:</span>
                      <input
                        type="text"
                        disabled={isSubmitted}
                        placeholder="Enter numeric / integer answer"
                        value={userAns || ''}
                        onChange={(e) => handleNumericInput(q.id, e.target.value)}
                        className="w-48 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold font-mono outline-none text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}

                  <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {!isSubmitted ? (
                        <button
                          type="button"
                          onClick={() => handleSubmitQuestion(q)}
                          disabled={!userAns}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          Check Answer (+25 XP)
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          {isCorrect ? (
                            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" /> Correct (+4 Marks)
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                              <XCircle className="w-4 h-4" /> Incorrect (-1 Mark)
                            </span>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleHint(q.id)}
                        className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>{hintsVisible[q.id] ? 'Hide Hint' : 'View Concept Hint'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const correctDisplay =
                          q.type === 'mcq' && q.options
                            ? `${String.fromCharCode(65 + Number(q.correctAnswer))}) ${q.options[Number(q.correctAnswer)] || q.correctAnswer}`
                            : String(q.correctAnswer);
                        const selectedDisplay =
                          userAns !== undefined
                            ? q.type === 'mcq' && q.options
                              ? `${String.fromCharCode(65 + Number(userAns))}) ${q.options[Number(userAns)] || userAns}`
                              : String(userAns)
                            : 'Not attempted';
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
                          prompt: `Explain this JEE ${q.subjectId} question (${q.chapterTitle}) step-by-step:\n\n${q.text}`,
                          autoSend: true,
                        });
                      }}
                      className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask AI Tutor to Explain</span>
                    </button>
                  </div>

                  {hintsVisible[q.id] && (
                    <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                      <strong className="font-bold">Key Concept:</strong> Recall the core relations for {q.chapterTitle}. Check symmetry, units, and conservation laws first before substituting values.
                    </div>
                  )}

                  {isSubmitted && (
                    <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          Detailed Analytical Solution:
                        </span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          Correct:{' '}
                          {q.type === 'mcq' && q.options
                            ? String.fromCharCode(65 + Number(q.correctAnswer))
                            : q.correctAnswer}
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        <MathRenderer content={q.explanation} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MOCK TESTS */}
      {workspaceTab === 'mocks' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: 'NTA JEE Main Full-Length CBT Mock',
              badge: 'JEE Main',
              desc: 'Timed Computer-Based Test simulator with Question Palette, Mark for Review, and +4/-1 scoring.',
              meta: 'Physics • Chemistry • Mathematics',
              actionLabel: 'Launch NTA CBT Simulator',
              onClick: () => setActiveView('testseries'),
              accent: 'bg-indigo-600 hover:bg-indigo-700',
            },
            {
              title: 'JEE Foundation Olympiad Diagnostic',
              badge: 'JEE Foundation',
              desc: 'Curated Class 8–10 analytical math and science sprint designed to build early IIT-JEE mastery.',
              meta: 'Randomized 8-Question Quiz • +XP',
              actionLabel: 'Start Foundation Mock',
              onClick: () => {
                setActiveClass('jee_foundation');
                setActiveView('quiz');
              },
              accent: 'bg-amber-600 hover:bg-amber-700',
            },
            {
              title: 'JEE Main Speed & Accuracy Sprint',
              badge: 'JEE Main',
              desc: 'High-tempo chapter-wise randomized test from Firestore Question Bank with instant scorecard.',
              meta: 'Adaptive Difficulty • PCM',
              actionLabel: 'Start Main Sprint',
              onClick: () => {
                setActiveClass('jee_prep');
                setActiveView('quiz');
              },
              accent: 'bg-emerald-600 hover:bg-emerald-700',
            },
            {
              title: 'JEE Advanced Multi-Concept Drill',
              badge: 'JEE Advanced',
              desc: 'Rigorous rank-decider problems testing deep conceptual integration across PCM topics.',
              meta: 'High-Yield Analytical Set',
              actionLabel: 'Practice Advanced Set',
              onClick: () => {
                setActiveTrack('advanced');
                setWorkspaceTab('practice');
              },
              accent: 'bg-purple-600 hover:bg-purple-700',
            },
          ].map((mock) => (
            <div
              key={mock.title}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                  {mock.badge}
                </span>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {mock.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {mock.desc}
                </p>
                <p className="text-[11px] font-semibold text-slate-400">{mock.meta}</p>
              </div>
              <button
                type="button"
                onClick={mock.onClick}
                className={`w-full py-2.5 px-4 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${mock.accent}`}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{mock.actionLabel}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: STUDY MATERIALS (Preserves ALL JEE Foundation & JEE Prep PDFs, Images, Notes) */}
      {workspaceTab === 'materials' && (
        <div className="space-y-6">
          {totalJeeMaterials === 0 ? (
            <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <FolderOpen className="w-10 h-10 mx-auto text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                No Admin-uploaded NAXORA JEE Study Materials match this subject filter yet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                All JEE Foundation and JEE Preparation PDFs, handwritten diagrams, and formula notes uploaded by Admin appear automatically here for Class 8, Class 9, and Class 10 learners.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Open Study Materials Library
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {jeePdfs.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>NAXORA JEE PDFs ({jeePdfs.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {jeePdfs.map((pdf) => (
                      <div
                        key={pdf.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 shadow-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                            <span>{formatClassTrackLabel(pdf.classLevel)} • {formatSubjectLabel(pdf.subjectId)}</span>
                            <span className="font-mono text-slate-400">{pdf.fileSize}</span>
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                            {pdf.title}
                          </h4>
                          {pdf.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {pdf.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => handleOpenPdf(pdf)}
                            className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Open
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadPdfFile(pdf.fileUrl, pdf.fileName || pdf.title)}
                            className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {jeeNotes.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    <span>NAXORA JEE Notes &amp; Formula Sheets ({jeeNotes.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {jeeNotes.map((note) => (
                      <div
                        key={note.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 shadow-xs"
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                            {formatClassTrackLabel(note.classLevel)} • {formatSubjectLabel(note.subjectId)}
                          </span>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                            {note.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {note.chapter || note.topic || note.content}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setPreviewNote(note)}
                            className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Read
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadNoteAsText(note)}
                            className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {jeeImages.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4" />
                    <span>Visual Diagrams &amp; Concept Charts ({jeeImages.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {jeeImages.map((img) => (
                      <div
                        key={img.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setZoomImage(img)}
                          className="relative aspect-video bg-slate-100 dark:bg-slate-800 overflow-hidden group cursor-zoom-in"
                        >
                          <img
                            src={img.imageUrl}
                            alt={img.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-950/75 text-white text-[10px] font-bold flex items-center gap-1">
                            <ZoomIn className="w-3 h-3" /> Zoom
                          </span>
                        </button>
                        <div className="p-4 space-y-2">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-1">
                            {img.title}
                          </h4>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setZoomImage(img)}
                              className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadImageFile(img.imageUrl, img.fileName || img.title)}
                              className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" /> Download
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PERFORMANCE TRACKING */}
      {workspaceTab === 'performance' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-500">Session Solved</p>
              <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {performanceStats.sessionAttempted} / {performanceStats.totalBank}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Live practice problems checked</p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-500">Accuracy Rate</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {performanceStats.sessionAccuracy}%
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {performanceStats.sessionCorrect} correct answers this session
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-500">JEE Mock Attempts</p>
              <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                {performanceStats.jeeAttempts.length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Logged JEE quizzes &amp; tests</p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-500">Current XP Balance</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {user.xp.toLocaleString()} XP
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">+25 XP per solved JEE problem</p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              <span>PCM Subject Mastery Breakdown</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  { id: 'physics', label: 'Physics', barColor: 'bg-blue-600' },
                  { id: 'chemistry', label: 'Chemistry', barColor: 'bg-emerald-600' },
                  { id: 'mathematics', label: 'Mathematics', barColor: 'bg-purple-600' },
                ] as const
              ).map((s) => {
                const stats = performanceStats.bySubject[s.id];
                const pct = stats.total > 0 ? Math.round((stats.solved / stats.total) * 100) : 0;
                return (
                  <div
                    key={s.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-900 dark:text-slate-100">{s.label}</span>
                      <span className="text-slate-500 tabular-nums">
                        {stats.solved}/{stats.total} Solved
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div className={`h-full ${s.barColor} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>Correct: {stats.correct}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubject(s.id);
                          setWorkspaceTab('practice');
                        }}
                        className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                      >
                        Practice {s.label} →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modals for Study Materials */}
      <ImageZoomViewerModal image={zoomImage} onClose={() => setZoomImage(null)} />

      {previewPdf && (
        <div
          onClick={() => setPreviewPdf(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[86vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                {previewPdf.pdf.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewPdf(null)}
                aria-label="Close PDF preview"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <iframe
              src={previewPdf.url}
              title={previewPdf.pdf.title}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      )}

      {previewNote && (
        <div
          onClick={() => setPreviewNote(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[84vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                {previewNote.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewNote(null)}
                aria-label="Close note preview"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <MathRenderer content={previewNote.content} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
