import { Question, SubjectId } from '../types';
import { matchesSubjectFilter } from './academicUtils';

export type QuizDifficultyFilter = 'all' | 'easy' | 'medium' | 'hard';
export type QuizLevelFilter =
  | 'all'
  | '8'
  | '9'
  | '10'
  | '11'
  | '12'
  | 'jee_foundation'
  | 'jee_main'
  | 'jee_advanced';

export interface QuizSelectionOptions {
  count?: number;
  subjectId?: SubjectId | 'all';
  level?: QuizLevelFilter;
  difficulty?: QuizDifficultyFilter;
  chapter?: string;
}

export interface QuizSelectionResult {
  questions: Question[];
  nextUsedIds: string[];
  poolExhaustedReset: boolean;
  exactMatchCount: number;
  remainingUnusedInFilter: number;
  totalMatchingPool: number;
  insufficientForFilter: boolean;
}

/**
 * Fisher-Yates unbiased shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr;
}

/**
 * Shuffles the 4 MCQ options of a question while updating `correctAnswer`
 * so it continues to point to the exact correct option text.
 */
export function shuffleQuestionOptions(
  question: Question,
  rng: () => number = Math.random
): Question {
  if (question.type !== 'mcq' || !Array.isArray(question.options) || question.options.length === 0) {
    return { ...question };
  }

  const originalCorrectIdx = Number(question.correctAnswer);
  const taggedOptions = question.options.map((opt, idx) => ({
    opt,
    isCorrect: idx === originalCorrectIdx,
  }));

  const shuffled = shuffleArray(taggedOptions, rng);
  const newCorrectIdx = shuffled.findIndex((item) => item.isCorrect);

  return {
    ...question,
    options: shuffled.map((item) => item.opt),
    correctAnswer: String(newCorrectIdx >= 0 ? newCorrectIdx : 0),
  };
}

function matchesDifficulty(q: Question, diff: QuizDifficultyFilter): boolean {
  if (diff === 'all') return true;
  if (diff === 'easy') return q.difficulty === 'Basic';
  if (diff === 'medium') return q.difficulty === 'Intermediate';
  if (diff === 'hard') return q.difficulty === 'Advanced' || q.difficulty === 'JEE Advanced';
  return true;
}

export function matchesLevel(q: Question, level: QuizLevelFilter): boolean {
  if (level === 'all') return true;
  if (level === 'jee_foundation') return q.examType === 'JEE Foundation';
  if (level === 'jee_main') return q.examType === 'JEE Main';
  if (level === 'jee_advanced') return q.examType === 'JEE Advanced' || q.difficulty === 'JEE Advanced';
  // Strict Class isolation: never pull JEE Main / JEE Advanced questions into Class 8/9/10
  if (level === '8' || level === '9' || level === '10') {
    return q.classLevel === level && q.examType !== 'JEE Main' && q.examType !== 'JEE Advanced';
  }
  return q.classLevel === level;
}

export function matchesChapterFilter(q: Question, chapter?: string): boolean {
  const clean = (chapter || '').trim().toLowerCase();
  if (!clean || clean === 'all') return true;
  const qChap = (q.chapterTitle || '').trim().toLowerCase();
  return Boolean(qChap && (qChap === clean || qChap.includes(clean) || clean.includes(qChap)));
}

/**
 * Selects `count` (default 8) randomized questions from `pool`, avoiding any question IDs
 * in `usedQuestionIds` until the available matching pool is exhausted.
 * Enforces STRICT Class & Subject (and optional Chapter) isolation:
 * - When `subjectId !== 'all'`, NEVER pulls questions from other subjects.
 * - When `level !== 'all'`, NEVER pulls questions from other classes or JEE Main/Advanced into Classes 8–10.
 * - When `chapter !== 'all'`, strictly keeps questions from the requested chapter.
 */
export function selectDynamicQuizQuestions(
  pool: readonly Question[],
  usedQuestionIds: Set<string> | readonly string[],
  options: QuizSelectionOptions = {},
  rng: () => number = Math.random
): QuizSelectionResult {
  const count = Math.max(1, options.count ?? 8);
  const subjectFilter = options.subjectId ?? 'all';
  const levelFilter = options.level ?? 'all';
  const difficultyFilter = options.difficulty ?? 'all';
  const chapterFilter = (options.chapter || 'all').trim();

  const usedSet = usedQuestionIds instanceof Set ? usedQuestionIds : new Set(usedQuestionIds);

  // 1. Strict filter match (subject + level + chapter + difficulty)
  const strictMatches = pool.filter((q) => {
    const subOk = subjectFilter === 'all' || matchesSubjectFilter(q.subjectId, subjectFilter);
    const lvlOk = matchesLevel(q, levelFilter);
    const chapOk = matchesChapterFilter(q, chapterFilter);
    const diffOk = matchesDifficulty(q, difficultyFilter);
    return subOk && lvlOk && chapOk && diffOk;
  });

  const exactMatchCount = strictMatches.length;

  // 2. Build candidate pool while STRICTLY preserving Subject, Level, and Chapter isolation
  const candidatePool: Question[] = [...strictMatches];
  const seenIds = new Set(candidatePool.map((q) => q.id));

  // Step 2a: Relax difficulty ONLY within exact subject, level, and chapter
  if (candidatePool.length < count && difficultyFilter !== 'all') {
    const sameFilterAnyDifficulty = pool.filter(
      (q) =>
        (subjectFilter === 'all' || matchesSubjectFilter(q.subjectId, subjectFilter)) &&
        matchesLevel(q, levelFilter) &&
        matchesChapterFilter(q, chapterFilter) &&
        !seenIds.has(q.id)
    );
    for (const q of shuffleArray(sameFilterAnyDifficulty, rng)) {
      candidatePool.push(q);
      seenIds.add(q.id);
      if (candidatePool.length >= count) break;
    }
  }

  // Step 2b: ONLY if `subjectFilter === 'all'` AND `chapterFilter === 'all'`, broaden within the same strict level
  if (candidatePool.length < count && subjectFilter === 'all' && chapterFilter.toLowerCase() === 'all') {
    const sameLevelAnySubject = pool.filter(
      (q) => matchesLevel(q, levelFilter) && !seenIds.has(q.id)
    );
    for (const q of shuffleArray(sameLevelAnySubject, rng)) {
      candidatePool.push(q);
      seenIds.add(q.id);
      if (candidatePool.length >= count) break;
    }
  }

  // Step 2c: ONLY if `levelFilter === 'all'` AND `subjectFilter === 'all'` AND `chapterFilter === 'all'`
  if (
    candidatePool.length < count &&
    levelFilter === 'all' &&
    subjectFilter === 'all' &&
    chapterFilter.toLowerCase() === 'all'
  ) {
    const remainingPool = pool.filter((q) => !seenIds.has(q.id));
    for (const q of shuffleArray(remainingPool, rng)) {
      candidatePool.push(q);
      seenIds.add(q.id);
      if (candidatePool.length >= count) break;
    }
  }

  // Cap count if matching isolated pool has fewer than `count` questions (no cross-subject leakage)
  const targetCount = Math.min(count, candidatePool.length);

  // 3. Prioritize unused questions
  const unusedCandidates = candidatePool.filter((q) => !usedSet.has(q.id));
  const usedCandidates = candidatePool.filter((q) => usedSet.has(q.id));

  let selectedRaw: Question[] = [];
  let nextUsedIds: string[] = [];
  let poolExhaustedReset = false;

  if (unusedCandidates.length >= targetCount) {
    const shuffledUnused = shuffleArray(unusedCandidates, rng);
    selectedRaw = shuffledUnused.slice(0, targetCount);
    const pickedIds = selectedRaw.map((q) => q.id);
    nextUsedIds = Array.from(new Set([...usedSet, ...pickedIds]));
    poolExhaustedReset = false;
  } else {
    const shuffledUnused = shuffleArray(unusedCandidates, rng);
    const neededFromRecycled = targetCount - shuffledUnused.length;
    const shuffledRecycled = shuffleArray(usedCandidates, rng).slice(0, neededFromRecycled);

    selectedRaw = shuffleArray([...shuffledUnused, ...shuffledRecycled], rng);
    nextUsedIds = selectedRaw.map((q) => q.id);
    poolExhaustedReset = candidatePool.length > 0;
  }

  // 4. Shuffle answer options for each selected question
  const questions = selectedRaw.map((q) => shuffleQuestionOptions(q, rng));

  const nextUsedSet = new Set(nextUsedIds);
  const remainingUnusedInFilter = candidatePool.filter((q) => !nextUsedSet.has(q.id)).length;

  return {
    questions,
    nextUsedIds,
    poolExhaustedReset,
    exactMatchCount,
    remainingUnusedInFilter,
    totalMatchingPool: candidatePool.length,
    insufficientForFilter: candidatePool.length < count,
  };
}
