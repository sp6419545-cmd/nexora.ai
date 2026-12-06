import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import fs from 'fs';
import {
  buildXpEventId,
  calculateActivityXpPoints,
  evaluateChapterQuizSubmission,
  MAX_XP_PER_EVENT,
  XP_BASE_REWARDS,
} from './src/utils/xpEngine.ts';
import type { XpActivityType } from './src/types/index.ts';
import { INITIAL_XP_STORE_ITEMS } from './src/utils/xpStoreUtils.ts';
import { NEXORA_PWA_MANIFEST } from './src/utils/pwaManifestConfig.ts';
import {
  computeServerSideGameReward,
  MAX_DAILY_GAME_COINS,
  MAX_DAILY_GAME_XP,
  type GameRewardClaimPayload,
} from './src/utils/gamingRewards.ts';
import { SlidingWindowRateLimiter } from './src/utils/aiDiagnostics.ts';
import {
  buildGeminiStatusResponse,
  clearGeminiDiagnostics,
  ensureLiveTutorVerification,
  getGeminiAdminConfig,
  hasGeminiApiKey,
  recordClientImageEditEvent,
  updateGeminiAdminConfig,
} from './server/geminiClient.ts';
import {
  GeminiServiceError,
  runGeminiTutorQuery,
  streamGeminiTutorQuery,
  testGeminiTutorConnection,
} from './server/geminiTutorService.ts';
import {
  generateFreeTierVectorSvg,
  generateGeminiProImage,
  testGeminiImageConnection,
} from './server/geminiImageService.ts';
import {
  cancelVideoJobForActor,
  clearCompletedOrFailedVideoJobsForActor,
  enqueueGeminiVideoJob,
  getPublicVideoJobForActor,
  getVideoJobForActor,
  getVideoQueueSummary,
  listVideoJobsForActor,
  testGeminiVideoConnection,
} from './server/geminiVideoService.ts';
import { generateGeminiFlashcardsDeck } from './server/geminiFlashcardService.ts';
import { runGeminiCodingAssistant } from './server/geminiCodingService.ts';
import { runGeminiWorkspaceTool } from './server/geminiWorkspaceService.ts';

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
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const isCapacitorClientOrigin =
    rawOrigin === 'https://localhost' ||
    rawOrigin === 'http://localhost' ||
    rawOrigin.startsWith('capacitor://') ||
    rawOrigin.startsWith('ionic://');

  if (req.path.startsWith('/api/') && rawOrigin && isCapacitorClientOrigin) {
    res.setHeader('Access-Control-Allow-Origin', rawOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-nexora-client-id');
    if (req.method.toUpperCase() === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }

  const isMutatingApi =
    req.path.startsWith('/api/') &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (isMutatingApi && rawOrigin) {
    try {
      const originUrl = new URL(rawOrigin);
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

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const xpRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
const aiTutorRateLimiter = new SlidingWindowRateLimiter(24, 60_000);
const aiMediaRateLimiter = new SlidingWindowRateLimiter(12, 60_000);
const gamingDailyTotals = new Map<string, { dayKey: string; xp: number; coins: number }>();

async function resolveOptionalActor(
  req: Request
): Promise<
  | { ok: true; actorKey: string; uid?: string; isSuperAdmin: boolean }
  | { ok: false; status: number; reason: string }
> {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (!authHeader.startsWith('Bearer ')) {
    const ip = req.ip || req.socket?.remoteAddress || 'anon';
    return { ok: true, actorKey: `ip:${ip}`, isSuperAdmin: false };
  }
  const verified = await verifyFirebaseIdTokenFromString(authHeader);
  if (!verified.ok) {
    return { ok: false, status: verified.status, reason: verified.reason };
  }
  return {
    ok: true,
    actorKey: `uid:${verified.uid}`,
    uid: verified.uid,
    isSuperAdmin: verified.isSuperAdmin,
  };
}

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

// Platform Health Check (Reports live Gemini API configuration alongside Offline Intelligence Engine)
app.get('/api/health', (_req: Request, res: Response) => {
  const projectId = getFirebaseProjectId() || 'gen-lang-client-0249649312';
  const firebaseConfigured = Boolean(getFirebaseWebApiKey());
  const geminiStatus = buildGeminiStatusResponse(getVideoQueueSummary());
  const keyConfigured = geminiStatus.keyConfigured;

  res.json({
    ok: true,
    status: 'healthy',
    phase: keyConfigured ? 'gemini_api_integrated' : 'gemini_key_unconfigured',
    aiEnabled: keyConfigured && (geminiStatus.config.aiTutorEnabled || geminiStatus.config.imageProEnabled || geminiStatus.config.videoStudioEnabled),
    hasAiKey: keyConfigured,
    multiAiConfigured: keyConfigured,
    geminiConfigured: keyConfigured,
    huggingFaceConfigured: false,
    openaiConfigured: false,
    activeProviderId: keyConfigured ? 'google_gemini' : 'nexora_offline_engine',
    activeProviderLabel: keyConfigured
      ? 'Google Gemini API (Tutor + Image Pro + Video Studio)'
      : 'Google Gemini API (Key Not Configured — Local Offline Tools Active)',
    activeModel: geminiStatus.config.tutorModel,
    fastModel: geminiStatus.config.tutorModel,
    imageModel: geminiStatus.config.imageModel,
    videoModel: geminiStatus.config.videoModel,
    provider: 'Google Gemini API',
    services: geminiStatus.services,
    firebaseConfigured,
    firebaseProjectId: projectId,
    timestamp: new Date().toISOString(),
  });
});

// Admin Platform Status (Live Gemini API + Firebase runtime telemetry)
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
    const projectId = getFirebaseProjectId() || 'gen-lang-client-0249649312';
    const firebaseConfigured = Boolean(getFirebaseWebApiKey());
    const geminiStatus = buildGeminiStatusResponse(getVideoQueueSummary());
    const keyConfigured = geminiStatus.keyConfigured;

    res.json({
      ok: true,
      phase: keyConfigured ? 'gemini_api_integrated' : 'gemini_key_unconfigured',
      aiEnabled: keyConfigured,
      gemini: geminiStatus,
      openai: {
        authorized: true,
        provider: 'Google Gemini API',
        configured: keyConfigured,
        multiAiConfigured: keyConfigured,
        openaiConfigured: false,
        geminiConfigured: keyConfigured,
        huggingFaceConfigured: false,
        activeProviderLabel: keyConfigured
          ? `Google Gemini API (${geminiStatus.config.tutorModel})`
          : 'Google Gemini API (GEMINI_API_KEY not set)',
        keySource: keyConfigured ? 'GEMINI_API_KEY (server env)' : 'none',
        activeModel: geminiStatus.config.tutorModel,
        fastModel: geminiStatus.config.tutorModel,
        status: keyConfigured ? 'connected' : 'not_configured',
        backendHealthy: true,
        firebaseConfigured,
        firebaseProjectId: projectId,
        lastCheckedAt: geminiStatus.services.tutor.lastCheckedAt || new Date().toISOString(),
        lastSuccessAt: keyConfigured ? geminiStatus.services.tutor.lastCheckedAt || new Date().toISOString() : null,
        lastLatencyMs: geminiStatus.usage.avgLatencyMs,
        lastError: geminiStatus.diagnostics[0]?.message || null,
        serverUptimeSec: Math.round(process.uptime()),
      },
      usage: {
        startedAt: geminiStatus.usage.startedAt || geminiStatus.config.updatedAt || new Date().toISOString(),
        totalRequests: geminiStatus.usage.totalRequests,
        totalQuestionsSolved: geminiStatus.usage.totalQuestionsSolved,
        totalVisualsGenerated: geminiStatus.usage.totalVisualsGenerated,
        totalVisualsEdited: geminiStatus.usage.totalVisualsEdited,
        totalWorkspaceRuns: 0,
        totalStudioRuns: geminiStatus.usage.totalStudioRuns,
        totalFailures: geminiStatus.usage.errorCount,
        fallbackCount: 0,
        cacheHits: 0,
        promptTokens: geminiStatus.usage.promptTokens,
        outputTokens: geminiStatus.usage.outputTokens,
        totalTokens: geminiStatus.usage.totalTokens,
        estimatedCostUsd: geminiStatus.usage.estimatedCostUsd,
        freeTierRequests: geminiStatus.usage.freeTierRequests,
        paidTierRequests: geminiStatus.usage.paidTierRequests,
        avgLatencyMs: geminiStatus.usage.avgLatencyMs,
        activeConcurrency: geminiStatus.videoQueue.activeCount,
        queuedRequests: geminiStatus.videoQueue.queuedCount,
        peakConcurrency: geminiStatus.videoQueue.activeCount,
        maxConcurrency: geminiStatus.videoQueue.maxConcurrentPerUser,
        unlimitedPolicyActive: false,
        errorBreakdown: geminiStatus.usage.errorBreakdown || {},
        tutorRequests: geminiStatus.usage.tutorRequests,
        imageRequests: geminiStatus.usage.imageRequests,
        videoRequests: geminiStatus.usage.videoRequests,
        successCount: geminiStatus.usage.successCount,
        errorCount: geminiStatus.usage.errorCount,
        perModel: geminiStatus.usage.perModel,
      },
      videoQueue: {
        activeCount: geminiStatus.videoQueue.activeCount,
        maxConcurrent: geminiStatus.videoQueue.maxConcurrentPerUser,
        queuedCount: geminiStatus.videoQueue.queuedCount,
        processingCount: geminiStatus.videoQueue.processingCount,
      },
      diagnostics: (geminiStatus.diagnostics || []).map((d) => ({
        id: d.id,
        timestamp: d.timestamp,
        route: `/api/ai/${d.service}`,
        code: d.errorCode,
        status: d.httpStatus,
        model: d.model,
        detail: d.message,
      })),
      system: {
        uptimeSec: Math.round(process.uptime()),
        nodeVersion: process.version,
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        firebaseConfigured,
        firebaseProjectId: projectId,
        activeChatJobs: 0,
        recentDiagnosticsCount: geminiStatus.diagnostics.length,
      },
    });
  } catch (err) {
    console.error('Admin platform status error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'STATUS_LOAD_FAILED', message: 'Unable to load runtime status.' });
    }
  }
});

// Backend Admin Verification Endpoint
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

// Strict Backend Admin Route Access Guard
app.get('/api/admin/access-check', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await verifyFirebaseIdTokenFromReq(req);
    if (!result.ok) {
      res.status(result.status).json({
        authorized: false,
        error: result.reason,
        message: 'Authentication required to access NEXORA Admin controls.',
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

// XP Store Server-Side Redemption Pre-Validation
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

// Protected Study Material Download Authorization Check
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

const claimedGamingNonces = new Set<string>();

// Gaming Zone Server-Side Anti-Cheat Reward Claim
app.post('/api/gaming/claim-reward', async (req: Request, res: Response): Promise<void> => {
  try {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    let actorKey = `ip:${req.ip || req.socket?.remoteAddress || 'anon'}`;
    if (authHeader.startsWith('Bearer ')) {
      const verified = await verifyFirebaseIdTokenFromString(authHeader);
      if (!verified.ok) {
        res.status(verified.status).json({ error: verified.reason, message: 'Session verification failed.' });
        return;
      }
      actorKey = `uid:${verified.uid}`;
    }

    const body = (req.body || {}) as {
      payload?: GameRewardClaimPayload;
      claimNonce?: string;
    };
    const rewardPayload = body.payload || ((req.body || {}) as GameRewardClaimPayload);
    if (
      !rewardPayload ||
      ![
        'racing',
        'carrom',
        'runner',
        'football',
        'tictactoe',
        'snakeladder',
        'puzzle',
        'memory',
        'math_challenge',
      ].includes(String((rewardPayload as any).game))
    ) {
      res.status(400).json({ error: 'INVALID_REWARD_CLAIM', message: 'Invalid game reward payload.' });
      return;
    }

    const cleanNonce =
      typeof body.claimNonce === 'string' ? body.claimNonce.trim().slice(0, 120) : '';
    if (cleanNonce) {
      const replayKey = `${actorKey}:${cleanNonce}`;
      if (claimedGamingNonces.has(replayKey)) {
        res.status(409).json({
          valid: false,
          error: 'REWARD_ALREADY_CLAIMED',
          message: 'This match reward has already been claimed.',
        });
        return;
      }
      claimedGamingNonces.add(replayKey);
      if (claimedGamingNonces.size > 5000) {
        const first = claimedGamingNonces.values().next().value;
        if (first) claimedGamingNonces.delete(first);
      }
    }

    const dayKey = new Date().toISOString().slice(0, 10);
    const existing = gamingDailyTotals.get(actorKey);
    const currentDay = existing && existing.dayKey === dayKey ? existing : { dayKey, xp: 0, coins: 0 };

    const computed = computeServerSideGameReward(rewardPayload);
    const remainingXp = Math.max(0, MAX_DAILY_GAME_XP - currentDay.xp);
    const remainingCoins = Math.max(0, MAX_DAILY_GAME_COINS - currentDay.coins);
    const xpEarned = Math.min(computed.xpEarned, remainingXp);
    const coinsEarned = Math.min(computed.coinsEarned, remainingCoins);
    const capped = xpEarned < computed.xpEarned || coinsEarned < computed.coinsEarned;

    const nextXpTotal = Math.min(MAX_DAILY_GAME_XP, currentDay.xp + xpEarned);
    const nextCoinsTotal = Math.min(MAX_DAILY_GAME_COINS, currentDay.coins + coinsEarned);
    gamingDailyTotals.set(actorKey, {
      dayKey,
      xp: nextXpTotal,
      coins: nextCoinsTotal,
    });

    const eventId = cleanNonce
      ? `${computed.eventIdPrefix}_${cleanNonce.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
      : `${computed.eventIdPrefix}_${Date.now()}`;

    res.json({
      valid: true,
      xpEarned,
      coinsEarned,
      description: computed.description,
      eventId,
      capped,
      dailyXpUsed: nextXpTotal,
      dailyCoinsUsed: nextCoinsTotal,
    });
  } catch (err) {
    console.error('Gaming reward claim error:', err);
    res.status(500).json({ error: 'REWARD_CLAIM_FAILED', message: 'Unable to verify gaming reward.' });
  }
});

// =============================================================================
// OFFICIAL GOOGLE GEMINI API ROUTES (Tutor, Image Pro, Video Studio, Admin)
// =============================================================================

app.get('/api/ai/status', async (req: Request, res: Response) => {
  try {
    const forceVerify = req.query?.verify === '1';
    if (hasGeminiApiKey()) {
      if (forceVerify) {
        await ensureLiveTutorVerification(true);
      } else {
        void ensureLiveTutorVerification(false).catch(() => {});
      }
    }
  } catch {
    // Non-fatal: buildGeminiStatusResponse reports honest status/error
  }
  res.json(buildGeminiStatusResponse(getVideoQueueSummary()));
});

app.post('/api/ai/tutor', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiTutorRateLimiter.check(`tutor:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many tutor questions. Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const result = await runGeminiTutorQuery(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Tutor route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to process AI Tutor request.',
    });
  }
});

app.post('/api/ai/tutor/stream', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
    return;
  }
  const rate = aiTutorRateLimiter.check(`tutor:${actor.actorKey}`);
  if (!rate.allowed) {
    res.status(429).json({
      ok: false,
      errorCode: 'RATE_LIMITED',
      message: `Too many tutor questions. Please wait ${rate.retryAfterSec}s before trying again.`,
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', onClose);

  const sendSse = (payload: Record<string, unknown>) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const finalResult = await streamGeminiTutorQuery(req.body || {}, {
      signal: abortController.signal,
      onMeta: (meta) => {
        sendSse({ type: 'meta', ...meta });
      },
      onChunk: (delta) => {
        sendSse({ type: 'chunk', text: delta });
      },
    });
    if (!abortController.signal.aborted) {
      sendSse({ type: 'done', result: finalResult });
    }
  } catch (err) {
    if (!abortController.signal.aborted) {
      if (err instanceof GeminiServiceError) {
        sendSse({
          type: 'error',
          httpStatus: err.httpStatus,
          errorCode: err.errorCode,
          message: err.message,
          billingRequired: err.billingRequired,
          quotaExceeded: err.quotaExceeded,
        });
      } else {
        console.error('Gemini Tutor stream error:', err);
        sendSse({
          type: 'error',
          httpStatus: 500,
          errorCode: 'INTERNAL_ERROR',
          message: 'Failed to stream AI Tutor response.',
        });
      }
    }
  } finally {
    res.off('close', onClose);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/ai/workspace', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiTutorRateLimiter.check(`workspace:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many workspace requests. Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const result = await runGeminiWorkspaceTool(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Workspace route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to process AI Study Workspace request.',
    });
  }
});

app.post('/api/ai/flashcards', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiTutorRateLimiter.check(`flashcards:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many flashcard requests. Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const result = await generateGeminiFlashcardsDeck(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Flashcards route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to generate AI flashcards.',
    });
  }
});

app.post('/api/ai/coding', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiTutorRateLimiter.check(`coding:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many coding assistant requests. Please wait ${rate.retryAfterSec}s.`,
      });
      return;
    }

    const result = await runGeminiCodingAssistant(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Coding Assistant route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to process AI Coding Assistant request.',
    });
  }
});

app.post('/api/ai/image', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiMediaRateLimiter.check(`image:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many image requests. Please wait ${rate.retryAfterSec}s.`,
      });
      return;
    }

    const result = await generateGeminiProImage(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Image route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to generate image via Gemini API.',
    });
  }
});

app.post('/api/ai/image/free-svg', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiMediaRateLimiter.check(`free-svg:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many visual studio requests. Please wait ${rate.retryAfterSec}s.`,
      });
      return;
    }

    const result = await generateFreeTierVectorSvg(req.body || {});
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Free SVG Visual route error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to generate free-tier visual diagram.',
    });
  }
});

app.post('/api/ai/usage/client-event', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason });
      return;
    }
    const kind = req.body?.kind === 'local_visual' ? 'local_visual' : 'edit';
    recordClientImageEditEvent(kind);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
});

app.post('/api/ai/video/jobs', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await resolveOptionalActor(req);
    if (!actor.ok) {
      res.status(actor.status).json({ ok: false, error: actor.reason, message: 'Session verification failed.' });
      return;
    }
    const rate = aiMediaRateLimiter.check(`video:${actor.actorKey}`);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: `Too many video generation requests. Please wait ${rate.retryAfterSec}s.`,
      });
      return;
    }

    const job = enqueueGeminiVideoJob({
      actorKey: actor.actorKey,
      userId: actor.uid,
      body: (req.body || {}) as Record<string, unknown>,
    });

    res.status(202).json({
      ok: true,
      job,
    });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      res.status(err.httpStatus).json({
        ok: false,
        errorCode: err.errorCode,
        message: err.message,
        billingRequired: err.billingRequired,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Gemini Video enqueue error:', err);
    res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Failed to start AI Video generation job.',
    });
  }
});

app.get('/api/ai/video/jobs', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  res.json({
    ok: true,
    jobs: listVideoJobsForActor(actor.actorKey),
    queue: getVideoQueueSummary(),
  });
});

app.post('/api/ai/video/jobs/clear-finished', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  const removed = clearCompletedOrFailedVideoJobsForActor(actor.actorKey);
  res.json({
    ok: true,
    removed,
    jobs: listVideoJobsForActor(actor.actorKey),
    queue: getVideoQueueSummary(),
  });
});

app.get('/api/ai/video/jobs/:jobId', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  const job = getPublicVideoJobForActor(String(req.params.jobId || ''), actor.actorKey, actor.isSuperAdmin);
  if (!job) {
    res.status(404).json({ ok: false, errorCode: 'NOT_FOUND', message: 'Video job not found.' });
    return;
  }
  res.json({ ok: true, job });
});

app.post('/api/ai/video/jobs/:jobId/cancel', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  const job = cancelVideoJobForActor(String(req.params.jobId || ''), actor.actorKey, actor.isSuperAdmin);
  if (!job) {
    res.status(404).json({ ok: false, errorCode: 'NOT_FOUND', message: 'Video job not found.' });
    return;
  }
  res.json({ ok: true, job });
});

app.get('/api/ai/video/jobs/:jobId/media', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  const job = getVideoJobForActor(String(req.params.jobId || ''), actor.actorKey, actor.isSuperAdmin);
  if (!job || !job.videoBuffer) {
    res.status(404).json({ ok: false, errorCode: 'VIDEO_MEDIA_NOT_FOUND', message: 'Generated video media is not available.' });
    return;
  }
  res.setHeader('Content-Type', job.mimeType || 'video/mp4');
  res.setHeader('Content-Length', String(job.videoBuffer.length));
  res.setHeader('Cache-Control', 'private, max-age=1800');
  res.send(job.videoBuffer);
});

app.get('/api/ai/video/jobs/:jobId/download', async (req: Request, res: Response): Promise<void> => {
  const actor = await resolveOptionalActor(req);
  if (!actor.ok) {
    res.status(actor.status).json({ ok: false, error: actor.reason });
    return;
  }
  const job = getVideoJobForActor(String(req.params.jobId || ''), actor.actorKey, actor.isSuperAdmin);
  if (!job || !job.videoBuffer) {
    res.status(404).json({ ok: false, errorCode: 'VIDEO_MEDIA_NOT_FOUND', message: 'Generated video media is not available for download.' });
    return;
  }
  const safeName = `nexora-video-${job.id.replace(/[^a-zA-Z0-9_-]/g, '')}.mp4`;
  res.setHeader('Content-Type', job.mimeType || 'video/mp4');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Length', String(job.videoBuffer.length));
  res.send(job.videoBuffer);
});

app.get('/api/admin/ai/config', async (req: Request, res: Response): Promise<void> => {
  const authResult = await verifyFirebaseIdTokenFromReq(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.reason });
    return;
  }
  if (!authResult.isSuperAdmin) {
    res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
    return;
  }
  res.json({
    ok: true,
    keyConfigured: hasGeminiApiKey(),
    config: getGeminiAdminConfig(),
  });
});

app.post('/api/admin/ai/config', async (req: Request, res: Response): Promise<void> => {
  const authResult = await verifyFirebaseIdTokenFromReq(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.reason });
    return;
  }
  if (!authResult.isSuperAdmin) {
    res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
    return;
  }
  const updated = updateGeminiAdminConfig(req.body || {}, authResult.email);
  res.json({
    ok: true,
    config: updated,
    status: buildGeminiStatusResponse(getVideoQueueSummary()),
  });
});

app.post('/api/admin/ai/test', async (req: Request, res: Response): Promise<void> => {
  const authResult = await verifyFirebaseIdTokenFromReq(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.reason });
    return;
  }
  if (!authResult.isSuperAdmin) {
    res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
    return;
  }
  const service = String(req.body?.service || 'all');
  const results: Array<{
    ok: boolean;
    service: string;
    model: string;
    latencyMs: number;
    message: string;
    errorCode?: string;
    billingRequired?: boolean;
  }> = [];

  if (service === 'tutor' || service === 'all') {
    results.push(await testGeminiTutorConnection());
  }
  if (service === 'image' || service === 'all') {
    results.push(await testGeminiImageConnection());
  }
  if (service === 'video' || service === 'all') {
    results.push(await testGeminiVideoConnection());
  }

  const allOk = results.length > 0 && results.every((r) => r.ok);
  res.json({
    ok: allOk,
    keyConfigured: hasGeminiApiKey(),
    results,
    status: buildGeminiStatusResponse(getVideoQueueSummary()),
  });
});

app.post('/api/admin/ai/diagnostics/clear', async (req: Request, res: Response): Promise<void> => {
  const authResult = await verifyFirebaseIdTokenFromReq(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.reason });
    return;
  }
  if (!authResult.isSuperAdmin) {
    res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED' });
    return;
  }
  clearGeminiDiagnostics();
  res.json({
    ok: true,
    status: buildGeminiStatusResponse(getVideoQueueSummary()),
  });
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
  const distPath = path.resolve(__dirname, 'dist');
  let useProductionStatic = process.env.NODE_ENV === 'production';

  if (!useProductionStatic) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const disableHmr = process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE);
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : undefined,
          ws: disableHmr ? false : undefined,
          watch: disableHmr ? null : undefined,
        },
        appType: 'spa',
      });

      // Prevent @vite/client from opening broken HMR WebSockets when DISABLE_HMR=true
      if (disableHmr) {
        app.get('/manifest.json', (_req: Request, res: Response) => {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.json(NEXORA_PWA_MANIFEST);
        });

        app.get('/@vite/client', async (req: Request, res: Response, next) => {
          try {
            const transformed = await vite.transformRequest('/@vite/client');
            if (!transformed?.code) {
              next();
              return;
            }
            const patched = transformed.code
              .replace(
                /transport\.connect\s*\(\s*createHMRHandler\s*\(\s*handleMessage\s*\)\s*\)\s*;?/g,
                '/* HMR WebSocket disabled in preview runtime */'
              )
              .replace(
                /else\s+throw\s+new\s+SendBeforeConnectError\s*\(\s*["']send was called before connect["']\s*\)\s*;?/g,
                'else return;'
              )
              .replace(
                /else\s+throw\s+new\s+SendBeforeConnectError\s*\(\s*["']invoke was called before connect["']\s*\)\s*;?/g,
                'else return undefined;'
              );
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(patched);
          } catch {
            next();
          }
        });
      }

      app.use(vite.middlewares);
    } catch (viteLoadErr) {
      if (fs.existsSync(path.resolve(distPath, 'index.html'))) {
        console.warn('Vite dev middleware unavailable, serving prebuilt dist/ bundle instead.');
        useProductionStatic = true;
      } else {
        throw viteLoadErr;
      }
    }
  }

  if (useProductionStatic) {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('manifest.json') || filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          }
        },
      })
    );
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
