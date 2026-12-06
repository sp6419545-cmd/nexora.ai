import type {
  AiVideoAspectRatio,
  AiVideoDurationOption,
  AiVideoJobRecord,
  AiVideoStyleOption,
} from '../src/types/index.ts';
import {
  checkVideoConcurrencyLimit,
  classifyGeminiError,
  isPaidOnlyGeminiModel,
  MAX_CONCURRENT_VIDEO_JOBS_PER_USER,
  normalizeVideoJobInput,
  VIDEO_MODEL,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage, parseVideoDurationSeconds } from '../src/utils/aiCostMonitor.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  getServiceLastCheck,
  hasGeminiApiKey,
  isGeminiServiceEnabled,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  recordServiceHealthCheck,
} from './geminiClient.ts';
import { GeminiServiceError } from './geminiTutorService.ts';

interface InternalVideoJob extends AiVideoJobRecord {
  actorKey: string;
  videoBuffer?: Buffer;
  cancelledFlag?: boolean;
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
}

const MAX_STORED_JOBS = 60;
const STALE_JOB_TIMEOUT_MS = 6 * 60_000;
const videoJobs = new Map<string, InternalVideoJob>();

function cleanupStaleVideoJobs() {
  const now = Date.now();
  for (const job of videoJobs.values()) {
    if (
      (job.status === 'queued' || job.status === 'processing') &&
      now - job.updatedAtMs > STALE_JOB_TIMEOUT_MS
    ) {
      job.cancelledFlag = true;
      job.status = 'failed';
      job.progress = 100;
      job.errorCode = 'CONNECTIVITY_ERROR';
      job.errorMessage = 'Video generation job timed out after 6 minutes and was automatically closed.';
      job.statusMessage = job.errorMessage;
      job.referenceImageBase64 = undefined;
      job.videoBuffer = undefined;
      job.updatedAt = new Date(now).toISOString();
      job.updatedAtMs = now;
    }
  }
}

function pruneOldCompletedJobs() {
  if (videoJobs.size <= MAX_STORED_JOBS) return;
  const entries = Array.from(videoJobs.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
  for (const job of entries) {
    if (videoJobs.size <= MAX_STORED_JOBS) break;
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      videoJobs.delete(job.id);
    }
  }
}

function toPublicJob(job: InternalVideoJob): AiVideoJobRecord {
  return {
    id: job.id,
    userId: job.userId,
    prompt: job.prompt,
    aspectRatio: job.aspectRatio,
    duration: job.duration,
    style: job.style,
    mode: job.mode,
    model: job.model,
    status: job.status,
    progress: job.progress,
    statusMessage: job.statusMessage,
    videoUrl: job.videoUrl,
    downloadUrl: job.downloadUrl,
    mimeType: job.mimeType,
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    billingRequired: job.billingRequired,
    quotaExceeded: job.quotaExceeded,
    createdAt: job.createdAt,
    createdAtMs: job.createdAtMs,
    updatedAt: job.updatedAt,
    updatedAtMs: job.updatedAtMs,
  };
}

export function getVideoQueueSummary() {
  cleanupStaleVideoJobs();
  let queuedCount = 0;
  let processingCount = 0;
  for (const job of videoJobs.values()) {
    if (job.status === 'queued') queuedCount += 1;
    else if (job.status === 'processing') processingCount += 1;
  }
  return {
    activeCount: queuedCount + processingCount,
    queuedCount,
    processingCount,
  };
}

export function listVideoJobsForActor(actorKey: string): AiVideoJobRecord[] {
  cleanupStaleVideoJobs();
  return Array.from(videoJobs.values())
    .filter((job) => job.actorKey === actorKey)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 20)
    .map(toPublicJob);
}

export function clearCompletedOrFailedVideoJobsForActor(actorKey: string): number {
  let removed = 0;
  for (const [id, job] of videoJobs.entries()) {
    if (
      job.actorKey === actorKey &&
      (job.status === 'failed' || job.status === 'cancelled' || job.status === 'completed')
    ) {
      videoJobs.delete(id);
      removed += 1;
    }
  }
  return removed;
}

export function getVideoJobForActor(jobId: string, actorKey: string, isSuperAdmin = false): InternalVideoJob | null {
  const job = videoJobs.get(jobId);
  if (!job) return null;
  if (!isSuperAdmin && job.actorKey !== actorKey) return null;
  return job;
}

export function getPublicVideoJobForActor(
  jobId: string,
  actorKey: string,
  isSuperAdmin = false
): AiVideoJobRecord | null {
  const job = getVideoJobForActor(jobId, actorKey, isSuperAdmin);
  return job ? toPublicJob(job) : null;
}

export function cancelVideoJobForActor(jobId: string, actorKey: string, isSuperAdmin = false): AiVideoJobRecord | null {
  const job = getVideoJobForActor(jobId, actorKey, isSuperAdmin);
  if (!job) return null;
  if (job.status === 'queued' || job.status === 'processing') {
    job.cancelledFlag = true;
    job.status = 'cancelled';
    job.statusMessage = 'Cancelled by user';
    job.updatedAt = new Date().toISOString();
    job.updatedAtMs = Date.now();
  }
  return toPublicJob(job);
}

async function processVideoJobWorker(jobId: string) {
  const job = videoJobs.get(jobId);
  if (!job || job.cancelledFlag) return;

  const startedAt = Date.now();
  job.status = 'processing';
  job.progress = 25;
  job.statusMessage = `Generating ${job.duration} ${job.aspectRatio} video via ${job.model}...`;
  job.updatedAt = new Date().toISOString();
  job.updatedAtMs = Date.now();

  const stylePromptMap: Record<AiVideoStyleOption, string> = {
    cinematic: 'cinematic film lighting, smooth camera motion, sharp high-definition visuals',
    educational: 'clear educational visualization, smooth informative motion, crisp visual clarity',
    '3d_animation': 'clean 3D animation, smooth volumetric lighting, detailed geometric motion',
    realistic: 'photorealistic natural motion, authentic textures, balanced daylight',
    anime: 'vibrant anime animation, clean expressive cel shading, fluid motion',
  };

  const fullPrompt = `${job.prompt}. Visual style: ${stylePromptMap[job.style] || stylePromptMap.educational}.`;

  try {
    const ai = createGeminiClient();
    job.progress = 45;
    job.updatedAt = new Date().toISOString();
    job.updatedAtMs = Date.now();

    const inputPayload =
      job.mode === 'image_to_video' && job.referenceImageBase64
        ? [
            {
              type: 'image',
              mime_type: job.referenceImageMimeType || 'image/png',
              data: job.referenceImageBase64,
            },
            {
              type: 'text',
              text: fullPrompt,
            },
          ]
        : fullPrompt;

    // IMPORTANT: Video generation with gemini-omni-1.2-flash MUST ONLY use Gemini Interactions API (ai.interactions.create)
    const interaction: any = await ai.interactions.create(
      {
        model: job.model,
        input: inputPayload as any,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: job.aspectRatio,
          duration: job.duration,
          resolution: '720p',
        } as any,
      },
      { timeout: 300000 }
    );

    if (job.cancelledFlag) return;

    const videoPart = interaction?.output_video;
    if (!videoPart || !videoPart.data) {
      throw new Error('Gemini Video Interactions API completed without video bytes.');
    }

    const mimeType = typeof videoPart.mime_type === 'string' ? videoPart.mime_type : 'video/mp4';
    const videoBuffer = Buffer.from(videoPart.data, 'base64');

    job.videoBuffer = videoBuffer;
    job.referenceImageBase64 = undefined;
    job.mimeType = mimeType;
    job.status = 'completed';
    job.progress = 100;
    job.statusMessage = 'Video ready for playback and download.';
    job.videoUrl = `/api/ai/video/jobs/${encodeURIComponent(job.id)}/media`;
    job.downloadUrl = `/api/ai/video/jobs/${encodeURIComponent(job.id)}/download`;
    job.updatedAt = new Date().toISOString();
    job.updatedAtMs = Date.now();

    recordGeminiRequestSuccess({
      service: 'video',
      model: job.model,
      latencyMs: Date.now() - startedAt,
      operation: 'video',
      usage: extractGeminiTokenUsage(interaction),
      videoDurationSec: parseVideoDurationSeconds(job.duration),
    });
  } catch (err) {
    if (job.cancelledFlag) return;
    const classified = classifyGeminiError(err, job.model);
    recordGeminiRequestFailure('video', job.model, classified);

    job.referenceImageBase64 = undefined;
    job.status = 'failed';
    job.progress = 100;
    job.errorCode = classified.errorCode;
    job.errorMessage = classified.userMessage;
    job.billingRequired = classified.billingRequired;
    job.quotaExceeded = classified.quotaExceeded;
    job.statusMessage = classified.userMessage;
    job.updatedAt = new Date().toISOString();
    job.updatedAtMs = Date.now();
  }
}

export function enqueueGeminiVideoJob(params: {
  actorKey: string;
  userId?: string;
  body: Record<string, unknown>;
}): AiVideoJobRecord {
  if (!isGeminiServiceEnabled('video')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Video Studio has been disabled by the administrator in the Admin Control Center.',
    });
  }

  if (!hasGeminiApiKey()) {
    const classified = classifyGeminiError(new Error('MISSING_GEMINI_API_KEY'));
    recordGeminiRequestFailure('video', VIDEO_MODEL, classified);
    throw new GeminiServiceError({
      httpStatus: classified.httpStatus,
      errorCode: classified.errorCode,
      message: classified.userMessage,
    });
  }

  const config = getGeminiAdminConfig();
  const model = config.videoModel || VIDEO_MODEL;
  const videoCheck = getServiceLastCheck('video');
  if (videoCheck?.billingRequired && isPaidOnlyGeminiModel(model)) {
    throw new GeminiServiceError({
      httpStatus: 402,
      errorCode: 'PERMISSION_DENIED',
      billingRequired: true,
      message:
        videoCheck.error ||
        `Cloud video generation (${model}) requires a billing-enabled Gemini project. Use Free Explainer Video Studio without billing.`,
    });
  }

  const parsed = normalizeVideoJobInput(params.body);
  if (!parsed.ok) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: parsed.message,
    });
  }

  cleanupStaleVideoJobs();

  let activeCountForUser = 0;
  const normalizedPrompt = parsed.prompt.toLowerCase();
  for (const existing of videoJobs.values()) {
    if (existing.actorKey === params.actorKey && (existing.status === 'queued' || existing.status === 'processing')) {
      activeCountForUser += 1;
      if (
        existing.prompt.trim().toLowerCase() === normalizedPrompt &&
        existing.aspectRatio === parsed.aspectRatio &&
        existing.duration === parsed.duration &&
        existing.style === parsed.style &&
        existing.mode === parsed.mode
      ) {
        throw new GeminiServiceError({
          httpStatus: 409,
          errorCode: 'DUPLICATE_JOB',
          message: 'A matching video generation job is already queued or processing.',
        });
      }
    }
  }

  const limitCheck = checkVideoConcurrencyLimit(activeCountForUser);
  if (!limitCheck.allowed) {
    throw new GeminiServiceError({
      httpStatus: 429,
      errorCode: 'CONCURRENCY_LIMIT',
      message: `Maximum ${MAX_CONCURRENT_VIDEO_JOBS_PER_USER} simultaneous video generation jobs allowed per user. Wait for an active job to finish or cancel one.`,
    });
  }

  pruneOldCompletedJobs();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const jobId = `vid_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const job: InternalVideoJob = {
    id: jobId,
    actorKey: params.actorKey,
    userId: params.userId,
    prompt: parsed.prompt,
    aspectRatio: parsed.aspectRatio as AiVideoAspectRatio,
    duration: parsed.duration as AiVideoDurationOption,
    style: parsed.style as AiVideoStyleOption,
    mode: parsed.mode,
    model,
    status: 'queued',
    progress: 10,
    statusMessage: `Queued for Gemini Omni video generation (${model})...`,
    referenceImageBase64: parsed.referenceImageBase64,
    referenceImageMimeType: parsed.referenceImageMimeType,
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };

  videoJobs.set(jobId, job);

  // Non-blocking background execution
  setTimeout(() => {
    void processVideoJobWorker(jobId);
  }, 40);

  return toPublicJob(job);
}

export async function testGeminiVideoConnection(): Promise<{
  ok: boolean;
  service: 'video';
  model: string;
  latencyMs: number;
  message: string;
  errorCode?: string;
  billingRequired?: boolean;
}> {
  const startedAt = Date.now();
  const config = getGeminiAdminConfig();
  const model = config.videoModel || VIDEO_MODEL;

  if (!hasGeminiApiKey()) {
    const msg = 'Gemini API key (GEMINI_API_KEY) is not configured on the server.';
    recordServiceHealthCheck('video', msg);
    return {
      ok: false,
      service: 'video',
      model,
      latencyMs: Date.now() - startedAt,
      message: msg,
      errorCode: 'MISSING_GEMINI_API_KEY',
    };
  }

  // Verify the API key works and check whether Interactions API / Omni 1.2 Flash is reachable without spending full video minutes unless billed
  try {
    const ai = createGeminiClient();
    const interaction: any = await ai.interactions.create(
      {
        model,
        input: 'Quick 3-second gentle blue sky clouds timelapse',
        background: true,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: '16:9',
          duration: '3s',
          resolution: '360p',
        } as any,
      },
      { timeout: 25000 }
    );

    if (interaction?.id) {
      try {
        await ai.interactions.cancel(interaction.id);
      } catch {
        // Safe to ignore if already completed or immediate
      }
    }

    const latencyMs = Date.now() - startedAt;
    recordServiceHealthCheck('video', null, false);
    return {
      ok: true,
      service: 'video',
      model,
      latencyMs,
      message: `Connected to ${model} via Gemini Interactions API (${latencyMs}ms).`,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, model);
    recordGeminiRequestFailure('video', model, classified);
    return {
      ok: false,
      service: 'video',
      model,
      latencyMs: Date.now() - startedAt,
      message: classified.userMessage,
      errorCode: classified.errorCode,
      billingRequired: classified.billingRequired,
    };
  }
}
