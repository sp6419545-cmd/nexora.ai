import {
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
    id: 'openai',
    name: 'NEXORA Multi-AI Engine (Gemini Free • Hugging Face Free • Optional OpenAI)',
    shortName: 'Multi-AI Engine',
    category: 'AI Services',
    description:
      'Server-side AI Tutor, streaming reasoning, Bio Lab Tutor, AI Study Workspace, Image Studio, and Audio Speech using free-tier Gemini 4 Hydrogen and Hugging Face Inference with optional OpenAI failover.',
    scopes: [],
    connectionType: 'server_api',
    accentClass: 'from-emerald-600 to-indigo-600',
    badgeText: 'Multi-AI Free',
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
    doc(db, 'users', uid, 'googleIntegrations', 'openai'),
    (snap) => {
      if (!snap.exists()) {
        onChange({});
        return;
      }
      const data = snap.data() as UserGoogleIntegrationRecord;
      onChange({ openai: data });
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
    doc(db, 'integrationSettings', 'openai'),
    (snap) => {
      if (!snap.exists()) {
        onChange({});
        return;
      }
      const d = snap.data() as GlobalIntegrationSetting;
      onChange({ openai: d });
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
  providers?: {
    gemini?: { configured: boolean; tier: 'free' | 'paid'; primaryModel: string; fastModel: string; ttsModel?: string };
    huggingface?: { configured: boolean; tier: 'free' | 'paid'; primaryModel: string; fallbackModel: string };
    openai?: { configured: boolean; tier: 'free' | 'paid'; primaryModel: string; fastModel: string };
  };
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
    totalRequests?: number;
    cacheHits?: number;
    totalTokens?: number;
    estimatedCostUsd?: number;
    avgLatencyMs?: number;
    errorBreakdown?: Record<string, number>;
  };
}

export type AdminOpenAiStatusPayload = AdminOpenAiStatusSnapshot;

export async function fetchAdminOpenAiStatus(): Promise<AdminOpenAiStatusSnapshot> {
  const { ok, status, data } = await fetchAdminJson<AdminOpenAiStatusSnapshot & { error?: string; message?: string }>(
    '/api/admin/ai/status'
  );
  if (!ok) {
    throw new Error(formatAdminAuthError(data?.error || data?.message, status));
  }
  return data;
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
  const { status, data } = await fetchAdminJson<any>('/api/admin/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (status === 401 || status === 403 || status === 500) {
    if (!data?.diagnostic && data?.error) {
      throw new Error(formatAdminAuthError(data.error, status));
    }
  }
  return {
    ok: Boolean(data?.ok),
    latencyMs: Number(data?.latencyMs || 0),
    model: String(data?.model || ''),
    providerUsed: data?.providerUsed,
    replyPreview: data?.replyPreview,
    providers: Array.isArray(data?.providers) ? data.providers : undefined,
    diagnostic: data?.diagnostic,
    statusSnapshot: data?.statusSnapshot,
  };
}

export async function clearAdminAiDiagnostics(): Promise<boolean> {
  const { ok, status, data } = await fetchAdminJson<{ ok?: boolean; error?: string; message?: string }>(
    '/api/admin/ai-diagnostics/clear',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!ok) {
    throw new Error(formatAdminAuthError(data?.error || data?.message, status));
  }
  return Boolean(data?.ok);
}

export interface PublicOpenAiHealthResult {
  backendHealthy: boolean;
  multiAiConfigured: boolean;
  geminiConfigured: boolean;
  huggingFaceConfigured: boolean;
  openaiConfigured: boolean;
  activeProviderId: string;
  activeProviderLabel: string;
  activeModel: string;
  fastModel: string;
  provider: string;
}

let cachedHealthResult: PublicOpenAiHealthResult | null = null;
let cachedHealthTimestampMs = 0;
let inFlightHealthPromise: Promise<PublicOpenAiHealthResult> | null = null;
const HEALTH_CACHE_TTL_MS = 30_000;

/**
 * Deduplicated + cached `/api/health` check so mounting UI cards never trigger redundant calls.
 * Pass `{ force: true }` when a user explicitly clicks "Check Health".
 */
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
        multiAiConfigured: Boolean(data?.multiAiConfigured ?? data?.hasAiKey ?? data?.openaiConfigured),
        geminiConfigured: Boolean(data?.geminiConfigured),
        huggingFaceConfigured: Boolean(data?.huggingFaceConfigured),
        openaiConfigured: Boolean(data?.openaiConfigured),
        activeProviderId: String(data?.activeProviderId || 'gemini'),
        activeProviderLabel: String(data?.activeProviderLabel || 'Google Gemini API (Free Tier)'),
        activeModel: String(data?.activeModel || ''),
        fastModel: String(data?.fastModel || ''),
        provider: String(data?.provider || 'Multi-AI Engine (Gemini Free • Hugging Face Free • Optional OpenAI)'),
      };
      cachedHealthResult = result;
      cachedHealthTimestampMs = Date.now();
      return result;
    } catch {
      return {
        backendHealthy: false,
        multiAiConfigured: false,
        geminiConfigured: false,
        huggingFaceConfigured: false,
        openaiConfigured: false,
        activeProviderId: 'gemini',
        activeProviderLabel: 'Google Gemini API (Free Tier)',
        activeModel: '',
        fastModel: '',
        provider: 'Multi-AI Engine (Gemini Free • Hugging Face Free • Optional OpenAI)',
      };
    } finally {
      inFlightHealthPromise = null;
    }
  })();

  return inFlightHealthPromise;
}
