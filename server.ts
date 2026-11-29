import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import fs from 'fs';
import crypto from 'crypto';
import zlib from 'zlib';
import { buildAdaptiveChatSystemPrompt } from './src/utils/chatPromptBuilder.ts';
import {
  AiUsageMonitor,
  ASPECT_RATIO_DIMENSIONS,
  createAsyncConcurrencyLimiter,
  DEFAULT_OPENAI_MODEL,
  estimateTokenCountFromText,
  extractTextFromDocxXml,
  FAST_OPENAI_MODEL,
  TTS_GEMINI_MODEL,
  TTS_OPENAI_MODEL,
  sanitizeSvgForAspectRatio,
  selectAiStrategy,
  type AiAspectRatio,
  type AiResolutionPreset,
  type AiThinkingDepth,
  type AiVisualStyleMode,
} from './src/utils/aiRouter.ts';
import {
  buildXpEventId,
  calculateActivityXpPoints,
  evaluateChapterQuizSubmission,
  MAX_XP_PER_EVENT,
  XP_BASE_REWARDS,
} from './src/utils/xpEngine.ts';
import {
  computeRetryDelayMs,
  extractFollowUpQuestions,
  toUserSafeChatError,
} from './src/utils/chatResilience.ts';
import type { ChatJobStage, ChatJobStatus } from './src/utils/chatResilience.ts';
import type { XpActivityType } from './src/types/index.ts';
import { INITIAL_XP_STORE_ITEMS } from './src/utils/xpStoreUtils.ts';
import {
  VideoJobQueueManager,
  clampDailyVideoQuota,
  DEFAULT_DAILY_VIDEO_QUOTA,
  type VideoJobRecord,
} from './src/utils/videoQueue.ts';
import {
  computeServerSideGameReward,
  MAX_DAILY_GAME_COINS,
  MAX_DAILY_GAME_XP,
  type GameRewardClaimPayload,
} from './src/utils/gamingRewards.ts';
import {
  classifyOpenAiError,
  redactSecretStrings,
  SlidingWindowRateLimiter,
} from './src/utils/aiDiagnostics.ts';
import { classifyNaroxaQuery } from './src/utils/naroxaRouter.ts';
import {
  getConfiguredOpenAiFastModel,
  getConfiguredOpenAiModel,
  NexoraOpenAiEngine,
  type NexoraOpenAiTurn,
} from './server/nexoraOpenAiEngine.ts';
import {
  NexoraMultiAiEngine,
} from './server/nexoraMultiAiEngine.ts';
import { createNaroxaImageRouter } from './server/naroxaImageEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const SUPER_ADMIN_EMAIL = 'vermasantosh15885@gmail.com';

// Baseline HTTP Security Headers + Same-Origin Mutating Guard
app.use((req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  const isMutatingApi =
    req.path.startsWith('/api/') &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (isMutatingApi && typeof req.headers.origin === 'string' && req.headers.origin.trim()) {
    try {
      const originUrl = new URL(req.headers.origin.trim());
      const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase();
      const configuredAppHost = process.env.APP_URL ? new URL(process.env.APP_URL).hostname.toLowerCase() : '';
      const originHost = originUrl.hostname.toLowerCase();
      const isTrustedHost =
        originHost === hostHeader ||
        originHost === 'localhost' ||
        originHost === '127.0.0.1' ||
        (configuredAppHost && originHost === configuredAppHost) ||
        originHost.endsWith('.run.app');
      if (!isTrustedHost) {
        res.status(403).json({
          error: 'CROSS_ORIGIN_BLOCKED',
          message: 'Cross-origin mutating requests are blocked.',
        });
        return;
      }
    } catch {
      res.status(403).json({
        error: 'INVALID_ORIGIN',
        message: 'Invalid Origin header.',
      });
      return;
    }
  }
  next();
});

function readFirebaseAppletConfig(): Record<string, any> {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

function getFirebaseWebApiKey(): string {
  const parsed = readFirebaseAppletConfig();
  return typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
}

function getFirebaseProjectId(): string {
  const parsed = readFirebaseAppletConfig();
  return typeof parsed?.projectId === 'string' ? parsed.projectId.trim() : '';
}

// Body parsing middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const DEFAULT_MODEL = DEFAULT_OPENAI_MODEL;
const FAST_FALLBACK_MODEL = FAST_OPENAI_MODEL;
const CHAT_JOB_TIMEOUT_MS = Number(process.env.AI_CHAT_TIMEOUT_MS) || 5 * 60 * 1000;
const CHAT_JOB_RETENTION_MS = 30 * 60 * 1000;

const aiUsageMonitor = new AiUsageMonitor();
const openAiEngine = new NexoraOpenAiEngine({ usageMonitor: aiUsageMonitor });
const multiAiEngine = new NexoraMultiAiEngine({
  usageMonitor: aiUsageMonitor,
  openAiEngine,
});
const aiConcurrencyLimiter = createAsyncConcurrencyLimiter(
  Number(process.env.AI_MAX_CONCURRENCY) || 6
);
const xpRateLimiter = new SlidingWindowRateLimiter(30, 60_000);

function extractDocxPlainText(buf: Buffer): string {
  try {
    let offset = 0;
    while (offset + 30 < buf.length) {
      if (buf.readUInt32LE(offset) !== 0x04034b50) break;
      const compressionMethod = buf.readUInt16LE(offset + 8);
      const compressedSize = buf.readUInt32LE(offset + 18);
      const fileNameLen = buf.readUInt16LE(offset + 26);
      const extraLen = buf.readUInt16LE(offset + 28);
      const fileNameStart = offset + 30;
      const dataStart = fileNameStart + fileNameLen + extraLen;
      const fileName = buf.subarray(fileNameStart, fileNameStart + fileNameLen).toString('utf-8');
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > buf.length) break;

      if (fileName === 'word/document.xml') {
        const rawSlice = buf.subarray(dataStart, dataEnd);
        const xmlStr =
          compressionMethod === 8
            ? zlib.inflateRawSync(rawSlice).toString('utf-8')
            : compressionMethod === 0
            ? rawSlice.toString('utf-8')
            : '';
        return extractTextFromDocxXml(xmlStr);
      }
      if (compressedSize === 0 && compressionMethod === 8) break;
      offset = dataEnd;
    }
  } catch {
    // Graceful fallback if DOCX archive uses data descriptors
  }
  return '';
}

interface AiDiagnosticEntry {
  id: string;
  timestamp: string;
  route: string;
  code: string;
  status: number;
  model?: string;
  jobId?: string;
  elapsedMs?: number;
  detail: string;
}

const aiDiagnosticLogs: AiDiagnosticEntry[] = [];

function recordAiDiagnostic(entry: Omit<AiDiagnosticEntry, 'id' | 'timestamp'>): void {
  const fullEntry: AiDiagnosticEntry = {
    id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
    detail: sanitizeErrorDetail(entry.detail),
  };
  aiDiagnosticLogs.unshift(fullEntry);
  if (aiDiagnosticLogs.length > 60) {
    aiDiagnosticLogs.length = 60;
  }
  console.error('[NEXORA_AI_DIAGNOSTIC]', JSON.stringify(fullEntry));
}

const aiRateLimiter = new SlidingWindowRateLimiter(45, 60_000);

function parseModelJsonObject(rawText: string): Record<string, any> {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return {};
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new SyntaxError('Model returned invalid JSON');
  }
}

function sanitizeErrorDetail(raw: string): string {
  return redactSecretStrings(raw || '').slice(0, 260);
}

function isUserCancellationError(error: any): boolean {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  return code === 'USER_CANCELLED' || msg.includes('user_cancelled');
}

function parseAiError(error: any): {
  status: number;
  code: string;
  message: string;
  detail?: string;
  isInvalidKey: boolean;
} {
  const rawMessage = typeof error?.message === 'string' ? error.message : String(error || 'Unknown AI error');
  const detail = sanitizeErrorDetail(rawMessage);

  if (isUserCancellationError(error)) {
    return {
      status: 499,
      code: 'USER_CANCELLED',
      message: '',
      detail,
      isInvalidKey: false,
    };
  }

  if (error instanceof SyntaxError || rawMessage.toLowerCase().includes('invalid json')) {
    return {
      status: 502,
      code: 'AI_INVALID_JSON',
      message: toUserSafeChatError({ code: 'AI_INVALID_JSON', status: 502 }).userMessage,
      detail,
      isInvalidKey: false,
    };
  }

  const classified = classifyOpenAiError({
    code: error?.code,
    status: error?.status,
    message: rawMessage,
    name: error?.name,
    type: error?.type || error?.error?.type,
  });

  return {
    status: classified.httpStatus,
    code: classified.category,
    message: toUserSafeChatError({
      code: classified.category,
      status: classified.httpStatus,
      rawMessage,
    }).userMessage,
    detail: classified.adminSummary,
    isInvalidKey:
      classified.category === 'MISSING_API_KEY' ||
      classified.category === 'INVALID_API_KEY' ||
      classified.category === 'INSUFFICIENT_CREDITS',
  };
}

function createAbortCancelledError(): Error {
  const err = new Error('USER_CANCELLED');
  err.name = 'AbortError';
  (err as any).code = 'USER_CANCELLED';
  return err;
}

async function sleepWithAbort(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw createAbortCancelledError();
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortCancelledError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// Health and Multi-AI status check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  const projectId = getFirebaseProjectId() || 'gen-lang-client-0249649312';
  const firebaseConfigured = Boolean(getFirebaseWebApiKey());
  const statusSnap = multiAiEngine.buildStatusSnapshot(projectId, firebaseConfigured);
  const openAiSnap = openAiEngine.buildStatusSnapshot(projectId, firebaseConfigured);

  res.json({
    ok: true,
    status: 'healthy',
    hasAiKey: statusSnap.configured,
    multiAiConfigured: statusSnap.configured,
    geminiConfigured: statusSnap.geminiConfigured,
    huggingFaceConfigured: statusSnap.huggingFaceConfigured,
    openaiConfigured: openAiSnap.configured,
    activeProviderId: statusSnap.activeProviderId,
    activeProviderLabel: statusSnap.activeProviderLabel,
    model: statusSnap.activeModel,
    activeModel: statusSnap.activeModel,
    fastModel: statusSnap.fastModel,
    provider: statusSnap.provider,
    configuredEnvVar: statusSnap.keySource,
    providers: statusSnap.providers,
    multiAi: {
      configured: statusSnap.configured,
      status: statusSnap.status,
      activeProviderId: statusSnap.activeProviderId,
      activeModel: statusSnap.activeModel,
      fastModel: statusSnap.fastModel,
      lastErrorCode: statusSnap.lastError?.code || null,
    },
    openai: {
      configured: openAiSnap.configured,
      activeModel: openAiSnap.activeModel,
      fastModel: openAiSnap.fastModel,
      status: openAiSnap.status,
      lastErrorCode: openAiSnap.lastError?.code || null,
    },
    timestamp: new Date().toISOString(),
  });
});

async function verifyFirebaseIdTokenFromString(
  rawAuthHeader: string
): Promise<
  | { ok: true; uid: string; email: string; emailVerified: boolean; isSuperAdmin: boolean }
  | { ok: false; status: number; reason: string }
> {
  const token = rawAuthHeader.startsWith('Bearer ') ? rawAuthHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, reason: 'MISSING_TOKEN' };
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return { ok: false, status: 500, reason: 'FIREBASE_CONFIG_MISSING' };
  }

  try {
    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!verifyResp.ok) {
      return { ok: false, status: 401, reason: 'INVALID_TOKEN' };
    }

    const data = (await verifyResp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const fbUser = data?.users?.[0];
    if (!fbUser || !fbUser.email) {
      return { ok: false, status: 401, reason: 'USER_NOT_FOUND' };
    }

    const isSuperAdmin =
      fbUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() &&
      fbUser.emailVerified === true;

    return {
      ok: true,
      uid: fbUser.localId || '',
      email: fbUser.email,
      emailVerified: Boolean(fbUser.emailVerified),
      isSuperAdmin,
    };
  } catch (err) {
    console.error('[AUTH_VERIFY_ERROR]', err instanceof Error ? err.message : err);
    return { ok: false, status: 503, reason: 'AUTH_SERVICE_UNREACHABLE' };
  }
}

async function verifyFirebaseIdTokenFromReq(req: Request) {
  return verifyFirebaseIdTokenFromString(String(req.headers.authorization || ''));
}

async function enforceAiRouteGuard(req: Request, res: Response): Promise<boolean> {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  let rateKey = `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;

  if (authHeader.startsWith('Bearer ')) {
    const verified = await verifyFirebaseIdTokenFromString(authHeader);
    if (!verified.ok) {
      res.status(verified.status).json({
        error: verified.reason,
        message: 'Your session verification failed. Please sign in again.',
      });
      return false;
    }
    rateKey = `uid:${verified.uid}`;
  }

  const rate = aiRateLimiter.check(rateKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: 'AI_RATE_LIMITED',
      message: `Please wait ${rate.retryAfterSec}s before sending more AI requests.`,
    });
    return false;
  }
  return true;
}

const naroxaImageEngine = createNaroxaImageRouter({
  multiAiEngine,
  verifyUser: async (req) => {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      return { ok: false, status: authResult.status, reason: authResult.reason };
    }
    return {
      ok: true,
      uid: authResult.uid,
      email: authResult.email,
      isSuperAdmin: authResult.isSuperAdmin,
    };
  },
  enforceAiEnabled: enforceAiRouteGuard,
});

app.use('/api/naroxa/image', naroxaImageEngine.router);

app.get('/api/naroxa/live/status', (_req: Request, res: Response): void => {
  const statusSnap = multiAiEngine.buildStatusSnapshot(
    getFirebaseProjectId() || 'gen-lang-client-0249649312',
    Boolean(getFirebaseWebApiKey())
  );
  const imgSnap = naroxaImageEngine.getSnapshot();
  const activeImgProvider =
    imgSnap.providers.find((p) => p.providerId === imgSnap.config.activeProviderId) || imgSnap.providers[0];
  res.json({
    ok: true,
    engine: statusSnap.provider,
    multiAiConfigured: statusSnap.configured,
    geminiConfigured: statusSnap.geminiConfigured,
    huggingFaceConfigured: statusSnap.huggingFaceConfigured,
    openaiConfigured: statusSnap.openaiConfigured,
    activeProviderId: statusSnap.activeProviderId,
    activeModel: statusSnap.activeModel,
    fallbackModel: statusSnap.fastModel,
    localMathEngineReady: true,
    imageStudioReady: Boolean(imgSnap.activeProviderReady && imgSnap.config.imageGenerationEnabled),
    activeImageProvider: imgSnap.activeProvider?.providerId || activeImgProvider?.providerId || 'huggingface_free',
    serverUptimeSec: Math.round(process.uptime()),
    queue: aiConcurrencyLimiter.getStats(),
  });
});

app.post('/api/naroxa/live/ask', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;
  const t0 = Date.now();
  const query = String(req.body?.query || req.body?.message || '').trim();
  const mode = (req.body?.mode || 'qa') as 'qa' | 'math' | 'code' | 'homework' | 'study_plan';
  const academicLevel = String(req.body?.academicLevel || req.body?.grade || '10');
  const language = String(req.body?.language || 'en');
  const hasAttachment = Boolean(req.body?.image || req.body?.attachment?.dataUrl);

  if (!query && !hasAttachment) {
    res.status(400).json({ error: 'EMPTY_PROMPT', message: 'Please enter a question or study request.' });
    return;
  }
  if (query.length > 8000) {
    res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Question must be 8,000 characters or fewer.' });
    return;
  }

  const routeDecision = classifyNaroxaQuery({
    query,
    hasAttachment,
    academicLevel,
    mode,
  });

  if (routeDecision.useLocalSolver && routeDecision.localResult) {
    const latencyMs = Date.now() - t0;
    aiUsageMonitor.record({
      category: 'question',
      model: 'naroxa-math-engine',
      promptTokens: estimateTokenCountFromText(query),
      outputTokens: estimateTokenCountFromText(routeDecision.localResult.answerText),
      latencyMs,
      success: true,
    });
    res.json({
      ok: true,
      routedVia: 'local_math_engine',
      route: routeDecision.route,
      category: routeDecision.localResult.category,
      reply: routeDecision.localResult.answerText,
      finalAnswer: routeDecision.localResult.finalAnswer,
      steps: routeDecision.localResult.steps,
      model: 'naroxa-math-engine',
      latencyMs,
      suggestedFollowUps: [
        'Explain each step in simpler detail',
        'Give me 2 similar practice problems',
      ],
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (!multiAiEngine.isConfigured()) {
    res.status(503).json({
      error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
    });
    return;
  }

  const parsedPayload = parseChatPayload({
    message: query,
    history: req.body?.history || [],
    image: req.body?.image || null,
    attachment: req.body?.attachment || null,
    language,
    context: {
      academicLevel,
      subject: req.body?.subject,
      chapter: req.body?.chapter,
    },
  });

  if (parsedPayload.ok === false) {
    res.status(parsedPayload.status).json({
      error: parsedPayload.code,
      message: parsedPayload.message,
    });
    return;
  }

  const abortCtrl = new AbortController();
  const onClose = () => {
    if (!res.writableFinished) abortCtrl.abort(createAbortCancelledError());
  };
  res.on('close', onClose);

  try {
    const result = await streamChatWithResilience({
      turns: parsedPayload.data.turns,
      systemInstruction: parsedPayload.data.systemInstruction,
      thinkingDepth: parsedPayload.data.thinkingDepth,
      primaryModel: parsedPayload.data.primaryModel,
      fallbackModel: parsedPayload.data.fallbackModel,
      maxOutputTokens: parsedPayload.data.maxOutputTokens,
      inputCharCount: parsedPayload.data.inputCharCount,
      enableCache: parsedPayload.data.enableCache,
      signal: abortCtrl.signal,
    });
    if (res.writableEnded) return;
    res.json({
      ok: true,
      routedVia: 'openai_responses',
      route: routeDecision.route,
      reply: result.replyText,
      model: result.modelUsed,
      latencyMs: Date.now() - t0,
      suggestedFollowUps: extractFollowUpQuestions(result.replyText),
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (isUserCancellationError(error) || res.writableEnded) return;
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/naroxa/live/ask',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({ code: parsed.code, status: parsed.status, rawMessage: error?.message }).userMessage,
    });
  } finally {
    res.off('close', onClose);
  }
});

app.post('/api/naroxa/live/stream', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;
  const query = String(req.body?.query || req.body?.message || '').trim();
  const hasAttachment = Boolean(req.body?.image || req.body?.attachment?.dataUrl);
  const routeDecision = classifyNaroxaQuery({
    query,
    hasAttachment,
    academicLevel: String(req.body?.academicLevel || '10'),
    mode: req.body?.mode || 'qa',
  });

  if (routeDecision.useLocalSolver && routeDecision.localResult) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.flushHeaders?.();
    res.write(`event: stage\ndata: ${JSON.stringify({ stage: 'writing', routedVia: 'local_math_engine' })}\n\n`);
    res.write(`event: chunk\ndata: ${JSON.stringify({ partialText: routeDecision.localResult.answerText })}\n\n`);
    res.write(`event: done\ndata: ${JSON.stringify({
      reply: routeDecision.localResult.answerText,
      routedVia: 'local_math_engine',
      model: 'naroxa-math-engine',
      suggestedFollowUps: ['Explain each step in simpler detail', 'Give 2 practice problems'],
      timestamp: new Date().toISOString(),
    })}\n\n`);
    res.end();
    return;
  }

  req.body = { ...req.body, message: query };
  if (!multiAiEngine.isConfigured()) {
    res.status(503).json({
      error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
    });
    return;
  }
  const parsedPayload = parseChatPayload(req.body);
  if (parsedPayload.ok === false) {
    res.status(parsedPayload.status).json({ error: parsedPayload.code, message: parsedPayload.message });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.flushHeaders?.();

  const abortCtrl = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) abortCtrl.abort(createAbortCancelledError());
  });
  try {
    res.write(`event: stage\ndata: ${JSON.stringify({ stage: 'thinking', routedVia: routeDecision.route })}\n\n`);
    const result = await streamChatWithResilience({
      turns: parsedPayload.data.turns,
      systemInstruction: parsedPayload.data.systemInstruction,
      thinkingDepth: parsedPayload.data.thinkingDepth,
      primaryModel: parsedPayload.data.primaryModel,
      fallbackModel: parsedPayload.data.fallbackModel,
      maxOutputTokens: parsedPayload.data.maxOutputTokens,
      inputCharCount: parsedPayload.data.inputCharCount,
      enableCache: parsedPayload.data.enableCache,
      signal: abortCtrl.signal,
      onStageChange: (stage) => {
        if (!res.writableEnded) res.write(`event: stage\ndata: ${JSON.stringify({ stage })}\n\n`);
      },
      onChunk: (partialText) => {
        if (!res.writableEnded) res.write(`event: chunk\ndata: ${JSON.stringify({ partialText })}\n\n`);
      },
    });
    if (!res.writableEnded) {
      res.write(`event: done\ndata: ${JSON.stringify({
        reply: result.replyText,
        routedVia: routeDecision.route,
        model: result.modelUsed,
        suggestedFollowUps: extractFollowUpQuestions(result.replyText),
        timestamp: new Date().toISOString(),
      })}\n\n`);
      res.end();
    }
  } catch (err: any) {
    if (!res.writableEnded) {
      const parsed = parseAiError(err);
      res.write(`event: error\ndata: ${JSON.stringify({
        code: parsed.code,
        message: toUserSafeChatError({ code: parsed.code, status: parsed.status, rawMessage: err?.message }).userMessage,
      })}\n\n`);
      res.end();
    }
  }
});

app.get('/api/admin/naroxa/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.reason });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
      return;
    }
    const mem = process.memoryUsage();
    res.json({
      ok: true,
      openai: multiAiEngine.buildStatusSnapshot(
        getFirebaseProjectId() || 'gen-lang-client-0249649312',
        Boolean(getFirebaseWebApiKey())
      ),
      usage: aiUsageMonitor.getSnapshot(aiConcurrencyLimiter.getStats()),
      imageStudio: naroxaImageEngine.getSnapshot(),
      videoQueue: videoJobQueue.getGlobalQueueSnapshot(),
      diagnostics: aiDiagnosticLogs.slice(0, 20),
      system: {
        uptimeSec: Math.round(process.uptime()),
        nodeVersion: process.version,
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        firebaseConfigured: Boolean(getFirebaseWebApiKey()),
        firebaseProjectId: getFirebaseProjectId() || 'gen-lang-client-0249649312',
        activeChatJobs: Array.from(chatJobs.values()).filter((j) => j.status === 'processing').length,
        recentDiagnosticsCount: aiDiagnosticLogs.length,
      },
    });
  } catch (err) {
    console.error('Admin Naroxa status error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'STATUS_LOAD_FAILED', message: 'Unable to load runtime status.' });
    }
  }
});

// Backend Admin Verification Endpoint (verifies Firebase ID token cryptographically via Identity Toolkit)
app.post('/api/admin/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await verifyFirebaseIdTokenFromReq(req);
    if (!result.ok) {
      res.status(result.status).json({ isAdmin: false, isSuperAdmin: false, reason: result.reason });
      return;
    }

    res.json({
      isAdmin: result.isSuperAdmin,
      isSuperAdmin: result.isSuperAdmin,
      uid: result.uid,
      email: result.email,
      emailVerified: result.emailVerified,
    });
  } catch (err) {
    console.error('Admin verify error:', err);
    res.status(500).json({ isAdmin: false, isSuperAdmin: false, reason: 'VERIFICATION_FAILED' });
  }
});

// Strict Backend Admin Route Access Guard (401 unauthenticated, 403 non-admin, 200 verified admin)
app.get('/api/admin/access-check', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await verifyFirebaseIdTokenFromReq(req);
    if (!result.ok) {
      res.status(result.status).json({
        authorized: false,
        error: result.reason,
        message: 'Authentication required to access NAXORA Admin controls.',
      });
      return;
    }

    if (!result.isSuperAdmin) {
      res.status(403).json({
        authorized: false,
        error: 'ADMIN_ACCESS_REQUIRED',
        message: 'Access denied. Administrator privileges are required.',
      });
      return;
    }

    res.json({
      authorized: true,
      isSuperAdmin: true,
      uid: result.uid,
      email: result.email,
    });
  } catch (err) {
    console.error('Admin access-check error:', err);
    res.status(500).json({
      authorized: false,
      error: 'ACCESS_CHECK_FAILED',
      message: 'Unable to verify administrator privileges.',
    });
  }
});

// Admin-Only XP Store & Study Product Publish Validation Endpoint
app.post('/api/admin/store/validate-publish', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        authorized: false,
        error: authResult.reason,
        message: 'Authentication required to manage XP Store products.',
      });
      return;
    }

    if (!authResult.isSuperAdmin) {
      res.status(403).json({
        authorized: false,
        error: 'ADMIN_ACCESS_REQUIRED',
        message: 'Access denied. Administrator privileges are required to publish store items.',
      });
      return;
    }

    const {
      name,
      description,
      priceXp,
      category,
      availability,
      stockQuantity,
      status,
      imageUrl,
      classLevel,
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanDesc = typeof description === 'string' ? description.trim() : '';
    const cleanImg = typeof imageUrl === 'string' ? imageUrl.trim() : '';
    const safePrice = Number.isFinite(Number(priceXp)) ? Math.floor(Number(priceXp)) : 0;

    if (cleanName.length < 2 || cleanName.length > 100) {
      res.status(400).json({ authorized: true, valid: false, message: 'Product Name must be 2–100 characters.' });
      return;
    }
    if (cleanDesc.length < 4 || cleanDesc.length > 600) {
      res.status(400).json({ authorized: true, valid: false, message: 'Product Description must be 4–600 characters.' });
      return;
    }
    if (safePrice < 0 || safePrice > 1_000_000) {
      res.status(400).json({ authorized: true, valid: false, message: 'XP Price must be between 0 and 1,000,000 XP.' });
      return;
    }
    if (!cleanImg || cleanImg.startsWith('blob:') || cleanImg.startsWith('file:')) {
      res.status(400).json({ authorized: true, valid: false, message: 'A permanent cover image URL is required (temporary blob URLs are rejected).' });
      return;
    }
    const allowedCats = new Set([
      'Premium Study Materials',
      'Profile Customization',
      'Exclusive Badges',
      'Study Rewards',
      'App Themes',
      'Chat Customization',
      'Special Rewards',
    ]);
    if (typeof category !== 'string' || !allowedCats.has(category)) {
      res.status(400).json({ authorized: true, valid: false, message: 'Invalid Product Category.' });
      return;
    }
    if (availability === 'limited' && (!Number.isFinite(Number(stockQuantity)) || Number(stockQuantity) < 0)) {
      res.status(400).json({ authorized: true, valid: false, message: 'Limited stock products require a valid stock count.' });
      return;
    }
    if (typeof status !== 'string' || !['published', 'draft', 'disabled'].includes(status)) {
      res.status(400).json({ authorized: true, valid: false, message: 'Invalid Product Status.' });
      return;
    }
    if (classLevel !== undefined && !['8', '9', '10', 'common'].includes(String(classLevel))) {
      res.status(400).json({ authorized: true, valid: false, message: 'Invalid Class Selection.' });
      return;
    }

    res.json({
      authorized: true,
      valid: true,
      adminUid: authResult.uid,
      validatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Admin store publish validation error:', err);
    res.status(500).json({
      authorized: false,
      valid: false,
      error: 'STORE_PUBLISH_VALIDATION_FAILED',
      message: 'Unable to validate product publication right now.',
    });
  }
});

// XP Store Server-Side Redemption Pre-Validation (verifies ID token, class access, stock, and XP balance)
app.post('/api/store/validate-purchase', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        valid: false,
        error: authResult.reason,
        message: 'Please sign in to redeem XP Store rewards.',
      });
      return;
    }

    const {
      itemId,
      priceXp,
      currentBalance,
      stockQuantity,
      availability,
      itemClassLevel,
      userGrade,
    } = req.body || {};
    const cleanId = typeof itemId === 'string' ? itemId.trim() : '';
    const safePrice = Number.isFinite(Number(priceXp)) ? Math.floor(Number(priceXp)) : 0;
    const safeBalance = Number.isFinite(Number(currentBalance))
      ? Math.max(0, Math.floor(Number(currentBalance)))
      : 0;

    if (!cleanId || safePrice < 0) {
      res.status(400).json({
        valid: false,
        error: 'INVALID_STORE_ITEM',
        message: 'Invalid store reward or XP price.',
      });
      return;
    }

    const builtInCatalogItem = INITIAL_XP_STORE_ITEMS.find((item) => item.id === cleanId);
    const verifiedPrice = builtInCatalogItem ? builtInCatalogItem.priceXp : safePrice;
    const effectiveClassScope = builtInCatalogItem?.classLevel || itemClassLevel;

    if (builtInCatalogItem && safePrice !== builtInCatalogItem.priceXp) {
      res.status(400).json({
        valid: false,
        error: 'PRICE_MISMATCH',
        message: `XP price mismatch detected for ${builtInCatalogItem.name}. Canonical price is ${builtInCatalogItem.priceXp} XP.`,
      });
      return;
    }

    if (
      !authResult.isSuperAdmin &&
      effectiveClassScope &&
      ['8', '9', '10'].includes(String(effectiveClassScope)) &&
      userGrade &&
      String(effectiveClassScope) !== String(userGrade)
    ) {
      res.status(403).json({
        valid: false,
        error: 'CLASS_RESTRICTED',
        message: `This study material is assigned exclusively to Class ${effectiveClassScope}.`,
      });
      return;
    }

    if (availability === 'limited' && Number(stockQuantity ?? 0) <= 0) {
      res.status(409).json({
        valid: false,
        error: 'OUT_OF_STOCK',
        message: 'This limited reward is currently out of stock.',
      });
      return;
    }

    if (safeBalance < verifiedPrice) {
      res.status(400).json({
        valid: false,
        error: 'INSUFFICIENT_XP',
        message: 'Not Enough XP! Complete more activities to unlock this reward.',
        remainingBalance: safeBalance,
      });
      return;
    }

    res.json({
      valid: true,
      uid: authResult.uid,
      itemId: cleanId,
      priceXp: verifiedPrice,
      previousBalance: safeBalance,
      remainingBalance: Math.max(0, safeBalance - verifiedPrice),
      validatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('XP Store purchase validation error:', err);
    res.status(500).json({
      valid: false,
      error: 'STORE_VALIDATION_FAILED',
      message: 'Unable to validate reward purchase right now.',
    });
  }
});

// Protected Study Material Download Authorization Check (requires verified signed-in user)
app.post('/api/store/validate-download', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        authorized: false,
        error: authResult.reason,
        message: 'Sign in required to access purchased study materials.',
      });
      return;
    }

    const { itemId } = req.body || {};
    const cleanId = typeof itemId === 'string' ? itemId.trim() : '';
    if (!cleanId) {
      res.status(400).json({
        authorized: false,
        error: 'MISSING_ITEM_ID',
        message: 'Study material itemId is required.',
      });
      return;
    }

    res.json({
      authorized: true,
      uid: authResult.uid,
      isAdmin: authResult.isSuperAdmin,
      itemId: cleanId,
    });
  } catch (err) {
    console.error('Protected study download check error:', err);
    res.status(500).json({
      authorized: false,
      error: 'DOWNLOAD_AUTH_FAILED',
      message: 'Unable to authorize study material download.',
    });
  }
});

// Authoritative XP Calculation & Validation Endpoint
app.post('/api/xp/calculate', (req: Request, res: Response): void => {
  try {
    const rate = xpRateLimiter.check(`xp:${req.ip || 'anon'}`);
    if (!rate.allowed) {
      res.status(429).json({ error: 'RATE_LIMITED', message: `Please wait ${rate.retryAfterSec}s before recalculating XP.` });
      return;
    }
    const { activityType, referenceId, correctCount, percentage, streakDays } = req.body || {};
    if (
      typeof activityType !== 'string' ||
      !Object.prototype.hasOwnProperty.call(XP_BASE_REWARDS, activityType)
    ) {
      res.status(400).json({ error: 'INVALID_ACTIVITY_TYPE', message: 'Unsupported XP activity type.' });
      return;
    }
    const cleanRef = typeof referenceId === 'string' ? referenceId.trim().slice(0, 120) : '';
    if (!cleanRef) {
      res.status(400).json({ error: 'MISSING_REFERENCE_ID', message: 'Reference ID is required.' });
      return;
    }
    const typedActivity = activityType as XpActivityType;
    const safeCorrect =
      typeof correctCount === 'number' && Number.isFinite(correctCount)
        ? Math.max(0, Math.min(200, Math.floor(correctCount)))
        : 0;
    const safePct =
      typeof percentage === 'number' && Number.isFinite(percentage)
        ? Math.max(0, Math.min(100, Math.round(percentage)))
        : 0;
    const safeStreak =
      typeof streakDays === 'number' && Number.isFinite(streakDays)
        ? Math.max(1, Math.min(3650, Math.floor(streakDays)))
        : 1;

    const points = Math.min(
      MAX_XP_PER_EVENT,
      Math.max(
        1,
        calculateActivityXpPoints(typedActivity, {
          correctCount: safeCorrect,
          percentage: safePct,
          streakDays: safeStreak,
        })
      )
    );
    const eventId = buildXpEventId(typedActivity, cleanRef);
    res.json({
      valid: true,
      eventId,
      activityType: typedActivity,
      points,
      maxAllowed: MAX_XP_PER_EVENT,
    });
  } catch (err) {
    console.error('XP validation error:', err);
    res.status(500).json({ error: 'XP_CALCULATION_FAILED', message: 'Unable to validate XP reward.' });
  }
});

// Server-side Chapter Quiz Validation & Idempotent XP Reward Endpoint
app.post('/api/xp/validate-chapter-quiz', (req: Request, res: Response): void => {
  try {
    const rate = xpRateLimiter.check(`xp:${req.ip || 'anon'}`);
    if (!rate.allowed) {
      res.status(429).json({ error: 'RATE_LIMITED', message: `Please wait ${rate.retryAfterSec}s before submitting quiz validation.` });
      return;
    }
    const { chapterId, questions, answers, passThresholdPct } = req.body || {};
    const cleanChapterId = typeof chapterId === 'string' ? chapterId.trim().slice(0, 120) : '';
    if (!cleanChapterId || !Array.isArray(questions) || questions.length === 0 || questions.length > 100) {
      res.status(400).json({
        error: 'INVALID_CHAPTER_QUIZ_PAYLOAD',
        message: 'chapterId and between 1 and 100 quiz questions are required.',
      });
      return;
    }

    const safeAnswers =
      answers && typeof answers === 'object' ? (answers as Record<string, string | number>) : {};
    const safeThreshold =
      typeof passThresholdPct === 'number' && Number.isFinite(passThresholdPct)
        ? Math.max(40, Math.min(100, Math.round(passThresholdPct)))
        : 60;

    const evalResult = evaluateChapterQuizSubmission(questions, safeAnswers, safeThreshold);
    const referenceId = `chapter_${cleanChapterId}`;
    const eventId = buildXpEventId('chapter_test_completed', referenceId);

    res.json({
      valid: true,
      chapterId: cleanChapterId,
      referenceId,
      eventId,
      ...evalResult,
    });
  } catch (err) {
    console.error('Chapter quiz validation error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to validate chapter quiz.' });
  }
});

function sanitizeServerSvg(svgRaw: string): string {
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

  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg viewBox="0 0 800 500"');
  }
  return cleaned;
}

// =============================================================================
// Resilient Long-Running Chatbot Engine + Background Job Manager
// =============================================================================

interface ParsedChatRequest {
  turns: NexoraOpenAiTurn[];
  systemInstruction: string;
  thinkingDepth: AiThinkingDepth;
  primaryModel: string;
  fallbackModel: string;
  maxOutputTokens: number;
  inputCharCount: number;
  enableCache: boolean;
}

interface ServerChatJob {
  jobId: string;
  ownerKey: string;
  clientRequestId?: string;
  status: ChatJobStatus;
  stage: ChatJobStage;
  createdAtMs: number;
  updatedAtMs: number;
  completedAtMs?: number;
  partialText: string;
  reply?: string;
  suggestedFollowUps?: string[];
  modelUsed?: string;
  userMessage?: string;
  errorCode?: string;
  abortController: AbortController;
}

const chatJobs = new Map<string, ServerChatJob>();
const requestIdToJobId = new Map<string, string>();

async function resolveChatJobCaller(req: Request): Promise<{ ownerKey: string; isSuperAdmin: boolean }> {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.startsWith('Bearer ')) {
    const verified = await verifyFirebaseIdTokenFromString(authHeader);
    if (verified.ok) {
      return { ownerKey: `uid:${verified.uid}`, isSuperAdmin: verified.isSuperAdmin };
    }
  }
  const clientId = String(req.headers['x-nexora-client-id'] || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);
  return {
    ownerKey: `guest:${clientId || String(req.ip || 'anon')}`,
    isSuperAdmin: false,
  };
}

function pruneExpiredChatJobs(): void {
  const now = Date.now();
  for (const [id, job] of chatJobs.entries()) {
    if (job.status !== 'processing' && job.completedAtMs && now - job.completedAtMs > CHAT_JOB_RETENTION_MS) {
      chatJobs.delete(id);
      if (job.clientRequestId && requestIdToJobId.get(job.clientRequestId) === id) {
        requestIdToJobId.delete(job.clientRequestId);
      }
    }
  }
}

function parseChatPayload(
  body: any
): { ok: true; data: ParsedChatRequest } | { ok: false; status: number; code: string; message: string } {
  const { message, history = [], image, attachment, context, language = 'en', isRegenerate = false } = body || {};
  const cleanMessage = typeof message === 'string' ? message.trim() : '';

  if (!cleanMessage && !image && !attachment?.dataUrl) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_PROMPT',
      message: toUserSafeChatError({ code: 'EMPTY_PROMPT', status: 400 }).userMessage,
    };
  }
  if (cleanMessage.length > 16_000) {
    return {
      ok: false,
      status: 400,
      code: 'PROMPT_TOO_LONG',
      message: 'Message is too long. Please keep prompts under 16,000 characters.',
    };
  }

  const resolvedLevel =
    context?.academicLevel || context?.activeClass || context?.grade || '10';
  const systemInstruction = buildAdaptiveChatSystemPrompt({
    message: cleanMessage || `Analyze attached ${attachment?.name || 'study document'}`,
    academicLevel: typeof resolvedLevel === 'string' ? resolvedLevel : String(resolvedLevel),
    subject: typeof context?.subject === 'string' ? context.subject : undefined,
    chapter: typeof context?.chapter === 'string' ? context.chapter : undefined,
    language: typeof language === 'string' ? language : 'en',
  });

  const hasMedia = Boolean(image || attachment?.dataUrl);
  const strategy = selectAiStrategy({
    taskType: 'chat',
    message: cleanMessage,
    academicLevel: typeof resolvedLevel === 'string' ? resolvedLevel : String(resolvedLevel),
    hasAttachment: hasMedia,
    isRegenerate: Boolean(isRegenerate),
    preferredModel: getConfiguredOpenAiModel(),
    fastModel: getConfiguredOpenAiFastModel(),
  });

  const turns: NexoraOpenAiTurn[] = [];
  let inputCharCount = systemInstruction.length;

  // Efficient conversation context trimming to last 14 messages (token & latency optimization)
  if (Array.isArray(history)) {
    const recentHistory = history
      .filter((h: any) => h && !h.isError && typeof h.content === 'string' && h.content.trim().length > 0)
      .slice(-14);
    for (const h of recentHistory) {
      const role: 'user' | 'assistant' = h.sender === 'user' ? 'user' : 'assistant';
      if (turns.length === 0 && role === 'assistant') {
        continue;
      }
      const trimmedText = h.content.trim().slice(0, 4500);
      inputCharCount += trimmedText.length;
      const prev = turns[turns.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push({ kind: 'text', text: trimmedText });
      } else {
        turns.push({
          role,
          parts: [{ kind: 'text', text: trimmedText }],
        });
      }
    }
  }

  const userParts: NexoraOpenAiTurn['parts'] = [];
  if (image && typeof image === 'string') {
    const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      inputCharCount += 1200;
      userParts.push({
        kind: 'image',
        mimeType: match[1],
        dataUrl: image,
      });
    }
  }

  if (attachment && typeof attachment?.dataUrl === 'string') {
    if (attachment.dataUrl.length > 11_000_000) {
      return {
        ok: false,
        status: 400,
        code: 'ATTACHMENT_TOO_LARGE',
        message: toUserSafeChatError({ code: 'ATTACHMENT_TOO_LARGE', status: 400 }).userMessage,
      };
    }
    const match = attachment.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      const mime = match[1].toLowerCase();
      const b64 = match[2];
      const safeName = typeof attachment.name === 'string' ? attachment.name.slice(0, 120) : 'study-file';

      if (mime.startsWith('image/')) {
        inputCharCount += 2000;
        userParts.push({
          kind: 'image',
          mimeType: mime,
          dataUrl: attachment.dataUrl,
        });
      } else if (mime === 'application/pdf') {
        inputCharCount += 2400;
        userParts.push({
          kind: 'file',
          filename: safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`,
          fileDataUrl: attachment.dataUrl,
        });
      } else if (
        mime.includes('wordprocessingml') ||
        safeName.toLowerCase().endsWith('.docx')
      ) {
        const docxBuf = Buffer.from(b64, 'base64');
        const extractedDocx = extractDocxPlainText(docxBuf).slice(0, 40000);
        const docText = extractedDocx
          ? `[Attached Document: ${safeName}]\n${extractedDocx}`
          : `[Attached Word Document: ${safeName}] (Readable text could not be unpacked automatically — ask the student if they would like to paste the text or upload as PDF.)`;
        inputCharCount += docText.length;
        userParts.push({ kind: 'text', text: docText });
      } else if (
        mime.startsWith('text/') ||
        mime === 'application/json' ||
        safeName.toLowerCase().endsWith('.txt') ||
        safeName.toLowerCase().endsWith('.md') ||
        safeName.toLowerCase().endsWith('.csv')
      ) {
        const decodedText = Buffer.from(b64, 'base64').toString('utf-8').slice(0, 40000);
        inputCharCount += decodedText.length;
        userParts.push({
          kind: 'text',
          text: `[Attached Study Notes: ${safeName}]\n${decodedText}`,
        });
      }
    }
  }

  if (cleanMessage) {
    inputCharCount += cleanMessage.length;
    userParts.push({ kind: 'text', text: cleanMessage });
  } else if (attachment?.name) {
    const defaultDocPrompt = `Please analyze the attached study document "${attachment.name}" completely and present clear step-by-step solutions, notes, formulas, and key takeaways.`;
    inputCharCount += defaultDocPrompt.length;
    userParts.push({ kind: 'text', text: defaultDocPrompt });
  }

  const lastTurn = turns[turns.length - 1];
  if (lastTurn && lastTurn.role === 'user') {
    lastTurn.parts.push(...userParts);
  } else {
    turns.push({
      role: 'user',
      parts: userParts,
    });
  }

  return {
    ok: true,
    data: {
      turns,
      systemInstruction,
      thinkingDepth: strategy.thinkingDepth,
      primaryModel: strategy.primaryModel,
      fallbackModel: strategy.fallbackModel,
      maxOutputTokens: strategy.maxOutputTokens,
      inputCharCount,
      enableCache: !hasMedia && turns.length === 1 && !isRegenerate,
    },
  };
}

async function streamChatWithResilience(options: {
  turns: NexoraOpenAiTurn[];
  systemInstruction: string;
  thinkingDepth?: AiThinkingDepth;
  primaryModel?: string;
  fallbackModel?: string;
  maxOutputTokens?: number;
  inputCharCount?: number;
  enableCache?: boolean;
  signal: AbortSignal;
  jobId?: string;
  onChunk?: (accumulatedText: string) => void;
  onStageChange?: (stage: ChatJobStage) => void;
}): Promise<{ replyText: string; modelUsed: string }> {
  return aiConcurrencyLimiter.run(async () => {
    try {
      const res = await multiAiEngine.streamChatResponse({
        turns: options.turns,
        instructions: options.systemInstruction,
        thinkingDepth: options.thinkingDepth,
        primaryModel: options.primaryModel,
        fallbackModel: options.fallbackModel,
        maxOutputTokens: options.maxOutputTokens,
        inputCharCount: options.inputCharCount,
        enableCache: options.enableCache,
        signal: options.signal,
        onChunk: options.onChunk,
        onStageChange: options.onStageChange,
      });
      return { replyText: res.replyText, modelUsed: res.modelUsed };
    } catch (err: any) {
      if (!isUserCancellationError(err)) {
        const parsed = parseAiError(err);
        recordAiDiagnostic({
          route: '/api/chat',
          code: parsed.code,
          status: parsed.status,
          model: options.primaryModel || multiAiEngine.getActivePrimaryModel(),
          jobId: options.jobId,
          detail: parsed.detail || String(err?.message || err),
        });
      }
      throw err;
    }
  }, options.signal);
}

async function runChatJobInBackground(job: ServerChatJob, payload: ParsedChatRequest): Promise<void> {
  try {
    const result = await streamChatWithResilience({
      turns: payload.turns,
      systemInstruction: payload.systemInstruction,
      thinkingDepth: payload.thinkingDepth,
      primaryModel: payload.primaryModel,
      fallbackModel: payload.fallbackModel,
      maxOutputTokens: payload.maxOutputTokens,
      inputCharCount: payload.inputCharCount,
      enableCache: payload.enableCache,
      signal: job.abortController.signal,
      jobId: job.jobId,
      onChunk: (accumulatedText) => {
        if (job.status === 'processing') {
          job.partialText = accumulatedText;
          job.updatedAtMs = Date.now();
        }
      },
      onStageChange: (stage) => {
        if (job.status === 'processing') {
          job.stage = stage;
          job.updatedAtMs = Date.now();
        }
      },
    });

    if (job.abortController.signal.aborted || job.status === 'cancelled') {
      job.status = 'cancelled';
      job.stage = 'cancelled';
      job.completedAtMs = Date.now();
      job.updatedAtMs = Date.now();
      return;
    }

    job.reply = result.replyText;
    job.partialText = result.replyText;
    job.suggestedFollowUps = extractFollowUpQuestions(result.replyText);
    job.modelUsed = result.modelUsed;
    job.status = 'completed';
    job.stage = 'completed';
    job.completedAtMs = Date.now();
    job.updatedAtMs = Date.now();
  } catch (err: any) {
    if (job.abortController.signal.aborted || isUserCancellationError(err)) {
      job.status = 'cancelled';
      job.stage = 'cancelled';
      job.completedAtMs = Date.now();
      job.updatedAtMs = Date.now();
      return;
    }

    const parsed = parseAiError(err);
    const safeErr = toUserSafeChatError({
      code: parsed.code,
      status: parsed.status,
      rawMessage: err?.message,
    });

    recordAiDiagnostic({
      route: '/api/chat/jobs',
      code: parsed.code,
      status: parsed.status,
      jobId: job.jobId,
      elapsedMs: Date.now() - job.createdAtMs,
      detail: parsed.detail || String(err?.message || err),
    });

    job.status = 'failed';
    job.stage = 'failed';
    job.errorCode = parsed.code;
    job.userMessage = safeErr.userMessage;
    job.completedAtMs = Date.now();
    job.updatedAtMs = Date.now();
  }
}

// Admin-only AI Diagnostic Logs Endpoint
app.get('/api/admin/ai-diagnostics', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        authorized: false,
        error: authResult.reason,
        message: 'Authentication required.',
      });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({
        authorized: false,
        error: 'ADMIN_ACCESS_REQUIRED',
        message: 'Administrator access required.',
      });
      return;
    }
    const activeJobs = Array.from(chatJobs.values()).filter((j) => j.status === 'processing').length;
    res.json({
      authorized: true,
      activeChatJobs: activeJobs,
      totalRecordedErrors: aiDiagnosticLogs.length,
      diagnostics: aiDiagnosticLogs,
      usageSummary: aiUsageMonitor.getSnapshot(aiConcurrencyLimiter.getStats()),
    });
  } catch (err) {
    console.error('Admin AI diagnostics error:', err);
    res.status(500).json({ authorized: false, error: 'DIAGNOSTICS_FAILED' });
  }
});

// Clear AI diagnostic error logs & reset transient AI lastError notice (Super Admin only)
app.post('/api/admin/ai-diagnostics/clear', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        ok: false,
        authorized: false,
        error: authResult.reason,
        message: 'Authentication required.',
      });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        authorized: false,
        error: 'ADMIN_ACCESS_REQUIRED',
        message: 'Administrator access required.',
      });
      return;
    }
    aiDiagnosticLogs.length = 0;
    openAiEngine.clearLastError();
    multiAiEngine.state.lastError = null;
    res.json({
      ok: true,
      cleared: true,
      totalRecordedErrors: 0,
      diagnostics: [],
    });
  } catch (err) {
    console.error('Admin clear AI diagnostics error:', err);
    res.status(500).json({ ok: false, error: 'CLEAR_DIAGNOSTICS_FAILED' });
  }
});

// Admin-only Multi-AI Connection Status (backward compatible with /api/admin/openai/status)
const handleAdminAiStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ authorized: false, error: authResult.reason });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({ authorized: false, error: 'ADMIN_ACCESS_REQUIRED' });
      return;
    }

    res.json({
      ...multiAiEngine.buildStatusSnapshot(
        getFirebaseProjectId() || 'gen-lang-client-0249649312',
        Boolean(getFirebaseWebApiKey())
      ),
      usage: aiUsageMonitor.getSnapshot(aiConcurrencyLimiter.getStats()),
    });
  } catch (err) {
    console.error('Admin Multi-AI status error:', err);
    res.status(500).json({ authorized: false, error: 'STATUS_CHECK_FAILED' });
  }
};

app.get('/api/admin/openai/status', handleAdminAiStatus);
app.get('/api/admin/ai/status', handleAdminAiStatus);

// Admin-only Live Multi-AI Test Connection Endpoint
const handleAdminAiTest = async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, authorized: false, error: authResult.reason });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({ ok: false, authorized: false, error: 'ADMIN_ACCESS_REQUIRED' });
      return;
    }

    const result = await multiAiEngine.runLiveConnectionTest();
    if (!result.ok && result.diagnostic && result.diagnostic.code !== 'MISSING_API_KEY') {
      recordAiDiagnostic({
        route: '/api/admin/ai/test',
        code: result.diagnostic.code,
        status: result.httpStatus,
        model: result.model,
        detail: result.diagnostic.message,
      });
    }

    res.status(result.httpStatus).json({
      ok: result.ok,
      authorized: true,
      latencyMs: result.latencyMs,
      model: result.model,
      providerUsed: result.providerUsed,
      replyPreview: result.replyPreview,
      providers: result.providers,
      diagnostic: result.diagnostic,
      statusSnapshot: multiAiEngine.buildStatusSnapshot(
        getFirebaseProjectId() || 'gen-lang-client-0249649312',
        Boolean(getFirebaseWebApiKey())
      ),
    });
  } catch (err) {
    console.error('Admin Multi-AI live test error:', err);
    res.status(500).json({ ok: false, error: 'AI_TEST_FAILED', message: 'Live test failed unexpectedly.' });
  }
};

app.post('/api/admin/openai/test', handleAdminAiTest);
app.post('/api/admin/ai/test', handleAdminAiTest);

// Real-time Server-Sent Events (SSE) Streaming Chat Endpoint
app.post('/api/chat/stream', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;

  // Ultra-Fast Local Math / Chemistry Equation Fast-Path (instant sub-ms response)
  const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const hasMedia = Boolean(req.body?.image || req.body?.attachment?.dataUrl);
  const isRegen = Boolean(req.body?.isRegenerate);
  if (rawMessage && !hasMedia && !isRegen) {
    const decision = classifyNaroxaQuery({
      query: rawMessage,
      hasAttachment: false,
      academicLevel: String(req.body?.context?.academicLevel || '10'),
    });
    if (decision.useLocalSolver && decision.localResult) {
      aiUsageMonitor.record({
        category: 'question',
        model: 'naroxa-math-engine',
        promptTokens: estimateTokenCountFromText(rawMessage),
        outputTokens: estimateTokenCountFromText(decision.localResult.answerText),
        latencyMs: 2,
        success: true,
      });
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders?.();
      res.write(`event: stage\ndata: ${JSON.stringify({ stage: 'writing' })}\n\n`);
      res.write(`event: chunk\ndata: ${JSON.stringify({ partialText: decision.localResult.answerText })}\n\n`);
      res.write(`event: done\ndata: ${JSON.stringify({
        reply: decision.localResult.answerText,
        suggestedFollowUps: ['Explain each step simply', 'Give me 2 similar practice questions'],
        model: 'naroxa-math-engine',
        routedVia: 'local_math_engine',
        timestamp: new Date().toISOString(),
      })}\n\n`);
      res.end();
      return;
    }
  }

  if (!multiAiEngine.isConfigured()) {
    recordAiDiagnostic({
      route: '/api/chat/stream',
      code: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      status: 503,
      detail: 'No AI provider key configured (GEMINI_API_KEY / HF_TOKEN / OPENAI_API_KEY)',
    });
    res.status(503).json({
      error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
    });
    return;
  }

  const parsedPayload = parseChatPayload(req.body);
  if (parsedPayload.ok === false) {
    res.status(parsedPayload.status).json({
      error: parsedPayload.code,
      message: parsedPayload.message,
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (event: string, data: unknown) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const reqAbortController = new AbortController();
  const onResClose = () => {
    if (!res.writableFinished) {
      reqAbortController.abort(createAbortCancelledError());
    }
  };
  res.on('close', onResClose);

  const heartbeatTimer = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(': keepalive\n\n');
    }
  }, 12_000);

  try {
    sendSse('stage', { stage: 'thinking' });
    const result = await streamChatWithResilience({
      turns: parsedPayload.data.turns,
      systemInstruction: parsedPayload.data.systemInstruction,
      thinkingDepth: parsedPayload.data.thinkingDepth,
      primaryModel: parsedPayload.data.primaryModel,
      fallbackModel: parsedPayload.data.fallbackModel,
      maxOutputTokens: parsedPayload.data.maxOutputTokens,
      inputCharCount: parsedPayload.data.inputCharCount,
      enableCache: parsedPayload.data.enableCache,
      signal: reqAbortController.signal,
      onStageChange: (stage) => sendSse('stage', { stage }),
      onChunk: (partialText) => sendSse('chunk', { partialText }),
    });

    if (!res.writableEnded && !reqAbortController.signal.aborted) {
      sendSse('done', {
        reply: result.replyText,
        suggestedFollowUps: extractFollowUpQuestions(result.replyText),
        model: result.modelUsed,
        timestamp: new Date().toISOString(),
      });
      res.end();
    }
  } catch (error: any) {
    if (isUserCancellationError(error) || res.writableEnded || res.destroyed) {
      if (!res.writableEnded) res.end();
      return;
    }
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/chat/stream',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    const safe = toUserSafeChatError({
      code: parsed.code,
      status: parsed.status,
      rawMessage: error?.message,
    });
    sendSse('error', {
      code: parsed.code,
      status: parsed.status,
      message: safe.userMessage,
    });
    res.end();
  } finally {
    clearInterval(heartbeatTimer);
    res.off('close', onResClose);
  }
});

// Start asynchronous background chat job
app.post('/api/chat/jobs', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;
  pruneExpiredChatJobs();

  const caller = await resolveChatJobCaller(req);
  const rawClientRequestId =
    typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId.trim().slice(0, 80) : '';

  if (rawClientRequestId) {
    const existingJobId = requestIdToJobId.get(`${caller.ownerKey}:${rawClientRequestId}`);
    const existingJob = existingJobId ? chatJobs.get(existingJobId) : undefined;
    if (
      existingJob &&
      (existingJob.status === 'processing' ||
        (existingJob.status === 'completed' &&
          existingJob.completedAtMs &&
          Date.now() - existingJob.completedAtMs < 60_000))
    ) {
      res.status(202).json({
        jobId: existingJob.jobId,
        status: existingJob.status,
        stage: existingJob.stage,
        deduplicated: true,
        elapsedMs: Date.now() - existingJob.createdAtMs,
      });
      return;
    }
  }

  const parsedPayload = parseChatPayload(req.body);
  if (parsedPayload.ok === false) {
    res.status(parsedPayload.status).json({
      error: parsedPayload.code,
      message: parsedPayload.message,
    });
    return;
  }

  if (!multiAiEngine.isConfigured()) {
    recordAiDiagnostic({
      route: '/api/chat/jobs',
      code: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      status: 503,
      detail: 'No AI provider key configured on server',
    });
    res.status(503).json({
      error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
    });
    return;
  }

  const jobId = crypto.randomUUID();
  const now = Date.now();
  const job: ServerChatJob = {
    jobId,
    ownerKey: caller.ownerKey,
    ...(rawClientRequestId ? { clientRequestId: rawClientRequestId } : {}),
    status: 'processing',
    stage: 'thinking',
    createdAtMs: now,
    updatedAtMs: now,
    partialText: '',
    abortController: new AbortController(),
  };

  chatJobs.set(jobId, job);
  if (rawClientRequestId) {
    requestIdToJobId.set(`${caller.ownerKey}:${rawClientRequestId}`, jobId);
  }

  void runChatJobInBackground(job, parsedPayload.data);

  res.status(202).json({
    jobId: job.jobId,
    status: job.status,
    stage: job.stage,
    createdAt: new Date(now).toISOString(),
  });
});

// Poll background chat job status (ownership-enforced)
app.get('/api/chat/jobs/:jobId', async (req: Request, res: Response): Promise<void> => {
  const jobId = String(req.params.jobId || '').trim();
  const job = chatJobs.get(jobId);

  if (!job) {
    res.status(404).json({
      error: 'JOB_NOT_FOUND',
      message: toUserSafeChatError({ code: 'JOB_NOT_FOUND', status: 404 }).userMessage,
    });
    return;
  }

  const caller = await resolveChatJobCaller(req);
  if (job.ownerKey !== caller.ownerKey && !caller.isSuperAdmin) {
    res.status(403).json({ error: 'FORBIDDEN_JOB_ACCESS', message: 'Not authorized to access this chat job.' });
    return;
  }

  const endTime = job.completedAtMs ?? Date.now();
  res.json({
    jobId: job.jobId,
    status: job.status,
    stage: job.stage,
    elapsedMs: Math.max(0, endTime - job.createdAtMs),
    partialText: job.partialText || '',
    ...(job.status === 'completed'
      ? {
          reply: job.reply,
          suggestedFollowUps: job.suggestedFollowUps || [],
          model: job.modelUsed || multiAiEngine.getActivePrimaryModel(),
        }
      : {}),
    ...(job.status === 'failed'
      ? {
          userMessage:
            job.userMessage ||
            toUserSafeChatError({ code: job.errorCode || 'SERVER_ERROR' }).userMessage,
        }
      : {}),
  });
});

// Cancel active background chat job (ownership-enforced)
const handleCancelChatJob = async (req: Request, res: Response): Promise<void> => {
  const jobId = String(req.params.jobId || '').trim();
  const job = chatJobs.get(jobId);

  if (!job) {
    res.status(404).json({ error: 'JOB_NOT_FOUND', message: 'Chat job not found.' });
    return;
  }

  const caller = await resolveChatJobCaller(req);
  if (job.ownerKey !== caller.ownerKey && !caller.isSuperAdmin) {
    res.status(403).json({ error: 'FORBIDDEN_JOB_ACCESS', message: 'Not authorized to cancel this chat job.' });
    return;
  }

  if (job.status === 'processing') {
    job.status = 'cancelled';
    job.stage = 'cancelled';
    job.completedAtMs = Date.now();
    job.updatedAtMs = Date.now();
    job.abortController.abort(createAbortCancelledError());
  }

  res.json({ ok: true, cancelled: true, jobId });
};

app.post('/api/chat/jobs/:jobId/cancel', handleCancelChatJob);
app.delete('/api/chat/jobs/:jobId', handleCancelChatJob);

// Synchronous Chatbot endpoint (supports Images, PDFs, Text Study Notes, long-run timeout & client abort)
app.post('/api/chat', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;
  const reqAbortController = new AbortController();
  const onResClose = () => {
    if (!res.writableFinished) {
      reqAbortController.abort(createAbortCancelledError());
    }
  };
  res.on('close', onResClose);

  try {
    const rawMsg = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const hasMedia = Boolean(req.body?.image || req.body?.attachment?.dataUrl);
    const isRegen = Boolean(req.body?.isRegenerate);
    if (rawMsg && !hasMedia && !isRegen) {
      const decision = classifyNaroxaQuery({
        query: rawMsg,
        hasAttachment: false,
        academicLevel: String(req.body?.context?.academicLevel || '10'),
      });
      if (decision.useLocalSolver && decision.localResult) {
        aiUsageMonitor.record({
          category: 'question',
          model: 'naroxa-math-engine',
          promptTokens: estimateTokenCountFromText(rawMsg),
          outputTokens: estimateTokenCountFromText(decision.localResult.answerText),
          latencyMs: 2,
          success: true,
        });
        res.json({
          reply: decision.localResult.answerText,
          suggestedFollowUps: ['Explain each step simply', 'Give me 2 similar practice questions'],
          model: 'naroxa-math-engine',
          routedVia: 'local_math_engine',
          timestamp: new Date().toISOString(),
        });
        return;
      }
    }

    if (!multiAiEngine.isConfigured()) {
      recordAiDiagnostic({
        route: '/api/chat',
        code: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        status: 503,
        detail: 'No AI provider key configured on server',
      });
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }

    const parsedPayload = parseChatPayload(req.body);
    if (parsedPayload.ok === false) {
      res.status(parsedPayload.status).json({
        error: parsedPayload.code,
        message: parsedPayload.message,
      });
      return;
    }

    const result = await streamChatWithResilience({
      turns: parsedPayload.data.turns,
      systemInstruction: parsedPayload.data.systemInstruction,
      thinkingDepth: parsedPayload.data.thinkingDepth,
      primaryModel: parsedPayload.data.primaryModel,
      fallbackModel: parsedPayload.data.fallbackModel,
      maxOutputTokens: parsedPayload.data.maxOutputTokens,
      inputCharCount: parsedPayload.data.inputCharCount,
      enableCache: parsedPayload.data.enableCache,
      signal: reqAbortController.signal,
    });

    if (res.writableEnded) return;

    res.json({
      reply: result.replyText,
      suggestedFollowUps: extractFollowUpQuestions(result.replyText),
      model: result.modelUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (isUserCancellationError(error) || res.writableEnded) {
      if (!res.writableEnded) {
        res.status(499).end();
      }
      return;
    }
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/chat',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({ code: parsed.code, status: parsed.status, rawMessage: error?.message }).userMessage,
    });
  } finally {
    res.off('close', onResClose);
  }
});

// Dedicated Official OpenAI Responses API Endpoint (/api/ai/chat)
app.post('/api/ai/chat', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;

  const parsedPayload = parseChatPayload(req.body);
  if (parsedPayload.ok === false) {
    res.status(parsedPayload.status).json({
      error: parsedPayload.code,
      message: parsedPayload.message,
    });
    return;
  }

  if (!openAiEngine.isConfigured()) {
    recordAiDiagnostic({
      route: '/api/ai/chat',
      code: 'OPENAI_API_KEY_MISSING',
      status: 503,
      model: getConfiguredOpenAiModel(),
      detail: 'OPENAI_API_KEY is not configured in server environment secrets.',
    });
    res.status(503).json({
      error: 'OPENAI_API_KEY_MISSING',
      message: 'OpenAI API key is not configured on the server. Add OPENAI_API_KEY in server secrets to activate /api/ai/chat.',
    });
    return;
  }

  const wantsStream =
    req.body?.stream === true ||
    String(req.headers.accept || '').toLowerCase().includes('text/event-stream');
  const reqAbortController = new AbortController();
  const onResClose = () => {
    if (!res.writableFinished) {
      reqAbortController.abort(createAbortCancelledError());
    }
  };
  res.on('close', onResClose);

  if (wantsStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendSse = (event: string, data: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const heartbeatTimer = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) {
        res.write(': keepalive\n\n');
      }
    }, 12_000);

    try {
      sendSse('stage', { stage: 'thinking' });
      const streamed = await aiConcurrencyLimiter.run(
        () =>
          openAiEngine.streamChatResponse({
            turns: parsedPayload.data.turns,
            instructions: parsedPayload.data.systemInstruction,
            thinkingDepth: parsedPayload.data.thinkingDepth,
            primaryModel: parsedPayload.data.primaryModel,
            fallbackModel: parsedPayload.data.fallbackModel,
            maxOutputTokens: parsedPayload.data.maxOutputTokens,
            inputCharCount: parsedPayload.data.inputCharCount,
            enableCache: parsedPayload.data.enableCache,
            signal: reqAbortController.signal,
            onStageChange: (stage) => sendSse('stage', { stage }),
            onChunk: (partialText) => sendSse('chunk', { partialText }),
          }),
        reqAbortController.signal
      );

      if (!res.writableEnded && !reqAbortController.signal.aborted) {
        sendSse('done', {
          reply: streamed.replyText,
          suggestedFollowUps: extractFollowUpQuestions(streamed.replyText),
          model: streamed.modelUsed,
          provider: 'OpenAI Responses API',
          timestamp: new Date().toISOString(),
        });
        res.end();
      }
    } catch (error: any) {
      if (isUserCancellationError(error) || res.writableEnded || res.destroyed) {
        if (!res.writableEnded) res.end();
        return;
      }
      const parsed = parseAiError(error);
      recordAiDiagnostic({
        route: '/api/ai/chat',
        code: parsed.code,
        status: parsed.status,
        model: parsedPayload.data.primaryModel,
        detail: parsed.detail || String(error?.message || error),
      });
      sendSse('error', {
        code: parsed.code,
        status: parsed.status,
        message: toUserSafeChatError({
          code: parsed.code,
          status: parsed.status,
          rawMessage: error?.message,
        }).userMessage,
      });
      res.end();
    } finally {
      clearInterval(heartbeatTimer);
      res.off('close', onResClose);
    }
    return;
  }

  try {
    const resp = await aiConcurrencyLimiter.run(
      () =>
        openAiEngine.createTextResponse({
          turns: parsedPayload.data.turns,
          instructions: parsedPayload.data.systemInstruction,
          primaryModel: parsedPayload.data.primaryModel,
          fallbackModel: parsedPayload.data.fallbackModel,
          maxOutputTokens: parsedPayload.data.maxOutputTokens,
          category: 'question',
          signal: reqAbortController.signal,
        }),
      reqAbortController.signal
    );

    if (res.writableEnded) return;
    res.json({
      reply: resp.text,
      suggestedFollowUps: extractFollowUpQuestions(resp.text),
      model: resp.modelUsed,
      provider: 'OpenAI Responses API',
      usage: {
        promptTokens: resp.promptTokens,
        outputTokens: resp.outputTokens,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (isUserCancellationError(error) || res.writableEnded) {
      if (!res.writableEnded) res.status(499).end();
      return;
    }
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/ai/chat',
      code: parsed.code,
      status: parsed.status,
      model: parsedPayload.data.primaryModel,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({
        code: parsed.code,
        status: parsed.status,
        rawMessage: error?.message,
      }).userMessage,
    });
  } finally {
    res.off('close', onResClose);
  }
});

const VISUAL_STYLE_DIRECTIVES: Record<AiVisualStyleMode, string> = {
  diagram:
    'Publication-grade labeled STEM educational diagram with crisp geometric schematics, accurate scientific proportions, directional arrow markers, clean leader lines, callout labels, and key equations for Class 8-12 learners.',
  mind_map:
    'Rich hierarchical Mind Map infographic with an illustrated central node, smooth cubic Bezier color-coded branches, secondary sub-nodes, structured badge callouts, and zero overlapping text.',
  poster:
    'High-impact Classroom Study Poster with clear visual hierarchy, typographic banner header, detailed multi-layered focal centerpiece, structured summary cards, and key takeaway badges.',
  illustration:
    'Detailed rich vector artwork illustration with atmospheric foreground/midground/background depth, studio lighting, multi-stop linear/radial SVG gradients, fine surface highlights, and balanced framing.',
  project_design:
    'Precision engineering & science Project Design blueprint with subtle coordinate grid backdrop, detailed cutaway/orthographic views, dimension callout lines, component key, and crisp technical typography.',
  chart:
    'Accurate Scientific Chart / Data Plot with scaled coordinate axes, tick marks, clean gridlines, smooth analytical curves or proportional bars, annotated peak/equilibrium markers, and legend.',
  concept_3d:
    'Detailed Isometric / Perspective 3D Concept artwork rendered via multi-faceted vector planes, ambient occlusion shadows, specular rim lighting, and rich depth gradients.',
  creative:
    'Imaginative publication-quality visual composition with cohesive palette harmony, expressive lighting, layered environmental silhouettes, and crisp artistic detail.',
};

async function generateVisualArtworkSvg(params: {
  promptText: string;
  styleMode: AiVisualStyleMode;
  aspectRatio: AiAspectRatio;
  resolution: AiResolutionPreset;
  subject: string;
  classLevel: string;
  language: string;
  sourceSvg?: string;
  editInstruction?: string;
}): Promise<{
  id: string;
  title: string;
  summary: string;
  caption: string;
  svgCode: string;
  imageUrl: string;
  styleMode: AiVisualStyleMode;
  aspectRatio: AiAspectRatio;
  resolution: AiResolutionPreset;
  prompt: string;
  isEdited: boolean;
  model: string;
  timestamp: string;
}> {
  const dims = ASPECT_RATIO_DIMENSIONS[params.aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  const styleDesc = VISUAL_STYLE_DIRECTIVES[params.styleMode] || VISUAL_STYLE_DIRECTIVES.diagram;
  const isEditing = Boolean(params.sourceSvg && params.editInstruction);
  const strategy = selectAiStrategy({
    taskType: 'visual',
    message: params.editInstruction || params.promptText,
    academicLevel: params.classLevel,
    isRegenerate: isEditing,
    preferredModel: getConfiguredOpenAiModel(),
    fastModel: getConfiguredOpenAiFastModel(),
  });

  const visualPrompt = isEditing
    ? `You are NEXORA Vector Visual Architect powered by OpenAI Responses API (structured multi-layered SVG generation). Modify and refine the existing SVG visual below according to the user's exact edit instruction while preserving its scientific accuracy, detailed layering, and layout clarity.
User Original Concept: "${params.promptText}"
Modification Instruction: "${params.editInstruction}"
Style Mode: ${params.styleMode} (${styleDesc})
Language for labels: ${params.language === 'hi' ? 'Hindi + standard English scientific symbols' : 'English'}

EXISTING SVG CODE TO MODIFY:
${params.sourceSvg!.slice(0, 28000)}

SVG ENGINEERING REQUIREMENTS:
- Maintain <svg viewBox="0 0 ${dims.width} ${dims.height}" xmlns="http://www.w3.org/2000/svg">.
- Rich multi-layered artwork: use <defs> linearGradient/radialGradient, arrow <marker> definitions, soft glow filters, clear visual hierarchy, and high-contrast accessible typography.
- Never produce <script>, <foreignObject>, external URLs, or inline event handlers.`
    : `You are NEXORA Vector Visual Architect powered by OpenAI Responses API (structured multi-layered SVG artwork & educational diagram synthesis).
User Description: "${params.promptText}"
Style Mode: ${params.styleMode} — ${styleDesc}
Target Format: ${params.aspectRatio} (${dims.width}x${dims.height} viewBox, ${params.resolution} export preset)
Subject / Level: Class ${params.classLevel} (${params.subject})
Language for labels and summary: ${params.language === 'hi' ? 'Hindi + standard English scientific symbols' : 'English'}.

STRICT VISUAL & EDUCATIONAL QUALITY RULES:
- Root tag: <svg viewBox="0 0 ${dims.width} ${dims.height}" xmlns="http://www.w3.org/2000/svg">.
- First element inside <svg> MUST be a full-bleed background <rect width="${dims.width}" height="${dims.height}" fill="url(#bgGrad)"/> using rich multi-stop gradients in <defs>.
- Keep all text strictly inside [32, ${dims.width - 32}] x [32, ${dims.height - 32}] with crisp leader lines and zero overlapping labels.
- SECURITY: never emit <script>, <foreignObject>, external image URLs, or inline on* handlers.`;

  const visualJsonSchema = {
    name: 'nexora_svg_visual',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        caption: { type: 'string' },
        svgCode: { type: 'string' },
      },
      required: ['title', 'summary', 'caption', 'svgCode'],
    },
  };

  const extractSvgResultFallback = (
    rawText: string
  ): { title?: string; summary?: string; caption?: string; svgCode: string } | null => {
    const svgMatch = rawText.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (!svgMatch) return null;
    const titleMatch = rawText.match(/(?:^|\n)\s*TITLE\s*:\s*(.+)/i);
    const summaryMatch = rawText.match(/(?:^|\n)\s*SUMMARY\s*:\s*(.+)/i);
    const captionMatch = rawText.match(/(?:^|\n)\s*CAPTION\s*:\s*(.+)/i);
    return {
      title: titleMatch?.[1]?.trim(),
      summary: summaryMatch?.[1]?.trim(),
      caption: captionMatch?.[1]?.trim(),
      svgCode: svgMatch[0],
    };
  };

  return aiConcurrencyLimiter.run(async () => {
    let usedModel = strategy.primaryModel;
    let parsedJson: Record<string, any> = {};
    let cleanSvg = '';
    let lastError: any;

    for (let attempt = 0; attempt < 2; attempt++) {
      const usePlainSvgFormat = attempt === 1;
      try {
        const promptToUse = usePlainSvgFormat
          ? `${visualPrompt}\n\nOUTPUT FORMAT (plain text + raw SVG, NO markdown fences, NO JSON):\nTITLE: <short title>\nSUMMARY: <1-2 sentence explanation>\nCAPTION: <key takeaway or formula>\n<svg viewBox="0 0 ${dims.width} ${dims.height}" xmlns="http://www.w3.org/2000/svg">...</svg>`
          : visualPrompt;

        const resp = await multiAiEngine.createTextResponse({
          turns: [{ role: 'user', parts: [{ kind: 'text', text: promptToUse }] }],
          instructions: 'You are NEXORA Vector Visual Architect. Output high-precision educational vector artwork cleanly.',
          thinkingDepth: isEditing ? 'LOW' : 'MINIMAL',
          maxOutputTokens: strategy.maxOutputTokens,
          timeoutMs: 80_000,
          jsonSchema: usePlainSvgFormat ? undefined : visualJsonSchema,
          category: isEditing ? 'image_edit' : 'image_generate',
        });

        usedModel = resp.modelUsed;
        const rawText = resp.text || '';
        if (usePlainSvgFormat) {
          parsedJson = extractSvgResultFallback(rawText) || {};
        } else {
          try {
            parsedJson = parseModelJsonObject(rawText);
          } catch {
            parsedJson = extractSvgResultFallback(rawText) || {};
          }
        }

        cleanSvg = sanitizeSvgForAspectRatio(parsedJson.svgCode || '', params.aspectRatio);
        if (!cleanSvg) {
          const fallbackExtracted = extractSvgResultFallback(rawText);
          if (fallbackExtracted?.svgCode) {
            cleanSvg = sanitizeSvgForAspectRatio(fallbackExtracted.svgCode, params.aspectRatio);
          }
        }
        if (cleanSvg) break;

        lastError = Object.assign(new Error('DIAGRAM_RENDER_ERROR'), { code: 'AI_EMPTY_RESPONSE' });
      } catch (err: any) {
        lastError = err;
        const parsedErr = parseAiError(err);
        recordAiDiagnostic({
          route: '/api/generate-diagram',
          code: parsedErr.code,
          status: parsedErr.status,
          model: usedModel,
          detail: parsedErr.detail || String(err?.message || err),
        });
        if (parsedErr.isInvalidKey) {
          throw err;
        }
      }
    }

    if (!cleanSvg) {
      if (lastError) throw lastError;
      throw Object.assign(new Error('DIAGRAM_RENDER_ERROR'), { code: 'AI_EMPTY_RESPONSE' });
    }

    return {
      id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: String(parsedJson.title || params.promptText).slice(0, 120),
      summary: String(parsedJson.summary || '').slice(0, 600),
      caption: String(
        parsedJson.caption ||
          `Vector SVG rendered via ${usedModel} (${params.aspectRatio}, ${params.resolution} PNG export)`
      ).slice(0, 220),
      svgCode: cleanSvg,
      imageUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleanSvg)}`,
      styleMode: params.styleMode,
      aspectRatio: params.aspectRatio,
      resolution: params.resolution,
      prompt: params.promptText,
      isEdited: isEditing,
      model: usedModel,
      timestamp: new Date().toISOString(),
    };
  });
}

// Chatbot Visual Study Mode endpoint (SVG educational diagrams, mind maps, charts, posters & edits via Multi-AI)
app.post('/api/generate-image', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;

    const {
      prompt,
      styleMode = 'diagram',
      aspectRatio = '16:9',
      resolution = '1K',
      subject = 'Science & General Studies',
      classLevel = '10',
      language = 'en',
      sourceSvg,
      editInstruction,
    } = req.body || {};

    const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!cleanPrompt && !editInstruction) {
      res.status(400).json({ error: 'EMPTY_PROMPT', message: 'Please describe the visual study diagram or illustration.' });
      return;
    }
    if (cleanPrompt.length > 4000) {
      res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Visual prompt must be 4,000 characters or fewer.' });
      return;
    }
    if (typeof sourceSvg === 'string' && sourceSvg.length > 60_000) {
      res.status(400).json({ error: 'SVG_TOO_LARGE', message: 'Source SVG payload exceeds 60 KB limit.' });
      return;
    }

    if (!multiAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        setupRequired: true,
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }

    const validStyles = new Set<AiVisualStyleMode>([
      'diagram',
      'mind_map',
      'poster',
      'illustration',
      'project_design',
      'chart',
      'concept_3d',
      'creative',
    ]);
    const safeStyle: AiVisualStyleMode = validStyles.has(styleMode) ? styleMode : 'diagram';
    const validRatios = new Set<AiAspectRatio>(['16:9', '4:3', '1:1', '3:4', '9:16']);
    const safeRatio: AiAspectRatio = validRatios.has(aspectRatio) ? aspectRatio : '16:9';
    const safeResolution: AiResolutionPreset = resolution === '2K' ? '2K' : '1K';

    const result = await generateVisualArtworkSvg({
      promptText: cleanPrompt || String(editInstruction || '').trim(),
      styleMode: safeStyle,
      aspectRatio: safeRatio,
      resolution: safeResolution,
      subject: String(subject || 'Science').slice(0, 120),
      classLevel: String(classLevel || '10').slice(0, 40),
      language: String(language || 'en').slice(0, 16),
      sourceSvg: typeof sourceSvg === 'string' ? sourceSvg : undefined,
      editInstruction: typeof editInstruction === 'string' ? editInstruction.trim().slice(0, 1500) : undefined,
    });

    res.json(result);
  } catch (error: any) {
    console.error('Error in /api/generate-image:', error?.message || error);
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/generate-image',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({
        code: parsed.code,
        status: parsed.status,
        rawMessage: error?.message,
      }).userMessage,
    });
  }
});

// Visual Diagram Studio endpoint
app.post('/api/generate-diagram', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;
    if (!multiAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }

    const { topic, subject = 'Science', classLevel = '10', language = 'en' } = req.body || {};
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (!cleanTopic) {
      res.status(400).json({ error: 'EMPTY_TOPIC', message: 'Please enter a concept or diagram prompt.' });
      return;
    }
    if (cleanTopic.length > 4000) {
      res.status(400).json({ error: 'TOPIC_TOO_LONG', message: 'Topic must be 4,000 characters or fewer.' });
      return;
    }

    const result = await generateVisualArtworkSvg({
      promptText: cleanTopic,
      styleMode: 'diagram',
      aspectRatio: '16:9',
      resolution: '1K',
      subject: String(subject || 'Science').slice(0, 120),
      classLevel: String(classLevel || '10').slice(0, 40),
      language: String(language || 'en').slice(0, 16),
    });

    res.json(result);
  } catch (error: any) {
    console.error('Error in /api/generate-diagram:', error?.message || error);
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/generate-diagram',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({
        code: parsed.code,
        status: parsed.status,
        rawMessage: error?.message,
      }).userMessage,
    });
  }
});

const STUDIO_SCENE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sceneNumber: { type: 'integer' },
    heading: { type: 'string' },
    narration: { type: 'string' },
    subtitle: { type: 'string' },
    durationSec: { type: 'number' },
    diagramType: { type: 'string' },
    palette: { type: 'string' },
    primaryLabel: { type: 'string' },
    formula: { type: ['string', 'null'] },
    callouts: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'sceneNumber',
    'heading',
    'narration',
    'subtitle',
    'durationSec',
    'diagramType',
    'palette',
    'primaryLabel',
    'formula',
    'callouts',
  ],
};

const STUDIO_SCRIPT_JSON_SCHEMA = {
  name: 'nexora_studio_script',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string' },
      summary: { type: 'string' },
      scenes: {
        type: 'array',
        items: STUDIO_SCENE_JSON_SCHEMA,
      },
    },
    required: ['title', 'summary', 'scenes'],
  },
};

// NEXORA AI STUDIO — Storyboard & Narration Script Planner (Multi-AI Engine)
app.post('/api/studio/plan-script', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;
    if (!multiAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }

    const { topic, language = 'en', length = 'standard', followUpInstruction } = req.body || {};
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (!cleanTopic) {
      res.status(400).json({ error: 'EMPTY_TOPIC', message: 'Please enter a topic for your explainer video.' });
      return;
    }
    if (cleanTopic.length > 2000) {
      res.status(400).json({ error: 'TOPIC_TOO_LONG', message: 'Video topic must be 2,000 characters or fewer.' });
      return;
    }

    const sceneCount = length === 'short' ? 3 : length === 'detailed' ? 5 : 4;
    const perSceneSec = length === 'short' ? 8 : length === 'detailed' ? 13 : 11;

    const languageRule =
      language === 'hi'
        ? 'Hindi (clear Devanagari Hindi for spoken narration, subtitles, and headings; keep universal scientific symbols/formulas clean)'
        : language === 'hinglish'
        ? 'Hinglish (natural conversational Hindi + English mix in Roman script, e.g. "Newton ke Third Law ke according har action ka equal aur opposite reaction hota hai"; keep headings & subtitles crisp in Roman Hinglish)'
        : 'English (clear global academic English)';

    const prompt = `Plan a crystal-clear, engaging ${sceneCount}-scene vertical 9:16 educational explainer video on: "${cleanTopic}".
${followUpInstruction ? `Additional user refinement request: "${String(followUpInstruction).slice(0, 400)}"` : ''}
Language: ${languageRule}.
Rules:
- Generate exactly ${sceneCount} scenes, each ~${perSceneSec} seconds.
- Narration per scene must be natural spoken audio (~18-28 words for ${perSceneSec}s) with zero markdown symbols (*, #, $).
- Subtitle per scene must be concise (< 95 characters).
- Choose diagramType strictly from: rocket_thrust, force_vectors, wave_optics, circuit_flow, molecular_cycle, geometry_proof, timeline_concept.
- Choose palette strictly from: indigo, emerald, amber, rose, cyan.
- Include 2-3 punchy callout labels (max 32 chars each) and an optional short formula per scene (or null if none).`;

    const resp = await multiAiEngine.createTextResponse({
      turns: [{ role: 'user', parts: [{ kind: 'text', text: prompt }] }],
      instructions: 'You are NEXORA AI STUDIO Director. Return strictly valid JSON matching the schema concisely.',
      thinkingDepth: 'LOW',
      maxOutputTokens: 1800,
      timeoutMs: 28_000,
      jsonSchema: STUDIO_SCRIPT_JSON_SCHEMA,
      category: 'workspace',
    });

    const parsedJson = parseModelJsonObject(resp.text || '{}');

    res.json({
      title: String(parsedJson.title || cleanTopic).slice(0, 120),
      summary: String(parsedJson.summary || '').slice(0, 600),
      scenes: Array.isArray(parsedJson.scenes) ? parsedJson.scenes : [],
      model: resp.modelUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/studio/plan-script:', error?.message || error);
    const parsed = parseAiError(error);
    res.status(parsed.status).json({ error: parsed.code, message: parsed.message, detail: parsed.detail });
  }
});

// NEXORA AI STUDIO — Single-Scene Regeneration (Multi-AI Engine)
app.post('/api/studio/regenerate-scene', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;
    if (!multiAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }

    const {
      topic,
      language = 'en',
      sceneNumber = 1,
      currentHeading = '',
      instruction = '',
    } = req.body || {};
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (!cleanTopic) {
      res.status(400).json({ error: 'EMPTY_TOPIC', message: 'Topic is required to regenerate a scene.' });
      return;
    }
    if (cleanTopic.length > 2000) {
      res.status(400).json({ error: 'TOPIC_TOO_LONG', message: 'Topic must be 2,000 characters or fewer.' });
      return;
    }

    const languageRule =
      language === 'hi'
        ? 'Devanagari Hindi (with clean mathematical symbols)'
        : language === 'hinglish'
        ? 'Roman Hinglish (Hindi + English mix)'
        : 'English';

    const prompt = `Regenerate and significantly improve Scene ${sceneNumber} ("${String(currentHeading).slice(0, 80)}") of a vertical 9:16 explainer video about: "${cleanTopic}".
${instruction ? `Refinement note: "${String(instruction).slice(0, 300)}"` : 'Make the narration clearer, punchier, and more intuitive.'}
Language: ${languageRule}.
Choose diagramType strictly from: rocket_thrust, force_vectors, wave_optics, circuit_flow, molecular_cycle, geometry_proof, timeline_concept.
Choose palette strictly from: indigo, emerald, amber, rose, cyan.`;

    const resp = await multiAiEngine.createTextResponse({
      turns: [{ role: 'user', parts: [{ kind: 'text', text: prompt }] }],
      instructions: 'You are NEXORA AI STUDIO Scene Editor. Return strictly valid JSON matching the schema.',
      thinkingDepth: 'LOW',
      maxOutputTokens: 900,
      timeoutMs: 22_000,
      jsonSchema: {
        name: 'nexora_studio_scene',
        strict: true,
        schema: STUDIO_SCENE_JSON_SCHEMA,
      },
      category: 'workspace',
    });

    const parsedScene = parseModelJsonObject(resp.text || '{}');

    res.json({
      scene: parsedScene,
      model: resp.modelUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    const parsed = parseAiError(error);
    res.status(parsed.status).json({ error: parsed.code, message: parsed.message, detail: parsed.detail });
  }
});

// NEXORA AI STUDIO — Narration Voice Synthesis (Gemini Free TTS primary, OpenAI TTS fallback)
app.post('/api/studio/tts', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;
    if (!multiAiEngine.geminiAdapter.isConfigured() && !openAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: 'Voice narration requires GEMINI_API_KEY (Free Tier TTS) or optional OPENAI_API_KEY configured in server secrets.',
      });
      return;
    }

    const { text, voice = 'Kore' } = req.body || {};
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 1500) : '';
    if (!cleanText) {
      res.status(400).json({ error: 'EMPTY_TTS_TEXT', message: 'Narration text is required for voice synthesis.' });
      return;
    }

    const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
    const voiceName = allowedVoices.has(voice) ? voice : 'Kore';

    const speechResult = await multiAiEngine.synthesizeSpeechAudio({
      text: cleanText,
      voice: voiceName,
      timeoutMs: 25_000,
    });

    res.json(speechResult);
  } catch (error: any) {
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/studio/tts',
      code: parsed.code,
      status: parsed.status,
      model: TTS_GEMINI_MODEL,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status === 429 ? 429 : parsed.status || 502).json({
      audioDataUrl: '',
      mimeType: 'audio/wav',
      voice: 'Kore',
      error: parsed.code,
      message:
        parsed.status === 429
          ? 'Voice synthesis rate limit reached; video can still render with visual captions.'
          : 'Voice synthesis unavailable right now.',
    });
  }
});

// ============================================================================
// MULTI-USER AI VIDEO GENERATION QUEUE (MAX 2 CONCURRENT + DAILY QUOTA)
// ============================================================================
const VIDEO_CONFIG_PATH = path.resolve(process.cwd(), '.nexora_video_config.json');
const VIDEO_JOBS_PATH = path.resolve(process.cwd(), '.nexora_video_jobs.json');

function loadSavedDailyVideoQuota(): number {
  try {
    if (fs.existsSync(VIDEO_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VIDEO_CONFIG_PATH, 'utf-8'));
      if (typeof parsed?.dailyLimit === 'number') {
        return clampDailyVideoQuota(parsed.dailyLimit);
      }
    }
  } catch {}
  return DEFAULT_DAILY_VIDEO_QUOTA;
}

function persistVideoQueueState(dailyLimit: number, jobs?: VideoJobRecord[]): void {
  try {
    fs.writeFileSync(VIDEO_CONFIG_PATH, JSON.stringify({ dailyLimit, updatedAtMs: Date.now() }), 'utf-8');
    if (jobs) {
      const compact = jobs.slice(0, 60).map((j) => ({
        ...j,
        result: j.result
          ? {
              ...j.result,
              audioClips: (j.result.audioClips || []).map((c) => ({ sceneNumber: c.sceneNumber })),
            }
          : undefined,
      }));
      fs.writeFileSync(VIDEO_JOBS_PATH, JSON.stringify(compact), 'utf-8');
    }
  } catch {
    // Non-fatal in read-only or ephemeral FS
  }
}

async function resolveStudioCallerIdentity(req: Request): Promise<{
  uid: string;
  name: string;
  isAdmin: boolean;
}> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const verified = await verifyFirebaseIdTokenFromReq(req);
    if (verified.ok) {
      return {
        uid: verified.uid,
        name: verified.email ? verified.email.split('@')[0] : 'Student',
        isAdmin: verified.isSuperAdmin,
      };
    }
  }
  const clientUidRaw =
    typeof req.headers['x-nexora-client-id'] === 'string'
      ? req.headers['x-nexora-client-id']
      : typeof req.body?.clientId === 'string'
      ? req.body.clientId
      : 'guest_browser';
  const cleanGuest = clientUidRaw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'guest_browser';
  return { uid: `guest_${cleanGuest}`, name: 'Guest Student', isAdmin: false };
}

async function executeQueuedVideoJob(
  job: VideoJobRecord,
  helpers: { updateProgress: (progress: number, stageMessage: string, status?: any) => void }
) {
  if (!multiAiEngine.isConfigured()) {
    throw new Error('ALL_AI_PROVIDERS_UNCONFIGURED: Configure GEMINI_API_KEY or HF_TOKEN in server environment Secrets.');
  }

  const sceneCount = job.length === 'short' ? 3 : job.length === 'detailed' ? 5 : 4;
  const perSceneSec = job.length === 'short' ? 8 : job.length === 'detailed' ? 13 : 11;
  const languageRule =
    job.language === 'hi'
      ? 'Hindi (clear Devanagari Hindi for spoken narration, subtitles, and headings; keep universal scientific symbols/formulas clean)'
      : job.language === 'hinglish'
      ? 'Hinglish (natural conversational Indian Hinglish written cleanly in Roman English script, e.g., "Chaliye samajhte hain Newton ka Second Law", with zero Devanagari unless showing a scientific term)'
      : 'English (clear global academic English)';

  const prompt = `Plan a crystal-clear, engaging ${sceneCount}-scene vertical 9:16 educational explainer video on: "${job.topic}".
${job.followUpInstruction ? `Additional user refinement request: "${job.followUpInstruction}"` : ''}
Language: ${languageRule}.
Rules:
- Generate exactly ${sceneCount} scenes, each ~${perSceneSec} seconds.
- Narration per scene must be natural spoken audio (~18-28 words for ${perSceneSec}s) with zero markdown symbols (*, #, $).
- Subtitle per scene must be concise (< 95 characters).
- Choose diagramType strictly from: rocket_thrust, force_vectors, wave_optics, circuit_flow, molecular_cycle, geometry_proof, timeline_concept.
- Choose palette strictly from: indigo, emerald, amber, rose, cyan.
- Include 2-3 punchy callout labels (max 32 chars each) and an optional short formula per scene (or null if none).`;

  helpers.updateProgress(18, 'Designing scenes & scientific diagrams with Multi-AI Engine...');

  const resp = await multiAiEngine.createTextResponse({
    turns: [{ role: 'user', parts: [{ kind: 'text', text: prompt }] }],
    instructions: 'You are NEXORA AI STUDIO Director. Return strictly valid JSON matching the schema concisely.',
    thinkingDepth: 'LOW',
    maxOutputTokens: 1800,
    timeoutMs: 28_000,
    jsonSchema: STUDIO_SCRIPT_JSON_SCHEMA,
    category: 'workspace',
  });

  const parsedJson = parseModelJsonObject(resp.text || '{}');
  const scenes: any[] = Array.isArray(parsedJson.scenes) ? parsedJson.scenes : [];
  if (scenes.length === 0) {
    throw new Error('Could not generate valid storyboard scenes from AI engine.');
  }

  helpers.updateProgress(45, 'Synthesizing AI voice-over narration...');

  const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
  const voiceName = allowedVoices.has(job.voice) ? job.voice : 'Kore';
  const audioClips: Array<{ sceneNumber: number; audioDataUrl?: string }> = [];
  let ttsRateLimited = false;
  let ttsFallbackCount = 0;

  const ttsAvailable = multiAiEngine.geminiAdapter.isConfigured() || openAiEngine.isConfigured();

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const pct = 45 + Math.round(((i + 1) / Math.max(1, scenes.length)) * 45);
    helpers.updateProgress(
      pct,
      ttsAvailable
        ? `Synthesizing voice-over scene ${i + 1}/${scenes.length} (${voiceName})...`
        : `Preparing captioned slide ${i + 1}/${scenes.length}...`
    );

    if (!ttsAvailable || ttsRateLimited) {
      ttsFallbackCount += 1;
      audioClips.push({ sceneNumber: sc.sceneNumber || i + 1 });
      continue;
    }

    if (i > 0) {
      await new Promise((r) => setTimeout(r, 200));
    }

    try {
      const ttsOut = await multiAiEngine.synthesizeSpeechAudio({
        text: String(sc.narration || '').slice(0, 1200),
        voice: voiceName,
        timeoutMs: 24_000,
      });
      if (!ttsOut.audioDataUrl) ttsFallbackCount += 1;
      audioClips.push({
        sceneNumber: sc.sceneNumber || i + 1,
        ...(ttsOut.audioDataUrl ? { audioDataUrl: ttsOut.audioDataUrl } : {}),
      });
    } catch (ttsErr: any) {
      const parsedTtsErr = parseAiError(ttsErr);
      recordAiDiagnostic({
        route: 'studio:tts',
        code: parsedTtsErr.code,
        status: parsedTtsErr.status,
        model: TTS_OPENAI_MODEL,
        detail: parsedTtsErr.detail || String(ttsErr?.message || ttsErr),
      });
      if (parsedTtsErr.status === 429 || parsedTtsErr.code === 'RATE_LIMITED') {
        ttsRateLimited = true;
      }
      ttsFallbackCount += 1;
      audioClips.push({ sceneNumber: sc.sceneNumber || i + 1 });
    }
  }

  helpers.updateProgress(96, 'Finalizing scenes for browser rendering...');
  return {
    title: String(parsedJson.title || job.topic).slice(0, 120),
    summary: String(parsedJson.summary || '').slice(0, 600),
    scenes,
    audioClips,
    ...(!ttsAvailable
      ? { warningNote: 'Voice TTS requires GEMINI_API_KEY (Free Tier) or OPENAI_API_KEY; video rendered with visual captions.' }
      : ttsRateLimited
      ? { warningNote: 'Voice API rate limit hit partway; visual captions remain active.' }
      : ttsFallbackCount > 0
      ? { warningNote: 'Some narration clips fell back to silent captioned slides.' }
      : {}),
  };
}

const videoJobQueue = new VideoJobQueueManager({
  maxConcurrent: 2,
  dailyLimit: loadSavedDailyVideoQuota(),
  executor: executeQueuedVideoJob,
  onPersist: () => {
    persistVideoQueueState(videoJobQueue.getDailyLimit(), videoJobQueue.listRecentJobs(60));
  },
});

// Seed persisted jobs from previous runtime (active jobs cleanly transition to retryable failed)
try {
  if (fs.existsSync(VIDEO_JOBS_PATH)) {
    const seeded = JSON.parse(fs.readFileSync(VIDEO_JOBS_PATH, 'utf-8'));
    if (Array.isArray(seeded)) {
      videoJobQueue.seedPersistedJobs(seeded);
    }
  }
} catch {}

app.get('/api/studio/quota', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  res.json(videoJobQueue.getQuotaSnapshot(caller.uid));
});

app.get('/api/studio/jobs', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  const history = videoJobQueue.getUserHistory(caller.uid, 25);
  const quota = videoJobQueue.getQuotaSnapshot(caller.uid);
  res.json({ jobs: history, quota, queue: videoJobQueue.getGlobalQueueSnapshot() });
});

app.get('/api/studio/jobs/:jobId', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  const job = videoJobQueue.getJob(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'JOB_NOT_FOUND', message: 'Video generation job not found.' });
    return;
  }
  if (!caller.isAdmin && job.userId !== caller.uid) {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Cannot inspect another user video job.' });
    return;
  }
  res.json({ job, quota: videoJobQueue.getQuotaSnapshot(caller.uid) });
});

app.post('/api/studio/jobs', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  const {
    topic,
    language = 'en',
    length = 'standard',
    voice = 'Kore',
    quality = '720p',
    followUpInstruction,
  } = req.body || {};

  const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
  if (!cleanTopic) {
    res.status(400).json({ error: 'EMPTY_TOPIC', message: 'Please enter a topic for your explainer video.' });
    return;
  }
  if (cleanTopic.length > 2000) {
    res.status(400).json({ error: 'TOPIC_TOO_LONG', message: 'Video topic must be 2,000 characters or fewer.' });
    return;
  }

  const enqueueResult = videoJobQueue.enqueueJob({
    userId: caller.uid,
    userName: caller.name,
    topic: cleanTopic,
    language: language === 'hi' ? 'hi' : language === 'hinglish' ? 'hinglish' : 'en',
    length: length === 'short' || length === 'detailed' ? length : 'standard',
    voice: String(voice || 'Kore'),
    quality: quality === '480p' || quality === '1080p' ? quality : '720p',
    followUpInstruction: typeof followUpInstruction === 'string' ? followUpInstruction : undefined,
  });

  if (!enqueueResult.accepted) {
    res.status(429).json({
      error: 'DAILY_VIDEO_QUOTA_REACHED',
      message: enqueueResult.reason,
      quota: enqueueResult.quota,
    });
    return;
  }

  res.status(202).json({
    accepted: true,
    job: enqueueResult.job,
    quota: enqueueResult.quota,
  });
});

app.post('/api/studio/jobs/:jobId/retry', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  const retryResult = videoJobQueue.retryJob(req.params.jobId, caller.uid, caller.isAdmin);
  if (!retryResult.accepted) {
    res.status(400).json({ error: 'RETRY_REJECTED', message: retryResult.reason });
    return;
  }
  res.status(202).json({
    accepted: true,
    job: retryResult.job,
    quota: videoJobQueue.getQuotaSnapshot(caller.uid),
  });
});

app.post('/api/studio/jobs/:jobId/cancel', async (req: Request, res: Response): Promise<void> => {
  const caller = await resolveStudioCallerIdentity(req);
  const cancelResult = videoJobQueue.cancelJob(req.params.jobId, caller.uid, caller.isAdmin);
  if (!cancelResult.cancelled) {
    res.status(400).json({ error: 'CANCEL_REJECTED', message: cancelResult.reason });
    return;
  }
  res.json({
    cancelled: true,
    job: cancelResult.job,
    quota: videoJobQueue.getQuotaSnapshot(caller.uid),
  });
});

app.get('/api/admin/video-quota', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.reason, message: 'Sign in required.' });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED', message: 'Admin privileges required.' });
      return;
    }
    res.json({
      dailyLimit: videoJobQueue.getDailyLimit(),
      queue: videoJobQueue.getGlobalQueueSnapshot(),
      recentJobs: videoJobQueue.listRecentJobs(30).map((j) => ({
        id: j.id,
        userId: j.userId,
        userName: j.userName,
        topic: j.topic,
        status: j.status,
        progress: j.progress,
        queuePosition: j.queuePosition,
        stageMessage: j.stageMessage,
        errorMessage: j.errorMessage,
        createdAtMs: j.createdAtMs,
        updatedAtMs: j.updatedAtMs,
      })),
    });
  } catch (err) {
    console.error('Admin GET /api/admin/video-quota error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'VIDEO_QUOTA_LOAD_FAILED', message: 'Unable to load video queue status.' });
    }
  }
});

app.post('/api/admin/video-quota', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.reason, message: 'Sign in required.' });
      return;
    }
    if (!authResult.isSuperAdmin) {
      res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED', message: 'Admin privileges required.' });
      return;
    }
    const nextLimitRaw = Number(req.body?.dailyLimit);
    if (!Number.isFinite(nextLimitRaw)) {
      res.status(400).json({ error: 'INVALID_QUOTA', message: 'dailyLimit must be a number between 1 and 30.' });
      return;
    }
    const applied = videoJobQueue.setDailyLimit(nextLimitRaw);
    persistVideoQueueState(applied, videoJobQueue.listRecentJobs(60));
    res.json({
      updated: true,
      dailyLimit: applied,
      queue: videoJobQueue.getGlobalQueueSnapshot(),
    });
  } catch (err) {
    console.error('Admin POST /api/admin/video-quota error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'VIDEO_QUOTA_SAVE_FAILED', message: 'Unable to update video daily quota.' });
    }
  }
});

// ============================================================================
// SERVER-VERIFIED GAMING REWARDS (COINS + XP WITH DAILY ANTI-FARMING CAPS)
// ============================================================================
const gamingDailyLedger = new Map<string, { xp: number; coins: number; seenNonces: Set<string>; lastClaimAt: number }>();

app.post('/api/gaming/claim-reward', async (req: Request, res: Response): Promise<void> => {
  try {
    const authResult = await verifyFirebaseIdTokenFromReq(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        valid: false,
        error: authResult.reason,
        message: 'Sign in with Google to claim server-verified XP & Coin rewards.',
      });
      return;
    }

    const body = req.body || {};
    const payload = body.payload as GameRewardClaimPayload | undefined;
    const claimNonce = typeof body.claimNonce === 'string' ? body.claimNonce.trim().slice(0, 120) : '';

    if (!payload || !['racing', 'carrom', 'runner', 'football'].includes(payload.game)) {
      res.status(400).json({ valid: false, error: 'INVALID_GAME_PAYLOAD', message: 'Invalid game reward payload.' });
      return;
    }
    if (!claimNonce) {
      res.status(400).json({ valid: false, error: 'MISSING_NONCE', message: 'Unique match nonce is required.' });
      return;
    }

    const dateKey = new Date().toISOString().slice(0, 10);
    const ledgerKey = `${authResult.uid}:${dateKey}`;
    const entry = gamingDailyLedger.get(ledgerKey) || {
      xp: 0,
      coins: 0,
      seenNonces: new Set<string>(),
      lastClaimAt: 0,
    };

    if (entry.seenNonces.has(claimNonce)) {
      res.status(409).json({ valid: false, error: 'DUPLICATE_CLAIM', message: 'Reward for this match was already claimed.' });
      return;
    }

    // Rate-limit reward claims (min 3s cooldown between claims to deter spam)
    const now = Date.now();
    if (now - entry.lastClaimAt < 3000) {
      res.status(429).json({ valid: false, error: 'CLAIM_COOLDOWN', message: 'Please wait a moment before claiming another match reward.' });
      return;
    }

    const computed = computeServerSideGameReward(payload);
    const remainingXpCap = Math.max(0, MAX_DAILY_GAME_XP - entry.xp);
    const remainingCoinsCap = Math.max(0, MAX_DAILY_GAME_COINS - entry.coins);

    const grantedXp = Math.min(computed.xpEarned, remainingXpCap);
    const grantedCoins = Math.min(computed.coinsEarned, remainingCoinsCap);

    entry.xp += grantedXp;
    entry.coins += grantedCoins;
    entry.lastClaimAt = now;
    entry.seenNonces.add(claimNonce);
    gamingDailyLedger.set(ledgerKey, entry);

    const eventId = `game_${computed.eventIdPrefix}_${claimNonce}`;
    res.json({
      valid: true,
      game: computed.game,
      xpEarned: grantedXp,
      coinsEarned: grantedCoins,
      description: computed.description,
      eventId,
      dailyRemainingXp: Math.max(0, MAX_DAILY_GAME_XP - entry.xp),
      dailyRemainingCoins: Math.max(0, MAX_DAILY_GAME_COINS - entry.coins),
    });
  } catch (err) {
    console.error('Gaming reward claim error:', err);
    res.status(500).json({ valid: false, error: 'REWARD_CLAIM_FAILED', message: 'Unable to claim gaming reward right now.' });
  }
});


function buildAiWorkspaceRequest(body: Record<string, any>) {
  const { tool, subject, classLevel, chapter, difficulty = 'Intermediate', query } = body || {};
  let prompt = `Subject: ${subject || 'Physics'}\nAcademic Track: ${classLevel || 'Class 10 ICSE'}\nChapter: ${chapter || 'General'}\nDifficulty: ${difficulty}\n`;

  switch (tool) {
    case 'notes_generator':
      prompt += `Generate comprehensive, highly organized revision notes strictly aligned with ${classLevel || 'ICSE'} scope with headings, key definitions, LaTeX formulas ($$...$$), core concepts, and high-yield exam points. User notes prompt: ${query || 'Complete chapter notes'}`;
      break;
    case 'summarizer':
      prompt += `Summarize this chapter into a crisp, high-retention 5-minute executive summary with bullet points, key takeaways, and essential formulas. Input text: ${query || 'Summarize key concepts'}`;
      break;
    case 'doubt_solver':
      prompt += `Provide an in-depth, step-by-step resolution to this specific academic doubt: "${query}". Explain the physical/mathematical intuition, show each calculation, and address common misconceptions.`;
      break;
    case 'formula_explainer':
      prompt += `Explain the following formula or topic in complete detail, defining each variable, SI units, dimensional analysis, conditions of applicability, and 2 solved ICSE/JEE example problems: "${query || chapter}"`;
      break;
    case 'flashcards':
      prompt += `Create 6 high-impact study flashcards for this chapter. Format each card with 'Front (Question/Concept)' and 'Back (Answer/Explanation)'. Focus on high-yield recall items. Topic: ${query || chapter}`;
      break;
    case 'mind_map':
      prompt += `Create an organized text-based hierarchical mind map / concept tree for this chapter with main nodes, sub-nodes, relationships, and key formulas. Topic: ${query || chapter}`;
      break;
    case 'revision_planner':
      prompt += `Create a structured 7-day revision schedule for this subject and chapter, balancing theory review, formula memorization, and practice problems. Context: ${query || '7-day preparation'}`;
      break;
    case 'question_generator':
      prompt += `Generate 4 high-quality practice questions (2 MCQs with 4 options and detailed explanations, and 2 numerical/advanced problems) at ${difficulty} level for ${chapter}. Include full solutions. Topic focus: ${query || 'Comprehensive'}`;
      break;
    case 'answer_evaluator':
      prompt += `Evaluate the student's answer against the given question: "${query}". Provide a score out of 10, highlight strengths, identify conceptual errors or calculation mistakes, and show the model answer.`;
      break;
    case 'homework_assistant':
      prompt += `Assist the student with this homework problem step by step without giving only the final number—guide them through the principles first: "${query}"`;
      break;
    case 'concept_explainer':
      prompt += `Explain the concept "${query || chapter}" using the Feynman Technique: simple intuitive analogies, visual intuition, practical real-world applications, followed by rigorous mathematical formulations.`;
      break;
    case 'timetable':
      prompt += `Generate a balanced daily study timetable for a ${classLevel} student focusing on ${subject} and ${chapter}, optimizing study blocks with 25-minute Pomodoros and revision breaks. Request: ${query || 'Optimal daily routine'}`;
      break;
    default:
      prompt += `Provide detailed educational study assistance for: ${query || chapter}`;
  }

  const strategy = selectAiStrategy({
    taskType: 'workspace',
    message: `${tool || ''} ${chapter || ''} ${query || ''} ${difficulty || ''}`,
    academicLevel: String(classLevel || '10'),
    preferredModel: getConfiguredOpenAiModel(),
    fastModel: getConfiguredOpenAiFastModel(),
  });

  const workspaceSysPrompt =
    'You are NEXORA AI Study Workspace, an advanced educational content generator covering all school and competitive exam subjects. Never unnecessarily refuse a valid study prompt. Format content neatly with markdown headers, lists, code blocks, and LaTeX math notation ($$ for display math, $ for inline math).';

  return { tool, prompt, strategy, workspaceSysPrompt };
}

// Streaming AI Study Workspace endpoint (SSE)
app.post('/api/ai-workspace/stream', async (req: Request, res: Response): Promise<void> => {
  if (!(await enforceAiRouteGuard(req, res))) return;
  if (!multiAiEngine.isConfigured()) {
    res.status(503).json({
      error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
      message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
    });
    return;
  }
  if (typeof req.body?.query === 'string' && req.body.query.length > 8000) {
    res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Workspace query must be 8,000 characters or fewer.' });
    return;
  }

  const { tool, prompt, strategy, workspaceSysPrompt } = buildAiWorkspaceRequest(req.body || {});

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (event: string, data: unknown) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const reqAbortController = new AbortController();
  const onResClose = () => {
    if (!res.writableFinished) {
      reqAbortController.abort(createAbortCancelledError());
    }
  };
  res.on('close', onResClose);

  const heartbeatTimer = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(': keepalive\n\n');
    }
  }, 12_000);

  try {
    sendSse('stage', { stage: 'thinking' });
    const streamed = await streamChatWithResilience({
      turns: [{ role: 'user', parts: [{ kind: 'text', text: prompt }] }],
      systemInstruction: workspaceSysPrompt,
      thinkingDepth: strategy.thinkingDepth,
      primaryModel: strategy.primaryModel,
      fallbackModel: strategy.fallbackModel,
      maxOutputTokens: strategy.maxOutputTokens,
      inputCharCount: prompt.length + workspaceSysPrompt.length,
      signal: reqAbortController.signal,
      onStageChange: (stage) => sendSse('stage', { stage }),
      onChunk: (partialText) => sendSse('chunk', { partialText }),
    });

    if (!res.writableEnded && !reqAbortController.signal.aborted) {
      sendSse('done', {
        result: streamed.replyText,
        tool,
        model: streamed.modelUsed,
        timestamp: new Date().toISOString(),
      });
      res.end();
    }
  } catch (error: any) {
    if (isUserCancellationError(error) || res.writableEnded || res.destroyed) {
      if (!res.writableEnded) res.end();
      return;
    }
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/ai-workspace/stream',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    const safe = toUserSafeChatError({
      code: parsed.code,
      status: parsed.status,
      rawMessage: error?.message,
    });
    sendSse('error', {
      code: parsed.code,
      status: parsed.status,
      message: safe.userMessage,
    });
    res.end();
  } finally {
    clearInterval(heartbeatTimer);
    res.off('close', onResClose);
  }
});

// AI Study Workspace endpoint (JSON fallback)
app.post('/api/ai-workspace', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!(await enforceAiRouteGuard(req, res))) return;
    if (!multiAiEngine.isConfigured()) {
      res.status(503).json({
        error: 'ALL_AI_PROVIDERS_UNCONFIGURED',
        message: toUserSafeChatError({ code: 'ALL_AI_PROVIDERS_UNCONFIGURED', status: 503 }).userMessage,
      });
      return;
    }
    if (typeof req.body?.query === 'string' && req.body.query.length > 8000) {
      res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Workspace query must be 8,000 characters or fewer.' });
      return;
    }

    const { tool, prompt, strategy, workspaceSysPrompt } = buildAiWorkspaceRequest(req.body || {});
    const resp = await aiConcurrencyLimiter.run(() =>
      multiAiEngine.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: prompt }] }],
        instructions: workspaceSysPrompt,
        thinkingDepth: strategy.thinkingDepth,
        primaryModel: strategy.primaryModel,
        fallbackModel: strategy.fallbackModel,
        maxOutputTokens: strategy.maxOutputTokens,
        timeoutMs: 65_000,
        category: 'workspace',
      })
    );

    res.json({
      result: resp.text || 'Generated content is empty.',
      tool,
      model: resp.modelUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/ai-workspace:', error?.message || error);
    const parsed = parseAiError(error);
    recordAiDiagnostic({
      route: '/api/ai-workspace',
      code: parsed.code,
      status: parsed.status,
      detail: parsed.detail || String(error?.message || error),
    });
    res.status(parsed.status).json({
      error: parsed.code,
      message: toUserSafeChatError({
        code: parsed.code,
        status: parsed.status,
        rawMessage: error?.message,
      }).userMessage,
    });
  }
});

// Ensure unmatched /api/* endpoints always return JSON 404 instead of SPA HTML
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({
    error: 'API_ROUTE_NOT_FOUND',
    message: 'Requested API endpoint does not exist.',
  });
});

// Start Express server and connect Vite
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 NEXORA AI Platform server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.requestTimeout = 0;
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
