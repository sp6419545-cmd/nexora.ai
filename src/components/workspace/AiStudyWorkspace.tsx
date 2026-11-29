import React, { useRef, useState } from 'react';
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
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import { MathRenderer } from '../common/MathRenderer';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';
import { toUserSafeChatError } from '../../utils/chatResilience';
import { getOptionalFirebaseAuthHeaders } from '../../services/authHeaders';

interface ToolConfig {
  id: string;
  name: string;
  icon: any;
  color: string;
  description: string;
  placeholder: string;
  defaultPrompt: string;
}

const TOOLS: ToolConfig[] = [
  {
    id: 'notes_generator',
    name: 'AI Notes Generator',
    icon: FileText,
    color: 'from-blue-600 to-indigo-600',
    description: 'Generates structured revision notes with headings, derivations, and formulas.',
    placeholder: 'e.g. Focus on Gauss law applications and electric dipole torque',
    defaultPrompt: 'Generate comprehensive notes for this chapter with derivations and formulas.',
  },
  {
    id: 'summarizer',
    name: 'AI Chapter Summarizer',
    icon: ListCollapse,
    color: 'from-purple-600 to-pink-600',
    description: 'Creates a concise 5-minute executive summary and core cheat sheet.',
    placeholder: 'e.g. Give 10 bullet points covering all high-yield exam takeaways',
    defaultPrompt: 'Summarize key concepts, laws, and important exceptions in bullet points.',
  },
  {
    id: 'doubt_solver',
    name: 'AI Doubt Solver',
    icon: HelpCircle,
    color: 'from-amber-500 to-orange-600',
    description: 'Provides in-depth pedagogical resolution to any tricky concept or problem.',
    placeholder: 'Paste your specific doubt or problem question here...',
    defaultPrompt: 'Explain why electric field inside a charged conductor is always zero in electrostatics.',
  },
  {
    id: 'formula_explainer',
    name: 'AI Formula Explainer',
    icon: Binary,
    color: 'from-emerald-600 to-teal-600',
    description: 'Breaks down every variable, units, dimensional analysis, and applications.',
    placeholder: 'e.g. Biot-Savart Law or Arrhenius Equation',
    defaultPrompt: 'Explain the formula in complete detail with units and 2 solved numerical examples.',
  },
  {
    id: 'flashcards',
    name: 'AI Flashcard Generator',
    icon: Layers,
    color: 'from-violet-600 to-purple-800',
    description: 'Generates Q&A recall flashcards optimized for active spaced repetition.',
    placeholder: 'e.g. Create 6 high-yield recall flashcards for this chapter',
    defaultPrompt: 'Create 6 high-impact flashcards with Front (Prompt) and Back (Solution).',
  },
  {
    id: 'mind_map',
    name: 'AI Mind Map Generator',
    icon: GitFork,
    color: 'from-cyan-600 to-blue-700',
    description: 'Constructs an organized hierarchical concept tree connecting all subtopics.',
    placeholder: 'e.g. Mind map covering classification of organic compounds',
    defaultPrompt: 'Generate a structured hierarchical text mind map with relationships and formulas.',
  },
  {
    id: 'revision_planner',
    name: 'AI Revision Planner',
    icon: CalendarCheck2,
    color: 'from-rose-600 to-red-600',
    description: 'Builds a realistic 7-day revision schedule with practice milestones.',
    placeholder: 'e.g. 7 days remaining for mid-term board exams',
    defaultPrompt: 'Design a step-by-step 7-day study plan balancing theory review and problem practice.',
  },
  {
    id: 'question_generator',
    name: 'AI Question Generator',
    icon: FileQuestion,
    color: 'from-indigo-600 to-blue-700',
    description: 'Crafts fresh MCQs and numerical problems matched to your chosen difficulty.',
    placeholder: 'e.g. Generate 3 tough numericals on rolling without slipping',
    defaultPrompt: 'Generate 2 MCQs and 2 numerical problems with detailed step-by-step solutions.',
  },
  {
    id: 'answer_evaluator',
    name: 'AI Answer Evaluator',
    icon: CheckCircle,
    color: 'from-green-600 to-emerald-700',
    description: 'Scores student answers out of 10 and points out conceptual gaps or lost marks.',
    placeholder: 'Paste your handwritten or drafted answer here to evaluate against ICSE / JEE marking...',
    defaultPrompt: 'Evaluate my answer, give marks out of 10, and highlight missed keywords.',
  },
  {
    id: 'homework_assistant',
    name: 'AI Homework Assistant',
    icon: GraduationCap,
    color: 'from-amber-600 to-yellow-600',
    description: 'Guides you through homework questions with hints before giving final answers.',
    placeholder: 'Paste the homework question you are stuck on...',
    defaultPrompt: 'Guide me step-by-step through solving this homework problem.',
  },
  {
    id: 'concept_explainer',
    name: 'AI Concept Explainer',
    icon: Sparkles,
    color: 'from-purple-700 to-indigo-800',
    description: 'Uses Feynman Technique, intuitive real-world analogies, and animations.',
    placeholder: 'e.g. Explain Lenz’s law using everyday analogies like inertia',
    defaultPrompt: 'Explain this concept using simple analogies, intuitive visualization, and rigor.',
  },
  {
    id: 'timetable',
    name: 'AI Timetable Generator',
    icon: Clock,
    color: 'from-slate-700 to-slate-900',
    description: 'Generates a customized daily study timetable with Pomodoro rest cycles.',
    placeholder: 'e.g. I have 4 hours after school today, need to study Physics and Math',
    defaultPrompt: 'Create an optimal 4-hour evening study routine with 25-minute Pomodoro sessions.',
  },
];

export const AiStudyWorkspace: React.FC = () => {
  const { activeClass, selectedSubjectId } = useApp();

  const [activeToolId, setActiveToolId] = useState<string>('notes_generator');
  const [subject, setSubject] = useState<string>(selectedSubjectId || 'physics');
  const [chapter, setChapter] = useState<string>('Electric Charges & Fields');
  const [difficulty, setDifficulty] = useState<'Basic' | 'Intermediate' | 'Advanced' | 'JEE Advanced'>('Intermediate');
  const [customQuery, setCustomQuery] = useState<string>('');
  
  const [generatedOutput, setGeneratedOutput] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeTool = TOOLS.find((t) => t.id === activeToolId) || TOOLS[0];

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
  };

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleGenerate = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage(null);
    setGeneratedOutput(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const payloadBody = JSON.stringify({
      tool: activeTool.id,
      subject,
      classLevel: `Class ${activeClass}`,
      chapter,
      difficulty,
      query: customQuery || activeTool.defaultPrompt,
    });

    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const streamResp = await fetch('/api/ai-workspace/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        signal: controller.signal,
        body: payloadBody,
      });

      const contentType = streamResp.headers.get('content-type') || '';
      if (streamResp.ok && streamResp.body && contentType.includes('text/event-stream')) {
        const reader = streamResp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finalText = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const lines = frame.split(/\r?\n/);
            let eventName = 'message';
            const dataParts: string[] = [];
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataParts.push(line.slice(5).trim());
            }
            if (!dataParts.length) continue;
            try {
              const payload = JSON.parse(dataParts.join('\n'));
              if (eventName === 'chunk' && typeof payload?.partialText === 'string') {
                finalText = payload.partialText;
                setGeneratedOutput(finalText);
              } else if (eventName === 'done' && typeof payload?.result === 'string') {
                finalText = payload.result;
                setGeneratedOutput(finalText);
              } else if (eventName === 'error') {
                throw new Error(payload?.message || 'Workspace stream interrupted.');
              }
            } catch (e: any) {
              if (eventName === 'error') throw e;
            }
          }
        }

        if (finalText.trim()) {
          return;
        }
      }

      // Fallback JSON call when SSE was non-stream JSON error or unavailable
      const response = await fetch('/api/ai-workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        signal: controller.signal,
        body: payloadBody,
      });

      const parsed = await parseJsonResponseSafe<{
        result?: string;
        error?: string;
        message?: string;
      }>(response);

      if (!parsed.ok || !parsed.data?.result) {
        const safe = toUserSafeChatError({
          code: parsed.data?.error || 'AI_GENERATION_FAILED',
          status: response.status,
          rawMessage: parsed.data?.message || parsed.errorMessage,
        });
        setErrorMessage(safe.userMessage);
        return;
      }

      setGeneratedOutput(parsed.data.result);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setErrorMessage(
        err?.message ||
          toUserSafeChatError({
            code: 'NETWORK_UNREACHABLE',
            isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
          }).userMessage
      );
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const copyContent = () => {
    if (!generatedOutput) return;
    navigator.clipboard.writeText(generatedOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-300 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5" />
            <span>12 Specialised Academic AI Engines</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            AI Study Workspace
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Generate custom chapter notes, flashcards, concept mind maps, revision schedules, and evaluate answers powered by live Multi-AI reasoning.
          </p>
        </div>
      </div>

      {/* 2. Tool Picker Ribbon */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isSelected = activeToolId === tool.id;

          return (
            <button
              key={tool.id}
              onClick={() => {
                setActiveToolId(tool.id);
                setGeneratedOutput(null);
                setErrorMessage(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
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
            Class {activeClass} Target
          </span>
        </div>

        {/* Input Parameters: Subject, Chapter, Difficulty */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Subject</label>
            <select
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
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="e.g. Rotational Motion or Definite Integrals"
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Difficulty Target</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="Basic">Basic (Class 8–10 Foundation)</option>
              <option value="Intermediate">Intermediate (ICSE Board)</option>
              <option value="Advanced">Advanced (JEE Main)</option>
              <option value="JEE Advanced">JEE Advanced (Olympiad / IIT)</option>
            </select>
          </div>
        </div>

        {/* Custom prompt/input textarea */}
        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">
            Custom Instructions or Student Input (Optional)
          </label>
          <textarea
            rows={3}
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder={activeTool.placeholder}
            className="w-full text-xs font-medium bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl p-3 border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
          />
        </div>

        {/* Generate / Stop Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <span className="text-[11px] text-slate-400">
            Academic study generation with KaTeX math &amp; exam formatting
          </span>
          <div className="flex items-center gap-2">
            {isLoading && (
              <button
                type="button"
                onClick={handleStopGenerating}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isLoading}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-indigo-600/20 active:scale-95 transition-all cursor-pointer"
            >
              <Sparkles className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Generating with AI...' : 'Generate Content'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Notice */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">AI Assistant Notice</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Output Display Card */}
      {generatedOutput && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4 animate-fade-in">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-xs font-bold rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                Generated Successfully
              </span>
              <span className="text-xs text-slate-400 font-medium">
                {activeTool.name} • {chapter}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={copyContent}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                onClick={handleGenerate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            <MathRenderer content={generatedOutput} />
          </div>
        </div>
      )}
    </div>
  );
};
