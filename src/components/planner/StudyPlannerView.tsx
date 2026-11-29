import React, { useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SubjectId } from '../../types';
import { SUBJECTS } from '../../data/mockData';
import { getOptionalFirebaseAuthHeaders } from '../../services/authHeaders';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';
import {
  buildAiSchedulePrompt,
  buildFallbackStudySchedule,
  parseAiStudySchedule,
  StudyScheduleBlock,
  StudyScheduleRequest,
} from '../../utils/studyPlannerUtils';

export const StudyPlannerView: React.FC = () => {
  const { tasks, addTask, setTaskStatus, deleteTask, user } = useApp();

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState<SubjectId>('physics');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('high');

  const defaultExamTarget: StudyScheduleRequest['examTarget'] =
    user.grade === 'jee_foundation'
      ? 'JEE Foundation'
      : user.grade === 'jee_prep'
      ? 'JEE Main & Adv'
      : 'ICSE Board';

  const [examTarget, setExamTarget] =
    useState<StudyScheduleRequest['examTarget']>(defaultExamTarget);
  const [dailyHours, setDailyHours] = useState<number>(4);
  const [focusSubjects, setFocusSubjects] = useState<SubjectId[]>([
    'physics',
    'chemistry',
    'mathematics',
  ]);
  const [customScheduleNote, setCustomScheduleNote] = useState('');
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [generatedSchedule, setGeneratedSchedule] = useState<StudyScheduleBlock[]>([]);
  const [scheduleSourceNote, setScheduleSourceNote] = useState<string | null>(null);
  const [addedBlockIds, setAddedBlockIds] = useState<Record<string, boolean>>({});

  // Exam Countdown Target Dates (relative calculation)
  const daysToJeeMain = 68;
  const daysToJeeAdv = 142;
  const daysToBoard = 94;

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask(newTaskTitle.trim(), newTaskSubject, newTaskPriority, 'not_started');
    setNewTaskTitle('');
  };

  const toggleFocusSubject = (subj: SubjectId) => {
    setFocusSubjects((prev) => {
      if (prev.includes(subj)) {
        return prev.length > 1 ? prev.filter((item) => item !== subj) : prev;
      }
      return [...prev, subj];
    });
  };

  const handleGenerateAiSchedule = async () => {
    if (scheduleLoading) return;
    setScheduleLoading(true);
    setAddedBlockIds({});
    const reqPayload: StudyScheduleRequest = {
      examTarget,
      dailyHours,
      focusSubjects,
      customNote: customScheduleNote,
    };

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const headers = await getOptionalFirebaseAuthHeaders();
      const prompt = buildAiSchedulePrompt(reqPayload);
      const res = await fetch('/api/naroxa/live/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        signal: controller.signal,
        body: JSON.stringify({
          query: prompt,
          message: prompt,
          academicLevel: user.grade || '10',
          language: 'en',
          history: [],
        }),
      });
      const parsed = await parseJsonResponseSafe(res);
      if (res.ok && parsed.ok && typeof parsed.data?.reply === 'string') {
        const result = parseAiStudySchedule(parsed.data.reply, reqPayload);
        setGeneratedSchedule(result.blocks);
        setScheduleSourceNote(
          result.usedStructuredParse
            ? `Generated with ${parsed.data?.model || 'NAROXA AI'} (${examTarget})`
            : `Built balanced ${examTarget} study plan`
        );
      } else {
        setGeneratedSchedule(buildFallbackStudySchedule(reqPayload));
        setScheduleSourceNote(
          `Built balanced ${examTarget} timetable (AI engine busy — ready for offline planning)`
        );
      }
    } catch {
      setGeneratedSchedule(buildFallbackStudySchedule(reqPayload));
      setScheduleSourceNote(`Built balanced ${examTarget} timetable`);
    } finally {
      window.clearTimeout(timeoutId);
      setScheduleLoading(false);
    }
  };

  const handleAddBlockToTasks = (block: StudyScheduleBlock) => {
    addTask(`${block.timeSlot}: ${block.title}`, block.subjectId, block.priority, 'not_started');
    setAddedBlockIds((prev) => ({ ...prev, [block.id]: true }));
  };

  const handleSaveAllScheduleTasks = () => {
    generatedSchedule.forEach((block) => {
      if (!addedBlockIds[block.id]) {
        addTask(`${block.timeSlot}: ${block.title}`, block.subjectId, block.priority, 'not_started');
      }
    });
    const allDone: Record<string, boolean> = {};
    generatedSchedule.forEach((b) => {
      allDone[b.id] = true;
    });
    setAddedBlockIds(allDone);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold backdrop-blur-md">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Smart Academic Routine &amp; Milestones</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Smart Study Planner
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Manage your daily syllabus goals, homework deadlines, AI-personalized timetables, and countdown toward JEE Main, Advanced, and Board examinations.
          </p>
        </div>
      </div>

      {/* 2. Exam Countdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-900 to-indigo-950 text-white border border-indigo-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300">
              Session 1 Exam
            </span>
            <h3 className="text-xl font-black mt-1">JEE Main 2027</h3>
            <p className="text-xs text-indigo-200 mt-0.5">High-Yield Revision Phase</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-black font-mono text-amber-400">{daysToJeeMain}</span>
            <span className="text-[10px] text-slate-300 block">Days Left</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-900 to-purple-950 text-white border border-purple-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
              IIT Entrance
            </span>
            <h3 className="text-xl font-black mt-1">JEE Advanced</h3>
            <p className="text-xs text-purple-200 mt-0.5">Multi-Concept Mastery</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-black font-mono text-pink-400">{daysToJeeAdv}</span>
            <span className="text-[10px] text-slate-300 block">Days Left</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 text-white border border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Annual Examination
            </span>
            <h3 className="text-xl font-black mt-1">
              {user.grade === 'jee_foundation'
                ? 'JEE Foundation Exam'
                : user.grade === 'jee_prep'
                ? 'JEE Preparation Exam'
                : `Class ${user.grade} ICSE Exams`}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">ICSE Core &amp; Conceptual Revision</p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-black font-mono text-emerald-400">{daysToBoard}</span>
            <span className="text-[10px] text-slate-300 block">Days Left</span>
          </div>
        </div>
      </div>

      {/* 3. AI Study Schedule Generator */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Wand2 className="w-3.5 h-3.5" />
              <span>AI Study Schedule Generator</span>
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
              Build a Personalized Daily Study Timetable
            </h2>
          </div>
          <button
            type="button"
            data-testid="generate-ai-schedule-btn"
            onClick={handleGenerateAiSchedule}
            disabled={scheduleLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold shadow-md disabled:opacity-60 cursor-pointer"
          >
            {scheduleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{scheduleLoading ? 'Generating Schedule...' : 'Generate AI Schedule'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Exam Track</label>
            <select
              value={examTarget}
              onChange={(e) => setExamTarget(e.target.value as StudyScheduleRequest['examTarget'])}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
            >
              <option value="ICSE Board">ICSE Board</option>
              <option value="JEE Foundation">JEE Foundation</option>
              <option value="JEE Main & Adv">JEE Main &amp; Adv</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Daily Study Hours</label>
            <select
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
            >
              <option value={2}>2 Hours (Light Review)</option>
              <option value={4}>4 Hours (Balanced)</option>
              <option value={6}>6 Hours (Intensive)</option>
              <option value={8}>8 Hours (Exam Sprint)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Optional Focus Topic or Weak Chapter
            </label>
            <input
              type="text"
              value={customScheduleNote}
              onChange={(e) => setCustomScheduleNote(e.target.value)}
              placeholder="e.g. Organic Chemistry mechanisms + Electrostatics numericals"
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Focus Subjects:</span>
          {SUBJECTS.map((subj) => {
            const active = focusSubjects.includes(subj.id);
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => toggleFocusSubject(subj.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                {subj.name}
              </button>
            );
          })}
        </div>

        {generatedSchedule.length > 0 && (
          <div
            data-testid="ai-generated-schedule-list"
            className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {scheduleSourceNote}
              </p>
              <button
                type="button"
                data-testid="save-all-schedule-tasks-btn"
                onClick={handleSaveAllScheduleTasks}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Save All to My Tasks</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {generatedSchedule.map((block) => {
                const isAdded = Boolean(addedBlockIds[block.id]);
                return (
                  <div
                    key={block.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          <Clock className="w-3 h-3" />
                          {block.timeSlot}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-bold capitalize">
                          {block.subjectId.replace('_', ' ')}
                        </span>
                        <span className="text-slate-400 font-semibold">
                          {block.durationMinutes}m • {block.focusType}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {block.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleAddBlockToTasks(block)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                        isAdded
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      {isAdded ? 'Added' : '+ Add Task'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. Task Tracker & Add Task Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Tasks List */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Today&apos;s Revision Tasks &amp; Homework
              </h3>
              <p className="text-xs text-slate-400">
                Track progress across Not Started, In Progress, and Completed
              </p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              {tasks.filter((t) => (t.status || (t.completed ? 'completed' : 'not_started')) === 'completed').length} of {tasks.length} Done
            </span>
          </div>

          <div className="space-y-2.5">
            {tasks.map((task) => {
              const currentStatus = task.status || (task.completed ? 'completed' : 'not_started');
              return (
                <div
                  key={task.id}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                    currentStatus === 'completed'
                      ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-800/40 opacity-80'
                      : 'bg-white dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-indigo-400'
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
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                      <span className="capitalize font-semibold text-indigo-600 dark:text-indigo-400">
                        {task.subjectId}
                      </span>
                      <span>•</span>
                      <span>{task.dueDate}</span>
                      <span>•</span>
                      <span
                        className={`font-bold ${
                          task.priority === 'high'
                            ? 'text-red-500'
                            : task.priority === 'medium'
                            ? 'text-amber-500'
                            : 'text-blue-500'
                        }`}
                      >
                        {task.priority.toUpperCase()} PRIORITY
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={currentStatus}
                      onChange={(e) => setTaskStatus(task.id, e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold outline-none"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>

                    <button
                      onClick={() => deleteTask(task.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right col: Add Task Form */}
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
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all"
            >
              Add Task to Timetable
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
