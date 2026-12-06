import {
  Chapter,
  KnowledgeBookChunk,
  KnowledgeBookMetadata,
  NexoraModuleId,
  Question,
  QuestionTypeDetected,
  SubjectId,
} from '../types';
import { CURATED_QUESTION_BANK } from '../data/questionBank';
import { CHAPTERS_DATA, SUBJECTS } from '../data/mockData';
import { searchBookChunks, tokenizeSearchTerms } from './bookIntelligence';
import {
  solveChemistryStructured,
  solveMathStructured,
  solvePhysicsStructured,
} from './nexoraSolvers';
import { generateBiologySvgDiagram, solveBiologyQuery } from './biologyTutorEngine';

export const NEXORA_INSUFFICIENT_INFO_FALLBACK =
  'I could not find enough reliable information in your available learning materials to answer this question accurately.';

export interface NexoraModuleMeta {
  id: NexoraModuleId;
  name: string;
  shortName: string;
  description: string;
  honestNotice?: string;
}

export const NEXORA_MODULES: NexoraModuleMeta[] = [
  {
    id: 'ai_tutor',
    name: 'NEXORA AI Tutor',
    shortName: 'AI Tutor',
    description: 'Book-first & curriculum-grounded tutor across ICSE Classes 8–10 and JEE.',
  },
  {
    id: 'ai_pro',
    name: 'NEXORA AI Pro',
    shortName: 'AI Pro',
    description: 'Deep multi-source synthesis combining your PDFs, 340+ Question Bank, & STEM solvers.',
    honestNotice:
      'Running in Offline Verified Mode (no cloud LLM / paid Pro API key configured). Answers come strictly from indexed textbooks, the 340+ question bank, and deterministic STEM solvers.',
  },
  {
    id: 'jee_tutor',
    name: 'NEXORA JEE Tutor',
    shortName: 'JEE Tutor',
    description: 'Analytical Physics, Chemistry & Calculus guidance for JEE Foundation, Main & Advanced.',
  },
  {
    id: 'image_pro',
    name: 'NEXORA Image Pro',
    shortName: 'Image Pro',
    description: 'Image preview, study-card diagram tools & client-side OCR text solver.',
  },
  {
    id: 'book_intelligence',
    name: 'NEXORA Book Intelligence',
    shortName: 'Books',
    description: 'Search uploaded PDFs and textbooks with verified chapter & page citations.',
  },
  {
    id: 'question_solver',
    name: 'NEXORA Question Solver',
    shortName: 'Solver',
    description: 'Structured 6-step Math, 5-step Physics numerical, & Chemistry equation balancing.',
  },
  {
    id: 'revision_assistant',
    name: 'NEXORA Revision Assistant',
    shortName: 'Revision',
    description: 'Chapter summaries, formula sheets, definitions, and rapid recall cues.',
  },
  {
    id: 'practice_generator',
    name: 'NEXORA Practice Generator',
    shortName: 'Practice',
    description: 'Generates targeted practice quizzes by Class, Subject, Chapter & Difficulty.',
  },
  {
    id: 'doubt_solver',
    name: 'NEXORA Doubt Solver',
    shortName: 'Doubts',
    description: 'Step-by-step clarification of MCQs, wrong answers, and concept misconceptions.',
  },
  {
    id: 'knowledge_library',
    name: 'NEXORA Knowledge Library',
    shortName: 'Library',
    description: 'Browse verified curriculum questions, ICSE/JEE chapters, & indexed books.',
  },
];

export const NEXORA_MODULE_DEFINITIONS = NEXORA_MODULES;

export interface BrowserLocalAiCapability {
  available: boolean;
  providerName: string | null;
  detail: string;
}

export function detectBrowserLocalAi(): BrowserLocalAiCapability {
  try {
    const g = globalThis as any;
    const lm = g?.window?.ai?.languageModel || g?.ai?.languageModel || g?.LanguageModel;
    if (lm && (typeof lm.create === 'function' || typeof lm.availability === 'function')) {
      return {
        available: true,
        providerName: 'Browser Local Prompt API',
        detail: 'Browser-native on-device model API detected.',
      };
    }
  } catch {
    // Ignore restricted global access
  }
  return {
    available: false,
    providerName: null,
    detail: 'Running offline-first on local JavaScript STEM solvers, IndexedDB books, and verified syllabus bank.',
  };
}

export function detectQuestionType(rawText: string): QuestionTypeDetected {
  const t = (rawText || '').trim();
  const lower = t.toLowerCase();

  if (/\bassertion\s*\(?a\)?|\breason\s*\(?r\)?/i.test(lower)) return 'assertion_reason';
  if (/\b(?:true\s+or\s+false|state\s+true\/false|t\/f)\b/i.test(lower)) return 'true_false';
  if (/_{3,}|fill\s+in\s+the\s+blank/i.test(lower)) return 'fill_blank';
  if (/\b(?:pyq|previous\s+year|past\s+paper|board\s+question|jee\s+(?:main|advanced)\s+20\d{2})\b/i.test(lower)) {
    return 'pyq';
  }
  if (
    /\b(?:options?\s*:|mcq)\b/i.test(lower) ||
    (/\n\s*[a-d][).]\s+/i.test(t) && /\n\s*[b-d][).]\s+/i.test(t))
  ) {
    return 'mcq';
  }
  if (/\b(?:diagram|draw|label|labelled|sketch|structure\s+of|figure)\b/i.test(lower)) return 'diagram';
  if (/\b(?:formula|equation\s+for|state\s+law|identity)\b/i.test(lower)) return 'formula';
  if (/\b(?:exercise|worksheet|textbook\s+q)\b/i.test(lower)) return 'exercise';
  if (
    /\d/.test(t) &&
    /\b(?:calculate|find|compute|mass|velocity|force|acceleration|current|voltage|resistance|moles?|pH|area|volume|interest|km|kg|cm|m\/s|joule|watt|volt)\b/i.test(
      lower
    )
  ) {
    return 'numerical';
  }
  if (/\b(?:explain\s+in\s+detail|derive|derivation|long\s+answer|discuss|essay)\b/i.test(lower)) {
    return 'long';
  }
  return 'short';
}

export interface NexoraEngineQueryInput {
  prompt: string;
  moduleId?: NexoraModuleId;
  subjectId?: SubjectId | 'all';
  chapterTitle?: string;
  classLevel?: string;
  answerMode?: 'fast' | 'deep';
  difficulty?: string;
  books?: KnowledgeBookMetadata[];
  bookChunks?: KnowledgeBookChunk[];
  extraQuestions?: Question[];
  ocrText?: string;
  questionText?: string;
  options?: string[];
  selectedAnswer?: string;
  correctAnswer?: string;
  examType?: string;
}

export interface NexoraCitation {
  sourceLabel: string;
  bookTitle?: string;
  chapter?: string;
  pageNumber?: number | null;
}

export interface NexoraEngineResponse {
  answer: string;
  moduleUsed: NexoraModuleId;
  questionType: QuestionTypeDetected;
  engineBadge: string;
  foundReliableSource: boolean;
  svgDiagram?: string;
  diagramTitle?: string;
  practiceQuestions?: Question[];
  citations: NexoraCitation[];
  followUpSuggestions: string[];
  honestDisclosure?: string;
}

function searchQuestionsInBank(
  queryText: string,
  pool: Question[],
  filters?: { subjectId?: string; classLevel?: string; chapterTitle?: string }
): Array<{ question: Question; score: number }> {
  const terms = tokenizeSearchTerms(queryText);
  const lowerQuery = (queryText || '').trim().toLowerCase();
  if (terms.length === 0 && lowerQuery.length < 4) return [];

  const results: Array<{ question: Question; score: number }> = [];
  for (const q of pool) {
    const haystack = `${q.text} ${q.chapterTitle} ${q.explanation} ${(q.tags || []).join(' ')}`.toLowerCase();
    let score = 0;
    let hits = 0;

    if (lowerQuery.length >= 10 && q.text.toLowerCase().includes(lowerQuery)) {
      score += 20;
      hits += terms.length;
    }

    for (const term of terms) {
      if (haystack.includes(term)) {
        hits += 1;
        score += q.text.toLowerCase().includes(term) ? 3.5 : 2.0;
        if (q.chapterTitle.toLowerCase().includes(term)) score += 2.0;
      }
    }

    if (hits === 0) continue;
    const coverage = terms.length > 0 ? hits / terms.length : 0;
    score *= 0.6 + coverage * 0.7;

    if (filters?.subjectId && filters.subjectId !== 'all' && q.subjectId === filters.subjectId) {
      score += 1.5;
    }
    if (filters?.classLevel && filters.classLevel !== 'all' && q.classLevel === filters.classLevel) {
      score += 1.0;
    }

    if (score >= 4.5 && (coverage >= 0.4 || hits >= 2)) {
      results.push({ question: q, score });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 4);
}

function searchChaptersSyllabus(
  queryText: string,
  chapters: Chapter[],
  filters?: { subjectId?: string; classLevel?: string }
): Array<{ chapter: Chapter; score: number }> {
  const terms = tokenizeSearchTerms(queryText);
  if (terms.length === 0) return [];

  const matches: Array<{ chapter: Chapter; score: number }> = [];
  for (const ch of chapters) {
    const topicText = ch.topics.map((t) => `${t.title} ${t.shortNotes || ''} ${t.content}`).join(' ');
    const formulas = (ch.formulaSheet || []).join(' ');
    const full = `${ch.title} ${ch.description} ${ch.revisionNotes || ''} ${topicText} ${formulas}`.toLowerCase();

    let hits = 0;
    let score = 0;
    for (const term of terms) {
      if (full.includes(term)) {
        hits += 1;
        score += ch.title.toLowerCase().includes(term) ? 5 : 2.2;
      }
    }
    if (hits === 0) continue;
    const coverage = hits / terms.length;
    score *= 0.65 + coverage * 0.7;

    if (filters?.subjectId && filters.subjectId !== 'all' && ch.subjectId === filters.subjectId) {
      score += 1.2;
    }
    if (score >= 4.8 && (coverage >= 0.45 || hits >= 2)) {
      matches.push({ chapter: ch, score });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, 3);
}

function formatQuestionAnswerText(q: Question): string {
  const raw = String(q.correctAnswer ?? '').trim();
  if (q.type === 'mcq' && q.options && /^\d+$/.test(raw)) {
    const idx = Number(raw);
    if (q.options[idx] !== undefined) {
      return `${String.fromCharCode(65 + idx)}) ${q.options[idx]}`;
    }
  }
  return raw;
}

function buildRevisionResponse(
  queryText: string,
  allQuestions: Question[],
  bookChunks: KnowledgeBookChunk[],
  filters: { subjectId?: string; classLevel?: string; chapterTitle?: string }
): NexoraEngineResponse | null {
  const searchKey = [filters.chapterTitle, queryText].filter(Boolean).join(' ');
  const bookHits = searchBookChunks(searchKey, bookChunks, {
    subjectId: filters.subjectId,
    classLevel: filters.classLevel,
    limit: 3,
  });
  const chHits = searchChaptersSyllabus(searchKey, CHAPTERS_DATA, filters);
  const qHits = searchQuestionsInBank(searchKey, allQuestions, filters);

  if (bookHits.length === 0 && chHits.length === 0 && qHits.length === 0) {
    return null;
  }

  const lines: string[] = [];
  const citations: NexoraCitation[] = [];

  if (bookHits.length > 0) {
    lines.push('**From Your Uploaded Books (Verified Extracts):**');
    for (const m of bookHits) {
      const pageLabel = m.chunk.pageNumber !== null ? `Page ${m.chunk.pageNumber}` : 'Unpaginated Text';
      lines.push(`• **${m.chunk.bookTitle}** (${m.chunk.chapter} • ${pageLabel}): ${m.chunk.text.slice(0, 260)}...`);
      citations.push({
        sourceLabel: `${m.chunk.bookTitle} — ${m.chunk.chapter}`,
        bookTitle: m.chunk.bookTitle,
        chapter: m.chunk.chapter,
        pageNumber: m.chunk.pageNumber,
      });
    }
    lines.push('');
  }

  if (chHits.length > 0) {
    const ch = chHits[0].chapter;
    lines.push(`**Revision Sheet: ${ch.title} (Class ${ch.classLevel.toUpperCase()})**`);
    lines.push(ch.description);
    if (ch.topics.length > 0) {
      lines.push('\n**Core Topics & Key Concepts:**');
      ch.topics.slice(0, 4).forEach((t, idx) => {
        lines.push(`${idx + 1}. **${t.title}:** ${(t.shortNotes || t.content).slice(0, 220)}`);
      });
    }
    if (ch.formulaSheet && ch.formulaSheet.length > 0) {
      lines.push('\n**Key Formulas & Rules:**');
      ch.formulaSheet.slice(0, 6).forEach((f) => lines.push(`• ${f}`));
    }
    citations.push({
      sourceLabel: `NEXORA Syllabus — ${ch.title}`,
      chapter: ch.title,
    });
  }

  if (qHits.length > 0) {
    lines.push('\n**Quick Recall Questions:**');
    qHits.slice(0, 3).forEach((hit, idx) => {
      const q = hit.question;
      const ans = formatQuestionAnswerText(q);
      lines.push(`${idx + 1}. **Q:** ${q.text}\n   **Ans:** ${ans}`);
    });
    citations.push({
      sourceLabel: 'NEXORA Verified Question Bank',
    });
  }

  return {
    answer: lines.join('\n'),
    moduleUsed: 'revision_assistant',
    questionType: 'short',
    engineBadge: 'NEXORA Revision Assistant',
    foundReliableSource: true,
    citations,
    followUpSuggestions: [
      'Generate 5 practice questions on this topic',
      'Quiz me with step-by-step solutions',
    ],
  };
}

function buildPracticeSetResponse(
  queryText: string,
  allQuestions: Question[],
  filters: { subjectId?: string; classLevel?: string; chapterTitle?: string; difficulty?: string }
): NexoraEngineResponse | null {
  const lower = queryText.toLowerCase();
  const countMatch = lower.match(/\b(\d{1,2})\s*(?:questions?|mcqs?|problems?|quiz)\b/);
  const targetCount = Math.min(10, Math.max(3, countMatch ? Number(countMatch[1]) : 5));

  // First try explicit subject/chapter/class filters
  let pool = allQuestions.filter((q) => {
    if (filters.subjectId && filters.subjectId !== 'all') {
      const norm = filters.subjectId === 'english_language' || filters.subjectId === 'english_literature'
        ? 'english'
        : filters.subjectId;
      if (q.subjectId !== filters.subjectId && q.subjectId !== norm) return false;
    }
    if (filters.classLevel && filters.classLevel !== 'all' && filters.classLevel !== 'jee_prep') {
      if (q.classLevel && q.classLevel !== filters.classLevel) return false;
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      if (q.difficulty.toLowerCase() !== filters.difficulty.toLowerCase()) return false;
    }
    return true;
  });

  // Prioritize keyword match within filtered pool
  const terms = tokenizeSearchTerms([filters.chapterTitle, queryText].filter(Boolean).join(' '))
    .filter((t) => !['practice', 'generate', 'quiz', 'questions', 'mcq', 'mcqs', 'test', 'give', 'create'].includes(t));

  if (terms.length > 0) {
    const scored = pool
      .map((q) => {
        const hay = `${q.chapterTitle} ${q.text} ${(q.tags || []).join(' ')} ${q.subjectId}`.toLowerCase();
        const hits = terms.filter((t) => hay.includes(t)).length;
        return { q, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    if (scored.length > 0) {
      pool = scored.map((x) => x.q);
    } else if (!filters.subjectId || filters.subjectId === 'all') {
      // Nothing in the knowledge bank matched the requested topic
      return null;
    }
  }

  if (pool.length === 0) return null;
  const chosen = pool.slice(0, targetCount);

  const lines = [
    `**Practice Set Generated (${chosen.length} Verified Questions)**`,
    '',
  ];

  chosen.forEach((q, idx) => {
    lines.push(`**Q${idx + 1}. [${q.subjectId.toUpperCase()} • ${q.chapterTitle} • ${q.difficulty}]**`);
    lines.push(q.text);
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, oi) => {
        lines.push(`   ${String.fromCharCode(65 + oi)}) ${opt}`);
      });
    }
    const ansDisplay = formatQuestionAnswerText(q);
    lines.push(`   *Answer:* **${ansDisplay}** — ${q.explanation}`);
    lines.push('');
  });

  return {
    answer: lines.join('\n'),
    moduleUsed: 'practice_generator',
    questionType: 'mcq',
    engineBadge: 'NEXORA Practice Generator',
    foundReliableSource: true,
    practiceQuestions: chosen,
    citations: [{ sourceLabel: 'NEXORA Verified Question Bank (340+ Questions)' }],
    followUpSuggestions: [
      'Make a harder JEE-level practice set',
      'Create revision notes for this chapter',
    ],
  };
}

export function runNexoraIntelligenceEngine(input: NexoraEngineQueryInput): NexoraEngineResponse {
  const moduleId: NexoraModuleId = input.moduleId || 'ai_tutor';
  const rawPrompt = (input.prompt || '').trim();
  const combinedInput = [rawPrompt, input.ocrText].filter(Boolean).join('\n').trim();
  const questionType = detectQuestionType(combinedInput || rawPrompt);
  const allQuestions: Question[] = [
    ...CURATED_QUESTION_BANK,
    ...(input.extraQuestions || []),
  ];
  const bookChunks = input.bookChunks || [];
  const moduleMeta = NEXORA_MODULES.find((m) => m.id === moduleId) || NEXORA_MODULES[0];
  const localAi = detectBrowserLocalAi();

  const honestDisclosure =
    moduleId === 'ai_pro'
      ? moduleMeta.honestNotice
      : !localAi.available
      ? undefined
      : `${localAi.providerName} detected alongside verified local knowledge base.`;

  if (!combinedInput) {
    return {
      answer: NEXORA_INSUFFICIENT_INFO_FALLBACK,
      moduleUsed: moduleId,
      questionType,
      engineBadge: moduleMeta.name,
      foundReliableSource: false,
      citations: [],
      followUpSuggestions: [],
      honestDisclosure,
    };
  }

  // Handle clear conversational greetings cleanly without breaking unknown-fact strictness
  if (/^(?:hi|hello|hey|namaste|good\s+(?:morning|afternoon|evening)|help|what\s+can\s+you\s+do)\b[!.?]*$/i.test(rawPrompt)) {
    const subjList = SUBJECTS.map((s) => s.name).slice(0, 8).join(', ');
    return {
      answer: [
        `Hello! Welcome to **${moduleMeta.name}**.`,
        '',
        `I am powered by the **offline-first NEXORA Intelligence Engine** (${allQuestions.length} verified curriculum questions, ICSE & JEE chapters, deterministic Math/Physics/Chemistry/Biology solvers, and ${input.books?.length || 0} indexed PDF/book(s)).`,
        '',
        `**What you can ask right now:**`,
        `• Upload a textbook PDF in **Book Intelligence** and ask questions with exact page citations.`,
        `• Enter numericals or equations across **${subjList}** for step-by-step solutions.`,
        `• Switch to **Practice Generator** or **Revision Assistant** for instant quizzes and revision sheets.`,
      ].join('\n'),
      moduleUsed: moduleId,
      questionType: 'short',
      engineBadge: moduleMeta.name,
      foundReliableSource: true,
      citations: [],
      followUpSuggestions: [
        'Solve 2x^2 - 5x + 2 = 0',
        'Calculate kinetic energy of 4 kg mass at 5 m/s',
        'Explain Photosynthesis with diagram',
      ],
      honestDisclosure,
    };
  }

  // -------------------------------------------------------------------------
  // 1. Practice Generator / Revision Assistant specialized flows
  // -------------------------------------------------------------------------
  if (
    moduleId === 'practice_generator' ||
    /^(?:generate|create|give\s+me)\s+(?:\d+\s+)?(?:practice\s+questions?|mcqs?|quiz)\b/i.test(rawPrompt)
  ) {
    const practice = buildPracticeSetResponse(combinedInput, allQuestions, {
      subjectId: input.subjectId,
      classLevel: input.classLevel,
      chapterTitle: input.chapterTitle,
      difficulty: input.difficulty,
    });
    if (practice) {
      return { ...practice, moduleUsed: moduleId, honestDisclosure };
    }
  }

  if (
    moduleId === 'revision_assistant' ||
    /^(?:summarize|summary|revision\s+notes?|cheat\s+sheet|flashcards?)\b/i.test(rawPrompt)
  ) {
    const revision = buildRevisionResponse(combinedInput, allQuestions, bookChunks, {
      subjectId: input.subjectId,
      classLevel: input.classLevel,
      chapterTitle: input.chapterTitle,
    });
    if (revision) {
      return { ...revision, moduleUsed: moduleId, honestDisclosure };
    }
  }

  // -------------------------------------------------------------------------
  // 2. Uploaded / Indexed Book Search FIRST (Strict Verified Page Citations)
  // -------------------------------------------------------------------------
  const bookMatches =
    bookChunks.length > 0
      ? searchBookChunks(combinedInput, bookChunks, {
          subjectId: input.subjectId,
          classLevel: input.classLevel,
          limit: 3,
        })
      : [];

  // -------------------------------------------------------------------------
  // 3. Deterministic STEM & Biology Solvers
  // -------------------------------------------------------------------------
  const mathSolved = solveMathStructured(combinedInput);
  const physicsSolved = solvePhysicsStructured(combinedInput);
  const chemSolved = solveChemistryStructured(combinedInput);
  const bioSolved = solveBiologyQuery(combinedInput);
  const bioDiagram =
    bioSolved?.diagram ||
    (questionType === 'diagram' ? generateBiologySvgDiagram(combinedInput) || undefined : undefined);

  // If uploaded books have strong matches AND either user asked in Book Intelligence or no direct numeric calculation overrides it:
  if (bookMatches.length > 0) {
    const bestBook = bookMatches[0];
    const citations: NexoraCitation[] = bookMatches.map((m) => ({
      sourceLabel: `${m.chunk.bookTitle} (${m.chunk.chapter}${
        m.chunk.pageNumber !== null ? `, Page ${m.chunk.pageNumber}` : ''
      })`,
      bookTitle: m.chunk.bookTitle,
      chapter: m.chunk.chapter,
      pageNumber: m.chunk.pageNumber,
    }));

    const sections: string[] = [
      `**From Your Indexed Book Materials:**`,
      `• **Book:** ${bestBook.chunk.bookTitle}`,
      `• **Chapter:** ${bestBook.chunk.chapter}`,
      `• **Verified Location:** ${
        bestBook.chunk.pageNumber !== null ? `Page ${bestBook.chunk.pageNumber}` : 'Text Section (unpaginated source)'
      }`,
      '',
      bestBook.chunk.text,
    ];

    if (bookMatches.length > 1) {
      const second = bookMatches[1];
      sections.push('');
      sections.push(
        `**Additional Reference (${second.chunk.bookTitle} — ${second.chunk.chapter}${
          second.chunk.pageNumber !== null ? `, Page ${second.chunk.pageNumber}` : ''
        }):**`
      );
      sections.push(second.chunk.text.slice(0, 320));
    }

    const stemSupplement = physicsSolved || mathSolved || chemSolved || bioSolved;
    if (stemSupplement) {
      sections.push('');
      sections.push('---');
      sections.push(stemSupplement.answer);
    }

    return {
      answer: sections.join('\n'),
      moduleUsed: moduleId,
      questionType,
      engineBadge: 'Book Intelligence + Verified Index',
      foundReliableSource: true,
      svgDiagram: bioDiagram?.svgMarkup,
      diagramTitle: bioDiagram?.title,
      citations,
      followUpSuggestions: [
        'Summarize this chapter for revision',
        'Generate practice questions from this topic',
      ],
      honestDisclosure,
    };
  }

  const condenseForFastMode = (fullAnswer: string): string => {
    if (input.answerMode !== 'fast') return fullAnswer;
    const lines = fullAnswer
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length <= 6) return fullAnswer;
    const finalLine = lines.find((l) => /final answer|balanced equation|final molar mass|\*\*answer/i.test(l));
    const formulaLine = lines.find((l) => /formula|equation/i.test(l) && l !== finalLine);
    const firstPart = lines.slice(0, 4);
    const chosen = Array.from(new Set([...firstPart, ...(formulaLine ? [formulaLine] : []), ...(finalLine ? [finalLine] : [])]));
    return chosen.join('\n');
  };

  // Return deterministic Physics 5-step, Math 6-step, Chemistry balancing/moles, or Biology SVG
  if (physicsSolved) {
    return {
      answer: condenseForFastMode(physicsSolved.answer),
      moduleUsed: moduleId,
      questionType: 'numerical',
      engineBadge: `NEXORA Physics Solver (${physicsSolved.topic})`,
      foundReliableSource: true,
      citations: [{ sourceLabel: `NEXORA Deterministic Physics Engine — ${physicsSolved.topic}` }],
      followUpSuggestions: ['Explain the formula derivation', 'Give a similar numerical'],
      honestDisclosure,
    };
  }

  if (chemSolved) {
    return {
      answer: condenseForFastMode(chemSolved.answer),
      moduleUsed: moduleId,
      questionType,
      engineBadge: `NEXORA Chemistry Solver (${chemSolved.topic})`,
      foundReliableSource: true,
      citations: [{ sourceLabel: `NEXORA Deterministic Chemistry Engine — ${chemSolved.topic}` }],
      followUpSuggestions: ['Show stoichiometry mole ratio steps', 'Give practice questions on this topic'],
      honestDisclosure,
    };
  }

  if (mathSolved) {
    return {
      answer: condenseForFastMode(mathSolved.answer),
      moduleUsed: moduleId,
      questionType,
      engineBadge: `NEXORA Math Solver (${mathSolved.topic})`,
      foundReliableSource: true,
      citations: [{ sourceLabel: `NEXORA Deterministic Math Engine — ${mathSolved.topic}` }],
      followUpSuggestions: ['Generate 3 similar practice problems', 'Verify with an alternate method'],
      honestDisclosure,
    };
  }

  if (bioSolved) {
    return {
      answer: condenseForFastMode(bioSolved.answer),
      moduleUsed: moduleId,
      questionType: bioSolved.diagram ? 'diagram' : questionType,
      engineBadge: `NEXORA Biology Tutor (${bioSolved.topicMatched})`,
      foundReliableSource: true,
      svgDiagram: bioSolved.diagram?.svgMarkup,
      diagramTitle: bioSolved.diagram?.title,
      citations: [{ sourceLabel: `NEXORA Biology Curriculum Guide — ${bioSolved.topicMatched}` }],
      followUpSuggestions: ['Generate 5 Biology MCQs on this topic', 'Summarize key exam definitions'],
      honestDisclosure,
    };
  }

  // -------------------------------------------------------------------------
  // 4. Question Bank & Syllabus Chapter Lookup
  // -------------------------------------------------------------------------
  const bankMatches = searchQuestionsInBank(combinedInput, allQuestions, {
    subjectId: input.subjectId,
    classLevel: input.classLevel,
    chapterTitle: input.chapterTitle,
  });

  const chapterMatches = searchChaptersSyllabus(combinedInput, CHAPTERS_DATA, {
    subjectId: input.subjectId,
    classLevel: input.classLevel,
  });

  // Handle explicit Doubt / JEE MCQ context handoff cleanly even when student brings options/selectedAnswer
  if (input.questionText && input.correctAnswer !== undefined && input.correctAnswer !== '') {
    const qText = input.questionText;
    const matchedQ = bankMatches[0]?.question;
    const expl = matchedQ?.explanation || 'Review the governing principle, substitute known quantities cleanly, and eliminate distractor options.';
    const ansLine =
      input.options && /^\d+$/.test(String(input.correctAnswer))
        ? `${String.fromCharCode(65 + Number(input.correctAnswer))}) ${input.options[Number(input.correctAnswer)] || input.correctAnswer}`
        : String(input.correctAnswer);

    const lines = [
      `**Question Analysis (${input.examType || input.subjectId || 'Curriculum'}${input.chapterTitle ? ` • ${input.chapterTitle}` : ''})**`,
      '',
      `**Question:** ${qText}`,
      input.selectedAnswer !== undefined && input.selectedAnswer !== ''
        ? `**Your Selected Answer:** ${
            input.options && /^\d+$/.test(String(input.selectedAnswer))
              ? `${String.fromCharCode(65 + Number(input.selectedAnswer))}) ${input.options[Number(input.selectedAnswer)] || input.selectedAnswer}`
              : input.selectedAnswer
          }`
        : '',
      `**Correct Answer:** **${ansLine}**`,
      '',
      `**Step-by-Step Explanation:**`,
      expl,
    ].filter(Boolean);

    return {
      answer: lines.join('\n'),
      moduleUsed: moduleId,
      questionType: input.options?.length ? 'mcq' : questionType,
      engineBadge: moduleId === 'jee_tutor' ? 'NEXORA JEE Doubt Resolver' : 'NEXORA Doubt Solver',
      foundReliableSource: true,
      citations: [{ sourceLabel: matchedQ?.sourceRef || 'NEXORA Question Context' }],
      followUpSuggestions: ['Give 3 similar questions to practice', 'Show revision notes for this chapter'],
      honestDisclosure,
    };
  }

  if (bankMatches.length > 0 || chapterMatches.length > 0) {
    const sections: string[] = [];
    const citations: NexoraCitation[] = [];

    if (bankMatches.length > 0) {
      const top = bankMatches[0].question;
      const ans = formatQuestionAnswerText(top);

      sections.push(`**Matched Curriculum Concept (${top.subjectId.toUpperCase()} • ${top.chapterTitle})**`);
      sections.push(`**Question:** ${top.text}`);
      sections.push(`**Answer:** **${ans}**`);
      if (top.formula) {
        sections.push(`**Relevant Formula:** \`${top.formula}\``);
      }
      sections.push(`**Explanation:** ${top.explanation}`);
      citations.push({
        sourceLabel: `${top.sourceRef || 'NEXORA Question Bank'} — ${top.chapterTitle}`,
        chapter: top.chapterTitle,
      });
    }

    if (chapterMatches.length > 0) {
      const ch = chapterMatches[0].chapter;
      if (sections.length > 0) sections.push('');
      sections.push(`**Curriculum Chapter Reference: ${ch.title} (Class ${ch.classLevel.toUpperCase()})**`);
      sections.push(ch.description);
      if (ch.topics[0]) {
        sections.push(`• **${ch.topics[0].title}:** ${ch.topics[0].shortNotes || ch.topics[0].content.slice(0, 260)}`);
      }
      if (ch.formulaSheet && ch.formulaSheet.length > 0) {
        sections.push(`• **Key Formulas:** ${ch.formulaSheet.slice(0, 4).join(' | ')}`);
      }
      citations.push({
        sourceLabel: `NEXORA Syllabus — ${ch.title}`,
        chapter: ch.title,
      });
    }

    return {
      answer: sections.join('\n'),
      moduleUsed: moduleId,
      questionType,
      engineBadge: moduleMeta.name,
      foundReliableSource: true,
      citations,
      followUpSuggestions: [
        'Generate practice questions on this chapter',
        'Create a quick revision sheet',
      ],
      honestDisclosure,
    };
  }

  // -------------------------------------------------------------------------
  // 5. Strict Honest Fallback — Never Hallucinate or Invent Facts/Page Numbers
  // -------------------------------------------------------------------------
  return {
    answer: NEXORA_INSUFFICIENT_INFO_FALLBACK,
    moduleUsed: moduleId,
    questionType,
    engineBadge: `${moduleMeta.name} (Strict Verification)`,
    foundReliableSource: false,
    citations: [],
    followUpSuggestions: [
      'Upload a textbook PDF in Book Intelligence',
      'Ask a Mathematics, Physics, Chemistry, Biology, or ICSE syllabus question',
    ],
    honestDisclosure,
  };
}
