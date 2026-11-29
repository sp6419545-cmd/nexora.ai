export type AiReasoningDepth = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
export type AiThinkingDepth = AiReasoningDepth;

export type AiVisualStyleMode =
  | 'diagram'
  | 'mind_map'
  | 'poster'
  | 'illustration'
  | 'project_design'
  | 'chart'
  | 'concept_3d'
  | 'creative';

export type AiAspectRatio = '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
export type AiResolutionPreset = '1K' | '2K';

export interface AiStrategyInput {
  taskType: 'chat' | 'visual' | 'workspace' | 'studio_script';
  message?: string;
  academicLevel?: string;
  hasAttachment?: boolean;
  isRegenerate?: boolean;
  preferredModel?: string;
  fastModel?: string;
}

export interface AiRoutingStrategy {
  primaryModel: string;
  fallbackModel: string;
  thinkingDepth: AiReasoningDepth;
  maxOutputTokens: number;
  complexityScore: number;
  reason: string;
}

export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
export const FAST_OPENAI_MODEL = 'gpt-4.1-nano';
export const REASONING_OPENAI_MODEL = 'gpt-4.1';
export const TTS_OPENAI_MODEL = 'gpt-4o-mini-tts';

// Multi-AI Free-Tier Defaults (Gemini Primary -> Hugging Face Fallback)
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FAST_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const TTS_GEMINI_MODEL = 'gemini-3.8-flash-lite-tts';
export const TRANSCRIBE_GEMINI_MODEL = 'gemini-3.5-transcribe';
export const GEMINI_IMAGE_BILLING_MODEL = 'gemini-3.1-flash-lite-image';

export const DEFAULT_HF_CHAT_MODEL = 'Qwen/Qwen2.5-72B-Instruct';
export const FALLBACK_HF_CHAT_MODEL = 'meta-llama/Llama-3.1-8B-Instruct';
export const DEFAULT_HF_IMAGE_MODEL = 'black-forest-labs/FLUX.1-schnell';
export const FALLBACK_HF_IMAGE_MODEL = 'stabilityai/stable-diffusion-xl-base-1.0';

export type MultiAiTextProviderId = 'gemini' | 'huggingface' | 'openai';

const PAID_ONLY_GEMINI_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-2.1',
  'gemini-3-pro-image',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip',
  'lyria-3-pro',
]);

export function isPaidGeminiModel(modelName: string): boolean {
  const m = (modelName || '').trim().toLowerCase();
  if (!m) return false;
  if (PAID_ONLY_GEMINI_MODELS.has(m)) return true;
  return (
    m.includes('-image') ||
    m.includes('nano-banana') ||
    m.includes('lyria-') ||
    m.includes('genie-') ||
    m.includes('omni-')
  );
}

export function isValidGeminiModelName(modelName: string): boolean {
  const m = (modelName || '').trim();
  if (!m || m.length > 100 || /\s/.test(m)) return false;
  if (/^\d+$/.test(m)) return false;
  return /^gemini-[a-z0-9._-]+$/i.test(m) && !isPaidGeminiModel(m);
}

export function isValidHfRepoModelName(modelName: string): boolean {
  const m = (modelName || '').trim();
  if (!m || m.length > 120 || /\s/.test(m)) return false;
  if (/^\d+$/.test(m)) return false;
  return /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(m);
}

export function isValidImageModelName(modelName: string): boolean {
  const m = (modelName || '').trim();
  if (!m || m.length > 120 || /\s/.test(m)) return false;
  if (/^\d+$/.test(m)) return false;
  return /^[a-z0-9_./:-]+$/i.test(m);
}

export function resolveMultiAiProviderOrder(flags: {
  geminiConfigured: boolean;
  huggingFaceConfigured: boolean;
  openAiConfigured: boolean;
  preferredOrder?: MultiAiTextProviderId[];
}): MultiAiTextProviderId[] {
  const defaultOrder: MultiAiTextProviderId[] = ['gemini', 'huggingface', 'openai'];
  const baseOrder =
    flags.preferredOrder && flags.preferredOrder.length > 0
      ? flags.preferredOrder
      : defaultOrder;
  const seen = new Set<MultiAiTextProviderId>();
  const ordered: MultiAiTextProviderId[] = [];
  for (const id of [...baseOrder, ...defaultOrder]) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (id === 'gemini' && flags.geminiConfigured) ordered.push(id);
    if (id === 'huggingface' && flags.huggingFaceConfigured) ordered.push(id);
    if (id === 'openai' && flags.openAiConfigured) ordered.push(id);
  }
  return ordered;
}

export const VISUAL_STYLE_OPTIONS: Array<{
  id: AiVisualStyleMode;
  label: string;
  shortDesc: string;
}> = [
  { id: 'diagram', label: 'Educational Diagram', shortDesc: 'Labeled STEM & process schematics' },
  { id: 'mind_map', label: 'Mind Map', shortDesc: 'Hierarchical branch & concept trees' },
  { id: 'poster', label: 'Study Poster', shortDesc: 'Infographic classroom & revision posters' },
  { id: 'illustration', label: 'Illustration', shortDesc: 'Rich scene & storybook artwork' },
  { id: 'project_design', label: 'Project Design', shortDesc: 'Blueprints, apparatus & UI layouts' },
  { id: 'chart', label: 'Chart & Graph', shortDesc: 'Data plots, cycles & comparisons' },
  { id: 'concept_3d', label: '3D Concept', shortDesc: 'Isometric & perspective 3D visuals' },
  { id: 'creative', label: 'Creative Image', shortDesc: 'Custom visual scenes from imagination' },
];

export const ASPECT_RATIO_DIMENSIONS: Record<
  AiAspectRatio,
  { width: number; height: number; label: string }
> = {
  '16:9': { width: 960, height: 540, label: '16:9 Widescreen' },
  '4:3': { width: 800, height: 600, label: '4:3 Classic' },
  '1:1': { width: 720, height: 720, label: '1:1 Square' },
  '3:4': { width: 600, height: 800, label: '3:4 Poster' },
  '9:16': { width: 540, height: 960, label: '9:16 Vertical' },
};

export function getVisualDimensions(
  aspectRatio: AiAspectRatio = '16:9',
  resolution: AiResolutionPreset = '1K'
): { viewBoxWidth: number; viewBoxHeight: number; exportWidth: number; exportHeight: number } {
  const base = ASPECT_RATIO_DIMENSIONS[aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  const multiplier = resolution === '2K' ? 2.5 : 1.5;
  return {
    viewBoxWidth: base.width,
    viewBoxHeight: base.height,
    exportWidth: Math.round(base.width * multiplier),
    exportHeight: Math.round(base.height * multiplier),
  };
}

const VALID_OPENAI_TEXT_MODELS = new Set([
  'gpt-4.1',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
  'gpt-4o',
  'gpt-4o-mini',
  'o3-mini',
  'o4-mini',
]);

export function isSupportedOpenAiTextModel(modelName: string): boolean {
  const m = (modelName || '').trim().toLowerCase();
  if (!m) return false;
  if (m.includes('gemini') || m.includes('lyria') || m.includes('nano-banana')) {
    return false;
  }
  return VALID_OPENAI_TEXT_MODELS.has(m) || /^(?:gpt-4|gpt-5|o[134])/.test(m);
}

export function getRecommendedMaxOutputTokens(
  taskType: AiStrategyInput['taskType'],
  depth: AiReasoningDepth,
  wordCount: number
): number {
  if (taskType === 'visual') return 3200;
  if (taskType === 'studio_script') return 1800;
  if (taskType === 'workspace') {
    return depth === 'MEDIUM' || depth === 'HIGH' ? 2400 : 1600;
  }
  // Chat cost & latency control: concise answers for simple prompts, deeper ceiling when requested
  if (depth === 'MINIMAL' && wordCount <= 12) return 450;
  if (depth === 'MINIMAL') return 750;
  if (depth === 'LOW') return 1100;
  if (depth === 'MEDIUM') return 1600;
  return 2400;
}

export function selectAiStrategy(input: AiStrategyInput): AiRoutingStrategy {
  const envPreferred = (input.preferredModel || '').trim();
  const configuredPrimary =
    envPreferred && isSupportedOpenAiTextModel(envPreferred)
      ? envPreferred
      : DEFAULT_OPENAI_MODEL;

  const envFast = (input.fastModel || '').trim();
  const fastModel =
    envFast && isSupportedOpenAiTextModel(envFast)
      ? envFast
      : FAST_OPENAI_MODEL;

  const text = (input.message || '').trim();
  const lower = text.toLowerCase();
  const wordCount = text ? text.split(/\s+/).length : 0;
  const level = (input.academicLevel || '').toLowerCase();

  let score = 0;
  if (input.hasAttachment) score += 3;
  if (input.isRegenerate) score += 1;
  if (level.includes('jee_prep') || level.includes('jee advanced') || level.includes('12')) {
    score += 2;
  }
  if (wordCount >= 35) score += 2;
  else if (wordCount >= 14) score += 1;

  if (
    /\b(derive|derivation|prove|proof|integrate|integration|differentiate|differential|eigen|laplace|gauss|maxwell|schrodinger|organic mechanism|synthesis|thermodynamics|electrochemistry|matrix|probability|bayes|analyze|compare|evaluate|essay|algorithm|dynamic programming|explain in detail|step by step|detailed)\b/i.test(
      lower
    )
  ) {
    score += 2;
  }

  let thinkingDepth: AiReasoningDepth = 'LOW';
  let primaryModel = configuredPrimary;
  let fallbackModel =
    configuredPrimary === fastModel ? DEFAULT_OPENAI_MODEL : fastModel;
  let reason = 'Fast OpenAI Responses API tutoring';

  if (input.taskType === 'visual' || input.taskType === 'studio_script') {
    thinkingDepth = input.isRegenerate ? 'LOW' : 'MINIMAL';
    primaryModel = configuredPrimary;
    fallbackModel = fastModel;
    reason = 'Structured OpenAI JSON generation';
  } else if (input.taskType === 'workspace') {
    thinkingDepth = score >= 5 ? 'MEDIUM' : 'LOW';
    primaryModel = configuredPrimary;
    fallbackModel = fastModel;
    reason =
      score >= 5
        ? 'Detailed OpenAI study workspace notes and exam preparation'
        : 'Fast streaming OpenAI study workspace generation';
  } else if (score >= 6) {
    thinkingDepth = 'HIGH';
    primaryModel = configuredPrimary;
    fallbackModel = fastModel;
    reason = 'Deep multi-step STEM reasoning and document analysis via OpenAI Responses API';
  } else if (score >= 4) {
    thinkingDepth = 'MEDIUM';
    primaryModel = configuredPrimary;
    fallbackModel = fastModel;
    reason = 'Balanced multi-concept OpenAI Responses API tutoring';
  } else if (score === 0 && wordCount <= 12 && !input.hasAttachment) {
    thinkingDepth = 'MINIMAL';
    primaryModel = envPreferred && isSupportedOpenAiTextModel(envPreferred) ? envPreferred : fastModel;
    fallbackModel = primaryModel === fastModel ? DEFAULT_OPENAI_MODEL : fastModel;
    reason = 'Instant low-latency OpenAI nano response';
  } else if (score === 0 && wordCount <= 18 && !input.hasAttachment) {
    thinkingDepth = 'MINIMAL';
    primaryModel = configuredPrimary;
    fallbackModel = fastModel;
    reason = 'Direct OpenAI fast response';
  }

  const maxOutputTokens = getRecommendedMaxOutputTokens(input.taskType, thinkingDepth, wordCount);

  return {
    primaryModel,
    fallbackModel,
    thinkingDepth,
    maxOutputTokens,
    complexityScore: score,
    reason,
  };
}

/**
 * Normalizes SVG output and enforces the requested viewBox dimensions cleanly.
 */
export function sanitizeSvgForAspectRatio(
  svgRaw: string,
  aspectRatio: AiAspectRatio = '16:9'
): string {
  if (typeof svgRaw !== 'string') return '';
  let cleaned = svgRaw
    .trim()
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = cleaned.search(/<svg\b/i);
  const endIdx = cleaned.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return '';
  }

  cleaned = cleaned
    .slice(startIdx, endIdx + 6)
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(?:iframe|object|embed|applet|meta|link)\b[\s\S]*?(?:<\/(?:iframe|object|embed|applet|meta|link)>|\/>|>)/gi, '')
    .replace(/<use\b[^>]*(?:https?:|data:)[^>]*\/?>(?:<\/use>)?/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:href|href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '')
    .replace(/javascript\s*:/gi, '');

  const dims = ASPECT_RATIO_DIMENSIONS[aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(
      /<svg\b/i,
      `<svg viewBox="0 0 ${dims.width} ${dims.height}"`
    );
  }
  return cleaned;
}

/**
 * Extracts plain text from an XML string (e.g., word/document.xml inside a .docx archive).
 */
export function extractTextFromDocxXml(xmlString: string): string {
  if (!xmlString || typeof xmlString !== 'string') return '';
  return xmlString
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/>/gi, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const BANNED_RESTRICTION_PATTERNS = [
  /daily\s+limit\s+reached/i,
  /free\s+credits?\s+exhausted/i,
  /try\s+again\s+tomorrow/i,
  /image\s+generation\s+limit\s+reached/i,
  /daily\s+quota\s+(?:exceeded|reached)/i,
];

export function containsArtificialDailyRestrictionCopy(text: string): boolean {
  if (!text) return false;
  return BANNED_RESTRICTION_PATTERNS.some((rx) => rx.test(text));
}

export interface AsyncConcurrencyLimiter {
  run: <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>;
  getStats: () => { active: number; queued: number; maxConcurrent: number; peakActive: number };
}

export function createAsyncConcurrencyLimiter(maxConcurrent: number = 6): AsyncConcurrencyLimiter {
  const cap = Math.max(1, Math.floor(maxConcurrent));
  let active = 0;
  let peakActive = 0;
  const waiters: Array<{ resolve: () => void; reject: (err: unknown) => void; cancelled?: boolean }> = [];

  const acquire = (signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) {
      const err = new Error('USER_CANCELLED');
      err.name = 'AbortError';
      (err as any).code = 'USER_CANCELLED';
      return Promise.reject(err);
    }
    if (active < cap) {
      active += 1;
      if (active > peakActive) peakActive = active;
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const waiter: { resolve: () => void; reject: (err: unknown) => void; cancelled?: boolean } = {
        resolve: () => {
          signal?.removeEventListener('abort', onAbort);
          active += 1;
          if (active > peakActive) peakActive = active;
          resolve();
        },
        reject: (err: unknown) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        },
      };
      const onAbort = () => {
        waiter.cancelled = true;
        const err = new Error('USER_CANCELLED');
        err.name = 'AbortError';
        (err as any).code = 'USER_CANCELLED';
        waiter.reject(err);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      waiters.push(waiter);
    });
  };

  const release = () => {
    active = Math.max(0, active - 1);
    while (waiters.length > 0) {
      const next = waiters.shift();
      if (next && !next.cancelled) {
        next.resolve();
        break;
      }
    }
  };

  return {
    async run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
      await acquire(signal);
      try {
        return await task();
      } finally {
        release();
      }
    },
    getStats() {
      return {
        active,
        queued: waiters.filter((w) => !w.cancelled).length,
        maxConcurrent: cap,
        peakActive,
      };
    },
  };
}

// =============================================================================
// API Usage, Token, Cost & Server Capacity Monitoring (Admin Observability Only)
// =============================================================================

export type AiFeatureCategory = 'question' | 'image_generate' | 'image_edit' | 'diagram' | 'workspace' | 'studio';

export interface AiUsageEventInput {
  category: AiFeatureCategory;
  model: string;
  promptTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  success: boolean;
  usedFallback?: boolean;
  cacheHit?: boolean;
  errorCategory?: string;
}

export interface AiModelBreakdownRow {
  model: string;
  requests: number;
  failures: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface AiUsageSnapshot {
  startedAt: string;
  totalRequests: number;
  totalQuestionsSolved: number;
  totalVisualsGenerated: number;
  totalVisualsEdited: number;
  totalWorkspaceRuns: number;
  totalStudioRuns: number;
  totalFailures: number;
  fallbackCount: number;
  cacheHits: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  activeConcurrency: number;
  queuedRequests: number;
  peakConcurrency: number;
  maxConcurrency: number;
  unlimitedPolicyActive: boolean;
  errorBreakdown: Record<string, number>;
  perModel: AiModelBreakdownRow[];
}

// Reference public rates per 1M tokens (USD) for internal admin budgeting
const MODEL_COST_PER_1M_TOKENS: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0, output: 0 },
  'gemini-3.1-flash-lite': { input: 0, output: 0 },
  'gemini-3.8-flash-lite-tts': { input: 0, output: 0 },
  'gemini-3.5-transcribe': { input: 0, output: 0 },
  'Qwen/Qwen2.5-72B-Instruct': { input: 0, output: 0 },
  'meta-llama/Llama-3.1-8B-Instruct': { input: 0, output: 0 },
  'gpt-4.1-nano': { input: 0.1, output: 0.4 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2.0, output: 8.0 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10.0 },
  'gpt-4o-mini-tts': { input: 0.6, output: 12.0 },
  'o4-mini': { input: 1.1, output: 4.4 },
  'naroxa-math-engine': { input: 0, output: 0 },
};

export function estimateTokenCountFromText(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateRequestCostUsd(
  model: string,
  promptTokens: number,
  outputTokens: number
): number {
  const rate = MODEL_COST_PER_1M_TOKENS[model] || { input: 0.4, output: 1.6 };
  const inCost = (Math.max(0, promptTokens) / 1_000_000) * rate.input;
  const outCost = (Math.max(0, outputTokens) / 1_000_000) * rate.output;
  return Number((inCost + outCost).toFixed(6));
}

export class AiUsageMonitor {
  private startedAt = new Date().toISOString();
  private totalRequests = 0;
  private totalQuestionsSolved = 0;
  private totalVisualsGenerated = 0;
  private totalVisualsEdited = 0;
  private totalWorkspaceRuns = 0;
  private totalStudioRuns = 0;
  private totalFailures = 0;
  private fallbackCount = 0;
  private cacheHits = 0;
  private promptTokens = 0;
  private outputTokens = 0;
  private estimatedCostUsd = 0;
  private totalLatencyMs = 0;
  private errorBreakdown: Record<string, number> = {};
  private perModelMap = new Map<
    string,
    { requests: number; failures: number; totalTokens: number; estimatedCostUsd: number }
  >();

  record(event: AiUsageEventInput): void {
    const modelKey = (event.model || DEFAULT_OPENAI_MODEL).trim();
    const inTok = Math.max(0, Math.round(event.promptTokens || 0));
    const outTok = Math.max(0, Math.round(event.outputTokens || 0));
    const cost = event.cacheHit ? 0 : estimateRequestCostUsd(modelKey, inTok, outTok);

    this.totalRequests += 1;
    this.totalLatencyMs += Math.max(0, Math.round(event.latencyMs || 0));
    if (event.usedFallback) this.fallbackCount += 1;
    if (event.cacheHit) this.cacheHits += 1;
    this.promptTokens += inTok;
    this.outputTokens += outTok;
    this.estimatedCostUsd = Number((this.estimatedCostUsd + cost).toFixed(6));

    if (event.success) {
      if (event.category === 'question') this.totalQuestionsSolved += 1;
      else if (event.category === 'image_generate' || event.category === 'diagram') {
        this.totalVisualsGenerated += 1;
      } else if (event.category === 'image_edit') {
        this.totalVisualsGenerated += 1;
        this.totalVisualsEdited += 1;
      } else if (event.category === 'workspace') {
        this.totalWorkspaceRuns += 1;
      } else if (event.category === 'studio') {
        this.totalStudioRuns += 1;
      }
    } else {
      this.totalFailures += 1;
      if (event.errorCategory) {
        this.errorBreakdown[event.errorCategory] =
          (this.errorBreakdown[event.errorCategory] || 0) + 1;
      }
    }

    const row = this.perModelMap.get(modelKey) || {
      requests: 0,
      failures: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
    };
    row.requests += 1;
    if (!event.success) row.failures += 1;
    row.totalTokens += inTok + outTok;
    row.estimatedCostUsd = Number((row.estimatedCostUsd + cost).toFixed(6));
    this.perModelMap.set(modelKey, row);
  }

  getSnapshot(concurrencyStats?: {
    active: number;
    queued: number;
    peakActive: number;
    maxConcurrent: number;
  }): AiUsageSnapshot {
    const avgLatencyMs =
      this.totalRequests > 0 ? Math.round(this.totalLatencyMs / this.totalRequests) : 0;

    return {
      startedAt: this.startedAt,
      totalRequests: this.totalRequests,
      totalQuestionsSolved: this.totalQuestionsSolved,
      totalVisualsGenerated: this.totalVisualsGenerated,
      totalVisualsEdited: this.totalVisualsEdited,
      totalWorkspaceRuns: this.totalWorkspaceRuns,
      totalStudioRuns: this.totalStudioRuns,
      totalFailures: this.totalFailures,
      fallbackCount: this.fallbackCount,
      cacheHits: this.cacheHits,
      promptTokens: this.promptTokens,
      outputTokens: this.outputTokens,
      totalTokens: this.promptTokens + this.outputTokens,
      estimatedCostUsd: this.estimatedCostUsd,
      avgLatencyMs,
      activeConcurrency: concurrencyStats?.active ?? 0,
      queuedRequests: concurrencyStats?.queued ?? 0,
      peakConcurrency: concurrencyStats?.peakActive ?? 0,
      maxConcurrency: concurrencyStats?.maxConcurrent ?? 6,
      unlimitedPolicyActive: true,
      errorBreakdown: { ...this.errorBreakdown },
      perModel: Array.from(this.perModelMap.entries()).map(([model, data]) => ({
        model,
        ...data,
      })),
    };
  }
}
