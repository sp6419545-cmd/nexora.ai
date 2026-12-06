import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import type {
  GeminiAiAdminConfig,
  GeminiAiDiagnosticEntry,
  GeminiAiErrorCode,
  GeminiAiPerModelUsage,
  GeminiAiStatusResponse,
  GeminiServiceHealthItem,
  GeminiServiceKey,
} from '../src/types/index.ts';
import {
  classifyGeminiError,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  IMAGE_MODELS,
  isPaidOnlyGeminiModel,
  MAX_CONCURRENT_VIDEO_JOBS_PER_USER,
  shouldFallbackToNextTutorModel,
  TUTOR_MODELS,
  VIDEO_MODEL,
  type ClassifiedGeminiError,
} from '../src/utils/geminiAiHelpers.ts';
import {
  applyUsageSuccessToModelEntry,
  calculateGeminiRequestCost,
  createEmptyPerModelEntry,
  extractGeminiTokenUsage,
  type ExtractedTokenUsage,
  type TrackedGeminiOperation,
} from '../src/utils/aiCostMonitor.ts';

const USAGE_PERSIST_PATH = '/tmp/nexora-gemini-usage.json';

export function getGeminiApiKey(): string {
  return typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey().length > 0;
}

export function createGeminiClient(timeoutMs = 25000): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY: GEMINI_API_KEY is not configured in server environment variables.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: timeoutMs, headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const runtimeConfig: GeminiAiAdminConfig = {
  aiTutorEnabled: true,
  imageProEnabled: true,
  videoStudioEnabled: true,
  tutorModel: DEFAULT_TUTOR_MODEL,
  imageModel: DEFAULT_IMAGE_MODEL,
  videoModel: VIDEO_MODEL,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

const serviceLastChecks: Record<
  GeminiServiceKey,
  {
    checkedAt?: string;
    checkedAtMs?: number;
    error?: string | null;
    verified?: boolean;
    billingRequired?: boolean;
  }
> = {
  tutor: {},
  image: {},
  video: {},
};

const LIVE_PROBE_TTL_MS = 60_000;
let liveTutorProbeInFlight: Promise<boolean> | null = null;

interface ServerUsageState {
  startedAt: string;
  totalRequests: number;
  tutorRequests: number;
  imageRequests: number;
  videoRequests: number;
  totalQuestionsSolved: number;
  totalVisualsGenerated: number;
  totalVisualsEdited: number;
  totalStudioRuns: number;
  successCount: number;
  errorCount: number;
  totalLatencyMs: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  freeTierRequests: number;
  paidTierRequests: number;
  errorBreakdown: Record<string, number>;
  perModel: Record<string, GeminiAiPerModelUsage>;
}

function createInitialUsageState(): ServerUsageState {
  return {
    startedAt: new Date().toISOString(),
    totalRequests: 0,
    tutorRequests: 0,
    imageRequests: 0,
    videoRequests: 0,
    totalQuestionsSolved: 0,
    totalVisualsGenerated: 0,
    totalVisualsEdited: 0,
    totalStudioRuns: 0,
    successCount: 0,
    errorCount: 0,
    totalLatencyMs: 0,
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    freeTierRequests: 0,
    paidTierRequests: 0,
    errorBreakdown: {},
    perModel: {},
  };
}

function loadPersistedUsageState(): ServerUsageState {
  const base = createInitialUsageState();
  try {
    if (!fs.existsSync(USAGE_PERSIST_PATH)) return base;
    const raw = fs.readFileSync(USAGE_PERSIST_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerUsageState>;
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      startedAt: typeof parsed.startedAt === 'string' && parsed.startedAt ? parsed.startedAt : base.startedAt,
      totalRequests: Number(parsed.totalRequests) || 0,
      tutorRequests: Number(parsed.tutorRequests) || 0,
      imageRequests: Number(parsed.imageRequests) || 0,
      videoRequests: Number(parsed.videoRequests) || 0,
      totalQuestionsSolved: Number(parsed.totalQuestionsSolved) || 0,
      totalVisualsGenerated: Number(parsed.totalVisualsGenerated) || 0,
      totalVisualsEdited: Number(parsed.totalVisualsEdited) || 0,
      totalStudioRuns: Number(parsed.totalStudioRuns) || 0,
      successCount: Number(parsed.successCount) || 0,
      errorCount: Number(parsed.errorCount) || 0,
      totalLatencyMs: Number(parsed.totalLatencyMs) || 0,
      promptTokens: Number(parsed.promptTokens) || 0,
      outputTokens: Number(parsed.outputTokens) || 0,
      totalTokens: Number(parsed.totalTokens) || 0,
      estimatedCostUsd: Number(parsed.estimatedCostUsd) || 0,
      freeTierRequests: Number(parsed.freeTierRequests) || 0,
      paidTierRequests: Number(parsed.paidTierRequests) || 0,
      errorBreakdown:
        parsed.errorBreakdown && typeof parsed.errorBreakdown === 'object' ? { ...parsed.errorBreakdown } : {},
      perModel: parsed.perModel && typeof parsed.perModel === 'object' ? { ...parsed.perModel } : {},
    };
  } catch {
    return base;
  }
}

const usageStats: ServerUsageState = loadPersistedUsageState();

let persistTimer: NodeJS.Timeout | null = null;
function schedulePersistUsage() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.writeFileSync(USAGE_PERSIST_PATH, JSON.stringify(usageStats), 'utf-8');
    } catch {
      // Non-fatal in ephemeral environments
    }
  }, 250);
}

const MAX_DIAGNOSTICS = 40;
const diagnosticsBuffer: GeminiAiDiagnosticEntry[] = [];

export async function ensureLiveTutorVerification(force = false): Promise<boolean> {
  if (!hasGeminiApiKey() || !runtimeConfig.aiTutorEnabled) {
    return false;
  }
  const existing = serviceLastChecks.tutor;
  const ageMs = existing.checkedAtMs ? Date.now() - existing.checkedAtMs : Infinity;
  if (!force && existing.checkedAtMs && ageMs < LIVE_PROBE_TTL_MS) {
    return Boolean(existing.verified && !existing.error);
  }
  if (liveTutorProbeInFlight) return liveTutorProbeInFlight;

  liveTutorProbeInFlight = (async () => {
    const candidateModels = getTutorCandidateModels(runtimeConfig.tutorModel || DEFAULT_TUTOR_MODEL);
    let lastClassified: ClassifiedGeminiError | null = null;
    let lastBillingRequired = false;

    for (const model of candidateModels) {
      const startedAt = Date.now();
      try {
        const ai = createGeminiClient(22000);
        const res = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model,
              contents: 'OK',
            }),
          { maxAttempts: 2, timeoutMs: 22000, model }
        );
        const ok = Boolean((res.text || '').trim());
        if (ok) {
          promoteWorkingTutorModel(model);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model,
            latencyMs: Date.now() - startedAt,
            operation: 'health_probe',
            usage: extractGeminiTokenUsage(res),
            isHealthProbe: true,
          });
          return true;
        }
      } catch (err) {
        const classified = classifyGeminiError(err, model);
        lastClassified = classified;
        lastBillingRequired =
          Boolean(classified.billingRequired) && (isPaidOnlyGeminiModel(model) || classified.httpStatus === 402);
        if (!shouldFallbackToNextTutorModel(classified) || model === candidateModels[candidateModels.length - 1]) {
          break;
        }
      }
    }

    serviceLastChecks.tutor = {
      checkedAt: new Date().toISOString(),
      checkedAtMs: Date.now(),
      error: lastClassified?.userMessage || 'Unable to verify Gemini Tutor connection.',
      verified: false,
      billingRequired: lastBillingRequired,
    };
    return false;
  })().finally(() => {
    liveTutorProbeInFlight = null;
  });

  return liveTutorProbeInFlight;
}

export function promoteWorkingTutorModel(model: string) {
  const clean = typeof model === 'string' ? model.trim() : '';
  if (clean && runtimeConfig.tutorModel !== clean) {
    runtimeConfig.tutorModel = clean;
    runtimeConfig.updatedAt = new Date().toISOString();
  }
}

export function getGeminiAdminConfig(): GeminiAiAdminConfig {
  return { ...runtimeConfig };
}

export function updateGeminiAdminConfig(
  patch: Partial<{
    aiTutorEnabled: boolean;
    imageProEnabled: boolean;
    videoStudioEnabled: boolean;
    tutorModel: string;
    imageModel: string;
    videoModel: string;
  }>,
  updatedBy: string
): GeminiAiAdminConfig {
  if (typeof patch.aiTutorEnabled === 'boolean') runtimeConfig.aiTutorEnabled = patch.aiTutorEnabled;
  if (typeof patch.imageProEnabled === 'boolean') runtimeConfig.imageProEnabled = patch.imageProEnabled;
  if (typeof patch.videoStudioEnabled === 'boolean') runtimeConfig.videoStudioEnabled = patch.videoStudioEnabled;

  if (typeof patch.tutorModel === 'string' && (TUTOR_MODELS as readonly string[]).includes(patch.tutorModel)) {
    runtimeConfig.tutorModel = patch.tutorModel;
  }
  if (typeof patch.imageModel === 'string' && (IMAGE_MODELS as readonly string[]).includes(patch.imageModel)) {
    runtimeConfig.imageModel = patch.imageModel;
  }
  if (typeof patch.videoModel === 'string' && patch.videoModel === VIDEO_MODEL) {
    runtimeConfig.videoModel = patch.videoModel;
  }

  runtimeConfig.updatedAt = new Date().toISOString();
  runtimeConfig.updatedBy = updatedBy;
  return { ...runtimeConfig };
}

export function isGeminiServiceEnabled(service: GeminiServiceKey): boolean {
  if (service === 'tutor') return runtimeConfig.aiTutorEnabled;
  if (service === 'image') return runtimeConfig.imageProEnabled;
  return runtimeConfig.videoStudioEnabled;
}

export function getServiceLastCheck(service: GeminiServiceKey) {
  return serviceLastChecks[service];
}

export interface RecordGeminiSuccessInput {
  service: GeminiServiceKey;
  model: string;
  latencyMs: number;
  operation?: TrackedGeminiOperation;
  usage?: ExtractedTokenUsage;
  generatedImages?: number;
  videoDurationSec?: number;
  isHealthProbe?: boolean;
}

export function recordGeminiRequestSuccess(
  inputOrService: RecordGeminiSuccessInput | GeminiServiceKey,
  legacyLatencyMs = 0
) {
  const input: RecordGeminiSuccessInput =
    typeof inputOrService === 'string'
      ? {
          service: inputOrService,
          model:
            inputOrService === 'image'
              ? runtimeConfig.imageModel
              : inputOrService === 'video'
                ? runtimeConfig.videoModel
                : runtimeConfig.tutorModel,
          latencyMs: legacyLatencyMs,
          operation:
            inputOrService === 'image'
              ? 'image_generate'
              : inputOrService === 'video'
                ? 'video'
                : 'tutor',
        }
      : inputOrService;

  const {
    service,
    model,
    latencyMs,
    operation = service === 'image' ? 'image_generate' : service === 'video' ? 'video' : 'tutor',
    usage,
    generatedImages,
    videoDurationSec,
    isHealthProbe = false,
  } = input;

  const promptTok = Math.max(0, usage?.promptTokens || 0);
  const outputTok = Math.max(0, usage?.outputTokens || 0);
  const totalTok = Math.max(0, usage?.totalTokens || promptTok + outputTok);
  const cost = calculateGeminiRequestCost({
    model,
    promptTokens: promptTok,
    outputTokens: outputTok,
    generatedImages,
    videoDurationSec,
  });

  usageStats.totalRequests += 1;
  if (service === 'tutor') usageStats.tutorRequests += 1;
  if (service === 'image') usageStats.imageRequests += 1;
  if (service === 'video') usageStats.videoRequests += 1;
  usageStats.successCount += 1;
  usageStats.totalLatencyMs += Math.max(0, Math.round(latencyMs));

  usageStats.promptTokens += promptTok;
  usageStats.outputTokens += outputTok;
  usageStats.totalTokens += totalTok;
  usageStats.estimatedCostUsd =
    Math.round((usageStats.estimatedCostUsd + cost.estimatedCostUsd) * 1_000_000) / 1_000_000;

  if (cost.isFreeTier) usageStats.freeTierRequests += 1;
  else usageStats.paidTierRequests += 1;

  if (!isHealthProbe) {
    if (
      operation === 'tutor' ||
      operation === 'flashcards' ||
      operation === 'coding' ||
      operation.startsWith('workspace_')
    ) {
      usageStats.totalQuestionsSolved += 1;
    } else if (operation === 'image_generate' || operation === 'free_visual_svg') {
      usageStats.totalVisualsGenerated += 1;
    } else if (operation === 'image_edit') {
      usageStats.totalVisualsGenerated += 1;
      usageStats.totalVisualsEdited += 1;
    } else if (operation === 'video') {
      usageStats.totalStudioRuns += 1;
    }
  }

  const prevEntry = usageStats.perModel[model] || createEmptyPerModelEntry(model);
  usageStats.perModel[model] = applyUsageSuccessToModelEntry(prevEntry, {
    promptTokens: promptTok,
    outputTokens: outputTok,
    totalTokens: totalTok,
    generatedImages,
    videoDurationSec,
  });

  serviceLastChecks[service] = {
    checkedAt: new Date().toISOString(),
    checkedAtMs: Date.now(),
    error: null,
    verified: true,
    billingRequired: false,
  };

  schedulePersistUsage();
}

export function recordClientImageEditEvent(kind: 'edit' | 'local_visual' = 'edit') {
  if (kind === 'local_visual') {
    usageStats.totalVisualsGenerated += 1;
  } else {
    usageStats.totalVisualsEdited += 1;
  }
  schedulePersistUsage();
}

export function recordGeminiRequestFailure(
  service: GeminiServiceKey,
  model: string,
  classified: ClassifiedGeminiError
) {
  usageStats.totalRequests += 1;
  if (service === 'tutor') usageStats.tutorRequests += 1;
  if (service === 'image') usageStats.imageRequests += 1;
  if (service === 'video') usageStats.videoRequests += 1;
  usageStats.errorCount += 1;
  usageStats.errorBreakdown[classified.errorCode] = (usageStats.errorBreakdown[classified.errorCode] || 0) + 1;

  const prevEntry = usageStats.perModel[model] || createEmptyPerModelEntry(model);
  usageStats.perModel[model] = {
    ...prevEntry,
    requests: prevEntry.requests + 1,
    failures: prevEntry.failures + 1,
  };

  const now = new Date().toISOString();
  serviceLastChecks[service] = {
    checkedAt: now,
    checkedAtMs: Date.now(),
    error: classified.userMessage,
    verified: false,
    billingRequired: classified.billingRequired,
  };
  diagnosticsBuffer.unshift({
    id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    service,
    model,
    errorCode: classified.errorCode as GeminiAiErrorCode,
    message: classified.userMessage,
    httpStatus: classified.httpStatus,
    billingRequired: classified.billingRequired,
    quotaExceeded: classified.quotaExceeded,
    timestamp: now,
  });
  if (diagnosticsBuffer.length > MAX_DIAGNOSTICS) {
    diagnosticsBuffer.length = MAX_DIAGNOSTICS;
  }

  schedulePersistUsage();
}

export function recordServiceHealthCheck(
  service: GeminiServiceKey,
  errorMessage: string | null,
  billingRequired = false
) {
  serviceLastChecks[service] = {
    checkedAt: new Date().toISOString(),
    checkedAtMs: Date.now(),
    error: errorMessage,
    verified: errorMessage === null,
    billingRequired,
  };
}

export function clearGeminiDiagnostics() {
  diagnosticsBuffer.length = 0;
  serviceLastChecks.tutor = {
    checkedAt: new Date().toISOString(),
    checkedAtMs: Date.now(),
    error: null,
    verified: undefined,
    billingRequired: false,
  };
  serviceLastChecks.image = {
    checkedAt: new Date().toISOString(),
    checkedAtMs: Date.now(),
    error: null,
    verified: undefined,
    billingRequired: false,
  };
  serviceLastChecks.video = {
    checkedAt: new Date().toISOString(),
    checkedAtMs: Date.now(),
    error: null,
    verified: undefined,
    billingRequired: false,
  };
}

export function buildGeminiStatusResponse(videoQueueSummary: {
  activeCount: number;
  queuedCount: number;
  processingCount: number;
}): GeminiAiStatusResponse {
  const keyConfigured = hasGeminiApiKey();

  const makeServiceStatus = (
    service: GeminiServiceKey,
    label: string,
    model: string,
    enabled: boolean,
    tierNote: string
  ): GeminiServiceHealthItem => {
    const check = serviceLastChecks[service];
    const requiresPaidTier = isPaidOnlyGeminiModel(model) || Boolean(check.billingRequired);
    const tierBlocked = Boolean(check.billingRequired);
    let status: GeminiServiceHealthItem['status'] = 'ready';
    let connectionLabel: GeminiServiceHealthItem['connectionLabel'] = 'Connected';
    let verified = Boolean(check.verified);

    if (!enabled) {
      status = 'disabled';
      connectionLabel = 'Offline';
      verified = false;
    } else if (!keyConfigured) {
      status = 'unconfigured';
      connectionLabel = 'Offline';
      verified = false;
    } else if (check.error) {
      status = 'error';
      connectionLabel = tierBlocked ? 'Paid Tier Required' : 'Temporarily unavailable';
      verified = false;
    } else if (service === 'tutor' && check.checkedAtMs && !check.verified) {
      status = 'error';
      connectionLabel = 'Temporarily unavailable';
      verified = false;
    }

    return {
      service,
      label,
      model,
      enabled,
      configured: keyConfigured,
      verified,
      requiresPaidTier,
      tierBlocked,
      connectionLabel,
      status,
      tierNote,
      lastCheckedAt: check.checkedAt,
      lastError: check.error || null,
    };
  };

  const totalHandled = usageStats.successCount || 1;
  const activeModels = [runtimeConfig.tutorModel, runtimeConfig.imageModel, runtimeConfig.videoModel];
  const mergedPerModelMap = new Map<string, GeminiAiPerModelUsage>();
  for (const m of activeModels) {
    mergedPerModelMap.set(m, usageStats.perModel[m] || createEmptyPerModelEntry(m));
  }
  for (const [m, row] of Object.entries(usageStats.perModel)) {
    mergedPerModelMap.set(m, row);
  }

  return {
    ok: keyConfigured,
    keyConfigured,
    provider: 'Google Gemini API',
    config: { ...runtimeConfig },
    services: {
      tutor: makeServiceStatus(
        'tutor',
        'AI Tutor',
        runtimeConfig.tutorModel,
        runtimeConfig.aiTutorEnabled,
        'Free-tier active (gemini-3.1-flash-lite with automatic model fallback)'
      ),
      image: makeServiceStatus(
        'image',
        'AI Image Pro',
        runtimeConfig.imageModel,
        runtimeConfig.imageProEnabled,
        'Free SVG Visual Studio active without billing; Cloud Gemini Image Pro requires billed project'
      ),
      video: makeServiceStatus(
        'video',
        'AI Video Studio',
        runtimeConfig.videoModel,
        runtimeConfig.videoStudioEnabled,
        'Free 16:9/9:16 Explainer Video Studio active; Cloud Gemini Omni 1.2 Flash requires paid tier'
      ),
    },
    videoQueue: {
      ...videoQueueSummary,
      maxConcurrentPerUser: MAX_CONCURRENT_VIDEO_JOBS_PER_USER,
    },
    usage: {
      startedAt: usageStats.startedAt,
      totalRequests: usageStats.totalRequests,
      tutorRequests: usageStats.tutorRequests,
      imageRequests: usageStats.imageRequests,
      videoRequests: usageStats.videoRequests,
      totalQuestionsSolved: usageStats.totalQuestionsSolved,
      totalVisualsGenerated: usageStats.totalVisualsGenerated,
      totalVisualsEdited: usageStats.totalVisualsEdited,
      totalStudioRuns: usageStats.totalStudioRuns,
      successCount: usageStats.successCount,
      errorCount: usageStats.errorCount,
      promptTokens: usageStats.promptTokens,
      outputTokens: usageStats.outputTokens,
      totalTokens: usageStats.totalTokens,
      estimatedCostUsd: usageStats.estimatedCostUsd,
      freeTierRequests: usageStats.freeTierRequests,
      paidTierRequests: usageStats.paidTierRequests,
      avgLatencyMs: Math.round(usageStats.totalLatencyMs / totalHandled),
      errorBreakdown: { ...usageStats.errorBreakdown },
      perModel: Array.from(mergedPerModelMap.values()),
    },
    diagnostics: [...diagnosticsBuffer],
  };
}

export async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number; timeoutMs?: number; model?: string } = {}
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(3, options.maxAttempts ?? 2));
  const baseDelayMs = options.baseDelayMs ?? 350;
  const timeoutMs = options.timeoutMs ?? 25000;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const attemptStart = Date.now();
    try {
      return await new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Gemini API request timed out after ${Math.round(timeoutMs / 1000)}s.`));
        }, timeoutMs);
        fn()
          .then((res) => {
            clearTimeout(timer);
            resolve(res);
          })
          .catch((err) => {
            clearTimeout(timer);
            reject(err);
          });
      });
    } catch (err) {
      lastErr = err;
      const elapsed = Date.now() - attemptStart;
      const classified = classifyGeminiError(err, options.model);
      const isTimeoutErr =
        err instanceof Error && err.message.toLowerCase().includes('timed out');
      if (!classified.retryable || isTimeoutErr || elapsed >= 18000 || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}
