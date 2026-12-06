import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  FileCode2,
  FolderPlus,
  Layers,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  Trophy,
  AlertTriangle,
  HelpCircle,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  CodingAiAction,
  CodingFile,
  CodingLanguageId,
  CodingProject,
} from '../../types';
import {
  buildSandboxedWebPreviewHtml,
  CODING_LANGUAGES,
  executeClikeTrace,
  executePythonSubset,
  executeSqlScript,
  gradeChallengeSubmission,
  lintCodeSyntax,
  type CodingExecutionResult,
} from '../../utils/codingStudioEngine';
import { askGeminiCodingAssistant, GeminiClientApiError } from '../../services/geminiAiService';
import { MathRenderer } from '../common/MathRenderer';

type RightDrawerTab = 'output' | 'tutorials' | 'challenges' | 'quiz' | 'ai';

export const CodingStudioView: React.FC = () => {
  const {
    user,
    codingProjects,
    saveCodingProject,
    deleteCodingProject,
    awardXp,
  } = useApp();

  const [selectedLanguage, setSelectedLanguage] = useState<CodingLanguageId>('javascript');
  const langMeta = useMemo(
    () => CODING_LANGUAGES.find((l) => l.id === selectedLanguage) || CODING_LANGUAGES[0],
    [selectedLanguage]
  );

  const [projectId, setProjectId] = useState<string>(() => `proj_${Date.now()}`);
  const [projectTitle, setProjectTitle] = useState<string>('My First NEXORA Script');
  const [files, setFiles] = useState<CodingFile[]>(() => [
    {
      id: 'main_file',
      name: 'main.js',
      language: 'javascript',
      content:
        CODING_LANGUAGES.find((l) => l.id === 'javascript')?.starterCode || '',
    },
  ]);
  const [activeFileId, setActiveFileId] = useState<string>('main_file');
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);

  const [rightTab, setRightTab] = useState<RightDrawerTab>('output');
  const [execResult, setExecResult] = useState<CodingExecutionResult | null>(null);
  const [iframeSrcDoc, setIframeSrcDoc] = useState<string>('');
  const [sandboxLogs, setSandboxLogs] = useState<string[]>([]);
  const [savingProject, setSavingProject] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  // Challenges & Quiz state
  const [challengeFeedback, setChallengeFeedback] = useState<Record<string, { passed: boolean; msg: string }>>({});
  const [quizSelection, setQuizSelection] = useState<Record<string, number>>({});

  // AI Coding Assistant state
  const [aiAction, setAiAction] = useState<CodingAiAction>('explain');
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [targetConvertLang, setTargetConvertLang] = useState<CodingLanguageId>('python');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<{ explanation: string; suggestedCode?: string } | null>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) || files[0],
    [files, activeFileId]
  );

  const diagnostics = useMemo(
    () => lintCodeSyntax(activeFile?.language || selectedLanguage, activeFile?.content || ''),
    [activeFile?.language, activeFile?.content, selectedLanguage]
  );

  // Listen safely to sandboxed iframe console bridge messages
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const payload = event.data;
      if (!payload || payload.source !== 'nexora-coding-sandbox') return;
      const prefix = payload.level === 'error' ? '[Error] ' : '';
      setSandboxLogs((prev) => [...prev.slice(-80), `${prefix}${String(payload.text || '')}`]);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const switchLanguagePreset = (nextLang: CodingLanguageId) => {
    const meta = CODING_LANGUAGES.find((l) => l.id === nextLang) || CODING_LANGUAGES[0];
    setSelectedLanguage(nextLang);
    setProjectId(`proj_${nextLang}_${Date.now()}`);
    setProjectTitle(`${meta.label} Playground`);
    const freshFile: CodingFile = {
      id: `file_${nextLang}_main`,
      name: meta.defaultFileName,
      language: nextLang,
      content: meta.starterCode,
    };
    setFiles([freshFile]);
    setActiveFileId(freshFile.id);
    setExecResult(null);
    setIframeSrcDoc('');
    setSandboxLogs([]);
    setSaveBanner(null);
    setAiResponse(null);
    setAiError(null);
  };

  const updateActiveFileContent = (nextContent: string) => {
    if (!activeFile) return;
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id ? { ...f, content: nextContent, updatedAtMs: Date.now() } : f
      )
    );
  };

  const handleAddFile = () => {
    const idx = files.length + 1;
    const ext = langMeta.fileExtension;
    const newFile: CodingFile = {
      id: `file_${Date.now()}`,
      name: `module_${idx}.${ext}`,
      language: selectedLanguage,
      content: `// New ${langMeta.label} file\n`,
    };
    setFiles((prev) => [...prev, newFile]);
    setActiveFileId(newFile.id);
  };

  const handleDeleteFile = (fileId: string) => {
    if (files.length <= 1) return;
    const remaining = files.filter((f) => f.id !== fileId);
    setFiles(remaining);
    if (activeFileId === fileId && remaining[0]) {
      setActiveFileId(remaining[0].id);
    }
  };

  const handleRunCode = () => {
    if (!activeFile) return;
    setRightTab('output');
    setSandboxLogs([]);
    const code = activeFile.content || '';
    const lang = activeFile.language || selectedLanguage;

    if (lang === 'html' || lang === 'css') {
      const html = buildSandboxedWebPreviewHtml(files);
      setIframeSrcDoc(html);
      setExecResult({
        ok: diagnostics.every((d) => d.severity !== 'error'),
        outputLines: [`Live sandboxed ${lang.toUpperCase()} preview rendered.`],
        errors: diagnostics,
        previewHtml: html,
      });
      return;
    }

    if (lang === 'javascript') {
      const wrapped = `<!DOCTYPE html><html><head><script>
        (function(){
          const send = (level, args) => {
            try { window.parent.postMessage({ source: 'nexora-coding-sandbox', level, text: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*'); } catch(e){}
          };
          console.log = function(){ send('log', Array.from(arguments)); };
          console.error = function(){ send('error', Array.from(arguments)); };
          window.onerror = function(msg, _s, line){ send('error', [msg + ' (line ' + line + ')']); return true; };
        })();
      <\/script></head><body><script>${code.replace(/<\/script>/gi, '<\\/script>')}<\/script></body></html>`;
      setIframeSrcDoc(wrapped);
      setExecResult({
        ok: diagnostics.every((d) => d.severity !== 'error'),
        outputLines: ['Running in isolated browser JavaScript sandbox...'],
        errors: diagnostics,
        executionNotice: 'Executed inside sandboxed browser iframe (no parent DOM access).',
      });
      return;
    }

    setIframeSrcDoc('');
    if (lang === 'sql') {
      setExecResult(executeSqlScript(code));
      return;
    }
    if (lang === 'python') {
      setExecResult(executePythonSubset(code));
      return;
    }
    if (lang === 'c' || lang === 'cpp' || lang === 'java') {
      setExecResult(executeClikeTrace(lang, code));
    }
  };

  const handleSaveProject = async () => {
    setSavingProject(true);
    setSaveBanner(null);
    try {
      const now = new Date().toISOString();
      const nowMs = Date.now();
      const payload: CodingProject = {
        id: projectId,
        userId: user.uid || user.id || 'guest',
        title: projectTitle.trim() || `${langMeta.label} Project`,
        language: selectedLanguage,
        files,
        lastOutput: (execResult?.outputLines || sandboxLogs).join('\n').slice(0, 4000),
        completedChallenges,
        createdAt: now,
        createdAtMs: nowMs,
        updatedAt: now,
        updatedAtMs: nowMs,
      };
      const saved = await saveCodingProject(payload);
      setProjectId(saved.id);
      setSaveBanner(`Saved "${saved.title}"!`);
      setTimeout(() => setSaveBanner(null), 3500);
    } finally {
      setSavingProject(false);
    }
  };

  const handleLoadProject = (proj: CodingProject) => {
    setProjectId(proj.id);
    setProjectTitle(proj.title);
    setSelectedLanguage(proj.language);
    setFiles(proj.files.length > 0 ? proj.files : [{ id: 'main', name: 'main.txt', language: proj.language, content: '' }]);
    setActiveFileId(proj.files[0]?.id || 'main');
    setCompletedChallenges(proj.completedChallenges || []);
    setExecResult(null);
    setIframeSrcDoc('');
    setSaveBanner(null);
  };

  const handleDownloadActiveFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCheckChallenge = (challengeId: string, expectedTokens: string[], xpReward: number, title: string) => {
    if (!activeFile) return;
    const check = gradeChallengeSubmission(selectedLanguage, activeFile.content, expectedTokens);
    setChallengeFeedback((prev) => ({
      ...prev,
      [challengeId]: { passed: check.passed, msg: check.feedback },
    }));
    setExecResult(check.result);
    if (check.passed && !completedChallenges.includes(challengeId)) {
      setCompletedChallenges((prev) => [...prev, challengeId]);
      void awardXp('quiz_completed', `coding_challenge_${challengeId}`, `Solved Coding Challenge: ${title}`, {
        subjectId: 'computer_science',
        pointsOverride: xpReward,
      });
    }
  };

  const handleAskAi = async () => {
    if (!activeFile) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await askGeminiCodingAssistant({
        action: aiAction,
        language: selectedLanguage,
        code: activeFile.content,
        prompt: aiPrompt.trim() || undefined,
        targetLanguage: aiAction === 'convert' ? targetConvertLang : undefined,
      });
      setAiResponse({ explanation: resp.answer, suggestedCode: resp.suggestedCode });
    } catch (err: any) {
      const msg =
        err instanceof GeminiClientApiError
          ? err.message
          : err?.message || 'AI Coding Assistant request failed.';
      setAiError(msg);
    } finally {
      setAiLoading(false);
    }
  };

  const lineCount = Math.max(12, (activeFile?.content || '').split('\n').length);

  return (
    <div className="space-y-5 pb-12" data-testid="coding-studio-view">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-cyan-950 text-white border border-cyan-500/25 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-bold">
            <Code2 className="w-3.5 h-3.5" />
            <span>NEXORA CODING STUDIO • 8 Languages + AI Coding Mentor</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Interactive Multi-Language Coding Studio
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Write, lint, run, and learn HTML, CSS, JavaScript, Python, C, C++, Java, and SQL safely inside the browser sandbox with tutorials, XP challenges, and AI help.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            className="px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700 text-xs font-bold text-white outline-none w-44"
          />
          <button
            type="button"
            data-testid="coding-save-project-btn"
            disabled={savingProject}
            onClick={() => void handleSaveProject()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black cursor-pointer"
          >
            {savingProject ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savingProject ? 'Saving...' : 'Save Project'}</span>
          </button>
          <button
            type="button"
            data-testid="coding-run-btn"
            onClick={handleRunCode}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Run Code</span>
          </button>
        </div>
      </div>

      {saveBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveBanner}</span>
        </div>
      )}

      {/* Language Selector Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CODING_LANGUAGES.map((lang) => (
          <button
            key={lang.id}
            type="button"
            data-testid={`coding-lang-${lang.id}`}
            onClick={() => switchLanguagePreset(lang.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
              selectedLanguage === lang.id
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
            }`}
          >
            {lang.label}
          </button>
        ))}
      </div>

      {/* Main 3-Column IDE Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Files & Saved Projects */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-indigo-500" />
                <span>Project Files ({files.length})</span>
              </h2>
              <button
                type="button"
                onClick={handleAddFile}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Add file"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {files.map((f) => (
                <div
                  key={f.id}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold border ${
                    f.id === activeFile?.id
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFileId(f.id)}
                    className="flex-1 text-left truncate cursor-pointer"
                  >
                    {f.name}
                  </button>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(f.id)}
                      aria-label={`Delete ${f.name}`}
                      className="p-1 text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadActiveFile}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {activeFile?.name}</span>
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FolderPlus className="w-3.5 h-3.5 text-cyan-500" />
              <span>Saved Projects ({codingProjects.length})</span>
            </h2>
            {codingProjects.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                Save your code above to keep projects synced in your account.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {codingProjects.map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadProject(p)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {p.title}
                      </p>
                      <p className="text-[10px] font-semibold uppercase text-cyan-600 dark:text-cyan-400">
                        {p.language} • {p.files.length} files
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCodingProject(p.id)}
                      aria-label={`Delete project ${p.title}`}
                      className="p-1 text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Center: Code Editor with Line Gutter + Diagnostics */}
        <section className="lg:col-span-5 flex flex-col rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden shadow-lg">
          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-cyan-300 truncate">{activeFile?.name}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-slate-300">
                {langMeta.executionBadge}
              </span>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                diagnostics.some((d) => d.severity === 'error')
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {diagnostics.filter((d) => d.severity === 'error').length} Errors
            </span>
          </div>

          <div className="flex flex-1 min-h-[340px] max-h-[460px] overflow-auto font-mono text-xs">
            <div
              aria-hidden="true"
              className="py-3 px-2.5 bg-slate-900/70 text-slate-500 select-none text-right border-r border-slate-800 tabular-nums leading-6"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx + 1}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              data-testid="coding-editor-textarea"
              value={activeFile?.content || ''}
              onChange={(e) => updateActiveFileContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const start = el.selectionStart;
                  const end = el.selectionEnd;
                  const val = el.value;
                  const next = `${val.slice(0, start)}  ${val.slice(end)}`;
                  updateActiveFileContent(next);
                  setTimeout(() => {
                    el.selectionStart = el.selectionEnd = start + 2;
                  }, 0);
                }
              }}
              spellCheck={false}
              className="flex-1 p-3 bg-slate-950 text-slate-100 outline-none resize-none leading-6 min-w-0"
            />
          </div>

          {diagnostics.length > 0 && (
            <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 space-y-1 max-h-24 overflow-y-auto">
              {diagnostics.map((d, i) => (
                <div
                  key={`${d.line}_${i}`}
                  className={`text-[11px] font-mono ${
                    d.severity === 'error' ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  Line {d.line}: {d.message}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Output / Tutorials / Challenges / Quiz / AI Mentor */}
        <section className="lg:col-span-4 flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center gap-1 p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            {(
              [
                { id: 'output', label: 'Output', icon: Terminal },
                { id: 'tutorials', label: 'Learn', icon: BookOpen },
                { id: 'challenges', label: 'Challenges', icon: Trophy },
                { id: 'quiz', label: 'Quiz', icon: HelpCircle },
                { id: 'ai', label: 'AI Help', icon: Sparkles },
              ] as Array<{ id: RightDrawerTab; label: string; icon: any }>
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`coding-tab-${tab.id}`}
                  onClick={() => setRightTab(tab.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    rightTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 flex-1 overflow-y-auto max-h-[460px] space-y-3" data-testid="coding-right-panel">
            {rightTab === 'output' && (
              <div className="space-y-3">
                {!execResult && sandboxLogs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                    <Terminal className="w-7 h-7 mx-auto text-slate-400" />
                    <p>Click <strong>Run Code</strong> to execute your {langMeta.label} code safely.</p>
                  </div>
                ) : (
                  <>
                    {execResult?.executionNotice && (
                      <div className="p-2.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200">
                        {execResult.executionNotice}
                      </div>
                    )}

                    {iframeSrcDoc && (selectedLanguage === 'html' || selectedLanguage === 'css') && (
                      <iframe
                        title="NEXORA HTML CSS Sandbox"
                        sandbox="allow-scripts"
                        srcDoc={iframeSrcDoc}
                        className="w-full h-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                      />
                    )}

                    {iframeSrcDoc && selectedLanguage === 'javascript' && (
                      <iframe
                        title="NEXORA JS Sandbox"
                        sandbox="allow-scripts"
                        srcDoc={iframeSrcDoc}
                        className="hidden"
                      />
                    )}

                    {execResult?.sqlTables && execResult.sqlTables.length > 0 && (
                      <div className="space-y-3">
                        {execResult.sqlTables.map((tbl, tIdx) => (
                          <div key={tIdx} className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                <tr>
                                  {tbl.columns.map((col) => (
                                    <th key={col} className="px-2.5 py-1.5 font-extrabold">
                                      {col}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {tbl.rows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {tbl.columns.map((col) => (
                                      <td key={col} className="px-2.5 py-1.5 font-mono">
                                        {String(row[col] ?? 'NULL')}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ))}
                      </div>
                    )}

                    <div
                      data-testid="coding-console-output"
                      className="p-3 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs space-y-1 min-h-[100px]"
                    >
                      {(sandboxLogs.length > 0 ? sandboxLogs : execResult?.outputLines || []).map(
                        (line, idx) => (
                          <div key={idx} className="whitespace-pre-wrap break-words">
                            {line}
                          </div>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {rightTab === 'tutorials' && (
              <div className="space-y-3">
                {langMeta.tutorials.map((tut) => (
                  <div
                    key={tut.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                        {tut.title}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                        {tut.level}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{tut.summary}</p>
                    <pre className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-[11px] overflow-x-auto">
                      {tut.exampleCode}
                    </pre>
                    <button
                      type="button"
                      onClick={() => updateActiveFileContent(tut.exampleCode)}
                      className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Load into Editor
                    </button>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'challenges' && (
              <div className="space-y-3">
                {langMeta.challenges.map((ch) => {
                  const fb = challengeFeedback[ch.id];
                  const solved = completedChallenges.includes(ch.id);
                  return (
                    <div
                      key={ch.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                          {ch.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          +{ch.xpReward} XP {solved ? '• Solved' : ''}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">{ch.prompt}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => updateActiveFileContent(ch.starterCode)}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Load Starter
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleCheckChallenge(
                              ch.id,
                              ch.expectedOutputContains,
                              ch.xpReward,
                              ch.title
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Verify &amp; Claim XP
                        </button>
                      </div>
                      {fb && (
                        <p
                          className={`text-[11px] font-bold ${
                            fb.passed ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {fb.msg}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {rightTab === 'quiz' && (
              <div className="space-y-3">
                {langMeta.quiz.map((q) => {
                  const chosen = quizSelection[q.id];
                  return (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {q.question}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = oIdx === q.correctIndex;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setQuizSelection((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                                chosen === undefined
                                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                                  : isCorrect
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                    : isSelected
                                      ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-700 dark:text-rose-300'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-60'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {chosen !== undefined && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {rightTab === 'ai' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'explain', label: 'Explain' },
                      { id: 'debug', label: 'Find & Fix Errors' },
                      { id: 'improve', label: 'Optimize' },
                      { id: 'generate', label: 'Generate Sample' },
                      { id: 'convert', label: 'Convert' },
                      { id: 'exercise', label: 'Practice Task' },
                    ] as Array<{ id: CodingAiAction; label: string }>
                  ).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setAiAction(act.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        aiAction === act.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>

                {aiAction === 'convert' && (
                  <select
                    value={targetConvertLang}
                    onChange={(e) => setTargetConvertLang(e.target.value as CodingLanguageId)}
                    className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 rounded-xl p-2 border border-slate-200 dark:border-slate-700"
                  >
                    {CODING_LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>
                        Convert to {l.label}
                      </option>
                    ))}
                  </select>
                )}

                <textarea
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Optional question or task for the AI Coding Mentor..."
                  className="w-full text-xs bg-slate-50 dark:bg-slate-800 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
                />

                <button
                  type="button"
                  data-testid="coding-ai-ask-btn"
                  disabled={aiLoading}
                  onClick={() => void handleAskAi()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  <span>{aiLoading ? 'Analyzing Code...' : 'Ask Gemini Coding Mentor'}</span>
                </button>

                {aiError && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                )}

                {aiResponse && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                    <MathRenderer content={aiResponse.explanation} />
                    {aiResponse.suggestedCode && (
                      <div className="space-y-1.5">
                        <pre className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-[11px] overflow-x-auto">
                          {aiResponse.suggestedCode}
                        </pre>
                        <button
                          type="button"
                          onClick={() => updateActiveFileContent(aiResponse.suggestedCode!)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Apply Suggested Code to Editor
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
