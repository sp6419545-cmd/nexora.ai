import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase.ts';
import type {
  AiVideoJobRecord,
  GeminiAiAdminConfig,
  GeminiAiStatusResponse,
  GeminiCodingRequest,
  GeminiCodingResponse,
  GeminiFlashcardRequest,
  GeminiFlashcardResponse,
  GeminiImageRequest,
  GeminiImageResponse,
  GeminiServiceKey,
  GeminiTutorRequest,
  GeminiTutorResponse,
  GeminiWorkspaceRequest,
  GeminiWorkspaceResponse,
} from '../types/index.ts';

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Guest / offline token fallback
    }
  }
  return headers;
}

export class GeminiClientApiError extends Error {
  httpStatus: number;
  errorCode: string;
  billingRequired: boolean;
  quotaExceeded: boolean;

  constructor(params: {
    httpStatus: number;
    errorCode: string;
    message: string;
    billingRequired?: boolean;
    quotaExceeded?: boolean;
  }) {
    super(params.message);
    this.name = 'GeminiClientApiError';
    this.httpStatus = params.httpStatus;
    this.errorCode = params.errorCode;
    this.billingRequired = Boolean(params.billingRequired);
    this.quotaExceeded = Boolean(params.quotaExceeded);
  }
}

async function parseGeminiJsonResponse<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
  if (!resp.ok || data.ok === false) {
    throw new GeminiClientApiError({
      httpStatus: resp.status,
      errorCode: String(data.errorCode || data.error || 'INTERNAL_ERROR'),
      message: String(data.message || `Gemini API request failed (HTTP ${resp.status}).`),
      billingRequired: Boolean(data.billingRequired),
      quotaExceeded: Boolean(data.quotaExceeded),
    });
  }
  return data as T;
}

export async function fetchGeminiAiStatus(): Promise<GeminiAiStatusResponse> {
  const resp = await fetch('/api/ai/status');
  const data = (await resp.json().catch(() => ({}))) as GeminiAiStatusResponse;
  if (!resp.ok) {
    throw new Error((data as any)?.message || `Status check failed (HTTP ${resp.status})`);
  }
  return data;
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  let userAborted = false;

  const externalSignal = init.signal;
  const onExternalAbort = () => {
    userAborted = true;
    controller.abort();
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      userAborted = true;
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (userAborted && !timedOut) {
        throw new GeminiClientApiError({
          httpStatus: 499,
          errorCode: 'USER_ABORTED',
          message: 'Response generation stopped.',
        });
      }
      throw new GeminiClientApiError({
        httpStatus: 504,
        errorCode: 'CONNECTIVITY_ERROR',
        message: 'Gemini request timed out while waiting for Google Gemini servers. Please retry.',
      });
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function askGeminiTutor(
  payload: GeminiTutorRequest,
  options?: { signal?: AbortSignal }
): Promise<GeminiTutorResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout(
    '/api/ai/tutor',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: options?.signal,
    },
    48000
  );
  return parseGeminiJsonResponse<GeminiTutorResponse>(resp);
}

export async function streamGeminiTutor(
  payload: GeminiTutorRequest,
  options?: {
    signal?: AbortSignal;
    onMeta?: (meta: { model?: string; answerMode?: string }) => void;
    onChunk?: (delta: string, accumulated: string) => void;
  }
): Promise<GeminiTutorResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout(
    '/api/ai/tutor/stream',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: options?.signal,
    },
    60000
  );

  if (!resp.ok) {
    return parseGeminiJsonResponse<GeminiTutorResponse>(resp);
  }

  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !resp.body) {
    return parseGeminiJsonResponse<GeminiTutorResponse>(resp);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let resolvedModel = '';
  let finalResult: GeminiTutorResponse | null = null;

  const processEventBlock = (block: string) => {
    const lines = block.split('\n');
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawJson = dataLines.join('\n');
    if (!rawJson || rawJson === '[DONE]') return;

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    if (parsed.type === 'meta') {
      if (typeof parsed.model === 'string') resolvedModel = parsed.model;
      options?.onMeta?.({
        model: typeof parsed.model === 'string' ? parsed.model : undefined,
        answerMode: typeof parsed.answerMode === 'string' ? parsed.answerMode : undefined,
      });
    } else if (parsed.type === 'chunk') {
      const delta = typeof parsed.text === 'string' ? parsed.text : '';
      if (delta) {
        accumulated += delta;
        options?.onChunk?.(delta, accumulated);
      }
    } else if (parsed.type === 'error') {
      throw new GeminiClientApiError({
        httpStatus: Number(parsed.httpStatus || 500),
        errorCode: String(parsed.errorCode || 'INTERNAL_ERROR'),
        message: String(parsed.message || 'Streaming AI Tutor failed.'),
        billingRequired: Boolean(parsed.billingRequired),
        quotaExceeded: Boolean(parsed.quotaExceeded),
      });
    } else if (parsed.type === 'done' && parsed.result) {
      finalResult = parsed.result as GeminiTutorResponse;
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sepIdx = buffer.indexOf('\n\n');
      while (sepIdx !== -1) {
        const block = buffer.slice(0, sepIdx).trim();
        buffer = buffer.slice(sepIdx + 2);
        if (block) processEventBlock(block);
        sepIdx = buffer.indexOf('\n\n');
      }
    }
    const tail = buffer.trim();
    if (tail) processEventBlock(tail);
  } catch (err) {
    if (err instanceof GeminiClientApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GeminiClientApiError({
        httpStatus: 499,
        errorCode: 'USER_ABORTED',
        message: 'Response generation stopped.',
      });
    }
    throw err;
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }

  if (finalResult) return finalResult;
  if (accumulated.trim()) {
    return {
      ok: true,
      model: resolvedModel || 'gemini-3-flash-preview',
      answer: accumulated.trim(),
      mode: payload.mode || 'tutor',
      answerMode: payload.answerMode === 'fast' ? 'fast' : 'deep',
      board: payload.board || 'ICSE',
      examPrep: payload.examPrep,
      classLevel: payload.classLevel || 'Class 8',
      latencyMs: 0,
      createdAt: new Date().toISOString(),
    };
  }
  throw new GeminiClientApiError({
    httpStatus: 502,
    errorCode: 'CONNECTIVITY_ERROR',
    message: 'Stream closed before receiving a response from Gemini.',
  });
}

export async function runGeminiWorkspaceToolClient(
  payload: GeminiWorkspaceRequest,
  options?: { signal?: AbortSignal }
): Promise<GeminiWorkspaceResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout(
    '/api/ai/workspace',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: options?.signal,
    },
    48000
  );
  return parseGeminiJsonResponse<GeminiWorkspaceResponse>(resp);
}

export async function generateGeminiImage(payload: GeminiImageRequest): Promise<GeminiImageResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout('/api/ai/image', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  }, 32000);
  return parseGeminiJsonResponse<GeminiImageResponse>(resp);
}

export async function generateFreeTierVisualSvg(payload: GeminiImageRequest): Promise<GeminiImageResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout('/api/ai/image/free-svg', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  }, 26000);
  return parseGeminiJsonResponse<GeminiImageResponse>(resp);
}

export function reportClientImageStudioEvent(kind: 'edit' | 'local_visual' = 'edit'): void {
  void getOptionalAuthHeaders()
    .then((headers) =>
      fetch('/api/ai/usage/client-event', {
        method: 'POST',
        headers,
        body: JSON.stringify({ kind }),
      })
    )
    .catch(() => {});
}

export async function generateGeminiFlashcards(
  payload: GeminiFlashcardRequest
): Promise<GeminiFlashcardResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout('/api/ai/flashcards', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  }, 25000);
  return parseGeminiJsonResponse<GeminiFlashcardResponse>(resp);
}

export async function askGeminiCodingAssistant(
  payload: GeminiCodingRequest
): Promise<GeminiCodingResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetchWithTimeout('/api/ai/coding', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  }, 25000);
  return parseGeminiJsonResponse<GeminiCodingResponse>(resp);
}

export async function createGeminiVideoJob(payload: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration: '5s' | '8s' | '10s' | '15s';
  style: string;
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
}): Promise<AiVideoJobRecord> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/ai/video/jobs', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseGeminiJsonResponse<{ ok: true; job: AiVideoJobRecord }>(resp);
  return data.job;
}

export async function listGeminiVideoJobs(): Promise<{
  jobs: AiVideoJobRecord[];
  queue: { activeCount: number; queuedCount: number; processingCount: number };
}> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/ai/video/jobs', { headers });
  const data = await parseGeminiJsonResponse<{
    ok: true;
    jobs: AiVideoJobRecord[];
    queue: { activeCount: number; queuedCount: number; processingCount: number };
  }>(resp);
  return { jobs: data.jobs || [], queue: data.queue || { activeCount: 0, queuedCount: 0, processingCount: 0 } };
}

export async function clearFinishedGeminiVideoJobs(): Promise<{
  jobs: AiVideoJobRecord[];
  queue: { activeCount: number; queuedCount: number; processingCount: number };
}> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/ai/video/jobs/clear-finished', {
    method: 'POST',
    headers,
  });
  const data = await parseGeminiJsonResponse<{
    ok: true;
    jobs: AiVideoJobRecord[];
    queue: { activeCount: number; queuedCount: number; processingCount: number };
  }>(resp);
  return { jobs: data.jobs || [], queue: data.queue || { activeCount: 0, queuedCount: 0, processingCount: 0 } };
}

export async function getGeminiVideoJob(jobId: string): Promise<AiVideoJobRecord> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch(`/api/ai/video/jobs/${encodeURIComponent(jobId)}`, { headers });
  const data = await parseGeminiJsonResponse<{ ok: true; job: AiVideoJobRecord }>(resp);
  return data.job;
}

export async function cancelGeminiVideoJob(jobId: string): Promise<AiVideoJobRecord> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch(`/api/ai/video/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    headers,
  });
  const data = await parseGeminiJsonResponse<{ ok: true; job: AiVideoJobRecord }>(resp);
  return data.job;
}

export async function runAdminGeminiConnectivityTest(
  service: GeminiServiceKey | 'all' = 'all'
): Promise<{
  ok: boolean;
  keyConfigured: boolean;
  results: Array<{
    ok: boolean;
    service: string;
    model: string;
    latencyMs: number;
    message: string;
    errorCode?: string;
    billingRequired?: boolean;
  }>;
  status: GeminiAiStatusResponse;
}> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/admin/ai/test', {
    method: 'POST',
    headers,
    body: JSON.stringify({ service }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || data?.error || `Admin connectivity test failed (HTTP ${resp.status})`);
  }
  return data;
}

export async function saveAdminGeminiAiConfig(
  patch: Partial<GeminiAiAdminConfig>
): Promise<{ ok: boolean; config: GeminiAiAdminConfig; status: GeminiAiStatusResponse }> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/admin/ai/config', {
    method: 'POST',
    headers,
    body: JSON.stringify(patch),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || data?.error || `Failed to save AI config (HTTP ${resp.status})`);
  }
  return data;
}

export async function clearAdminGeminiDiagnostics(): Promise<GeminiAiStatusResponse> {
  const headers = await getOptionalAuthHeaders();
  const resp = await fetch('/api/admin/ai/diagnostics/clear', {
    method: 'POST',
    headers,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || data?.error || `Failed to clear diagnostics (HTTP ${resp.status})`);
  }
  return data.status;
}

// =============================================================================
// PER-USER FIRESTORE PERSISTENCE FOR AI VIDEO JOBS
// =============================================================================

export async function saveAiVideoJobToFirestore(userId: string, job: AiVideoJobRecord): Promise<void> {
  if (!userId || userId.startsWith('guest-')) return;
  const safeJob: Record<string, unknown> = {
    id: job.id,
    userId,
    prompt: job.prompt.slice(0, 1600),
    aspectRatio: job.aspectRatio,
    duration: job.duration,
    style: job.style,
    mode: job.mode,
    model: job.model,
    status: job.status,
    progress: Math.max(0, Math.min(100, Math.round(job.progress || 0))),
    createdAt: job.createdAt,
    createdAtMs: job.createdAtMs,
    updatedAt: job.updatedAt,
    updatedAtMs: job.updatedAtMs,
  };
  if (job.statusMessage) safeJob.statusMessage = job.statusMessage.slice(0, 300);
  if (job.videoUrl && job.videoUrl.length <= 850000) safeJob.videoUrl = job.videoUrl;
  if (job.downloadUrl && job.downloadUrl.length <= 850000) safeJob.downloadUrl = job.downloadUrl;
  if (job.mimeType) safeJob.mimeType = job.mimeType.slice(0, 80);
  if (job.errorCode) safeJob.errorCode = job.errorCode.slice(0, 80);
  if (job.errorMessage) safeJob.errorMessage = job.errorMessage.slice(0, 600);
  if (typeof job.billingRequired === 'boolean') safeJob.billingRequired = job.billingRequired;
  if (typeof job.quotaExceeded === 'boolean') safeJob.quotaExceeded = job.quotaExceeded;

  await setDoc(doc(db, 'users', userId, 'aiVideoJobs', job.id), safeJob, { merge: true });
}

export function subscribeUserAiVideoJobs(
  userId: string,
  onUpdate: (jobs: AiVideoJobRecord[]) => void
): () => void {
  if (!userId || userId.startsWith('guest-')) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'users', userId, 'aiVideoJobs'),
    orderBy('createdAtMs', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as AiVideoJobRecord));
    },
    (err) => {
      console.warn('subscribeUserAiVideoJobs listener warning:', err?.message);
    }
  );
}

export async function deleteAiVideoJobFromFirestore(userId: string, jobId: string): Promise<void> {
  if (!userId || userId.startsWith('guest-')) return;
  await deleteDoc(doc(db, 'users', userId, 'aiVideoJobs', jobId));
}
