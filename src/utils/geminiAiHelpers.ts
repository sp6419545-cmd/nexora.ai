import type {
  AiVideoAspectRatio,
  AiVideoDurationOption,
  AiVideoStyleOption,
  GeminiAiErrorCode,
  GeminiTutorAnswerMode,
  GeminiTutorBoard,
  GeminiTutorLanguage,
  GeminiTutorMode,
  ImageStudioQualityOption,
  ImageStudioStyleId,
} from '../types/index.ts';

export const TUTOR_CLASSES = ['6', '7', '8', '9', '10', '11', '12'] as const;
export const TUTOR_BOARDS: GeminiTutorBoard[] = ['ICSE', 'CBSE', 'Other'];
export const TUTOR_ANSWER_MODES: Array<{ id: GeminiTutorAnswerMode; label: string; hint: string }> = [
  { id: 'fast', label: 'Fast Answer', hint: 'Short, direct and quick' },
  { id: 'deep', label: 'Deep Answer', hint: 'Detailed steps, formulas & examples' },
];

export const TUTOR_SUBJECTS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Subjects' },
  { id: 'physics', label: 'Physics' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'mathematics', label: 'Mathematics' },
  { id: 'biology', label: 'Biology' },
  { id: 'english', label: 'English' },
  { id: 'history', label: 'History' },
  { id: 'geography', label: 'Geography' },
  { id: 'computer_science', label: 'Computer Science' },
];

export function getExamOptionsForClass(classLevel: string): string[] {
  const clean = normalizeTutorClassLevel(classLevel);
  if (clean === '6' || clean === '7') {
    return ['Foundation', 'Olympiad / School Exam'];
  }
  if (clean === '8') {
    return ['Foundation', 'JEE Foundation', 'NEET Foundation'];
  }
  if (clean === '9' || clean === '10') {
    return ['Board Exam', 'JEE Foundation', 'NEET Foundation', 'Foundation'];
  }
  return ['Board Exam', 'JEE Main', 'JEE Advanced', 'NEET'];
}

export function normalizeTutorClassLevel(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (raw === '6' || raw === 'class 6') return '6';
  if (raw === '7' || raw === 'class 7') return '7';
  if (raw === '8' || raw === 'class 8') return '8';
  if (raw === '9' || raw === 'class 9' || raw === 'jee_foundation') return '9';
  if (raw === '10' || raw === 'class 10') return '10';
  if (raw === '11' || raw === 'class 11' || raw === 'jee_prep') return '11';
  if (raw === '12' || raw === 'class 12') return '12';
  return '8';
}

export function normalizeExamPrepForClass(classLevel: string, value: unknown): string {
  const options = getExamOptionsForClass(classLevel);
  if (typeof value === 'string' && options.includes(value.trim())) {
    return value.trim();
  }
  return options[0];
}

export function normalizeTutorAnswerMode(value: unknown): GeminiTutorAnswerMode {
  return value === 'fast' ? 'fast' : 'deep';
}

export function isValidImageDataUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]{24,}$/i.test(trimmed);
}

export const DEFAULT_TUTOR_MODEL = 'gemini-3.1-flash-lite' as const;
export const TUTOR_FALLBACK_MODEL = 'gemini-4-hydrogen' as const;
export const TUTOR_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-4-neon'] as const;

export const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image' as const;
export const ULTRA_IMAGE_MODEL = 'gemini-nano-banana-2.1' as const;
export const IMAGE_MODELS = ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1'] as const;

export const VIDEO_MODEL = 'gemini-omni-1.2-flash' as const;
export const MAX_CONCURRENT_VIDEO_JOBS_PER_USER = 2;

export const PAID_ONLY_GEMINI_MODELS = new Set<string>([
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-2.1',
  'gemini-3-pro-image',
  'gemini-omni-1.2-flash',
]);

export function isPaidOnlyGeminiModel(model?: string): boolean {
  if (!model) return false;
  return PAID_ONLY_GEMINI_MODELS.has(model.trim());
}

export const ALLOWED_IMAGE_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3'] as const;
export const ALLOWED_VIDEO_ASPECT_RATIOS: AiVideoAspectRatio[] = ['16:9', '9:16'];
export const ALLOWED_VIDEO_DURATIONS: AiVideoDurationOption[] = ['5s', '8s', '10s', '15s'];
export const ALLOWED_VIDEO_STYLES: AiVideoStyleOption[] = [
  'cinematic',
  'educational',
  '3d_animation',
  'realistic',
  'anime',
];

export const GEMINI_IMAGE_STYLES_UI: Array<{
  id: ImageStudioStyleId;
  label: string;
  hint: string;
  modifier: string;
}> = [
  {
    id: 'realistic',
    label: 'Realistic',
    hint: 'Natural lighting & crisp photographic realism',
    modifier: 'photorealistic, natural lighting, sharp focus, authentic textures',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    hint: 'Dramatic film atmosphere & balanced depth',
    modifier: 'cinematic lighting, atmospheric depth, film color grading, crisp composition',
  },
  {
    id: '3d',
    label: '3D',
    hint: 'Clean dimensional 3D studio visualization',
    modifier: 'clean 3D render, volumetric studio lighting, smooth geometry, physically based shaders',
  },
  {
    id: 'educational',
    label: 'Educational',
    hint: 'Clear textbook diagrams & labeled concept art',
    modifier: 'clear educational textbook diagram style, crisp visual hierarchy, accurate scientific detail',
  },
  {
    id: 'artistic',
    label: 'Artistic',
    hint: 'Expressive fine-art painting & vivid palette',
    modifier: 'expressive fine art illustration, rich painterly texture, cohesive gallery color palette',
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    hint: 'Playful animated cartoon characters & scenes',
    modifier: 'vibrant cartoon illustration, clean bold outlines, expressive cel shading',
  },
];

export interface ClassifiedGeminiError {
  httpStatus: number;
  errorCode: GeminiAiErrorCode;
  userMessage: string;
  billingRequired: boolean;
  quotaExceeded: boolean;
  retryable: boolean;
}

export function classifyGeminiError(err: unknown, model?: string): ClassifiedGeminiError {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err || '');
  const lower = rawMessage.toLowerCase();
  const statusMatch = rawMessage.match(/\b(400|401|402|403|404|429|500|502|503|504)\b/);
  const statusFromObj =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as any).status === 'number'
      ? Number((err as any).status)
      : statusMatch
        ? Number(statusMatch[1])
        : 0;

  if (
    lower.includes('missing_gemini_api_key') ||
    lower.includes('gemini_api_key is not configured')
  ) {
    return {
      httpStatus: 503,
      errorCode: 'MISSING_GEMINI_API_KEY',
      userMessage:
        'Gemini API key (GEMINI_API_KEY) is not configured on the server. Add it in server secrets to enable live Gemini AI.',
      billingRequired: false,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    statusFromObj === 401
  ) {
    return {
      httpStatus: 401,
      errorCode: 'API_KEY_INVALID',
      userMessage:
        'The configured GEMINI_API_KEY was rejected by Google Gemini API. Verify the key in Google AI Studio Secrets.',
      billingRequired: false,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (
    statusFromObj === 402 ||
    lower.includes('billing') ||
    lower.includes('payment') ||
    lower.includes('billed users') ||
    lower.includes('paid tier') ||
    lower.includes('upgrade your tier') ||
    lower.includes('free tier is not available')
  ) {
    return {
      httpStatus: 402,
      errorCode: 'PERMISSION_DENIED',
      userMessage:
        'This Gemini model or feature requires an eligible Google Cloud billing-enabled project or paid tier quota.',
      billingRequired: true,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (
    statusFromObj === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    const hardZeroQuota = lower.includes('limit: 0') || lower.includes('quota exceeded for metric');
    return {
      httpStatus: 429,
      errorCode: 'QUOTA_EXCEEDED',
      userMessage: hardZeroQuota
        ? 'Gemini API free-tier quota for this model is exhausted or unavailable on this project. Check quota/billing settings or try a free-tier text model.'
        : 'Gemini API rate limit reached. Please wait a moment and retry.',
      billingRequired: hardZeroQuota,
      quotaExceeded: true,
      retryable: !hardZeroQuota,
    };
  }

  if (statusFromObj === 403 || lower.includes('permission_denied') || lower.includes('forbidden')) {
    return {
      httpStatus: 403,
      errorCode: 'PERMISSION_DENIED',
      userMessage:
        'Access denied by Google Gemini API. Ensure the Gemini API is enabled for your key/project and permissions are valid.',
      billingRequired: isPaidOnlyGeminiModel(model),
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (
    statusFromObj === 404 ||
    lower.includes('not_found') ||
    lower.includes('model not found') ||
    lower.includes('is not supported for')
  ) {
    const paidModel = isPaidOnlyGeminiModel(model);
    return {
      httpStatus: paidModel ? 402 : 404,
      errorCode: 'MODEL_UNAVAILABLE',
      userMessage: paidModel
        ? `The paid Gemini model (${model}) is unavailable for this API key tier or requires an eligible Google Cloud billing-enabled project.`
        : 'The selected Gemini model is currently unavailable for this endpoint or API key tier.',
      billingRequired: paidModel,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (lower.includes('safety') || lower.includes('blocked')) {
    return {
      httpStatus: 400,
      errorCode: 'SAFETY_BLOCKED',
      userMessage: 'This prompt was blocked by Gemini safety filters. Please rephrase with safe educational terms.',
      billingRequired: false,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (statusFromObj === 400 || lower.includes('invalid_argument')) {
    return {
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      userMessage: `Invalid request parameters sent to Gemini API: ${rawMessage.slice(0, 220)}`,
      billingRequired: false,
      quotaExceeded: false,
      retryable: false,
    };
  }

  if (
    statusFromObj === 503 ||
    statusFromObj === 504 ||
    lower.includes('unavailable') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed')
  ) {
    return {
      httpStatus: 503,
      errorCode: 'CONNECTIVITY_ERROR',
      userMessage:
        'Temporary connectivity issue contacting Google Gemini API. Please try again in a few seconds.',
      billingRequired: false,
      quotaExceeded: false,
      retryable: true,
    };
  }

  return {
    httpStatus: 500,
    errorCode: 'INTERNAL_ERROR',
    userMessage: rawMessage
      ? `Gemini request failed: ${rawMessage.slice(0, 220)}`
      : 'Unexpected error while calling Google Gemini API.',
    billingRequired: false,
    quotaExceeded: false,
    retryable: false,
  };
}

export function getTutorCandidateModels(preferredModel?: string): string[] {
  const candidates = [
    preferredModel,
    DEFAULT_TUTOR_MODEL,
    'gemini-2.5-flash',
    TUTOR_FALLBACK_MODEL,
  ];
  const out: string[] = [];
  for (const item of candidates) {
    const clean = typeof item === 'string' ? item.trim() : '';
    if (clean && !out.includes(clean)) {
      out.push(clean);
    }
  }
  return out;
}

export function shouldFallbackToNextTutorModel(classified: ClassifiedGeminiError): boolean {
  return (
    classified.errorCode !== 'MISSING_GEMINI_API_KEY' &&
    classified.errorCode !== 'API_KEY_INVALID' &&
    classified.errorCode !== 'INVALID_INPUT' &&
    classified.errorCode !== 'SAFETY_BLOCKED'
  );
}

export function normalizeTutorBoard(value: unknown): GeminiTutorBoard {
  if (value === 'CBSE' || value === 'JEE' || value === 'ICSE' || value === 'Other') return value;
  return 'ICSE';
}

export function normalizeTutorMode(value: unknown): GeminiTutorMode {
  if (
    value === 'tutor' ||
    value === 'notes' ||
    value === 'summary' ||
    value === 'revision' ||
    value === 'practice'
  ) {
    return value;
  }
  return 'tutor';
}

export function normalizeTutorLanguage(value: unknown): GeminiTutorLanguage {
  return value === 'hi' ? 'hi' : 'en';
}

export function buildTutorSystemInstruction(params: {
  classLevel?: string;
  board: GeminiTutorBoard;
  examPrep?: string;
  subjectId?: string;
  chapterTitle?: string;
  mode: GeminiTutorMode;
  answerMode?: GeminiTutorAnswerMode;
  language: GeminiTutorLanguage;
}): string {
  const cleanClass = normalizeTutorClassLevel(params.classLevel || '8');
  const cleanSubject = (params.subjectId || 'general').trim();
  const cleanChapter = (params.chapterTitle || '').trim();
  const answerMode = normalizeTutorAnswerMode(params.answerMode);
  const examPrep = normalizeExamPrepForClass(cleanClass, params.examPrep);

  const modeDirectives: Record<GeminiTutorMode, string> = {
    tutor:
      answerMode === 'fast'
        ? 'Give a short, direct, accurate answer in 2–5 crisp lines or compact steps. Avoid unnecessary length.'
        : 'Give a complete Deep Answer: state Given information, Required result, Relevant formula or principle, Step-by-step solution, Worked explanation/examples, and Final answer.',
    notes:
      'Generate crisp, exam-ready structured study notes with key headings, bullet points, important formulas, and common exam traps.',
    summary:
      'Produce a concise, high-retention chapter or document summary highlighting core concepts, definitions, and takeaways.',
    revision:
      'Provide rapid revision flashcards/cheat-sheet bullets, key formulas, mnemonics, and likely board/competitive questions.',
    practice:
      'Generate 4–5 graded practice questions (MCQs + numericals/short answers) followed by a clearly separated Answer Key & Step-by-Step Solutions section.',
  };

  const langDirective =
    params.language === 'hi'
      ? 'Respond in clear, natural Hindi (Devanagari script) while keeping standard scientific/mathematical symbols and technical terms clear.'
      : 'Respond in clear, concise academic English.';

  return [
    'You are NEXORA AI Tutor, a supportive, accurate academic mentor for Indian Class 6–12 students (ICSE, CBSE, Other boards, Foundation, JEE, and NEET).',
    `Student context: Class ${cleanClass}, Board: ${params.board}, Exam Preparation: ${examPrep}, Subject: ${cleanSubject}${cleanChapter ? `, Chapter/Topic: ${cleanChapter}` : ''}.`,
    `Answer Mode: ${answerMode === 'fast' ? 'Fast Answer (Short & Direct)' : 'Deep Answer (Detailed Concept & Step-by-Step)'}.`,
    `Depth directive: ${modeDirectives[params.mode]}`,
    langDirective,
    'Formatting & accuracy rules:',
    '- Match mathematical and conceptual depth strictly to Class ' + cleanClass + ' and ' + examPrep + '.',
    '- For math, physics, and chemistry formulas, use LaTeX delimiters ($...$ inline and $$...$$ display) cleanly.',
    answerMode === 'fast'
      ? '- Keep Fast Answer focused and quick to scan; state the direct solution and final result immediately.'
      : '- For numerical or algebraic problems in Deep Answer mode, show: Given information -> Required result -> Relevant formula -> Step-by-step solution -> Final answer.',
    '- If an uploaded image or PDF/document is attached, base your answer strictly on its actual visible content without inventing unreadable text.',
    '- Never fabricate citations or pretend calculations were verified if input data is ambiguous.',
  ].join('\n');
}

export function resolveImageModelAndConfig(params: {
  configuredModel: string;
  aspectRatio: unknown;
  quality: unknown;
}): {
  model: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1';
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3';
  quality: ImageStudioQualityOption;
  imageConfig: { aspectRatio: string; imageSize?: '1K' | '2K' };
} {
  const aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' =
    ALLOWED_IMAGE_ASPECT_RATIOS.includes(params.aspectRatio as any)
      ? (params.aspectRatio as '1:1' | '16:9' | '9:16' | '4:3')
      : '1:1';
  const quality: ImageStudioQualityOption =
    params.quality === 'high' || params.quality === 'ultra' ? params.quality : 'standard';

  const model: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1' =
    quality === 'ultra' || params.configuredModel === ULTRA_IMAGE_MODEL
      ? ULTRA_IMAGE_MODEL
      : DEFAULT_IMAGE_MODEL;

  const imageConfig: { aspectRatio: string; imageSize?: '1K' | '2K' } = {
    aspectRatio,
  };
  // Per Gemini Image API spec, only pass imageSize for gemini-nano-banana-2.1 (never for lite)
  if (model === ULTRA_IMAGE_MODEL) {
    imageConfig.imageSize = quality === 'ultra' ? '2K' : '1K';
  }

  return { model, aspectRatio, quality, imageConfig };
}

export function buildEnhancedGeminiImagePrompt(params: {
  prompt: string;
  style?: ImageStudioStyleId;
  mode?: 'generate' | 'edit';
}): string {
  const cleanPrompt = params.prompt.trim();
  const styleItem = GEMINI_IMAGE_STYLES_UI.find((s) => s.id === params.style);
  const modifier = styleItem ? styleItem.modifier : 'high clarity, balanced lighting, coherent composition';
  if (params.mode === 'edit') {
    return `${cleanPrompt}. Apply edit cleanly while preserving subject coherence. Style guidance: ${modifier}.`;
  }
  return `${cleanPrompt}. Style: ${styleItem?.label || 'Custom'} (${modifier}). Sharp focus, clean composition, no garbled watermark text.`;
}

export function normalizeVideoJobInput(body: Record<string, unknown>): {
  ok: true;
  prompt: string;
  aspectRatio: AiVideoAspectRatio;
  duration: AiVideoDurationOption;
  style: AiVideoStyleOption;
  mode: 'text_to_video' | 'image_to_video';
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
} | { ok: false; message: string } {
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (prompt.length < 3 || prompt.length > 1600) {
    return {
      ok: false,
      message: 'Video prompt must be between 3 and 1600 characters.',
    };
  }

  const aspectRatio: AiVideoAspectRatio =
    body?.aspectRatio === '9:16' ? '9:16' : '16:9';

  const duration: AiVideoDurationOption = ALLOWED_VIDEO_DURATIONS.includes(body?.duration as AiVideoDurationOption)
    ? (body.duration as AiVideoDurationOption)
    : '8s';

  const style: AiVideoStyleOption = ALLOWED_VIDEO_STYLES.includes(body?.style as AiVideoStyleOption)
    ? (body.style as AiVideoStyleOption)
    : 'educational';

  const refB64Raw = typeof body?.referenceImageBase64 === 'string' ? body.referenceImageBase64.trim() : '';
  const refMimeRaw = typeof body?.referenceImageMimeType === 'string' ? body.referenceImageMimeType.trim() : 'image/png';
  const cleanB64 = refB64Raw.includes(',') ? refB64Raw.split(',')[1] || '' : refB64Raw;
  const hasRef = cleanB64.length > 16;

  return {
    ok: true,
    prompt,
    aspectRatio,
    duration,
    style,
    mode: hasRef ? 'image_to_video' : 'text_to_video',
    ...(hasRef ? { referenceImageBase64: cleanB64, referenceImageMimeType: refMimeRaw || 'image/png' } : {}),
  };
}

export function checkVideoConcurrencyLimit(activeJobsForUser: number): {
  allowed: boolean;
  maxConcurrentPerUser: number;
} {
  return {
    allowed: activeJobsForUser < MAX_CONCURRENT_VIDEO_JOBS_PER_USER,
    maxConcurrentPerUser: MAX_CONCURRENT_VIDEO_JOBS_PER_USER,
  };
}
