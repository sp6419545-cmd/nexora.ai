import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  db,
  auth,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { formatAdminAuthError } from '../utils/systemStatusUtils';
import {
  GeminiAiStatusResponse,
  GlobalIntegrationSetting,
  GoogleServiceId,
  UserGoogleIntegrationRecord,
} from '../types';

export interface GoogleServiceCatalogEntry {
  id: GoogleServiceId;
  name: string;
  shortName: string;
  category: 'AI Services';
  description: string;
  scopes: string[];
  connectionType: 'server_api' | 'oauth';
  accentClass: string;
  badgeText: string;
}

export const GOOGLE_INTEGRATION_CATEGORIES: Array<'AI Services'> = ['AI Services'];

export const GOOGLE_SERVICES_CATALOG: GoogleServiceCatalogEntry[] = [
  {
    id: 'gemini_tutor',
    name: 'Gemini AI Tutor (Class 8–12 • ICSE / CBSE / JEE)',
    shortName: 'AI Tutor',
    category: 'AI Services',
    description:
      'Official Google Gemini 4 free-tier educational tutor supporting step-by-step numericals, notes/summary/revision/practice modes, Hindi/English, and image/PDF analysis.',
    scopes: [],
    connectionType: 'server_api',
    accentClass: 'from-indigo-600 to-cyan-600',
    badgeText: 'gemini-4-hydrogen',
  },
  {
    id: 'gemini_image',
    name: 'Gemini AI Image Pro',
    shortName: 'AI Image Pro',
    category: 'AI Services',
    description:
      'High-craft visual generation and reference image editing powered by Gemini Image models with Educational, 3D, Realistic, Cinematic, Artistic, and Cartoon styles.',
    scopes: [],
    connectionType: 'server_api',
    accentClass: 'from-purple-600 to-pink-600',
    badgeText: 'gemini-3.1-flash-lite-image',
  },
  {
    id: 'gemini_video',
    name: 'Gemini AI Video Studio',
    shortName: 'AI Video Studio',
    category: 'AI Services',
    description:
      'Text-to-Video and Image-to-Video generation powered by Gemini Omni 1.2 Flash Interactions API with 16:9 / 9:16 framing, durations, and async job queue.',
    scopes: [],
    connectionType: 'server_api',
    accentClass: 'from-blue-600 to-indigo-600',
    badgeText: 'gemini-omni-1.2-flash',
  },
];

export const OPENAI_SERVICES_CATALOG = GOOGLE_SERVICES_CATALOG;

export const GOOGLE_SERVICE_MAP: Record<GoogleServiceId, GoogleServiceCatalogEntry> =
  GOOGLE_SERVICES_CATALOG.reduce((acc, svc) => {
    acc[svc.id] = svc;
    return acc;
  }, {} as Record<GoogleServiceId, GoogleServiceCatalogEntry>);

async function getFirebaseAuthToken(forceRefresh: boolean = false): Promise<string | null> {
  try {
    if (!auth) return null;
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

async function fetchAdminJson<T>(
  url: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  let token = await getFirebaseAuthToken(false);
  if (!token) {
    throw new Error(formatAdminAuthError('MISSING_TOKEN', 401));
  }

  let resp = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (resp.status === 401) {
    const refreshed = await getFirebaseAuthToken(true);
    if (refreshed && refreshed !== token) {
      token = refreshed;
      resp = await fetch(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      });
    }
  }

  const data = (await resp.json().catch(() => ({}))) as T;
  return { ok: resp.ok, status: resp.status, data };
}

/**
 * Subscribe to a user's integration metadata records.
 */
export function subscribeUserGoogleIntegrations(
  uid: string,
  onChange: (records: Partial<Record<GoogleServiceId, UserGoogleIntegrationRecord>>) => void
): () => void {
  if (!uid || !db) {
    onChange({});
    return () => {};
  }
  return onSnapshot(
    collection(db, 'users', uid, 'googleIntegrations'),
    (snap) => {
      const next: Partial<Record<GoogleServiceId, UserGoogleIntegrationRecord>> = {};
      snap.forEach((d) => {
        next[d.id as GoogleServiceId] = d.data() as UserGoogleIntegrationRecord;
      });
      onChange(next);
    },
    (err) => {
      console.warn('Integration listener warning:', err?.message || err);
    }
  );
}

/**
 * Subscribe to global Admin integration toggles (`integrationSettings/{serviceId}`).
 */
export function subscribeGlobalIntegrationSettings(
  onChange: (settings: Partial<Record<GoogleServiceId, GlobalIntegrationSetting>>) => void
): () => void {
  if (!db) {
    onChange({});
    return () => {};
  }
  return onSnapshot(
    collection(db, 'integrationSettings'),
    (snap) => {
      const next: Partial<Record<GoogleServiceId, GlobalIntegrationSetting>> = {};
      snap.forEach((d) => {
        next[d.id as GoogleServiceId] = d.data() as GlobalIntegrationSetting;
      });
      onChange(next);
    },
    () => {
      // Unauthenticated or offline state — keep default enabled status
    }
  );
}

export type {
  GlobalIntegrationSetting,
  GoogleServiceId,
  UserGoogleIntegrationRecord,
};

/**
 * Admin-only global service enable/disable toggle saved to Firestore.
 */
export async function saveGlobalIntegrationSetting(
  serviceId: GoogleServiceId,
  enabled: boolean,
  adminUid: string
): Promise<void> {
  if (!db) throw new Error('Firestore not initialized.');
  const path = `integrationSettings/${serviceId}`;
  const now = new Date();
  const payload = {
    serviceId,
    enabled,
    updatedBy: adminUid,
    updatedAt: now.toISOString(),
  };
  try {
    await setDoc(doc(db, 'integrationSettings', serviceId), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface MultiAiProviderTestEntry {
  providerId: 'gemini' | 'huggingface' | 'openai';
  label: string;
  tier: 'free' | 'paid';
  configured: boolean;
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  model: string;
  replyPreview?: string;
  diagnostic?: { code: string; message: string };
}

export interface AdminOpenAiStatusSnapshot {
  authorized: boolean;
  provider: string;
  configured: boolean;
  multiAiConfigured?: boolean;
  openaiConfigured: boolean;
  geminiConfigured?: boolean;
  huggingFaceConfigured?: boolean;
  activeProviderId?: 'gemini' | 'huggingface' | 'openai';
  activeProviderLabel?: string;
  keySource: 'GEMINI_API_KEY' | 'HF_TOKEN' | 'OPENAI_API_KEY' | 'none';
  activeModel: string;
  fastModel: string;
  gemini?: GeminiAiStatusResponse;
  status: 'connected' | 'not_configured' | 'error';
  backendHealthy: boolean;
  firebaseConfigured: boolean;
  firebaseProjectId: string;
  totalSuccessCount?: number;
  totalErrorCount?: number;
  errorsByCategory?: Record<string, number>;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  lastLatencyMs: number | null;
  lastError: { code: string; message: string; timestamp: string } | null;
  serverUptimeSec: number;
  usage?: {
    startedAt?: string;
    totalRequests?: number;
    tutorRequests?: number;
    imageRequests?: number;
    videoRequests?: number;
    totalQuestionsSolved?: number;
    totalVisualsGenerated?: number;
    totalVisualsEdited?: number;
    totalStudioRuns?: number;
    totalFailures?: number;
    successCount?: number;
    errorCount?: number;
    cacheHits?: number;
    promptTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    estimatedCostUsd?: number;
    freeTierRequests?: number;
    paidTierRequests?: number;
    avgLatencyMs?: number;
    errorBreakdown?: Record<string, number>;
    perModel?: GeminiAiStatusResponse['usage']['perModel'];
  };
}

export type AdminOpenAiStatusPayload = AdminOpenAiStatusSnapshot;

export async function fetchAdminOpenAiStatus(): Promise<AdminOpenAiStatusSnapshot> {
  const { ok, status, data } = await fetchAdminJson<{
    ok?: boolean;
    error?: string;
    message?: string;
    gemini?: GeminiAiStatusResponse;
    openai?: Partial<AdminOpenAiStatusSnapshot>;
    usage?: AdminOpenAiStatusSnapshot['usage'];
    system?: {
      firebaseConfigured?: boolean;
      firebaseProjectId?: string;
      uptimeSec?: number;
    };
  }>('/api/admin/naroxa/status');
  if (!ok) {
    throw new Error(formatAdminAuthError(data?.error || data?.message, status));
  }
  const snap = data?.openai || {};
  const gemini = data?.gemini;
  const keyConfigured = Boolean(gemini?.keyConfigured ?? snap.geminiConfigured ?? false);
  const firstDiag = gemini?.diagnostics?.[0];

  return {
    authorized: Boolean(snap.authorized ?? true),
    provider: String(snap.provider || 'Google Gemini API'),
    configured: keyConfigured,
    multiAiConfigured: keyConfigured,
    openaiConfigured: false,
    geminiConfigured: keyConfigured,
    huggingFaceConfigured: false,
    activeProviderId: 'gemini',
    activeProviderLabel: String(
      snap.activeProviderLabel ||
        (keyConfigured ? 'Google Gemini API Connected' : 'Google Gemini API (GEMINI_API_KEY not configured)')
    ),
    keySource: keyConfigured ? 'GEMINI_API_KEY' : 'none',
    activeModel: String(snap.activeModel || gemini?.config?.tutorModel || 'gemini-4-hydrogen'),
    fastModel: String(snap.fastModel || gemini?.config?.tutorModel || 'gemini-4-hydrogen'),
    gemini,
    status: keyConfigured ? (firstDiag ? 'error' : 'connected') : 'not_configured',
    backendHealthy: Boolean(snap.backendHealthy ?? data?.ok ?? true),
    firebaseConfigured: Boolean(snap.firebaseConfigured ?? data?.system?.firebaseConfigured),
    firebaseProjectId: String(
      snap.firebaseProjectId || data?.system?.firebaseProjectId || 'gen-lang-client-0249649312'
    ),
    totalSuccessCount: gemini?.usage?.successCount ?? 0,
    totalErrorCount: gemini?.usage?.errorCount ?? 0,
    errorsByCategory: gemini?.usage?.errorBreakdown || {},
    lastCheckedAt: snap.lastCheckedAt || null,
    lastSuccessAt: snap.lastSuccessAt || null,
    lastLatencyMs: snap.lastLatencyMs ?? null,
    lastError: firstDiag
      ? {
          code: firstDiag.errorCode,
          message: firstDiag.message,
          timestamp: firstDiag.timestamp,
        }
      : null,
    serverUptimeSec: Number(snap.serverUptimeSec ?? data?.system?.uptimeSec ?? 0),
    usage: data?.usage || gemini?.usage,
  };
}

export async function runAdminOpenAiLiveTest(): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  providerUsed?: 'gemini' | 'huggingface' | 'openai';
  replyPreview?: string;
  providers?: MultiAiProviderTestEntry[];
  diagnostic?: { code: string; message: string };
  statusSnapshot?: AdminOpenAiStatusSnapshot;
}> {
  const { ok, status, data } = await fetchAdminJson<{
    ok?: boolean;
    keyConfigured?: boolean;
    results?: Array<{
      ok: boolean;
      service: string;
      model: string;
      latencyMs: number;
      message: string;
      errorCode?: string;
    }>;
    error?: string;
    message?: string;
  }>('/api/admin/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service: 'tutor' }),
  });

  if (!ok && status >= 400 && status !== 200) {
    throw new Error(formatAdminAuthError(data?.error || data?.message, status));
  }

  const tutorRes = data?.results?.[0];
  return {
    ok: Boolean(tutorRes?.ok),
    latencyMs: Number(tutorRes?.latencyMs ?? 0),
    model: String(tutorRes?.model || 'gemini-4-hydrogen'),
    providerUsed: 'gemini',
    replyPreview: tutorRes?.message || '',
    diagnostic: tutorRes && !tutorRes.ok
      ? {
          code: tutorRes.errorCode || 'CONNECTIVITY_ERROR',
          message: tutorRes.message,
        }
      : undefined,
  };
}

export async function clearAdminAiDiagnostics(): Promise<boolean> {
  const { ok } = await fetchAdminJson<{ ok?: boolean }>('/api/admin/ai/diagnostics/clear', {
    method: 'POST',
  });
  return ok;
}

export interface PublicOpenAiHealthResult {
  backendHealthy: boolean;
  phase: string;
  aiEnabled: boolean;
  multiAiConfigured: boolean;
  geminiConfigured: boolean;
  huggingFaceConfigured: boolean;
  openaiConfigured: boolean;
  activeProviderId: string;
  activeProviderLabel: string;
  activeModel: string;
  fastModel: string;
  imageModel?: string;
  videoModel?: string;
  provider: string;
}

let cachedHealthResult: PublicOpenAiHealthResult | null = null;
let cachedHealthTimestampMs = 0;
let inFlightHealthPromise: Promise<PublicOpenAiHealthResult> | null = null;
const HEALTH_CACHE_TTL_MS = 15_000;

export async function fetchPublicOpenAiHealthStatus(options?: {
  force?: boolean;
}): Promise<PublicOpenAiHealthResult> {
  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force && cachedHealthResult && now - cachedHealthTimestampMs < HEALTH_CACHE_TTL_MS) {
    return cachedHealthResult;
  }
  if (!force && inFlightHealthPromise) {
    return inFlightHealthPromise;
  }

  inFlightHealthPromise = (async () => {
    try {
      const resp = await fetch('/api/health');
      const data = await resp.json().catch(() => ({}));
      const result: PublicOpenAiHealthResult = {
        backendHealthy: Boolean(resp.ok && data?.ok),
        phase: String(data?.phase || 'gemini_key_unconfigured'),
        aiEnabled: Boolean(data?.aiEnabled),
        multiAiConfigured: Boolean(data?.geminiConfigured ?? data?.hasAiKey),
        geminiConfigured: Boolean(data?.geminiConfigured),
        huggingFaceConfigured: false,
        openaiConfigured: false,
        activeProviderId: String(data?.activeProviderId || 'google_gemini'),
        activeProviderLabel: String(data?.activeProviderLabel || 'Google Gemini API'),
        activeModel: String(data?.activeModel || 'gemini-4-hydrogen'),
        fastModel: String(data?.fastModel || 'gemini-4-hydrogen'),
        imageModel: String(data?.imageModel || 'gemini-3.1-flash-lite-image'),
        videoModel: String(data?.videoModel || 'gemini-omni-1.2-flash'),
        provider: String(data?.provider || 'Google Gemini API'),
      };
      cachedHealthResult = result;
      cachedHealthTimestampMs = Date.now();
      return result;
    } catch {
      return {
        backendHealthy: false,
        phase: 'offline_fallback',
        aiEnabled: false,
        multiAiConfigured: false,
        geminiConfigured: false,
        huggingFaceConfigured: false,
        openaiConfigured: false,
        activeProviderId: 'nexora_offline_engine',
        activeProviderLabel: 'Backend Unavailable (Offline Educational Tools Active)',
        activeModel: 'gemini-4-hydrogen',
        fastModel: 'gemini-4-hydrogen',
        provider: 'Google Gemini API',
      };
    } finally {
      inFlightHealthPromise = null;
    }
  })();

  return inFlightHealthPromise;
}
