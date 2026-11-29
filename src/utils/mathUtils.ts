import { Question, QuizAttempt, SubjectId } from '../types';

export interface ScoreResult {
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxScore: number;
  percentage: number; // 0 to 100 from marks
  accuracy: number; // 0 to 100 on attempted questions
}

export interface QuestionReviewItem {
  questionId: string;
  index: number;
  question: string;
  options?: string[];
  type: Question['type'];
  userAnswer: string | number | undefined;
  userAnswerDisplay: string;
  correctAnswer: string | number;
  correctAnswerDisplay: string;
  status: 'correct' | 'incorrect' | 'unattempted';
  explanation: string;
  subjectId: SubjectId;
  chapterTitle: string;
  topic: string;
  marksObtained: number;
  maxMarks: number;
}

export interface SubjectQuizBreakdown {
  subjectId: SubjectId;
  subjectLabel: string;
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracyPct: number;
  marksObtained: number;
  maxMarks: number;
}

export interface QuizDetailedAnalysis {
  scoreResult: ScoreResult;
  timeTakenSeconds: number;
  reviews: QuestionReviewItem[];
  subjectBreakdown: SubjectQuizBreakdown[];
  previousComparison: {
    previousPercentage: number | null;
    deltaPercentage: number | null;
    averagePreviousPercentage: number | null;
    bestPercentage: number;
    recentSeries: Array<{ label: string; percentage: number; isCurrent: boolean }>;
  };
}

/**
 * Calculates quiz marks using each question's marks (default 4) with proportional -25% negative marking (-1 on 4-mark MCQ).
 */
export function calculateQuizScore(
  questions: Question[],
  answers: Record<string, string | number>,
  negativeMarking: boolean = true
): ScoreResult {
  let correct = 0;
  let incorrect = 0;
  let score = 0;
  let maxScore = 0;

  for (const q of questions) {
    const qMarks = typeof q.marks === 'number' && Number.isFinite(q.marks) && q.marks > 0 ? q.marks : 4;
    maxScore += qMarks;
    const userAns = answers[q.id];
    if (userAns === undefined || userAns === '' || userAns === null) {
      continue;
    }

    const isMatch = String(userAns).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase();
    if (isMatch) {
      correct += 1;
      score += qMarks;
    } else {
      incorrect += 1;
      if (negativeMarking && q.type === 'mcq') {
        const penalty = qMarks === 4 ? 1 : Math.round(qMarks * 0.25 * 100) / 100;
        score -= penalty;
      }
    }
  }

  const clampedScore = Math.max(0, Math.round(score * 100) / 100);
  const attempted = correct + incorrect;
  const unattempted = Math.max(0, questions.length - attempted);
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const percentage = maxScore > 0 ? Math.max(0, Math.min(100, Math.round((clampedScore / maxScore) * 100))) : 0;

  return {
    totalQuestions: questions.length,
    attempted,
    correct,
    incorrect,
    unattempted,
    score: clampedScore,
    maxScore,
    percentage,
    accuracy,
  };
}

function formatQuestionAnswerDisplay(q: Question, rawAnswer: string | number | undefined): string {
  if (rawAnswer === undefined || rawAnswer === null || String(rawAnswer).trim() === '') {
    return 'Not attempted';
  }
  if (q.type === 'mcq' && Array.isArray(q.options)) {
    const idx = Number(rawAnswer);
    if (Number.isInteger(idx) && idx >= 0 && idx < q.options.length) {
      return `${String.fromCharCode(65 + idx)}. ${q.options[idx]}`;
    }
  }
  return String(rawAnswer);
}

function formatSubjectTitle(sub: SubjectId): string {
  return String(sub)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function computeQuizDetailedAnalysis(
  questions: Question[],
  answers: Record<string, string | number>,
  timeTakenSeconds: number,
  previousAttempts: QuizAttempt[] = [],
  negativeMarking: boolean = true
): QuizDetailedAnalysis {
  const scoreResult = calculateQuizScore(questions, answers, negativeMarking);
  const subjectAcc = new Map<
    SubjectId,
    { total: number; correct: number; incorrect: number; unattempted: number; marksObtained: number; maxMarks: number }
  >();

  const reviews: QuestionReviewItem[] = questions.map((q, index) => {
    const qMarks = typeof q.marks === 'number' && Number.isFinite(q.marks) && q.marks > 0 ? q.marks : 4;
    const rawUser = answers[q.id];
    const hasAnswered = rawUser !== undefined && rawUser !== null && String(rawUser).trim() !== '';
    const isMatch =
      hasAnswered &&
      String(rawUser).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase();

    const status: QuestionReviewItem['status'] = !hasAnswered
      ? 'unattempted'
      : isMatch
      ? 'correct'
      : 'incorrect';

    const penalty = negativeMarking && q.type === 'mcq' ? (qMarks === 4 ? 1 : Math.round(qMarks * 0.25 * 100) / 100) : 0;
    const marksObtained = status === 'correct' ? qMarks : status === 'incorrect' ? -penalty : 0;

    const bucket = subjectAcc.get(q.subjectId) || {
      total: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      marksObtained: 0,
      maxMarks: 0,
    };
    bucket.total += 1;
    bucket.maxMarks += qMarks;
    bucket.marksObtained += marksObtained;
    if (status === 'correct') bucket.correct += 1;
    else if (status === 'incorrect') bucket.incorrect += 1;
    else bucket.unattempted += 1;
    subjectAcc.set(q.subjectId, bucket);

    return {
      questionId: q.id,
      index,
      question: q.text,
      options: q.options,
      type: q.type,
      userAnswer: rawUser,
      userAnswerDisplay: formatQuestionAnswerDisplay(q, rawUser),
      correctAnswer: q.correctAnswer,
      correctAnswerDisplay: formatQuestionAnswerDisplay(q, q.correctAnswer),
      status,
      explanation: q.explanation,
      subjectId: q.subjectId,
      chapterTitle: q.chapterTitle || 'General Concept',
      topic: q.tags?.[0] || q.chapterTitle || formatSubjectTitle(q.subjectId),
      marksObtained,
      maxMarks: qMarks,
    };
  });

  const subjectBreakdown: SubjectQuizBreakdown[] = Array.from(subjectAcc.entries()).map(([subjectId, b]) => {
    const attempted = b.correct + b.incorrect;
    return {
      subjectId,
      subjectLabel: formatSubjectTitle(subjectId),
      total: b.total,
      correct: b.correct,
      incorrect: b.incorrect,
      unattempted: b.unattempted,
      accuracyPct: attempted > 0 ? Math.round((b.correct / attempted) * 100) : 0,
      marksObtained: Math.max(0, Math.round(b.marksObtained * 100) / 100),
      maxMarks: b.maxMarks,
    };
  });

  const priorPcts = previousAttempts.map((a) =>
    typeof a.percentage === 'number'
      ? a.percentage
      : a.totalMarks > 0
      ? Math.max(0, Math.min(100, Math.round((a.score / a.totalMarks) * 100)))
      : Math.round(a.accuracy || 0)
  );
  const previousPercentage = priorPcts.length > 0 ? priorPcts[0] : null;
  const averagePreviousPercentage =
    priorPcts.length > 0 ? Math.round(priorPcts.reduce((s, v) => s + v, 0) / priorPcts.length) : null;
  const bestPercentage = Math.max(scoreResult.percentage, ...priorPcts);
  const deltaPercentage = previousPercentage !== null ? scoreResult.percentage - previousPercentage : null;

  const recentPrior = previousAttempts.slice(0, 4).reverse().map((a, idx) => ({
    label: `Try ${idx + 1}`,
    percentage:
      typeof a.percentage === 'number'
        ? a.percentage
        : a.totalMarks > 0
        ? Math.round((a.score / a.totalMarks) * 100)
        : Math.round(a.accuracy || 0),
    isCurrent: false,
  }));

  return {
    scoreResult,
    timeTakenSeconds,
    reviews,
    subjectBreakdown,
    previousComparison: {
      previousPercentage,
      deltaPercentage,
      averagePreviousPercentage,
      bestPercentage,
      recentSeries: [
        ...recentPrior,
        { label: 'Current', percentage: scoreResult.percentage, isCurrent: true },
      ],
    },
  };
}


/**
 * Solves quadratic equation ax^2 + bx + c = 0
 */
export function solveQuadratic(a: number, b: number, c: number): {
  discriminant: number;
  rootType: 'real_distinct' | 'real_equal' | 'complex';
  roots: [string, string];
  vertex: { x: number; y: number };
  steps: string[];
} {
  if (a === 0) {
    throw new Error('Coefficient "a" cannot be 0 in a quadratic equation.');
  }

  const d = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vy = c - (b * b) / (4 * a);

  const steps: string[] = [
    `Standard Form: ${a}x² + (${b})x + (${c}) = 0`,
    `Discriminant D = b² - 4ac = (${b})² - 4(${a})(${c}) = ${d}`,
  ];

  if (d > 0) {
    const r1 = (-b + Math.sqrt(d)) / (2 * a);
    const r2 = (-b - Math.sqrt(d)) / (2 * a);
    steps.push(`Since D > 0, roots are real and distinct.`);
    steps.push(`x₁ = (-(${b}) + √${d}) / (2·${a}) = ${r1.toFixed(3)}`);
    steps.push(`x₂ = (-(${b}) - √${d}) / (2·${a}) = ${r2.toFixed(3)}`);
    return {
      discriminant: d,
      rootType: 'real_distinct',
      roots: [r1.toFixed(3), r2.toFixed(3)],
      vertex: { x: vx, y: vy },
      steps,
    };
  } else if (d === 0) {
    const r = -b / (2 * a);
    steps.push(`Since D = 0, roots are real and equal.`);
    steps.push(`x = -b / (2a) = ${r.toFixed(3)}`);
    return {
      discriminant: 0,
      rootType: 'real_equal',
      roots: [r.toFixed(3), r.toFixed(3)],
      vertex: { x: vx, y: vy },
      steps,
    };
  } else {
    const realPart = (-b / (2 * a)).toFixed(3);
    const imagPart = (Math.sqrt(-d) / (2 * a)).toFixed(3);
    steps.push(`Since D < 0, roots are complex conjugates.`);
    steps.push(`x₁ = ${realPart} + ${imagPart}i`);
    steps.push(`x₂ = ${realPart} - ${imagPart}i`);
    return {
      discriminant: d,
      rootType: 'complex',
      roots: [`${realPart} + ${imagPart}i`, `${realPart} - ${imagPart}i`],
      vertex: { x: vx, y: vy },
      steps,
    };
  }
}

/**
 * Physics: Projectile motion calculations
 */
export function calculateProjectileMotion(
  velocity: number, // m/s
  angleDeg: number, // degrees
  gravity: number = 9.8 // m/s^2
): {
  timeOfFlight: number;
  maxHeight: number;
  range: number;
  trajectoryPoints: Array<{ x: number; y: number }>;
} {
  const rad = (angleDeg * Math.PI) / 180;
  const vx = velocity * Math.cos(rad);
  const vy = velocity * Math.sin(rad);

  const timeOfFlight = (2 * vy) / gravity;
  const maxHeight = (vy * vy) / (2 * gravity);
  const range = (velocity * velocity * Math.sin(2 * rad)) / gravity;

  const points: Array<{ x: number; y: number }> = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * timeOfFlight;
    const x = vx * t;
    const y = Math.max(0, vy * t - 0.5 * gravity * t * t);
    points.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }

  return {
    timeOfFlight: Number(timeOfFlight.toFixed(2)),
    maxHeight: Number(maxHeight.toFixed(2)),
    range: Number(range.toFixed(2)),
    trajectoryPoints: points,
  };
}

/**
 * Chemistry: Molecular weight calculator for simple standard chemical formulas
 * e.g., H2O, CO2, H2SO4, NaCl, C6H12O6
 */
const ATOMIC_WEIGHTS: Record<string, number> = {
  H: 1.008,
  He: 4.003,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  Na: 22.99,
  Mg: 24.305,
  Al: 26.982,
  Si: 28.085,
  P: 30.974,
  S: 32.06,
  Cl: 35.45,
  K: 39.098,
  Ca: 40.078,
  Fe: 55.845,
  Cu: 63.546,
  Zn: 65.38,
  Ag: 107.868,
  Ba: 137.327,
  Au: 196.967,
  Pb: 207.2,
};

export function calculateMolecularWeight(formula: string): {
  weight: number;
  breakdown: Record<string, { count: number; weight: number }>;
} {
  const regex = /([A-Z][a-z]*)(\d*)/g;
  let match;
  let totalWeight = 0;
  const breakdown: Record<string, { count: number; weight: number }> = {};

  while ((match = regex.exec(formula)) !== null) {
    const element = match[1];
    const count = match[2] ? parseInt(match[2], 10) : 1;
    const elementWeight = ATOMIC_WEIGHTS[element] || 0;

    if (elementWeight === 0) {
      continue;
    }

    const subTotal = elementWeight * count;
    totalWeight += subTotal;

    if (!breakdown[element]) {
      breakdown[element] = { count: 0, weight: 0 };
    }
    breakdown[element].count += count;
    breakdown[element].weight += subTotal;
  }

  return {
    weight: Number(totalWeight.toFixed(3)),
    breakdown,
  };
}

export type AngleMode = 'DEG' | 'RAD';

type CalcToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | 'mod' }
  | { type: 'postfix'; value: '!' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'bar' };

const CALC_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'log',
  'ln',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
]);

const CALC_CONSTANTS = new Set(['pi', 'e', 'ans']);

function cleanFloatingNoise(value: number): number {
  if (!Number.isFinite(value)) return value;
  if (Math.abs(value) < 1e-12) return 0;
  if (Math.abs(value) >= 1e-9 && Math.abs(value) < 1e12) {
    const rounded = Number(value.toPrecision(12));
    return Object.is(rounded, -0) ? 0 : rounded;
  }
  return Object.is(value, -0) ? 0 : value;
}

function preprocessScientificExpression(raw: string): string {
  return raw
    .trim()
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/∛/g, 'cbrt')
    .replace(/sin⁻¹/gi, 'asin')
    .replace(/cos⁻¹/gi, 'acos')
    .replace(/tan⁻¹/gi, 'atan')
    .replace(/arcsin/gi, 'asin')
    .replace(/arccos/gi, 'acos')
    .replace(/arctan/gi, 'atan')
    .replace(/sin\^-1/gi, 'asin')
    .replace(/cos\^-1/gi, 'acos')
    .replace(/tan\^-1/gi, 'atan')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/°/g, '');
}

function tokenizeScientificExpression(expr: string): CalcToken[] {
  const s = preprocessScientificExpression(expr);
  if (!s) {
    throw new Error('Enter an expression to calculate.');
  }

  const rawTokens: CalcToken[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Number (integer, decimal, optional scientific notation e.g. 1.5e-4)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < s.length && /[0-9]/.test(s[i + 1]))) {
      const rest = s.slice(i);
      const numMatch = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      if (!numMatch) {
        throw new Error(`Invalid number near "${rest.slice(0, 8)}"`);
      }
      const val = Number(numMatch[0]);
      if (!Number.isFinite(val)) {
        throw new Error('Number overflow in expression.');
      }
      rawTokens.push({ type: 'number', value: val });
      i += numMatch[0].length;
      continue;
    }

    // Identifier (function, constant, or 'mod')
    if (/[a-zA-Z]/.test(ch)) {
      let end = i + 1;
      while (end < s.length && /[a-zA-Z0-9]/.test(s[end])) end++;
      const ident = s.slice(i, end).toLowerCase();
      if (ident === 'mod') {
        rawTokens.push({ type: 'op', value: 'mod' });
      } else if (CALC_FUNCTIONS.has(ident) || CALC_CONSTANTS.has(ident)) {
        rawTokens.push({ type: 'ident', value: ident });
      } else {
        throw new Error(`Unknown function or symbol "${s.slice(i, end)}".`);
      }
      i = end;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      rawTokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '!' || ch === '%') {
      rawTokens.push({ type: 'postfix', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === '|') {
      rawTokens.push({ type: 'bar' });
      i++;
      continue;
    }

    throw new Error(`Unsupported character "${ch}" in expression.`);
  }

  // Insert implicit multiplication tokens where appropriate (e.g. 2pi, 2(3+4), (2)(3), 2sin(30))
  const finalTokens: CalcToken[] = [];
  let openBars = 0;

  for (let k = 0; k < rawTokens.length; k++) {
    const curr = rawTokens[k];
    const prev = finalTokens[finalTokens.length - 1];

    const isCurrClosingBar = curr.type === 'bar' && openBars > 0;
    const isCurrOpeningBar = curr.type === 'bar' && !isCurrClosingBar;

    if (prev) {
      const prevEndsOperand =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        prev.type === 'postfix' ||
        (prev.type === 'ident' && CALC_CONSTANTS.has(prev.value)) ||
        (prev.type === 'bar' && openBars === 0 && prevEndsClosingBarCheck(finalTokens));

      const currStartsOperand =
        curr.type === 'number' ||
        curr.type === 'lparen' ||
        isCurrOpeningBar ||
        curr.type === 'ident';

      if (prevEndsOperand && currStartsOperand) {
        finalTokens.push({ type: 'op', value: '*' });
      }
    }

    if (curr.type === 'bar') {
      if (isCurrClosingBar) {
        openBars--;
      } else {
        openBars++;
      }
    }
    finalTokens.push(curr);
  }

  return finalTokens;
}

function prevEndsClosingBarCheck(tokens: CalcToken[]): boolean {
  // Count bars in tokens emitted so far to know whether the last bar closed an abs block
  let depth = 0;
  for (const t of tokens) {
    if (t.type === 'bar') {
      depth = depth > 0 ? depth - 1 : depth + 1;
    }
  }
  return tokens[tokens.length - 1]?.type === 'bar' && depth === 0;
}

function evalTrigDeg(fn: 'sin' | 'cos' | 'tan', deg: number): number {
  const norm = ((deg % 360) + 360) % 360;
  const eps = 1e-11;
  const near = (a: number, b: number) => Math.abs(a - b) < eps;

  if (fn === 'sin') {
    if (near(norm, 0) || near(norm, 180) || near(norm, 360)) return 0;
    if (near(norm, 30) || near(norm, 150)) return 0.5;
    if (near(norm, 90)) return 1;
    if (near(norm, 210) || near(norm, 330)) return -0.5;
    if (near(norm, 270)) return -1;
    return cleanFloatingNoise(Math.sin((deg * Math.PI) / 180));
  }

  if (fn === 'cos') {
    if (near(norm, 90) || near(norm, 270)) return 0;
    if (near(norm, 60) || near(norm, 300)) return 0.5;
    if (near(norm, 0) || near(norm, 360)) return 1;
    if (near(norm, 120) || near(norm, 240)) return -0.5;
    if (near(norm, 180)) return -1;
    return cleanFloatingNoise(Math.cos((deg * Math.PI) / 180));
  }

  // tan
  if (near(norm, 90) || near(norm, 270)) {
    throw new Error('Undefined trigonometric value: tan is undefined at 90° and 270°.');
  }
  if (near(norm, 0) || near(norm, 180) || near(norm, 360)) return 0;
  if (near(norm, 45) || near(norm, 225)) return 1;
  if (near(norm, 135) || near(norm, 315)) return -1;
  return cleanFloatingNoise(Math.tan((deg * Math.PI) / 180));
}

function evalTrigRad(fn: 'sin' | 'cos' | 'tan', rad: number): number {
  if (fn === 'sin') {
    return cleanFloatingNoise(Math.sin(rad));
  }
  if (fn === 'cos') {
    return cleanFloatingNoise(Math.cos(rad));
  }
  if (Math.abs(Math.cos(rad)) < 1e-12) {
    throw new Error('Undefined trigonometric value: tan is undefined at odd multiples of π/2.');
  }
  return cleanFloatingNoise(Math.tan(rad));
}

function computeFactorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-12) {
    throw new Error('Factorial error: x! requires a non-negative integer.');
  }
  const intVal = Math.round(n);
  if (intVal > 170) {
    throw new Error('Factorial overflow: maximum supported input is 170!');
  }
  let res = 1;
  for (let i = 2; i <= intVal; i++) {
    res *= i;
  }
  return res;
}

export function evaluateScientificExpression(
  expr: string,
  angleMode: AngleMode = 'DEG',
  prevAns: number = 0
): number {
  const tokens = tokenizeScientificExpression(expr);
  let pos = 0;
  let absDepth = 0;

  const peek = (): CalcToken | undefined => tokens[pos];
  const consume = (): CalcToken => tokens[pos++];

  const applyFunction = (fnName: string, arg: number): number => {
    switch (fnName) {
      case 'sin':
      case 'cos':
      case 'tan':
        return angleMode === 'DEG' ? evalTrigDeg(fnName, arg) : evalTrigRad(fnName, arg);
      case 'asin': {
        if (arg < -1 || arg > 1) {
          throw new Error('Domain error: sin⁻¹(x) requires -1 ≤ x ≤ 1.');
        }
        const rad = Math.asin(arg);
        return cleanFloatingNoise(angleMode === 'DEG' ? (rad * 180) / Math.PI : rad);
      }
      case 'acos': {
        if (arg < -1 || arg > 1) {
          throw new Error('Domain error: cos⁻¹(x) requires -1 ≤ x ≤ 1.');
        }
        const rad = Math.acos(arg);
        return cleanFloatingNoise(angleMode === 'DEG' ? (rad * 180) / Math.PI : rad);
      }
      case 'atan': {
        const rad = Math.atan(arg);
        return cleanFloatingNoise(angleMode === 'DEG' ? (rad * 180) / Math.PI : rad);
      }
      case 'log': {
        if (arg <= 0) {
          throw new Error('Logarithm error: log(x) is undefined for x ≤ 0.');
        }
        return cleanFloatingNoise(Math.log10(arg));
      }
      case 'ln': {
        if (arg <= 0) {
          throw new Error('Logarithm error: ln(x) is undefined for x ≤ 0.');
        }
        return cleanFloatingNoise(Math.log(arg));
      }
      case 'sqrt': {
        if (arg < 0) {
          throw new Error('Domain error: square root of a negative number is not real.');
        }
        return cleanFloatingNoise(Math.sqrt(arg));
      }
      case 'cbrt':
        return cleanFloatingNoise(Math.cbrt(arg));
      case 'abs':
        return cleanFloatingNoise(Math.abs(arg));
      case 'exp': {
        const val = Math.exp(arg);
        if (!Number.isFinite(val)) {
          throw new Error('Overflow: eˣ exceeded numeric range.');
        }
        return cleanFloatingNoise(val);
      }
      default:
        throw new Error(`Unsupported function "${fnName}".`);
    }
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        consume();
        const right = parseMulDiv();
        left = t.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parseUnary();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && (t.value === '*' || t.value === '/' || t.value === 'mod')) {
        consume();
        const right = parseUnary();
        if (t.value === '*') {
          left = left * right;
        } else if (t.value === '/') {
          if (Math.abs(right) === 0) {
            throw new Error('Division by zero is undefined.');
          }
          left = left / right;
        } else {
          if (Math.abs(right) === 0) {
            throw new Error('Modulus error: cannot divide by zero.');
          }
          left = left % right;
        }
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (): number => {
    const t = peek();
    if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
      consume();
      const val = parseUnary();
      return t.value === '-' ? -val : val;
    }
    return parsePower();
  };

  const parsePower = (): number => {
    const base = parsePostfix();
    const t = peek();
    if (t?.type === 'op' && t.value === '^') {
      consume();
      const exp = parseUnary();
      if (base === 0 && exp < 0) {
        throw new Error('Division by zero: 0 raised to a negative power is undefined.');
      }
      if (base < 0 && Math.abs(exp - Math.round(exp)) > 1e-12) {
        throw new Error('Domain error: negative base with non-integer exponent is not real.');
      }
      const powered = Math.pow(base, exp);
      if (!Number.isFinite(powered)) {
        throw new Error('Exponent overflow: result is too large.');
      }
      return powered;
    }
    return base;
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (true) {
      const t = peek();
      if (t?.type === 'postfix') {
        consume();
        if (t.value === '!') {
          val = computeFactorial(val);
        } else {
          val = cleanFloatingNoise(val / 100);
        }
      } else {
        break;
      }
    }
    return val;
  };

  const parsePrimary = (): number => {
    const t = peek();
    if (!t) {
      throw new Error('Unexpected end of expression.');
    }

    if (t.type === 'number') {
      consume();
      return t.value;
    }

    if (t.type === 'ident') {
      consume();
      if (t.value === 'pi') return Math.PI;
      if (t.value === 'e') return Math.E;
      if (t.value === 'ans') return Number.isFinite(prevAns) ? prevAns : 0;

      if (CALC_FUNCTIONS.has(t.value)) {
        if (peek()?.type === 'lparen') {
          consume();
          if (peek()?.type === 'rparen') {
            throw new Error(`Function ${t.value}() requires an argument.`);
          }
          const arg = parseAddSub();
          if (peek()?.type !== 'rparen') {
            throw new Error(`Missing closing parenthesis ")" for ${t.value}(...).`);
          }
          consume();
          return applyFunction(t.value, arg);
        }
        // Allow shorthand like "sin 30" or "√9"
        const arg = parseUnary();
        return applyFunction(t.value, arg);
      }
    }

    if (t.type === 'lparen') {
      consume();
      if (peek()?.type === 'rparen') {
        throw new Error('Empty parentheses "()" are invalid.');
      }
      const val = parseAddSub();
      if (peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")".');
      }
      consume();
      return val;
    }

    if (t.type === 'bar') {
      consume();
      absDepth++;
      const val = parseAddSub();
      if (peek()?.type !== 'bar') {
        throw new Error('Missing closing absolute value bar "|".');
      }
      consume();
      absDepth--;
      return cleanFloatingNoise(Math.abs(val));
    }

    throw new Error('Invalid syntax in expression.');
  };

  const result = parseAddSub();
  if (pos < tokens.length || absDepth !== 0) {
    const leftover = tokens[pos];
    if (leftover?.type === 'rparen') {
      throw new Error('Unexpected closing parenthesis ")".');
    }
    throw new Error('Invalid mathematical expression syntax.');
  }

  if (typeof result !== 'number' || Number.isNaN(result) || !Number.isFinite(result)) {
    throw new Error('Mathematical computation resulted in an undefined value.');
  }
  return cleanFloatingNoise(result);
}

export function formatCalculatorResult(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  const cleaned = cleanFloatingNoise(value);
  if (cleaned === 0) return '0';
  const absVal = Math.abs(cleaned);
  if (absVal >= 1e12 || absVal < 1e-9) {
    return cleaned.toExponential(8).replace(/\.?0+(e[+-]?\d+)$/, '$1');
  }
  return String(Number(cleaned.toPrecision(10)));
}

/**
 * Evaluates standard and scientific mathematical expressions safely.
 */
export function evaluateSafeMath(
  expr: string,
  angleMode: AngleMode = 'RAD',
  prevAns: number = 0
): number {
  return evaluateScientificExpression(expr, angleMode, prevAns);
}

/* ============================================================================
 * 2D Grapher Safe Compiler (supports variable x without eval/new Function)
 * ========================================================================== */

type GraphToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'bar' };

type GraphNode = (x: number) => number;

const GRAPH_FUNCTIONS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'cbrt', 'abs', 'log', 'ln', 'exp']);
const GRAPH_CONSTANTS = new Set(['x', 'pi', 'e']);

export function compileSafeGraphExpression(rawExpr: string): { fn?: (x: number) => number; error?: string } {
  const s = preprocessScientificExpression(rawExpr);
  if (!s) {
    return { error: 'Enter a mathematical expression in terms of x (e.g. sin(x), x^2 - 3).' };
  }

  try {
    const rawTokens: GraphToken[] = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < s.length && /[0-9]/.test(s[i + 1]))) {
        const rest = s.slice(i);
        const numMatch = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        if (!numMatch) throw new Error(`Invalid number near "${rest.slice(0, 8)}".`);
        const val = Number(numMatch[0]);
        if (!Number.isFinite(val)) throw new Error('Number overflow in graph expression.');
        rawTokens.push({ type: 'number', value: val });
        i += numMatch[0].length;
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let end = i + 1;
        while (end < s.length && /[a-zA-Z0-9]/.test(s[end])) end++;
        const ident = s.slice(i, end).toLowerCase();
        if (GRAPH_FUNCTIONS.has(ident) || GRAPH_CONSTANTS.has(ident)) {
          rawTokens.push({ type: 'ident', value: ident });
        } else {
          throw new Error(`Unknown symbol "${s.slice(i, end)}". Use x, numbers, +, -, *, /, ^, sin, cos, tan, sqrt, abs, log, ln, exp.`);
        }
        i = end;
        continue;
      }

      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        rawTokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      if (ch === '(') {
        rawTokens.push({ type: 'lparen' });
        i++;
        continue;
      }
      if (ch === ')') {
        rawTokens.push({ type: 'rparen' });
        i++;
        continue;
      }
      if (ch === '|') {
        rawTokens.push({ type: 'bar' });
        i++;
        continue;
      }

      throw new Error(`Unsupported character "${ch}" in graph expression.`);
    }

    // Insert implicit multiplication (e.g. 2x, 2sin(x), (x+1)(x-1))
    const tokens: GraphToken[] = [];
    let openBars = 0;

    for (const curr of rawTokens) {
      const prev = tokens[tokens.length - 1];
      const isCurrClosingBar = curr.type === 'bar' && openBars > 0;
      const isCurrOpeningBar = curr.type === 'bar' && !isCurrClosingBar;

      if (prev) {
        let prevClosedBar = false;
        if (prev.type === 'bar') {
          let depth = 0;
          for (const tok of tokens) {
            if (tok.type === 'bar') depth = depth > 0 ? depth - 1 : depth + 1;
          }
          prevClosedBar = depth === 0;
        }
        const prevEndsOperand =
          prev.type === 'number' ||
          prev.type === 'rparen' ||
          (prev.type === 'ident' && GRAPH_CONSTANTS.has(prev.value)) ||
          prevClosedBar;

        const currStartsOperand =
          curr.type === 'number' ||
          curr.type === 'lparen' ||
          isCurrOpeningBar ||
          curr.type === 'ident';

        if (prevEndsOperand && currStartsOperand) {
          tokens.push({ type: 'op', value: '*' });
        }
      }

      if (curr.type === 'bar') {
        if (isCurrClosingBar) openBars--;
        else openBars++;
      }
      tokens.push(curr);
    }

    let pos = 0;
    let absDepth = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const buildFunctionNode = (name: string, argNode: GraphNode): GraphNode => {
      switch (name) {
        case 'sin':
          return (x) => Math.sin(argNode(x));
        case 'cos':
          return (x) => Math.cos(argNode(x));
        case 'tan':
          return (x) => {
            const v = argNode(x);
            const c = Math.cos(v);
            if (Math.abs(c) < 1e-4) return NaN;
            return Math.tan(v);
          };
        case 'asin':
          return (x) => Math.asin(argNode(x));
        case 'acos':
          return (x) => Math.acos(argNode(x));
        case 'atan':
          return (x) => Math.atan(argNode(x));
        case 'sqrt':
          return (x) => {
            const v = argNode(x);
            return v < 0 ? NaN : Math.sqrt(v);
          };
        case 'cbrt':
          return (x) => Math.cbrt(argNode(x));
        case 'abs':
          return (x) => Math.abs(argNode(x));
        case 'log':
          return (x) => {
            const v = argNode(x);
            return v <= 0 ? NaN : Math.log10(v);
          };
        case 'ln':
          return (x) => {
            const v = argNode(x);
            return v <= 0 ? NaN : Math.log(v);
          };
        case 'exp':
          return (x) => Math.exp(argNode(x));
        default:
          throw new Error(`Unsupported function "${name}".`);
      }
    };

    const parseAddSub = (): GraphNode => {
      let left = parseMulDiv();
      while (true) {
        const t = peek();
        if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
          consume();
          const right = parseMulDiv();
          const prevLeft = left;
          left = t.value === '+' ? (x) => prevLeft(x) + right(x) : (x) => prevLeft(x) - right(x);
        } else {
          break;
        }
      }
      return left;
    };

    const parseMulDiv = (): GraphNode => {
      let left = parseUnary();
      while (true) {
        const t = peek();
        if (t?.type === 'op' && (t.value === '*' || t.value === '/')) {
          consume();
          const right = parseUnary();
          const prevLeft = left;
          left =
            t.value === '*'
              ? (x) => prevLeft(x) * right(x)
              : (x) => {
                  const denom = right(x);
                  return Math.abs(denom) < 1e-12 ? NaN : prevLeft(x) / denom;
                };
        } else {
          break;
        }
      }
      return left;
    };

    const parseUnary = (): GraphNode => {
      const t = peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        consume();
        const inner = parseUnary();
        return t.value === '-' ? (x) => -inner(x) : inner;
      }
      return parsePower();
    };

    const parsePower = (): GraphNode => {
      const base = parsePrimary();
      const t = peek();
      if (t?.type === 'op' && t.value === '^') {
        consume();
        const exp = parseUnary();
        return (x) => Math.pow(base(x), exp(x));
      }
      return base;
    };

    const parsePrimary = (): GraphNode => {
      const t = peek();
      if (!t) throw new Error('Incomplete expression.');

      if (t.type === 'number') {
        consume();
        const val = t.value;
        return () => val;
      }

      if (t.type === 'ident') {
        consume();
        if (t.value === 'x') return (x) => x;
        if (t.value === 'pi') return () => Math.PI;
        if (t.value === 'e') return () => Math.E;
        if (GRAPH_FUNCTIONS.has(t.value)) {
          if (peek()?.type !== 'lparen') {
            throw new Error(`Add parentheses after ${t.value}, e.g. ${t.value}(x).`);
          }
          consume();
          if (peek()?.type === 'rparen') {
            throw new Error(`Function ${t.value}() needs an argument such as ${t.value}(x).`);
          }
          const arg = parseAddSub();
          if (peek()?.type !== 'rparen') {
            throw new Error(`Missing ")" after ${t.value}(...).`);
          }
          consume();
          return buildFunctionNode(t.value, arg);
        }
      }

      if (t.type === 'lparen') {
        consume();
        if (peek()?.type === 'rparen') throw new Error('Empty parentheses "()" are invalid.');
        const inner = parseAddSub();
        if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis ")".');
        consume();
        return inner;
      }

      if (t.type === 'bar') {
        consume();
        absDepth++;
        const inner = parseAddSub();
        if (peek()?.type !== 'bar') throw new Error('Missing closing "|".');
        consume();
        absDepth--;
        return (x) => Math.abs(inner(x));
      }

      throw new Error('Unexpected syntax in expression.');
    };

    const fn = parseAddSub();
    if (pos < tokens.length || absDepth !== 0) {
      throw new Error('Unexpected trailing token or mismatched parenthesis.');
    }

    return { fn };
  } catch (err: any) {
    return { error: err?.message || 'Invalid expression syntax.' };
  }
}

/* ============================================================================
 * Linear & Simultaneous Linear Equation Solvers
 * ========================================================================== */

export function solveLinearEquation(
  a: number,
  b: number,
  c: number
): {
  status: 'unique' | 'infinite' | 'no_solution';
  x?: number;
  formatted: string;
  steps: string[];
} {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    throw new Error('Please enter valid finite numbers for a, b, and c.');
  }

  const steps: string[] = [
    `Equation: (${a})x + (${b}) = ${c}`,
    `Isolate x term: (${a})x = ${c} - (${b}) = ${cleanFloatingNoise(c - b)}`,
  ];

  if (Math.abs(a) < 1e-12) {
    if (Math.abs(c - b) < 1e-12) {
      steps.push('Both sides reduce to 0 = 0, so every real number satisfies the equation.');
      return {
        status: 'infinite',
        formatted: 'Infinitely many solutions (all real x)',
        steps,
      };
    }
    steps.push(`Left side is 0 while right side is ${cleanFloatingNoise(c - b)}, which is impossible.`);
    return {
      status: 'no_solution',
      formatted: 'No solution (inconsistent equation)',
      steps,
    };
  }

  const x = cleanFloatingNoise((c - b) / a);
  steps.push(`Divide both sides by ${a}: x = ${cleanFloatingNoise(c - b)} / ${a} = ${formatCalculatorResult(x)}`);
  return {
    status: 'unique',
    x,
    formatted: `x = ${formatCalculatorResult(x)}`,
    steps,
  };
}

export function solveLinearSystem2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): {
  status: 'unique' | 'infinite' | 'no_solution';
  x?: number;
  y?: number;
  determinant: number;
  dx: number;
  dy: number;
  formatted: string;
  steps: string[];
} {
  const vals = [a1, b1, c1, a2, b2, c2];
  if (vals.some((v) => !Number.isFinite(v))) {
    throw new Error('All six coefficients must be valid numbers.');
  }

  const determinant = cleanFloatingNoise(a1 * b2 - a2 * b1);
  const dx = cleanFloatingNoise(c1 * b2 - c2 * b1);
  const dy = cleanFloatingNoise(a1 * c2 - a2 * c1);

  const steps: string[] = [
    `System: (${a1})x + (${b1})y = ${c1}  and  (${a2})x + (${b2})y = ${c2}`,
    `Determinant Δ = a₁b₂ - a₂b₁ = (${a1})(${b2}) - (${a2})(${b1}) = ${determinant}`,
    `Δx = c₁b₂ - c₂b₁ = (${c1})(${b2}) - (${c2})(${b1}) = ${dx}`,
    `Δy = a₁c₂ - a₂c₁ = (${a1})(${c2}) - (${a2})(${c1}) = ${dy}`,
  ];

  if (Math.abs(determinant) < 1e-12) {
    if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) {
      steps.push('Since Δ = 0, Δx = 0, and Δy = 0, the lines are coincident.');
      return {
        status: 'infinite',
        determinant: 0,
        dx: 0,
        dy: 0,
        formatted: 'Infinitely many solutions (coincident lines)',
        steps,
      };
    }
    steps.push('Since Δ = 0 while Δx or Δy is non-zero, the lines are parallel and never intersect.');
    return {
      status: 'no_solution',
      determinant: 0,
      dx,
      dy,
      formatted: 'No solution (parallel lines)',
      steps,
    };
  }

  const x = cleanFloatingNoise(dx / determinant);
  const y = cleanFloatingNoise(dy / determinant);
  steps.push(`x = Δx / Δ = ${dx} / ${determinant} = ${formatCalculatorResult(x)}`);
  steps.push(`y = Δy / Δ = ${dy} / ${determinant} = ${formatCalculatorResult(y)}`);

  return {
    status: 'unique',
    x,
    y,
    determinant,
    dx,
    dy,
    formatted: `(x, y) = (${formatCalculatorResult(x)}, ${formatCalculatorResult(y)})`,
    steps,
  };
}

/* ============================================================================
 * Geometry & Mensuration Calculator
 * ========================================================================== */

export type GeometryShape =
  | 'circle'
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'cube'
  | 'cuboid'
  | 'cylinder'
  | 'cone'
  | 'sphere';

export interface GeometryResult {
  shape: GeometryShape;
  is3D: boolean;
  area?: number;
  perimeter?: number;
  lateralSurfaceArea?: number;
  totalSurfaceArea?: number;
  volume?: number;
  slantHeight?: number;
  diagonal?: number;
  summaryMetrics: Array<{ label: string; value: string; formula: string }>;
  steps: string[];
}

function assertPositive(value: number | undefined, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be greater than 0.`);
  }
  return value;
}

export function calculateGeometryShape(
  shape: GeometryShape,
  dims: {
    radius?: number;
    side?: number;
    length?: number;
    width?: number;
    height?: number;
    base?: number;
  }
): GeometryResult {
  switch (shape) {
    case 'circle': {
      const r = assertPositive(dims.radius, 'Radius');
      const area = cleanFloatingNoise(Math.PI * r * r);
      const circumference = cleanFloatingNoise(2 * Math.PI * r);
      return {
        shape,
        is3D: false,
        area,
        perimeter: circumference,
        summaryMetrics: [
          { label: 'Area', value: formatCalculatorResult(area), formula: 'πr²' },
          { label: 'Circumference', value: formatCalculatorResult(circumference), formula: '2πr' },
          { label: 'Diameter', value: formatCalculatorResult(2 * r), formula: '2r' },
        ],
        steps: [
          `Radius r = ${r}`,
          `Area = π × (${r})² = ${formatCalculatorResult(area)} sq. units`,
          `Circumference = 2 × π × ${r} = ${formatCalculatorResult(circumference)} units`,
        ],
      };
    }
    case 'square': {
      const a = assertPositive(dims.side, 'Side length');
      const area = cleanFloatingNoise(a * a);
      const perimeter = cleanFloatingNoise(4 * a);
      const diagonal = cleanFloatingNoise(a * Math.SQRT2);
      return {
        shape,
        is3D: false,
        area,
        perimeter,
        diagonal,
        summaryMetrics: [
          { label: 'Area', value: formatCalculatorResult(area), formula: 'a²' },
          { label: 'Perimeter', value: formatCalculatorResult(perimeter), formula: '4a' },
          { label: 'Diagonal', value: formatCalculatorResult(diagonal), formula: 'a√2' },
        ],
        steps: [
          `Side a = ${a}`,
          `Area = ${a}² = ${formatCalculatorResult(area)} sq. units`,
          `Perimeter = 4 × ${a} = ${formatCalculatorResult(perimeter)} units`,
        ],
      };
    }
    case 'rectangle': {
      const l = assertPositive(dims.length, 'Length');
      const w = assertPositive(dims.width, 'Width');
      const area = cleanFloatingNoise(l * w);
      const perimeter = cleanFloatingNoise(2 * (l + w));
      const diagonal = cleanFloatingNoise(Math.hypot(l, w));
      return {
        shape,
        is3D: false,
        area,
        perimeter,
        diagonal,
        summaryMetrics: [
          { label: 'Area', value: formatCalculatorResult(area), formula: 'l × w' },
          { label: 'Perimeter', value: formatCalculatorResult(perimeter), formula: '2(l + w)' },
          { label: 'Diagonal', value: formatCalculatorResult(diagonal), formula: '√(l² + w²)' },
        ],
        steps: [
          `Length l = ${l}, Width w = ${w}`,
          `Area = ${l} × ${w} = ${formatCalculatorResult(area)} sq. units`,
          `Perimeter = 2 × (${l} + ${w}) = ${formatCalculatorResult(perimeter)} units`,
        ],
      };
    }
    case 'triangle': {
      const b = assertPositive(dims.base, 'Base');
      const h = assertPositive(dims.height, 'Height');
      const area = cleanFloatingNoise(0.5 * b * h);
      const rightHyp = cleanFloatingNoise(Math.hypot(b, h));
      return {
        shape,
        is3D: false,
        area,
        summaryMetrics: [
          { label: 'Area', value: formatCalculatorResult(area), formula: '½ × base × height' },
          { label: 'Right-Triangle Hypotenuse', value: formatCalculatorResult(rightHyp), formula: '√(b² + h²)' },
          { label: 'Right-Triangle Perimeter', value: formatCalculatorResult(b + h + rightHyp), formula: 'b + h + √(b²+h²)' },
        ],
        steps: [
          `Base b = ${b}, Height h = ${h}`,
          `Area = ½ × ${b} × ${h} = ${formatCalculatorResult(area)} sq. units`,
          `If right-angled: Hypotenuse = √(${b}² + ${h}²) = ${formatCalculatorResult(rightHyp)} units`,
        ],
      };
    }
    case 'cube': {
      const a = assertPositive(dims.side, 'Side length');
      const volume = cleanFloatingNoise(a * a * a);
      const lateralSurfaceArea = cleanFloatingNoise(4 * a * a);
      const totalSurfaceArea = cleanFloatingNoise(6 * a * a);
      return {
        shape,
        is3D: true,
        volume,
        lateralSurfaceArea,
        totalSurfaceArea,
        summaryMetrics: [
          { label: 'Volume', value: formatCalculatorResult(volume), formula: 'a³' },
          { label: 'Total Surface Area', value: formatCalculatorResult(totalSurfaceArea), formula: '6a²' },
          { label: 'Lateral Surface Area', value: formatCalculatorResult(lateralSurfaceArea), formula: '4a²' },
        ],
        steps: [
          `Edge a = ${a}`,
          `Volume = ${a}³ = ${formatCalculatorResult(volume)} cu. units`,
          `Total Surface Area = 6 × ${a}² = ${formatCalculatorResult(totalSurfaceArea)} sq. units`,
        ],
      };
    }
    case 'cuboid': {
      const l = assertPositive(dims.length, 'Length');
      const w = assertPositive(dims.width, 'Width');
      const h = assertPositive(dims.height, 'Height');
      const volume = cleanFloatingNoise(l * w * h);
      const lateralSurfaceArea = cleanFloatingNoise(2 * h * (l + w));
      const totalSurfaceArea = cleanFloatingNoise(2 * (l * w + w * h + h * l));
      return {
        shape,
        is3D: true,
        volume,
        lateralSurfaceArea,
        totalSurfaceArea,
        summaryMetrics: [
          { label: 'Volume', value: formatCalculatorResult(volume), formula: 'l × w × h' },
          { label: 'Total Surface Area', value: formatCalculatorResult(totalSurfaceArea), formula: '2(lw + wh + hl)' },
          { label: 'Lateral Surface Area', value: formatCalculatorResult(lateralSurfaceArea), formula: '2h(l + w)' },
        ],
        steps: [
          `Dimensions l = ${l}, w = ${w}, h = ${h}`,
          `Volume = ${l} × ${w} × ${h} = ${formatCalculatorResult(volume)} cu. units`,
          `Total Surface Area = 2(${l}·${w} + ${w}·${h} + ${h}·${l}) = ${formatCalculatorResult(totalSurfaceArea)} sq. units`,
        ],
      };
    }
    case 'cylinder': {
      const r = assertPositive(dims.radius, 'Radius');
      const h = assertPositive(dims.height, 'Height');
      const volume = cleanFloatingNoise(Math.PI * r * r * h);
      const lateralSurfaceArea = cleanFloatingNoise(2 * Math.PI * r * h);
      const totalSurfaceArea = cleanFloatingNoise(2 * Math.PI * r * (r + h));
      return {
        shape,
        is3D: true,
        volume,
        lateralSurfaceArea,
        totalSurfaceArea,
        summaryMetrics: [
          { label: 'Volume', value: formatCalculatorResult(volume), formula: 'πr²h' },
          { label: 'Curved Surface Area', value: formatCalculatorResult(lateralSurfaceArea), formula: '2πrh' },
          { label: 'Total Surface Area', value: formatCalculatorResult(totalSurfaceArea), formula: '2πr(r + h)' },
        ],
        steps: [
          `Radius r = ${r}, Height h = ${h}`,
          `Volume = π × ${r}² × ${h} = ${formatCalculatorResult(volume)} cu. units`,
          `Curved Surface Area = 2π × ${r} × ${h} = ${formatCalculatorResult(lateralSurfaceArea)} sq. units`,
          `Total Surface Area = 2π × ${r} × (${r} + ${h}) = ${formatCalculatorResult(totalSurfaceArea)} sq. units`,
        ],
      };
    }
    case 'cone': {
      const r = assertPositive(dims.radius, 'Radius');
      const h = assertPositive(dims.height, 'Height');
      const l = cleanFloatingNoise(Math.hypot(r, h));
      const volume = cleanFloatingNoise((Math.PI * r * r * h) / 3);
      const lateralSurfaceArea = cleanFloatingNoise(Math.PI * r * l);
      const totalSurfaceArea = cleanFloatingNoise(Math.PI * r * (r + l));
      return {
        shape,
        is3D: true,
        volume,
        slantHeight: l,
        lateralSurfaceArea,
        totalSurfaceArea,
        summaryMetrics: [
          { label: 'Slant Height (l)', value: formatCalculatorResult(l), formula: '√(r² + h²)' },
          { label: 'Volume', value: formatCalculatorResult(volume), formula: '⅓πr²h' },
          { label: 'Curved Surface Area', value: formatCalculatorResult(lateralSurfaceArea), formula: 'πrl' },
          { label: 'Total Surface Area', value: formatCalculatorResult(totalSurfaceArea), formula: 'πr(r + l)' },
        ],
        steps: [
          `Radius r = ${r}, Height h = ${h}`,
          `Slant Height l = √(${r}² + ${h}²) = ${formatCalculatorResult(l)} units`,
          `Volume = ⅓ × π × ${r}² × ${h} = ${formatCalculatorResult(volume)} cu. units`,
          `Total Surface Area = π × ${r} × (${r} + ${formatCalculatorResult(l)}) = ${formatCalculatorResult(totalSurfaceArea)} sq. units`,
        ],
      };
    }
    case 'sphere': {
      const r = assertPositive(dims.radius, 'Radius');
      const volume = cleanFloatingNoise((4 / 3) * Math.PI * r * r * r);
      const totalSurfaceArea = cleanFloatingNoise(4 * Math.PI * r * r);
      return {
        shape,
        is3D: true,
        volume,
        totalSurfaceArea,
        summaryMetrics: [
          { label: 'Volume', value: formatCalculatorResult(volume), formula: '⁴⁄₃πr³' },
          { label: 'Surface Area', value: formatCalculatorResult(totalSurfaceArea), formula: '4πr²' },
        ],
        steps: [
          `Radius r = ${r}`,
          `Volume = (4/3) × π × ${r}³ = ${formatCalculatorResult(volume)} cu. units`,
          `Surface Area = 4 × π × ${r}² = ${formatCalculatorResult(totalSurfaceArea)} sq. units`,
        ],
      };
    }
  }
}

/* ============================================================================
 * Percentage Calculator
 * ========================================================================== */

export type PercentageMode = 'percent_of' | 'what_percent' | 'percent_change';

export function calculatePercentage(
  mode: PercentageMode,
  a: number,
  b: number
): {
  value: number;
  formatted: string;
  direction?: 'increase' | 'decrease' | 'no_change';
  steps: string[];
} {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new Error('Please enter valid finite numbers.');
  }

  if (mode === 'percent_of') {
    const value = cleanFloatingNoise((a / 100) * b);
    return {
      value,
      formatted: formatCalculatorResult(value),
      steps: [
        `Question: What is ${a}% of ${b}?`,
        `Formula: (Percentage ÷ 100) × Base Value`,
        `Calculation: (${a} ÷ 100) × ${b} = ${formatCalculatorResult(value)}`,
      ],
    };
  }

  if (mode === 'what_percent') {
    if (Math.abs(b) < 1e-12) {
      throw new Error('Total/base value cannot be 0 when computing percentage.');
    }
    const value = cleanFloatingNoise((a / b) * 100);
    return {
      value,
      formatted: `${formatCalculatorResult(value)}%`,
      steps: [
        `Question: ${a} is what percent of ${b}?`,
        `Formula: (Part ÷ Whole) × 100`,
        `Calculation: (${a} ÷ ${b}) × 100 = ${formatCalculatorResult(value)}%`,
      ],
    };
  }

  if (Math.abs(a) < 1e-12) {
    throw new Error('Original value cannot be 0 when calculating percentage change.');
  }
  const value = cleanFloatingNoise(((b - a) / Math.abs(a)) * 100);
  const direction = value > 0 ? 'increase' : value < 0 ? 'decrease' : 'no_change';
  const sign = value > 0 ? '+' : '';
  return {
    value,
    direction,
    formatted: `${sign}${formatCalculatorResult(value)}%`,
    steps: [
      `Question: Percentage change from ${a} to ${b}`,
      `Change = ${b} - ${a} = ${cleanFloatingNoise(b - a)}`,
      `% Change = (${cleanFloatingNoise(b - a)} ÷ |${a}|) × 100 = ${sign}${formatCalculatorResult(value)}%`,
    ],
  };
}

/* ============================================================================
 * Multi-Category Unit Converter
 * ========================================================================== */

export type UnitCategory = 'length' | 'mass' | 'time' | 'temperature' | 'speed' | 'area' | 'angle';

export interface UnitDefinition {
  id: string;
  label: string;
  factorToBase?: number; // linear factor into category base unit
}

export const UNIT_CATEGORIES: Record<
  UnitCategory,
  { label: string; baseUnit: string; units: UnitDefinition[] }
> = {
  length: {
    label: 'Length',
    baseUnit: 'm',
    units: [
      { id: 'mm', label: 'Millimeter (mm)', factorToBase: 0.001 },
      { id: 'cm', label: 'Centimeter (cm)', factorToBase: 0.01 },
      { id: 'm', label: 'Meter (m)', factorToBase: 1 },
      { id: 'km', label: 'Kilometer (km)', factorToBase: 1000 },
      { id: 'inch', label: 'Inch (in)', factorToBase: 0.0254 },
      { id: 'ft', label: 'Foot (ft)', factorToBase: 0.3048 },
      { id: 'mile', label: 'Mile (mi)', factorToBase: 1609.344 },
    ],
  },
  mass: {
    label: 'Mass & Weight',
    baseUnit: 'kg',
    units: [
      { id: 'mg', label: 'Milligram (mg)', factorToBase: 1e-6 },
      { id: 'g', label: 'Gram (g)', factorToBase: 0.001 },
      { id: 'kg', label: 'Kilogram (kg)', factorToBase: 1 },
      { id: 'lb', label: 'Pound (lb)', factorToBase: 0.45359237 },
      { id: 'oz', label: 'Ounce (oz)', factorToBase: 0.028349523125 },
    ],
  },
  time: {
    label: 'Time',
    baseUnit: 's',
    units: [
      { id: 'ms', label: 'Millisecond (ms)', factorToBase: 0.001 },
      { id: 's', label: 'Second (s)', factorToBase: 1 },
      { id: 'min', label: 'Minute (min)', factorToBase: 60 },
      { id: 'hr', label: 'Hour (hr)', factorToBase: 3600 },
      { id: 'day', label: 'Day (d)', factorToBase: 86400 },
    ],
  },
  temperature: {
    label: 'Temperature',
    baseUnit: 'C',
    units: [
      { id: 'C', label: 'Celsius (°C)' },
      { id: 'F', label: 'Fahrenheit (°F)' },
      { id: 'K', label: 'Kelvin (K)' },
    ],
  },
  speed: {
    label: 'Speed',
    baseUnit: 'm/s',
    units: [
      { id: 'm/s', label: 'Meters/sec (m/s)', factorToBase: 1 },
      { id: 'km/h', label: 'Kilometers/hr (km/h)', factorToBase: 1 / 3.6 },
      { id: 'mph', label: 'Miles/hr (mph)', factorToBase: 0.44704 },
    ],
  },
  area: {
    label: 'Area',
    baseUnit: 'm2',
    units: [
      { id: 'cm2', label: 'Square cm (cm²)', factorToBase: 0.0001 },
      { id: 'm2', label: 'Square m (m²)', factorToBase: 1 },
      { id: 'km2', label: 'Square km (km²)', factorToBase: 1_000_000 },
      { id: 'hectare', label: 'Hectare (ha)', factorToBase: 10_000 },
      { id: 'acre', label: 'Acre', factorToBase: 4046.8564224 },
      { id: 'sqft', label: 'Square ft (sq ft)', factorToBase: 0.09290304 },
    ],
  },
  angle: {
    label: 'Angle',
    baseUnit: 'rad',
    units: [
      { id: 'deg', label: 'Degrees (°)', factorToBase: Math.PI / 180 },
      { id: 'rad', label: 'Radians (rad)', factorToBase: 1 },
      { id: 'grad', label: 'Gradians (gon)', factorToBase: Math.PI / 200 },
    ],
  },
};

export function convertMeasurementUnit(
  category: UnitCategory,
  value: number,
  fromUnit: string,
  toUnit: string
): { value: number; formatted: string; formulaNote: string } {
  if (!Number.isFinite(value)) {
    throw new Error('Enter a valid finite number to convert.');
  }

  if (category === 'temperature') {
    let celsius: number;
    if (fromUnit === 'C') celsius = value;
    else if (fromUnit === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromUnit === 'K') celsius = value - 273.15;
    else throw new Error(`Unsupported temperature unit "${fromUnit}".`);

    let converted: number;
    if (toUnit === 'C') converted = celsius;
    else if (toUnit === 'F') converted = (celsius * 9) / 5 + 32;
    else if (toUnit === 'K') converted = celsius + 273.15;
    else throw new Error(`Unsupported temperature unit "${toUnit}".`);

    const cleaned = cleanFloatingNoise(converted);
    return {
      value: cleaned,
      formatted: formatCalculatorResult(cleaned),
      formulaNote:
        fromUnit === toUnit
          ? 'Identity conversion'
          : `${value} °${fromUnit.replace('K', '')} → ${formatCalculatorResult(cleaned)} ${toUnit === 'K' ? 'K' : `°${toUnit}`}`,
    };
  }

  const catSpec = UNIT_CATEGORIES[category];
  const fromDef = catSpec.units.find((u) => u.id === fromUnit);
  const toDef = catSpec.units.find((u) => u.id === toUnit);
  if (!fromDef?.factorToBase || !toDef?.factorToBase) {
    throw new Error(`Unsupported unit pair "${fromUnit}" → "${toUnit}" for ${catSpec.label}.`);
  }

  const baseVal = value * fromDef.factorToBase;
  const result = cleanFloatingNoise(baseVal / toDef.factorToBase);
  const ratio = cleanFloatingNoise(fromDef.factorToBase / toDef.factorToBase);
  return {
    value: result,
    formatted: formatCalculatorResult(result),
    formulaNote: `1 ${fromUnit} = ${formatCalculatorResult(ratio)} ${toUnit}`,
  };
}

/* ============================================================================
 * Curated Formula Library (ICSE Classes 8–10 + JEE Foundation)
 * ========================================================================== */

export interface MathFormulaEntry {
  id: string;
  category:
    | 'Algebra'
    | 'Geometry'
    | 'Trigonometry'
    | 'Mensuration'
    | 'Commercial Math'
    | 'Coordinate Geometry'
    | 'Calculus Basics';
  title: string;
  formula: string;
  variables: string;
  notes: string;
}

export const MATH_FORMULA_LIBRARY: MathFormulaEntry[] = [
  {
    id: 'alg-quad',
    category: 'Algebra',
    title: 'Quadratic Formula',
    formula: 'x = (-b ± √(b² - 4ac)) / (2a)',
    variables: 'a, b, c = coefficients of ax² + bx + c = 0 (a ≠ 0)',
    notes: 'Discriminant D = b² - 4ac determines real distinct (>0), equal (=0), or complex (<0) roots.',
  },
  {
    id: 'alg-id1',
    category: 'Algebra',
    title: 'Square of Binomials',
    formula: '(a ± b)² = a² ± 2ab + b²',
    variables: 'a, b = any real or algebraic terms',
    notes: 'Foundation for completing the square and algebraic factorization.',
  },
  {
    id: 'alg-diff-sq',
    category: 'Algebra',
    title: 'Difference of Squares & Cubes',
    formula: 'a² - b² = (a - b)(a + b)  |  a³ ± b³ = (a ± b)(a² ∓ ab + b²)',
    variables: 'a, b = algebraic expressions',
    notes: 'Frequently tested in ICSE Class 9 & 10 Factorization and Remainder Theorem.',
  },
  {
    id: 'alg-ap',
    category: 'Algebra',
    title: 'Arithmetic Progression (nth Term & Sum)',
    formula: 'Tₙ = a + (n - 1)d  |  Sₙ = (n/2)[2a + (n - 1)d]',
    variables: 'a = first term, d = common difference, n = number of terms',
    notes: 'Also Sₙ = (n/2)(a + l) where l is the last term.',
  },
  {
    id: 'alg-gp',
    category: 'Algebra',
    title: 'Geometric Progression (nth Term & Sum)',
    formula: 'Tₙ = arⁿ⁻¹  |  Sₙ = a(rⁿ - 1)/(r - 1)',
    variables: 'a = first term, r = common ratio (r ≠ 1)',
    notes: 'Infinite GP sum S∞ = a / (1 - r) when |r| < 1.',
  },
  {
    id: 'com-ci',
    category: 'Commercial Math',
    title: 'Compound Interest Formula',
    formula: 'A = P(1 + R/100)ⁿ  |  CI = A - P',
    variables: 'P = principal, R = annual rate %, n = compounding periods',
    notes: 'For half-yearly compounding use R/2 and 2n.',
  },
  {
    id: 'com-rd',
    category: 'Commercial Math',
    title: 'ICSE Recurring Deposit Interest',
    formula: 'I = P × [n(n + 1) / (2 × 12)] × (r / 100)',
    variables: 'P = monthly deposit, n = months, r = annual rate %',
    notes: 'Maturity Value MV = P × n + I.',
  },
  {
    id: 'geo-pyth',
    category: 'Geometry',
    title: 'Pythagoras Theorem',
    formula: 'c² = a² + b²',
    variables: 'c = hypotenuse, a & b = perpendicular legs',
    notes: 'Common triplets: (3,4,5), (5,12,13), (8,15,17), (7,24,25).',
  },
  {
    id: 'geo-heron',
    category: 'Geometry',
    title: "Heron's Formula for Triangle Area",
    formula: 'Area = √[s(s - a)(s - b)(s - c)]',
    variables: 's = (a + b + c) / 2 (semi-perimeter)',
    notes: 'Applies to any triangle given all three side lengths.',
  },
  {
    id: 'geo-poly',
    category: 'Geometry',
    title: 'Interior Angle Sum of Polygon',
    formula: 'Sum = (n - 2) × 180°  |  Each Regular Angle = (n - 2)180° / n',
    variables: 'n = number of sides (n ≥ 3)',
    notes: 'Sum of all exterior angles of any convex polygon is always 360°.',
  },
  {
    id: 'mens-cyl',
    category: 'Mensuration',
    title: 'Right Circular Cylinder',
    formula: 'V = πr²h  |  CSA = 2πrh  |  TSA = 2πr(r + h)',
    variables: 'r = base radius, h = vertical height',
    notes: 'Hollow cylinder volume = π(R² - r²)h.',
  },
  {
    id: 'mens-cone',
    category: 'Mensuration',
    title: 'Right Circular Cone',
    formula: 'l = √(r² + h²)  |  V = ⅓πr²h  |  TSA = πr(r + l)',
    variables: 'r = radius, h = vertical height, l = slant height',
    notes: 'Curved surface area CSA = πrl.',
  },
  {
    id: 'mens-sphere',
    category: 'Mensuration',
    title: 'Sphere & Hemisphere',
    formula: 'Sphere: V = ⁴⁄₃πr³, SA = 4πr²  |  Hemisphere TSA = 3πr²',
    variables: 'r = radius',
    notes: 'Hemisphere curved surface area = 2πr², total includes circular base.',
  },
  {
    id: 'trig-id',
    category: 'Trigonometry',
    title: 'Pythagorean Trigonometric Identities',
    formula: 'sin²θ + cos²θ = 1  |  1 + tan²θ = sec²θ  |  1 + cot²θ = cosec²θ',
    variables: 'θ = angle in degrees or radians',
    notes: 'tanθ = sinθ / cosθ and cosecθ = 1/sinθ.',
  },
  {
    id: 'trig-compound',
    category: 'Trigonometry',
    title: 'Double Angle Identities',
    formula: 'sin(2θ) = 2sinθcosθ  |  cos(2θ) = cos²θ - sin²θ = 1 - 2sin²θ',
    variables: 'θ = angle',
    notes: 'Essential for JEE Foundation & Class 11–12 integration/physics.',
  },
  {
    id: 'coord-dist',
    category: 'Coordinate Geometry',
    title: 'Distance & Section Formula',
    formula: 'd = √[(x₂ - x₁)² + (y₂ - y₁)²]  |  P = ((mx₂ + nx₁)/(m+n), (my₂ + ny₁)/(m+n))',
    variables: '(x₁,y₁), (x₂,y₂) = points; m:n = internal ratio',
    notes: 'Midpoint is the special case m = n = 1.',
  },
  {
    id: 'coord-line',
    category: 'Coordinate Geometry',
    title: 'Equation of a Straight Line',
    formula: 'y = mx + c  |  y - y₁ = m(x - x₁)  |  m = (y₂ - y₁)/(x₂ - x₁)',
    variables: 'm = slope, c = y-intercept',
    notes: 'Perpendicular lines satisfy m₁ · m₂ = -1; parallel lines have m₁ = m₂.',
  },
  {
    id: 'calc-basic',
    category: 'Calculus Basics',
    title: 'Power Rule Derivatives & Integrals',
    formula: 'd/dx(xⁿ) = n·xⁿ⁻¹  |  ∫ xⁿ dx = xⁿ⁺¹/(n + 1) + C  (n ≠ -1)',
    variables: 'x = variable, n = real exponent, C = integration constant',
    notes: 'Also d/dx(sin x) = cos x, d/dx(cos x) = -sin x, d/dx(eˣ) = eˣ.',
  },
];

