import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  FileText,
  ListCollapse,
  HelpCircle,
  Binary,
  Layers,
  GitFork,
  CalendarCheck2,
  FileQuestion,
  CheckCircle,
  GraduationCap,
  Clock,
  Copy,
  Check,
  RotateCcw,
  AlertCircle,
  FileDown,
  Upload,
  Bookmark,
  Eye,
  EyeOff,
  Loader2,
  X,
  Image as ImageIcon,
  Presentation,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import { MathRenderer } from '../common/MathRenderer';
import { runNexoraIntelligenceEngine } from '../../utils/nexoraIntelligenceEngine';
import { formatAcademicLevelLabel } from '../../utils/chatPromptBuilder';
import type {
  GeminiWorkspaceResponse,
  GeminiWorkspaceToolId,
  SubjectId,
} from '../../types';
import { FlashcardStudioPanel } from './FlashcardStudioPanel';
import { MindMapDiagram } from './MindMapDiagram';
import {
  GeminiClientApiError,
  runGeminiWorkspaceToolClient,
} from '../../services/geminiAiService';
import {
  buildExportFileName,
  buildMultiPageStudyPdfBlob,
  parseMarkdownIntoPdfSections,
  type EmbeddedPdfJpegImage,
  type PdfDocumentSection,
} from '../../utils/chatExportUtils';
import { ingestDocumentFileInChunks } from '../../utils/bookIntelligence';
import { WORKSPACE_QUESTION_COUNTS } from '../../utils/workspaceHelpers';

interface ToolConfig {
  id: GeminiWorkspaceToolId | 'flashcards';
  name: string;
  icon: any;
  color: string;
  description: string;
  placeholder: string;
}

const TOOLS: ToolConfig[] = [
  {
    id: 'notes_generator',
    name: 'AI Notes Generator',
    icon: FileText,
    color: 'from-blue-600 to-indigo-600',
    description: 'Generates structured revision notes with headings, derivations, formulas, and examples.',
    placeholder: 'e.g. Focus on Gauss law applications and electric dipole torque',
  },
  {
    id: 'summarizer',
    name: 'AI Chapter Summarizer',
    icon: ListCollapse,
    color: 'from-purple-600 to-pink-600',
    description: 'Summarizes chapters or uploaded notes at Short, Medium, or Detailed length with PDF export.',
    placeholder: 'Paste study notes, upload a PDF/TXT file above, or describe the summary focus...',
  },
  {
    id: 'doubt_solver',
    name: 'AI Doubt Solver',
    icon: HelpCircle,
    color: 'from-amber-500 to-orange-600',
    description: 'Solves tricky concept doubts, equations, and uploaded question images step-by-step.',
    placeholder: 'Type your doubt or upload a clear photo/document of the question above...',
  },
  {
    id: 'formula_explainer',
    name: 'AI Formula Explainer',
    icon: Binary,
    color: 'from-emerald-600 to-teal-600',
    description: 'Breaks down variables, SI units, dimensional analysis, and solved numerical examples.',
    placeholder: 'e.g. Biot-Savart Law, Lens Maker Formula, or Arrhenius Equation',
  },
  {
    id: 'flashcards',
    name: 'AI Flashcard Generator',
    icon: Layers,
    color: 'from-violet-600 to-purple-800',
    description: 'Generates 5–20 active-recall flashcards (default 10) saved to your Personal Study Library.',
    placeholder: 'Create active-recall flashcards from chapter or uploaded notes.',
  },
  {
    id: 'mind_map',
    name: 'AI Mind Map Generator',
    icon: GitFork,
    color: 'from-cyan-600 to-blue-700',
    description: 'Builds a clean non-overlapping visual concept tree diagram with PNG and PDF download.',
    placeholder: 'e.g. Mind map covering laws of refraction, lenses, and optical instruments',
  },
  {
    id: 'question_generator',
    name: 'AI Question Generator',
    icon: FileQuestion,
    color: 'from-indigo-600 to-blue-700',
    description: 'Generates exact 5, 10, 15, or 20 questions across custom types with a separate Answer Key.',
    placeholder: 'e.g. Focus on conceptual MCQs and multi-step numericals for exam practice',
  },
  {
    id: 'pdf_creator',
    name: 'AI PDF Creator',
    icon: FileDown,
    color: 'from-teal-600 to-emerald-700',
    description: 'Creates structured multi-section study documents with comparison tables ready for PDF export.',
    placeholder: 'e.g. Create a printable revision cheat sheet comparing Series vs Parallel circuits',
  },
  {
    id: 'concept_explainer',
    name: 'AI Concept Explainer',
    icon: Sparkles,
    color: 'from-purple-700 to-indigo-800',
    description: 'Explains complex topics at Beginner, Intermediate, or Advanced depth with real analogies.',
    placeholder: 'e.g. Explain Lenz’s law using intuitive real-world analogies',
  },
  {
    id: 'timetable',
    name: 'AI Timetable Generator',
    icon: Clock,
    color: 'from-slate-700 to-slate-900',
    description: 'Builds a structured daily study, break, revision, and practice timetable with CSV/PDF export.',
    placeholder: 'e.g. I have 4 hours after school today for Physics numericals and Maths revision',
  },
  {
    id: 'revision_planner',
    name: 'AI Revision Planner',
    icon: CalendarCheck2,
    color: 'from-rose-600 to-red-600',
    description: 'Creates a realistic day-by-day revision schedule balancing theory review and practice.',
    placeholder: 'e.g. 7 days remaining for ICSE mid-term board exams',
  },
  {
    id: 'answer_evaluator',
    name: 'AI Answer Evaluator',
    icon: CheckCircle,
    color: 'from-green-600 to-emerald-700',
    description: 'Evaluates your written answer out of 10 and identifies missing marking-scheme keywords.',
    placeholder: 'Paste your drafted answer here to evaluate against ICSE / JEE marking criteria...',
  },
  {
    id: 'homework_assistant',
    name: 'AI Homework Assistant',
    icon: GraduationCap,
    color: 'from-amber-600 to-yellow-600',
    description: 'Guides you step-by-step through homework problems with clear hints and worked verification.',
    placeholder: 'Paste the homework question you want help solving...',
  },
];

const QUESTION_TYPE_OPTIONS: Array<{
  id: 'mcq' | 'short' | 'long' | 'numerical' | 'application';
  label: string;
}> = [
  { id: 'mcq', label: 'MCQ' },
  { id: 'short', label: 'Short Answer' },
  { id: 'long', label: 'Long Answer' },
  { id: 'numerical', label: 'Numerical' },
  { id: 'application', label: 'Application' },
];

export const AiStudyWorkspace: React.FC = () => {
  const {
    user,
    activeClass,
    indexedBooks,
    indexedBookChunks,
    bankQuestions,
    selectedSubjectId,
    learningMemory,
    toggleBookmarkQuestion,
    openAiTutorWithContext,
    setActiveView,
    setPendingSlidesDraft,
  } = useApp();

  const [activeToolId, setActiveToolId] = useState<string>(() => {
    try {
      const requested = sessionStorage.getItem('nexora_workspace_initial_tool');
      if (requested && TOOLS.some((t) => t.id === requested)) {
        sessionStorage.removeItem('nexora_workspace_initial_tool');
        return requested;
      }
    } catch {}
    return 'notes_generator';
  });

  const [subject, setSubject] = useState<string>(selectedSubjectId || 'physics');
  const [chapter, setChapter] = useState<string>('Electric Charges & Fields');
  const [difficulty, setDifficulty] = useState<'Basic' | 'Intermediate' | 'Advanced' | 'JEE Advanced'>('Intermediate');
  const [customQuery, setCustomQuery] = useState<string>('');

  // Tool-specific controls
  const [summaryLength, setSummaryLength] = useState<'short' | 'medium' | 'detailed'>('medium');
  const [questionCount, setQuestionCount] = useState<5 | 10 | 15 | 20>(5);
  const [questionTypes, setQuestionTypes] = useState<Array<'mcq' | 'short' | 'long' | 'numerical' | 'application'>>([
    'mcq',
    'short',
    'numerical',
  ]);
  const [explainerLevel, setExplainerLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [showAnswerKey, setShowAnswerKey] = useState<boolean>(false);
  const [showMindMapOutline, setShowMindMapOutline] = useState<boolean>(false);

  // File / Image upload states (for Summarizer & Doubt Solver)
  const [uploadedDocName, setUploadedDocName] = useState<string>('');
  const [uploadedDocText, setUploadedDocText] = useState<string>('');
  const [extractingUpload, setExtractingUpload] = useState<boolean>(false);
  const [doubtAttachment, setDoubtAttachment] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    previewUrl?: string;
  } | null>(null);

  // Generation & Output state
  const [workspaceResult, setWorkspaceResult] = useState<GeminiWorkspaceResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const activeTool = TOOLS.find((t) => t.id === activeToolId) || TOOLS[0];
  const subjectLabel = SUBJECTS.find((s) => s.id === subject)?.name || subject;

  const currentOutputId = useMemo(
    () =>
      workspaceResult
        ? `ws_${workspaceResult.toolId}_${(chapter || subjectLabel).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`
        : '',
    [workspaceResult, chapter, subjectLabel]
  );

  const isSavedToLibrary = useMemo(
    () => Boolean(currentOutputId && learningMemory.savedQuestions.some((b) => b.questionId === currentOutputId)),
    [currentOutputId, learningMemory.savedQuestions]
  );

  const toggleQuestionType = (typeId: 'mcq' | 'short' | 'long' | 'numerical' | 'application') => {
    setQuestionTypes((prev) => {
      if (prev.includes(typeId)) {
        return prev.length > 1 ? prev.filter((t) => t !== typeId) : prev;
      }
      return [...prev, typeId];
    });
  };

  const handleUploadNotesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingUpload(true);
    setErrorMessage(null);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'pdf') {
        const { chunks } = await ingestDocumentFileInChunks(file, {
          subjectId: subject as SubjectId,
          classLevel: activeClass,
          uploadedByUid: user.uid || user.id || 'student',
          sourceType: 'user_local',
        });
        const merged = chunks.map((c) => c.text).join('\n\n').slice(0, 14000);
        setUploadedDocName(file.name);
        setUploadedDocText(merged);
      } else {
        const text = await file.text();
        if (!text.trim()) throw new Error('Uploaded file has no readable text.');
        setUploadedDocName(file.name);
        setUploadedDocText(text.slice(0, 14000));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to extract text from uploaded file.');
    } finally {
      setExtractingUpload(false);
    }
  };

  const handleUploadDoubtFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : '';
        if (b64) {
          setDoubtAttachment({
            name: file.name,
            mimeType: file.type,
            dataBase64: b64,
            previewUrl: dataUrl,
          });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    setExtractingUpload(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'pdf') {
        const { chunks } = await ingestDocumentFileInChunks(file, {
          subjectId: subject as SubjectId,
          classLevel: activeClass,
          uploadedByUid: user.uid || user.id || 'student',
          sourceType: 'user_local',
        });
        const merged = chunks.map((c) => c.text).join('\n\n').slice(0, 12000);
        setUploadedDocName(file.name);
        setUploadedDocText(merged);
      } else {
        const text = await file.text();
        setUploadedDocName(file.name);
        setUploadedDocText(text.slice(0, 12000));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to read uploaded question file.');
    } finally {
      setExtractingUpload(false);
    }
  };

  const buildOfflineFallbackResult = (): GeminiWorkspaceResponse => {
    const queryTopic = (customQuery.trim() || chapter.trim() || subjectLabel).trim();
    const matchedChapter =
      CHAPTERS_DATA.find(
        (c) =>
          c.subjectId === subject &&
          (c.title.toLowerCase().includes(chapter.toLowerCase()) ||
            chapter.toLowerCase().includes(c.title.toLowerCase()))
      ) || CHAPTERS_DATA.find((c) => c.subjectId === subject && c.classLevel === activeClass);

    const mappedModule =
      activeToolId === 'question_generator'
        ? 'practice_generator'
        : activeToolId === 'doubt_solver' || activeToolId === 'homework_assistant'
        ? 'doubt_solver'
        : activeToolId === 'formula_explainer'
        ? 'question_solver'
        : 'revision_assistant';

    const res = runNexoraIntelligenceEngine({
      prompt: queryTopic,
      moduleId: mappedModule,
      subjectId: subject as SubjectId,
      chapterTitle: chapter || undefined,
      classLevel: activeClass,
      difficulty,
      books: indexedBooks,
      bookChunks: indexedBookChunks,
      extraQuestions: bankQuestions,
    });

    const markdownOut =
      activeToolId === 'mind_map' && matchedChapter
        ? `# ${matchedChapter.title}\n\n${matchedChapter.topics
            .map((t) => `## ${t.title}\n- ${t.shortNotes || t.content.slice(0, 140)}`)
            .join('\n\n')}`
        : res.answer;

    return {
      ok: true,
      toolId: activeToolId as GeminiWorkspaceToolId,
      model: 'nexora-offline-curriculum',
      title: `${activeTool.name} — ${chapter || subjectLabel}`,
      markdown: markdownOut,
      ...(activeToolId === 'mind_map' && matchedChapter
        ? {
            mindMap: {
              id: 'root',
              label: matchedChapter.title,
              children: matchedChapter.topics.slice(0, 6).map((t, i) => ({
                id: `b-${i + 1}`,
                label: t.title,
                summary: (t.shortNotes || t.content).slice(0, 90),
              })),
            },
          }
        : {}),
      latencyMs: 1,
      createdAt: new Date().toISOString(),
    };
  };

  const handleGenerate = async () => {
    if (activeToolId === 'flashcards') return;
    setIsLoading(true);
    setErrorMessage(null);
    setSavedNotice(null);

    const normalizedDiff: 'Easy' | 'Medium' | 'Hard' =
      difficulty === 'Basic' ? 'Easy' : difficulty === 'Intermediate' ? 'Medium' : 'Hard';

    try {
      const result = await runGeminiWorkspaceToolClient({
        toolId: activeToolId as GeminiWorkspaceToolId,
        subjectId: subject,
        classLevel: formatAcademicLevelLabel(activeClass),
        chapterTitle: chapter.trim() || subjectLabel,
        prompt: customQuery.trim() || undefined,
        sourceText: uploadedDocText.trim() || undefined,
        difficulty: normalizedDiff,
        summaryLength,
        questionCount,
        questionTypes,
        explainerLevel,
        attachment:
          activeToolId === 'doubt_solver' && doubtAttachment
            ? {
                mimeType: doubtAttachment.mimeType,
                dataBase64: doubtAttachment.dataBase64,
                fileName: doubtAttachment.name,
              }
            : undefined,
      });

      setWorkspaceResult(result);
      setShowAnswerKey(false);
    } catch (err: any) {
      const msg =
        err instanceof GeminiClientApiError
          ? err.message
          : err?.message || 'Unable to generate workspace output via Gemini right now.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const copyContent = () => {
    if (!workspaceResult?.markdown) return;
    navigator.clipboard.writeText(workspaceResult.markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveToLibrary = () => {
    if (!workspaceResult) return;
    toggleBookmarkQuestion({
      id: currentOutputId,
      questionText: workspaceResult.title || `${activeTool.name} — ${chapter || subjectLabel}`,
      subjectId: subject,
      chapterTitle: chapter || undefined,
      answerSummary: workspaceResult.markdown.slice(0, 420),
    });
    setSavedNotice(
      isSavedToLibrary ? 'Removed from Study Library bookmarks.' : 'Saved to your Personal Study Library!'
    );
  };

  const handleDownloadPdf = (embeddedImage?: EmbeddedPdfJpegImage) => {
    if (!workspaceResult) return;
    const sections: PdfDocumentSection[] = workspaceResult.pdfDocument?.sections?.length
      ? workspaceResult.pdfDocument.sections.map((sec) => ({
          heading: sec.heading,
          lines: [
            ...(sec.paragraphs || []).map((p) => ({ text: p })),
            ...(sec.bullets || []).map((b) => ({ text: b, isBullet: true })),
          ],
          ...(sec.table ? { table: sec.table } : {}),
          accentType: 'topic' as const,
        }))
      : parseMarkdownIntoPdfSections(workspaceResult.markdown, workspaceResult.title);

    const blob = buildMultiPageStudyPdfBlob({
      title: workspaceResult.pdfDocument?.title || workspaceResult.title,
      subtitle:
        workspaceResult.pdfDocument?.subtitle ||
        `${activeTool.name} • ${subjectLabel} (${formatAcademicLevelLabel(activeClass)})`,
      badge: 'NEXORA AI STUDY WORKSPACE',
      metaLine: `Subject: ${subjectLabel} | Topic: ${chapter || subjectLabel} | Difficulty: ${difficulty}`,
      sections,
      ...(embeddedImage
        ? {
            embeddedImage: {
              ...embeddedImage,
              caption: `Visual Concept Diagram: ${workspaceResult.mindMap?.label || chapter || subjectLabel}`,
            },
          }
        : {}),
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildExportFileName(workspaceResult.title || chapter || subjectLabel, 'pdf', activeToolId);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadTimetableCsv = () => {
    if (!workspaceResult?.timetable?.length) return;
    const rows: string[] = ['Day,Time,Block Type,Activity,Topic Focus'];
    for (const day of workspaceResult.timetable) {
      for (const slot of day.slots) {
        const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
        rows.push([esc(day.day), esc(slot.time), esc(slot.blockType), esc(slot.activity), esc(slot.focus)].join(','));
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildExportFileName(workspaceResult.title || 'study-timetable', 'md', 'schedule').replace(/\.md$/, '.csv');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-semibold backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Google Gemini Workspace • Real-Time Notes, Mind Maps, Questions & PDF</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AI Study Workspace
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Generate structured chapter notes, concise summaries, visual mind maps, graded question papers with answer keys, active-recall flashcards, timetables, and downloadable study PDFs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="workspace-open-flashcards-btn"
              onClick={() => {
                setActiveToolId('flashcards');
                setWorkspaceResult(null);
                setErrorMessage(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-extrabold cursor-pointer shadow-sm"
            >
              <Layers className="w-4 h-4" />
              <span>AI Flashcards Studio</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openAiTutorWithContext({
                  module: 'revision_assistant',
                  subjectId: subject as SubjectId,
                  chapterTitle: chapter,
                  classLevel: activeClass,
                  prompt: customQuery.trim() || `Give me revision notes for ${chapter || subjectLabel}`,
                  autoSend: true,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-indigo-50 text-xs font-extrabold cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Open in AI Tutor Chat</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Tool Picker Ribbon */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="AI Study Workspace Tools">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isSelected = activeToolId === tool.id;

          return (
            <button
              key={tool.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`workspace-tool-${tool.id}`}
              onClick={() => {
                setActiveToolId(tool.id);
                setWorkspaceResult(null);
                setErrorMessage(null);
                setSavedNotice(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tool.name}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Configuration & Generation Card */}
      {activeToolId === 'flashcards' ? (
        <FlashcardStudioPanel
          initialSubject={(subject as SubjectId) || 'physics'}
          initialChapter={chapter}
        />
      ) : (
        <>
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full bg-gradient-to-r ${activeTool.color}`} />
                  {activeTool.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeTool.description}
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                {formatAcademicLevelLabel(activeClass)} Target
              </span>
            </div>

            {/* Primary Controls: Subject, Chapter, Difficulty */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Subject</label>
                <select
                  data-testid="workspace-subject-select"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Chapter / Topic</label>
                <input
                  type="text"
                  data-testid="workspace-chapter-input"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="e.g. Force & Pressure, Sound, Quadratic Equations..."
                  className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Difficulty Target</label>
                <select
                  data-testid="workspace-difficulty-select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as any)}
                  className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
                >
                  <option value="Basic">Easy / Basic (Foundation)</option>
                  <option value="Intermediate">Medium / ICSE Board</option>
                  <option value="Advanced">Hard / JEE Main</option>
                  <option value="JEE Advanced">Hard / JEE Advanced</option>
                </select>
              </div>
            </div>

            {/* Tool-Specific Controls */}
            {activeToolId === 'summarizer' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Summary Length:</span>
                  {(['short', 'medium', 'detailed'] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      data-testid={`workspace-summary-length-${len}`}
                      onClick={() => setSummaryLength(len)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                        summaryLength === len
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                    {extractingUpload ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadedDocName ? `Loaded: ${uploadedDocName}` : 'Upload Notes (.txt, .md, .pdf)'}</span>
                    <input
                      type="file"
                      data-testid="workspace-summarizer-upload"
                      accept=".txt,.md,.csv,.pdf"
                      onChange={handleUploadNotesFile}
                      className="hidden"
                    />
                  </label>
                  {uploadedDocName && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedDocName('');
                        setUploadedDocText('');
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Clear uploaded notes"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeToolId === 'question_generator' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Question Count:</span>
                    <select
                      data-testid="workspace-question-count-select"
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value) as 5 | 10 | 15 | 20)}
                      className="text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-1.5 border border-slate-200 dark:border-slate-700 outline-none"
                    >
                      {WORKSPACE_QUESTION_COUNTS.map((cnt) => (
                        <option key={cnt} value={cnt}>
                          {cnt} Questions
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 mr-1">Types:</span>
                    {QUESTION_TYPE_OPTIONS.map((qt) => {
                      const active = questionTypes.includes(qt.id);
                      return (
                        <button
                          key={qt.id}
                          type="button"
                          data-testid={`workspace-qtype-${qt.id}`}
                          onClick={() => toggleQuestionType(qt.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {qt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {(activeToolId === 'concept_explainer' || activeToolId === 'formula_explainer') && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Explanation Level:</span>
                {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    data-testid={`workspace-explainer-level-${lvl}`}
                    onClick={() => setExplainerLevel(lvl)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                      explainerLevel === lvl
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            )}

            {activeToolId === 'doubt_solver' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-300 cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{doubtAttachment ? doubtAttachment.name : uploadedDocName || 'Upload Question Image / PDF'}</span>
                    <input
                      type="file"
                      data-testid="workspace-doubt-upload"
                      accept="image/*,.txt,.md,.pdf"
                      onChange={handleUploadDoubtFile}
                      className="hidden"
                    />
                  </label>
                  {doubtAttachment?.previewUrl && (
                    <img
                      src={doubtAttachment.previewUrl}
                      alt="Uploaded question preview"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                    />
                  )}
                </div>
                {(doubtAttachment || uploadedDocName) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDoubtAttachment(null);
                      setUploadedDocName('');
                      setUploadedDocText('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear Upload</span>
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Custom Question, Formula, Notes, or Instructions
              </label>
              <textarea
                rows={3}
                data-testid="workspace-prompt-input"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder={activeTool.placeholder}
                className="w-full text-xs font-medium bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl p-3 border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="text-[11px] text-slate-500">
                Powered by Google Gemini API • Supports Copy, Regenerate, Study Library Save &amp; PDF Download
              </span>
              <button
                type="button"
                data-testid="workspace-generate-btn"
                disabled={isLoading || extractingUpload}
                onClick={() => void handleGenerate()}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isLoading ? 'Generating with Gemini...' : `Generate ${activeTool.name.replace('AI ', '')}`}</span>
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              data-testid="workspace-error-banner"
              className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Gemini Workspace Notice</p>
                  <p className="mt-0.5">{errorMessage}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setWorkspaceResult(buildOfflineFallbackResult());
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0"
              >
                Use Offline Curriculum Fallback
              </button>
            </div>
          )}

          {workspaceResult && (
            <div
              data-testid="workspace-output-card"
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4 animate-fade-in"
            >
              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 text-xs font-bold rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    {workspaceResult.model === 'nexora-offline-curriculum' ? 'Offline Curriculum' : `Gemini • ${workspaceResult.model}`}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    {workspaceResult.title}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="workspace-copy-btn"
                    onClick={copyContent}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="workspace-save-btn"
                    onClick={handleSaveToLibrary}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      isSavedToLibrary
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{isSavedToLibrary ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="workspace-download-pdf-btn"
                    onClick={() => handleDownloadPdf()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    data-testid="workspace-send-to-slides-btn"
                    onClick={() => {
                      setPendingSlidesDraft({
                        title: workspaceResult.title,
                        sourceText: workspaceResult.markdown,
                        subjectId: subject,
                      });
                      setActiveView('googleslides');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    <span>To Google Slides</span>
                  </button>
                  <button
                    type="button"
                    data-testid="workspace-regenerate-btn"
                    disabled={isLoading}
                    onClick={() => void handleGenerate()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Regenerate</span>
                  </button>
                </div>
              </div>

              {savedNotice && (
                <div className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {savedNotice}
                </div>
              )}

              {/* Specialized Mind Map Diagram */}
              {workspaceResult.toolId === 'mind_map' && workspaceResult.mindMap && (
                <div className="space-y-3">
                  <MindMapDiagram
                    root={workspaceResult.mindMap}
                    title={workspaceResult.title}
                    onExportPdfWithDiagram={(img) => handleDownloadPdf(img)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowMindMapOutline((p) => !p)}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {showMindMapOutline ? 'Hide Markdown Outline' : 'Show Structured Markdown Outline'}
                  </button>
                  {showMindMapOutline && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      <MathRenderer content={workspaceResult.markdown} />
                    </div>
                  )}
                </div>
              )}

              {/* Specialized Question Generator + Separate Answer Key */}
              {workspaceResult.toolId === 'question_generator' && workspaceResult.questions?.length ? (
                <div className="space-y-4" data-testid="workspace-questions-list">
                  <div className="space-y-3">
                    {workspaceResult.questions.map((q) => (
                      <div
                        key={q.number}
                        data-testid={`workspace-question-item-${q.number}`}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">Q{q.number}.</span>
                            <MathRenderer content={q.question} />
                          </div>
                          <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-extrabold uppercase shrink-0">
                            {q.type}
                          </span>
                        </div>
                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-4 pt-1">
                            {q.options.map((opt, idx) => (
                              <div
                                key={idx}
                                className="text-xs text-slate-700 dark:text-slate-300 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700"
                              >
                                <span className="font-bold mr-1">{String.fromCharCode(65 + idx)})</span>
                                {opt.replace(/^[A-Da-d][).]\s*/, '')}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {workspaceResult.answerKey && workspaceResult.answerKey.length > 0 && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                      <button
                        type="button"
                        data-testid="workspace-toggle-answer-key-btn"
                        onClick={() => setShowAnswerKey((p) => !p)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {showAnswerKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showAnswerKey ? 'Hide Answer Key' : `Reveal Answer Key (${workspaceResult.answerKey.length})`}</span>
                      </button>

                      {showAnswerKey && (
                        <div
                          data-testid="workspace-answer-key-panel"
                          className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2"
                        >
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            Answer Key &amp; Explanations
                          </h4>
                          {workspaceResult.answerKey.map((ans) => (
                            <div key={ans.number} className="text-xs text-slate-800 dark:text-slate-200">
                              <span className="font-bold text-emerald-700 dark:text-emerald-300">Q{ans.number}:</span>{' '}
                              <span className="font-semibold">{ans.answer}</span>
                              {ans.explanation && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-4 mt-0.5">
                                  {ans.explanation}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Specialized Timetable Rendering */}
              {workspaceResult.toolId === 'timetable' && workspaceResult.timetable?.length ? (
                <div className="space-y-3" data-testid="workspace-timetable-grid">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleDownloadTimetableCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {workspaceResult.timetable.map((day, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">{day.day}</h4>
                          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">{day.goal}</span>
                        </div>
                        <div className="space-y-1.5">
                          {day.slots.map((slot, sIdx) => (
                            <div
                              key={sIdx}
                              className="flex items-start justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-800 dark:text-slate-100">{slot.time} — {slot.activity}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{slot.focus}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                {slot.blockType}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Default Markdown / PDF Creator Preview */}
              {!(workspaceResult.toolId === 'mind_map' && workspaceResult.mindMap) &&
                !(workspaceResult.toolId === 'question_generator' && workspaceResult.questions?.length) &&
                !(workspaceResult.toolId === 'timetable' && workspaceResult.timetable?.length) && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    <MathRenderer content={workspaceResult.markdown} />
                  </div>
                )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
