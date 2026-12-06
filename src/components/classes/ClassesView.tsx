import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  FileText,
  HelpCircle,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Atom,
  Clock,
  Download,
  Award,
  Zap,
  Image as ImageIcon,
  FolderOpen,
  Eye,
  ZoomIn,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import { AdminNote, AdminPdf, Chapter, SubjectId } from '../../types';
import { MathRenderer } from '../common/MathRenderer';
import { ImageZoomViewerModal, ZoomableImageItem } from '../common/ImageZoomViewerModal';
import {
  filterAdminResourcesByClassAndSubject,
  normalizeSubjectId,
} from '../../utils/academicUtils';
import { downloadImageFile, downloadNoteAsText, downloadPdfFile } from '../../utils/downloadUtils';
import { resolveMediaPlayableUrl } from '../../utils/imageUpload';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';
import { normalizeStudentSchoolClass } from '../../utils/classPortalUtils';

export const ClassesView: React.FC = () => {
  const {
    user,
    isAdmin,
    activeClass,
    setActiveClass,
    selectedSubjectId,
    setSelectedSubjectId,
    setActiveView,
    adminPdfs,
    adminNotes,
    adminImages,
    bankQuestions,
    awardXp,
    submitChapterQuizCompletion,
    completedChapterIds,
    openAiTutorWithContext,
  } = useApp();

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const schoolClass = isAdmin
    ? ['8', '9', '10'].includes(activeClass)
      ? activeClass
      : studentClass
    : studentClass;

  const [subjectSection, setSubjectSection] = useState<'syllabus' | 'materials'>('syllabus');
  const [activeChapter, setActiveChapter] = useState<Chapter | null>(null);
  const [activeTab, setActiveTab] = useState<'notes' | 'summary' | 'formulas' | 'examples' | 'practice'>('notes');
  const [selectedTopicIdx, setSelectedTopicIdx] = useState<number>(0);
  const [revealedSolutions, setRevealedSolutions] = useState<Record<number, boolean>>({});
  const [practiceSelections, setPracticeSelections] = useState<Record<string, number>>({});
  const [practiceSubmitted, setPracticeSubmitted] = useState<Record<string, boolean>>({});
  const [chapterQuizAnswers, setChapterQuizAnswers] = useState<Record<string, number>>({});
  const [chapterQuizResult, setChapterQuizResult] = useState<{
    passed: boolean;
    correctCount: number;
    totalCount: number;
    percentage: number;
    awardedXp: number;
    alreadyCompleted: boolean;
  } | null>(null);
  const [chapterQuizSubmitting, setChapterQuizSubmitting] = useState(false);

  // Materials viewers
  const [materialChapterFilter, setMaterialChapterFilter] = useState<string>('all');
  const [zoomImage, setZoomImage] = useState<ZoomableImageItem | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{ pdf: AdminPdf; url: string } | null>(null);
  const [previewNote, setPreviewNote] = useState<AdminNote | null>(null);

  const currentSubjectId: SubjectId = selectedSubjectId
    ? normalizeSubjectId(selectedSubjectId)
    : 'physics';
  const currentSubject = SUBJECTS.find((s) => s.id === currentSubjectId) || SUBJECTS[0];

  // Strict Standard Isolation: only chapters for the chosen ICSE class & subject
  const displayedChapters = useMemo(
    () =>
      CHAPTERS_DATA.filter(
        (c) => c.classLevel === schoolClass && normalizeSubjectId(c.subjectId) === currentSubjectId
      ),
    [schoolClass, currentSubjectId]
  );

  // Strict Non-Wildcard Isolation for Admin Study Materials matching this exact Class & Subject
  const matchingPdfs = useMemo(
    () =>
      filterAdminResourcesByClassAndSubject(adminPdfs, {
        classLevel: schoolClass,
        subjectId: currentSubjectId,
        chapter: materialChapterFilter,
      }),
    [adminPdfs, schoolClass, currentSubjectId, materialChapterFilter]
  );

  const matchingNotes = useMemo(
    () =>
      filterAdminResourcesByClassAndSubject(adminNotes, {
        classLevel: schoolClass,
        subjectId: currentSubjectId,
        chapter: materialChapterFilter,
      }),
    [adminNotes, schoolClass, currentSubjectId, materialChapterFilter]
  );

  const matchingImages = useMemo(
    () =>
      filterAdminResourcesByClassAndSubject(adminImages, {
        classLevel: schoolClass,
        subjectId: currentSubjectId,
        chapter: materialChapterFilter,
      }),
    [adminImages, schoolClass, currentSubjectId, materialChapterFilter]
  );

  const totalMaterialsCount = matchingPdfs.length + matchingNotes.length + matchingImages.length;

  const chapterQuizQuestions = useMemo(() => {
    if (!activeChapter) return [];
    const items: Array<{
      id: string;
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }> = [...(activeChapter.practiceQuestions || [])];

    if (items.length < 3) {
      const titleLower = activeChapter.title.toLowerCase();
      const matchingBank = bankQuestions
        .filter(
          (q) =>
            q.type === 'mcq' &&
            Array.isArray(q.options) &&
            q.options.length >= 2 &&
            normalizeSubjectId(q.subjectId) === currentSubjectId &&
            (!q.classLevel || q.classLevel === activeChapter.classLevel) &&
            ((q.chapterTitle || '').toLowerCase().includes(titleLower) || items.length < 3)
        )
        .slice(0, 5 - items.length);

      for (const bq of matchingBank) {
        if (!items.some((it) => it.question === bq.text)) {
          items.push({
            id: `bank_${bq.id}`,
            question: bq.text,
            options: bq.options!,
            correctIndex: Math.max(0, Number(bq.correctAnswer) || 0),
            explanation: bq.explanation,
          });
        }
      }
    }

    return items.slice(0, 5);
  }, [activeChapter, bankQuestions, currentSubjectId]);

  const handleOpenChapter = (ch: Chapter) => {
    setActiveChapter(ch);
    setSelectedTopicIdx(0);
    setActiveTab('notes');
    setChapterQuizAnswers({});
    setChapterQuizResult(null);
  };

  const handleSubmitChapterQuiz = async () => {
    if (!activeChapter || chapterQuizQuestions.length === 0 || chapterQuizSubmitting) return;
    setChapterQuizSubmitting(true);
    try {
      const res = await submitChapterQuizCompletion({
        chapterId: activeChapter.id,
        subjectId: currentSubjectId,
        chapterTitle: activeChapter.title,
        classLevel: activeChapter.classLevel,
        questions: chapterQuizQuestions,
        answers: chapterQuizAnswers,
      });
      setChapterQuizResult(res);
    } finally {
      setChapterQuizSubmitting(false);
    }
  };

  const handleAskNexoraTutorForChapter = () => {
    if (!activeChapter) return;
    const selectedText =
      typeof window !== 'undefined' ? window.getSelection()?.toString()?.trim() : '';
    const activeTopic = activeChapter.topics[selectedTopicIdx];
    const contextPrompt = selectedText
      ? `I am studying Class ${activeChapter.classLevel} ICSE ${currentSubject.name} — "${activeChapter.title}" (Topic: ${activeTopic?.title || 'Overview'}). Explain this selected part clearly:\n\n"${selectedText}"`
      : `Help me understand Class ${activeChapter.classLevel} ICSE ${currentSubject.name} chapter "${activeChapter.title}" (Topic: ${activeTopic?.title || 'Chapter Overview'}). Give clear key points, formulas, and a quick example.`;

    openAiTutorWithContext({
      subjectId: currentSubjectId,
      chapterTitle: activeChapter.title,
      classLevel: activeChapter.classLevel,
      prompt: contextPrompt,
    });
  };

  const toggleSolution = (idx: number) => {
    setRevealedSolutions((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handlePracticeCheck = async (qId: string, correctIdx: number) => {
    const chosen = practiceSelections[qId];
    if (chosen === undefined || practiceSubmitted[qId]) return;
    setPracticeSubmitted((prev) => ({ ...prev, [qId]: true }));
    if (chosen === correctIdx && activeChapter) {
      await awardXp('correct_answer', `chap_q_${qId}`, `Solved ${activeChapter.title} practice problem`, {
        subjectId: currentSubjectId,
        classLevel: schoolClass,
      });
    }
  };

  const handleOpenPdf = async (pdf: AdminPdf) => {
    try {
      const res = await resolveMediaPlayableUrl(pdf.fileUrl);
      setPreviewPdf({ pdf, url: res.url || pdf.fileUrl });
    } catch {
      setPreviewPdf({ pdf, url: pdf.fileUrl });
    }
  };

  const isChapterDone = activeChapter ? completedChapterIds.includes(activeChapter.id) : false;

  return (
    <div className="space-y-6 pb-12">
      {/* 1. ICSE Class Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <GraduationCap className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              Class {schoolClass} – ICSE Portal
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider">
              CISCE Syllabus
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Official Class {schoolClass} ICSE syllabus across all 9 subjects — strictly isolated chapters, notes, PDFs, and visual diagrams.
          </p>
        </div>

        {/* School Class Selector (Admin) or Locked Class Badge (Students) + NAXORA JEE */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin ? (
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(['8', '9', '10'] as const).map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => {
                    setActiveClass(cls);
                    setActiveChapter(null);
                    setMaterialChapterFilter('all');
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    schoolClass === cls
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Class {cls}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold">
                Class {schoolClass} Portal
              </span>
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Change Class
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveClass('jee_prep');
              setActiveView('jee');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-bold hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            <span>NAXORA JEE</span>
          </button>
        </div>
      </div>

      {/* 2. All 9 Official ICSE Subject Tabs */}
      <div className="flex flex-wrap items-center gap-2 pb-1" role="tablist" aria-label="ICSE Subjects">
        {SUBJECTS.map((sub) => {
          const isSelected = currentSubjectId === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setSelectedSubjectId(sub.id);
                setActiveChapter(null);
                setMaterialChapterFilter('all');
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border cursor-pointer shrink-0 ${
                isSelected
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-transparent shadow-md shadow-indigo-600/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              <Atom className="w-4 h-4 shrink-0" />
              <span>{sub.name}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Subject Workspace Switcher (Syllabus vs Study Materials) */}
      {!activeChapter && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSubjectSection('syllabus')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                subjectSection === 'syllabus'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Chapters &amp; Syllabus ({displayedChapters.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubjectSection('materials')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                subjectSection === 'materials'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Study Materials ({totalMaterialsCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              openAiTutorWithContext({
                module: 'ai_tutor',
                subjectId: currentSubjectId,
                classLevel: schoolClass,
                prompt: `Summarize the most important concepts, formulas, and exam points for Class ${schoolClass} ICSE ${currentSubject.name}.`,
                autoSend: false,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask AI Tutor about {currentSubject.name}</span>
          </button>
        </div>
      )}

      {/* 4A. Syllabus Chapters Grid */}
      {!activeChapter && subjectSection === 'syllabus' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {currentSubject.name} — Class {schoolClass} ICSE Chapters
            </h2>
            <span className="text-xs text-slate-400 font-medium tabular-nums">
              {displayedChapters.length} Chapter{displayedChapters.length === 1 ? '' : 's'}
            </span>
          </div>

          {displayedChapters.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <BookOpen className="w-9 h-9 mx-auto text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Class {schoolClass} ICSE {currentSubject.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                No syllabus chapters matched this filter. Try switching to another subject or check the Study Materials tab.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedChapters.map((chap, idx) => {
                const done = completedChapterIds.includes(chap.id);
                return (
                  <div
                    key={chap.id}
                    className="flex flex-col justify-between p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs hover:shadow-lg transition-all group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                          Chapter {idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          {done && (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Done
                            </span>
                          )}
                          <span className="text-xs text-slate-400 flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {chap.topics.length * 20} mins
                          </span>
                        </div>
                      </div>

                      <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {chap.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {chap.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-400">Core Topics:</p>
                        {chap.topics.slice(0, 3).map((t) => (
                          <div key={t.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                            <span className="truncate">{t.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                        {chap.topics.length} Topic{chap.topics.length === 1 ? '' : 's'}
                        {chap.practiceQuestions?.length ? ` • ${chap.practiceQuestions.length} Qs` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenChapter(chap)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-600 hover:text-white text-indigo-600 dark:text-indigo-400 text-xs font-bold transition-all cursor-pointer"
                      >
                        <span>Study Chapter</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4B. Study Materials Inside Selected Class & Subject (Images, PDFs, Notes) */}
      {!activeChapter && subjectSection === 'materials' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Class {schoolClass} ICSE • {currentSubject.name} Study Materials
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Only Admin-published diagrams, PDFs, and notes explicitly assigned to Class {schoolClass} {currentSubject.name} appear here.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={materialChapterFilter}
                onChange={(e) => setMaterialChapterFilter(e.target.value)}
                aria-label="Filter materials by chapter"
                className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 outline-none"
              >
                <option value="all">All Chapters</option>
                {displayedChapters.map((c) => (
                  <option key={c.id} value={c.title}>
                    {c.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
              >
                Open Full Library
              </button>
            </div>
          </div>

          {totalMaterialsCount === 0 ? (
            <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <FolderOpen className="w-9 h-9 mx-auto text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                No study materials uploaded for Class {schoolClass} {currentSubject.name} yet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                When the Administrator publishes diagrams, PDFs, or notes for Class {schoolClass} {currentSubject.name}, they will appear right here for viewing and download.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Images & Diagrams Section */}
              {matchingImages.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4" />
                    <span>Visual Diagrams &amp; Handwritten Charts ({matchingImages.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {matchingImages.map((img) => (
                      <div
                        key={img.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs hover:border-purple-400 transition-all"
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
                        <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-1">
                              {img.title}
                            </h4>
                            {img.chapter && (
                              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                                {img.chapter}
                              </p>
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                              {img.description || 'Official ICSE visual diagram'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 pt-2">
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

              {/* PDFs Section */}
              {matchingPdfs.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>Published PDFs ({matchingPdfs.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {matchingPdfs.map((pdf) => (
                      <div
                        key={pdf.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 shadow-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold text-rose-600 dark:text-rose-400">
                            <span>PDF • {pdf.chapter || 'General'}</span>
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

              {/* Notes Section */}
              {matchingNotes.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    <span>Chapter Notes &amp; Summaries ({matchingNotes.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {matchingNotes.map((note) => (
                      <div
                        key={note.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 shadow-xs"
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                            {note.noteType.replace('_', ' ')} • {note.chapter}
                          </span>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                            {note.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {note.topic || note.content}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setPreviewNote(note)}
                            className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Read Note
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
            </div>
          )}
        </div>
      )}

      {/* 5. Detailed Chapter View */}
      {activeChapter && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveChapter(null)}
                aria-label="Back to chapters"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  Class {activeChapter.classLevel} ICSE • {currentSubject.name}
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                  {activeChapter.title}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isChapterDone ? (
                <span
                  data-testid="chapter-completed-badge"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Chapter Completed</span>
                </span>
              ) : (
                <a
                  href="#chapter-completion-quiz"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-colors"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Take Chapter Quiz (+50 XP)</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleAskNexoraTutorForChapter}
                data-testid="ask-nexora-ai-tutor-btn"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold shadow-sm hover:bg-purple-700 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask NEXORA AI Tutor</span>
              </button>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'notes'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Topic Notes</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'summary'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Summary &amp; Revision</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('formulas')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'formulas'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Atom className="w-4 h-4" />
              <span>Formula Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('examples')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'examples'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>Solved Examples ({activeChapter.solvedExamples?.length || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('practice')}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'practice'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Practice Check ({activeChapter.practiceQuestions?.length || 0})</span>
            </button>
          </div>

          {/* Tab 1: Topic Notes */}
          {activeTab === 'notes' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              <div className="lg:col-span-1 space-y-2">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Topics in Chapter
                </p>
                {activeChapter.topics.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTopicIdx(idx)}
                    className={`w-full text-left p-3 rounded-xl text-xs font-semibold transition-all border cursor-pointer ${
                      selectedTopicIdx === idx
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-[10px] text-slate-400 block">Topic {idx + 1}</span>
                    <span className="line-clamp-2 mt-0.5">{t.title}</span>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-3 space-y-6">
                {activeChapter.topics[selectedTopicIdx] && (
                  <div className="p-6 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-slate-700">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {activeChapter.topics[selectedTopicIdx].title}
                      </h3>
                      <span className="text-xs text-slate-400 font-medium tabular-nums">
                        {activeChapter.topics[selectedTopicIdx].durationMinutes} mins read
                      </span>
                    </div>

                    <div className="prose dark:prose-invert max-w-none text-sm text-slate-700 dark:text-slate-300">
                      <MathRenderer content={activeChapter.topics[selectedTopicIdx].content} />
                    </div>

                    {activeChapter.topics[selectedTopicIdx].shortNotes && (
                      <div className="mt-5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400 uppercase block mb-1">
                          Quick Short Note
                        </span>
                        <MathRenderer content={activeChapter.topics[selectedTopicIdx].shortNotes!} />
                      </div>
                    )}

                    {activeChapter.topics[selectedTopicIdx].keyFormulas && (
                      <div className="mt-6 p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/60 space-y-2">
                        <h4 className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                          Key Formulas to Memorize:
                        </h4>
                        <div className="space-y-1">
                          {activeChapter.topics[selectedTopicIdx].keyFormulas!.map((f, fIdx) => (
                            <div key={fIdx} className="bg-white dark:bg-slate-900 p-2 rounded-lg text-sm">
                              <MathRenderer content={`$$${f}$$`} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeChapter.topics[selectedTopicIdx].keyDefinitions && (
                      <div className="mt-4 p-4 rounded-xl bg-purple-50/60 dark:bg-purple-950/40 border border-purple-200/60 dark:border-purple-800/60 space-y-2">
                        <h4 className="text-xs font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                          Important Definitions:
                        </h4>
                        <ul className="list-disc list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300">
                          {activeChapter.topics[selectedTopicIdx].keyDefinitions!.map((def, dIdx) => (
                            <li key={dIdx}>{def}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Chapter Summary & Revision Notes */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 space-y-2">
                <h3 className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                  Chapter Summary
                </h3>
                <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <MathRenderer content={activeChapter.summary || activeChapter.description} />
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  ICSE Revision Highlights
                </h3>
                <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <MathRenderer
                    content={
                      activeChapter.revisionNotes ||
                      activeChapter.topics.map((t) => `- **${t.title}**: ${t.shortNotes || t.content.slice(0, 140)}`).join('\n')
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Formula Sheet */}
          {activeTab === 'formulas' && (
            <div className="space-y-4">
              {(!activeChapter.formulaSheet || activeChapter.formulaSheet.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No formula equations needed for this theory chapter — review Topic Notes and Revision Summary.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeChapter.formulaSheet.map((formula, fIdx) => (
                    <div
                      key={fIdx}
                      className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs"
                    >
                      <div className="text-xs font-bold text-slate-500 mb-2">Equation #{fIdx + 1}</div>
                      <MathRenderer content={`$$${formula}$$`} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Solved Examples */}
          {activeTab === 'examples' && (
            <div className="space-y-4">
              {(!activeChapter.solvedExamples || activeChapter.solvedExamples.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No solved examples attached yet. Try the Practice Check tab or ask NEXORA AI Tutor.
                </div>
              ) : (
                activeChapter.solvedExamples.map((ex, eIdx) => (
                  <div
                    key={eIdx}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                        Problem #{eIdx + 1} • {ex.difficulty}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSolution(eIdx)}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {revealedSolutions[eIdx] ? 'Hide Solution' : 'Reveal Step-by-Step Solution'}
                      </button>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <MathRenderer content={ex.problem} />
                    </div>

                    {revealedSolutions[eIdx] && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                        <p className="font-bold text-emerald-600 dark:text-emerald-400">Step-by-Step Solution:</p>
                        <MathRenderer content={ex.solution} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 5: Interactive Practice Questions (+25 XP per correct answer) */}
          {activeTab === 'practice' && (
            <div className="space-y-4">
              {(!activeChapter.practiceQuestions || activeChapter.practiceQuestions.length === 0) ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Launch an ICSE quiz in Quiz Lab to practice more questions from Class {schoolClass}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('quiz')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Quiz Lab
                  </button>
                </div>
              ) : (
                activeChapter.practiceQuestions.map((pq, pIdx) => {
                  const chosen = practiceSelections[pq.id];
                  const isDone = practiceSubmitted[pq.id];
                  const isCorrect = isDone && chosen === pq.correctIndex;
                  return (
                    <div
                      key={pq.id}
                      className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
                    >
                      <p className="font-bold text-indigo-600 dark:text-indigo-400 uppercase text-[10px]">
                        Practice Question #{pIdx + 1} • Earn +15 XP
                      </p>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <MathRenderer content={pq.question} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {pq.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isRightOpt = optIdx === pq.correctIndex;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isDone}
                              onClick={() =>
                                setPracticeSelections((prev) => ({ ...prev, [pq.id]: optIdx }))
                              }
                              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left font-semibold transition-all cursor-pointer ${
                                isDone
                                  ? isRightOpt
                                    ? 'bg-emerald-500 text-white border-emerald-600'
                                    : isSelected
                                    ? 'bg-rose-500 text-white border-rose-600'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-60'
                                  : isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-bold">{String.fromCharCode(65 + optIdx)}.</span>
                              <span className="flex-1">
                                <MathRenderer content={opt} />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        {!isDone ? (
                          <button
                            type="button"
                            disabled={chosen === undefined}
                            onClick={() => handlePracticeCheck(pq.id, pq.correctIndex)}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Check Answer (+15 XP)
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 font-bold">
                            {isCorrect ? (
                              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4" /> Correct! +15 XP earned
                              </span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <XCircle className="w-4 h-4" /> Correct option is {String.fromCharCode(65 + pq.correctIndex)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {isDone && (
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          <MathRenderer content={pq.explanation} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
          {/* Validated Chapter Completion Quiz (Bottom of Chapter — Zero Instant XP) */}
          <section
            id="chapter-completion-quiz"
            data-testid="chapter-completion-quiz"
            className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-indigo-50 via-purple-50 to-emerald-50 dark:from-indigo-950/50 dark:via-purple-950/40 dark:to-emerald-950/40 border border-indigo-200/70 dark:border-indigo-800/60">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-500" />
                  Chapter Mastery Verification
                </span>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Chapter Completion Quiz — {activeChapter.title}
                </h3>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Complete the chapter quiz to earn 50+ XP.
                </p>
              </div>
              {isChapterDone && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Quiz Passed · XP Unlocked</span>
                </span>
              )}
            </div>

            {chapterQuizQuestions.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 flex items-center justify-between gap-3">
                <span>Launch a subject quiz in Quiz Lab to verify mastery for this chapter.</span>
                <button
                  type="button"
                  onClick={() => setActiveView('quiz')}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Open Quiz Lab
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {chapterQuizQuestions.map((cq, qIdx) => {
                  const picked = chapterQuizAnswers[cq.id];
                  const showOutcome = Boolean(chapterQuizResult);
                  const isCorrect = showOutcome && picked === cq.correctIndex;
                  return (
                    <div
                      key={cq.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          Question {qIdx + 1} of {chapterQuizQuestions.length}
                        </span>
                        {showOutcome && (
                          <span
                            className={`font-bold ${
                              isCorrect
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isCorrect ? 'Correct' : `Answer: ${String.fromCharCode(65 + cq.correctIndex)}`}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <MathRenderer content={cq.question} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {cq.options.map((opt, optIdx) => {
                          const isSelected = picked === optIdx;
                          const isRight = optIdx === cq.correctIndex;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setChapterQuizAnswers((prev) => ({ ...prev, [cq.id]: optIdx }))
                              }
                              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left font-semibold transition-all cursor-pointer ${
                                showOutcome
                                  ? isRight
                                    ? 'bg-emerald-500 text-white border-emerald-600'
                                    : isSelected
                                    ? 'bg-rose-500 text-white border-rose-600'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-65'
                                  : isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                              }`}
                            >
                              <span className="font-bold">{String.fromCharCode(65 + optIdx)}.</span>
                              <span className="flex-1">
                                <MathRenderer content={opt} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {showOutcome && (
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          <MathRenderer content={cq.explanation} />
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={
                      chapterQuizSubmitting ||
                      Object.keys(chapterQuizAnswers).length < chapterQuizQuestions.length
                    }
                    onClick={handleSubmitChapterQuiz}
                    data-testid="submit-chapter-quiz-btn"
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
                  >
                    {chapterQuizSubmitting
                      ? 'Validating Answers...'
                      : chapterQuizResult && !chapterQuizResult.passed
                      ? 'Retry Chapter Quiz'
                      : 'Submit Chapter Quiz'}
                  </button>

                  {chapterQuizResult && (
                    <div
                      data-testid="chapter-quiz-feedback"
                      className={`text-xs font-bold px-4 py-2 rounded-xl border ${
                        chapterQuizResult.passed
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {chapterQuizResult.passed
                        ? chapterQuizResult.alreadyCompleted
                          ? `Passed ${chapterQuizResult.correctCount}/${chapterQuizResult.totalCount} (${chapterQuizResult.percentage}%). Chapter completion already claimed.`
                          : `Passed ${chapterQuizResult.correctCount}/${chapterQuizResult.totalCount} (${chapterQuizResult.percentage}%)! Earned +${chapterQuizResult.awardedXp} XP.`
                        : `Scored ${chapterQuizResult.correctCount}/${chapterQuizResult.totalCount} (${chapterQuizResult.percentage}%). Reach 60% or above to complete chapter & earn 50+ XP.`}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Image Zoom Lightbox */}
      <ImageZoomViewerModal image={zoomImage} onClose={() => setZoomImage(null)} />

      {/* Inline PDF Viewer Modal */}
      {previewPdf && (
        <div
          onClick={() => setPreviewPdf(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[85vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {previewPdf.pdf.title}
                </h4>
                <p className="text-[11px] text-slate-400 truncate">
                  {formatClassTrackLabel(previewPdf.pdf.classLevel)} • {formatSubjectLabel(previewPdf.pdf.subjectId)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPdfFile(previewPdf.pdf.fileUrl, previewPdf.pdf.fileName || previewPdf.pdf.title)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  aria-label="Close PDF preview"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe src={previewPdf.url} title={previewPdf.pdf.title} className="flex-1 w-full bg-white border-0" />
          </div>
        </div>
      )}

      {/* Inline Note Reader Modal */}
      {previewNote && (
        <div
          onClick={() => setPreviewNote(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                  {formatClassTrackLabel(previewNote.classLevel)} • {formatSubjectLabel(previewNote.subjectId)} • {previewNote.chapter}
                </span>
                <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                  {previewNote.title}
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadNoteAsText(previewNote)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewNote(null)}
                  aria-label="Close note reader"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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
