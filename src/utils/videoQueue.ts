export const MAX_CONCURRENT_VIDEO_JOBS = 2;
export const DEFAULT_DAILY_VIDEO_QUOTA = 7;
export const MIN_DAILY_VIDEO_QUOTA = 1;
export const MAX_DAILY_VIDEO_QUOTA = 30;
export const AVG_VIDEO_JOB_SECONDS = 32;

export type VideoJobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'retrying';

export interface VideoJobSceneAudio {
  sceneNumber: number;
  audioDataUrl?: string;
}

export interface VideoJobInput {
  userId: string;
  userName?: string;
  topic: string;
  language: 'en' | 'hi' | 'hinglish';
  length: 'short' | 'standard' | 'detailed';
  voice: string;
  quality: '480p' | '720p' | '1080p';
  followUpInstruction?: string;
}

export interface VideoJobResult {
  title: string;
  summary: string;
  scenes: any[];
  audioClips: VideoJobSceneAudio[];
  warningNote?: string;
}

export interface VideoJobRecord {
  id: string;
  userId: string;
  userName: string;
  topic: string;
  language: 'en' | 'hi' | 'hinglish';
  length: 'short' | 'standard' | 'detailed';
  voice: string;
  quality: '480p' | '720p' | '1080p';
  followUpInstruction?: string;
  status: VideoJobStatus;
  progress: number;
  queuePosition: number;
  estimatedWaitSec: number;
  stageMessage: string;
  attemptCount: number;
  maxAttempts: number;
  retryable: boolean;
  rateLimited: boolean;
  errorMessage?: string;
  dateKey: string;
  result?: VideoJobResult;
  createdAtMs: number;
  startedAtMs?: number;
  completedAtMs?: number;
  updatedAtMs: number;
}

export interface VideoQuotaSnapshot {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  dateKey: string;
  activeJobsCount: number;
  maxConcurrentJobs: number;
  queuedJobsCount: number;
}

export type VideoJobExecutor = (
  job: VideoJobRecord,
  helpers: {
    updateProgress: (progress: number, stageMessage: string, status?: VideoJobStatus) => void;
  }
) => Promise<VideoJobResult>;

export function clampDailyVideoQuota(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_DAILY_VIDEO_QUOTA;
  return Math.max(MIN_DAILY_VIDEO_QUOTA, Math.min(MAX_DAILY_VIDEO_QUOTA, Math.round(val)));
}

export function getUtcDateKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isRateLimitOrTransientError(err: unknown): { isRateLimit: boolean; isTransient: boolean; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown video generation error');
  const lower = raw.toLowerCase();
  const isRateLimit =
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted');
  const isTransient =
    isRateLimit ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('temporarily unavailable') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed');
  return { isRateLimit, isTransient, message: raw };
}

export class VideoJobQueueManager {
  public readonly maxConcurrent: number;
  private dailyLimit: number;
  private readonly executor: VideoJobExecutor;
  private readonly nowFn: () => number;
  private readonly onPersist?: (job: VideoJobRecord) => void;

  private jobs = new Map<string, VideoJobRecord>();
  private activeIds = new Set<string>();
  private waitingQueue: string[] = [];

  constructor(options: {
    executor: VideoJobExecutor;
    maxConcurrent?: number;
    dailyLimit?: number;
    nowFn?: () => number;
    onPersist?: (job: VideoJobRecord) => void;
  }) {
    this.maxConcurrent = Math.max(1, Math.min(2, options.maxConcurrent ?? MAX_CONCURRENT_VIDEO_JOBS));
    this.dailyLimit = clampDailyVideoQuota(options.dailyLimit ?? DEFAULT_DAILY_VIDEO_QUOTA);
    this.executor = options.executor;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.onPersist = options.onPersist;
  }

  public getDailyLimit(): number {
    return this.dailyLimit;
  }

  public setDailyLimit(limit: number): number {
    this.dailyLimit = clampDailyVideoQuota(limit);
    return this.dailyLimit;
  }

  public getUserUsageCountToday(userId: string, dateKey = getUtcDateKey(this.nowFn())): number {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.userId === userId && job.dateKey === dateKey && job.status !== 'failed') {
        count += 1;
      }
    }
    return count;
  }

  public getQuotaSnapshot(userId: string): VideoQuotaSnapshot {
    const dateKey = getUtcDateKey(this.nowFn());
    const usedToday = this.getUserUsageCountToday(userId, dateKey);
    const remainingToday = Math.max(0, this.dailyLimit - usedToday);
    return {
      dailyLimit: this.dailyLimit,
      usedToday,
      remainingToday,
      dateKey,
      activeJobsCount: this.activeIds.size,
      maxConcurrentJobs: this.maxConcurrent,
      queuedJobsCount: this.waitingQueue.length,
    };
  }

  public getGlobalQueueSnapshot() {
    return {
      activeCount: this.activeIds.size,
      maxConcurrent: this.maxConcurrent,
      queuedCount: this.waitingQueue.length,
      dailyLimit: this.dailyLimit,
      activeJobIds: Array.from(this.activeIds),
      queuedJobIds: [...this.waitingQueue],
    };
  }

  public getJob(jobId: string): VideoJobRecord | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    return this.withComputedQueueMetrics(job);
  }

  public getUserHistory(userId: string, limitCount = 25): VideoJobRecord[] {
    const list: VideoJobRecord[] = [];
    for (const job of this.jobs.values()) {
      if (job.userId === userId) {
        list.push(this.withComputedQueueMetrics(job));
      }
    }
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return list.slice(0, Math.max(1, limitCount));
  }

  public listRecentJobs(limitCount = 40): VideoJobRecord[] {
    const list = Array.from(this.jobs.values()).map((j) => this.withComputedQueueMetrics(j));
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return list.slice(0, Math.max(1, limitCount));
  }

  public seedPersistedJobs(records: VideoJobRecord[]): void {
    for (const rec of records) {
      if (!rec?.id) continue;
      // Interrupted in-flight jobs after server restart become retryable failed jobs
      if (rec.status === 'processing' || rec.status === 'queued' || rec.status === 'retrying') {
        this.jobs.set(rec.id, {
          ...rec,
          status: 'failed',
          retryable: true,
          queuePosition: 0,
          estimatedWaitSec: 0,
          stageMessage: 'Interrupted during server restart. Click Retry to regenerate.',
          errorMessage: rec.errorMessage || 'Server restarted before job completed. You can retry safely.',
          updatedAtMs: this.nowFn(),
        });
      } else {
        this.jobs.set(rec.id, { ...rec, queuePosition: 0, estimatedWaitSec: 0 });
      }
    }
  }

  public enqueueJob(input: VideoJobInput): {
    accepted: boolean;
    job?: VideoJobRecord;
    reason?: string;
    quota: VideoQuotaSnapshot;
  } {
    const now = this.nowFn();
    const dateKey = getUtcDateKey(now);
    const usedToday = this.getUserUsageCountToday(input.userId, dateKey);

    if (usedToday >= this.dailyLimit) {
      return {
        accepted: false,
        reason: `Daily AI video limit reached (${usedToday}/${this.dailyLimit} videos used today). Try again tomorrow or ask an admin to adjust the daily limit.`,
        quota: this.getQuotaSnapshot(input.userId),
      };
    }

    const id = `vjob_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const job: VideoJobRecord = {
      id,
      userId: input.userId,
      userName: (input.userName || 'Student').slice(0, 80),
      topic: input.topic.trim().slice(0, 320),
      language: input.language === 'hi' ? 'hi' : 'en',
      length: input.length === 'short' || input.length === 'detailed' ? input.length : 'standard',
      voice: input.voice || 'Kore',
      quality: input.quality === '480p' || input.quality === '1080p' ? input.quality : '720p',
      ...(input.followUpInstruction
        ? { followUpInstruction: input.followUpInstruction.trim().slice(0, 320) }
        : {}),
      status: 'queued',
      progress: 4,
      queuePosition: 0,
      estimatedWaitSec: 0,
      stageMessage: 'Queued for AI video generation...',
      attemptCount: 0,
      maxAttempts: 2,
      retryable: false,
      rateLimited: false,
      dateKey,
      createdAtMs: now,
      updatedAtMs: now,
    };

    this.jobs.set(id, job);
    this.waitingQueue.push(id);
    this.refreshQueuePositions();
    this.drainQueue();

    return {
      accepted: true,
      job: this.getJob(id) || job,
      quota: this.getQuotaSnapshot(input.userId),
    };
  }

  public retryJob(jobId: string, requesterUserId: string, isAdmin = false): {
    accepted: boolean;
    job?: VideoJobRecord;
    reason?: string;
  } {
    const existing = this.jobs.get(jobId);
    if (!existing) {
      return { accepted: false, reason: 'Video generation job not found.' };
    }
    if (!isAdmin && existing.userId !== requesterUserId) {
      return { accepted: false, reason: 'You can only retry your own video generation jobs.' };
    }
    if (existing.status === 'processing' || existing.status === 'queued' || existing.status === 'retrying') {
      return { accepted: false, reason: 'This video job is already in progress or queued.' };
    }
    if (existing.status === 'completed') {
      return { accepted: false, reason: 'This video job already completed successfully.' };
    }

    const now = this.nowFn();
    const updated: VideoJobRecord = {
      ...existing,
      status: 'queued',
      progress: 5,
      errorMessage: undefined,
      rateLimited: false,
      retryable: false,
      attemptCount: 0,
      stageMessage: 'Re-queued for AI video retry...',
      updatedAtMs: now,
    };
    this.jobs.set(jobId, updated);
    if (!this.waitingQueue.includes(jobId)) {
      this.waitingQueue.push(jobId);
    }
    this.refreshQueuePositions();
    this.drainQueue();

    return { accepted: true, job: this.getJob(jobId) || updated };
  }

  public cancelJob(jobId: string, requesterUserId: string, isAdmin = false): {
    cancelled: boolean;
    job?: VideoJobRecord;
    reason?: string;
  } {
    const existing = this.jobs.get(jobId);
    if (!existing) {
      return { cancelled: false, reason: 'Video generation job not found.' };
    }
    if (!isAdmin && existing.userId !== requesterUserId) {
      return { cancelled: false, reason: 'You can only cancel your own video generation jobs.' };
    }
    if (existing.status === 'completed' || existing.status === 'failed') {
      return { cancelled: false, reason: 'This video job has already finished.' };
    }

    const now = this.nowFn();
    this.waitingQueue = this.waitingQueue.filter((id) => id !== jobId);
    this.activeIds.delete(jobId);
    const updated: VideoJobRecord = {
      ...existing,
      status: 'failed',
      progress: 0,
      queuePosition: 0,
      estimatedWaitSec: 0,
      retryable: true,
      errorMessage: 'Cancelled by user. Click Retry to regenerate anytime.',
      stageMessage: 'Cancelled by user — click Retry to regenerate.',
      updatedAtMs: now,
    };
    this.jobs.set(jobId, updated);
    this.onPersist?.({ ...updated });
    this.refreshQueuePositions();
    this.drainQueue();
    return { cancelled: true, job: this.getJob(jobId) || updated };
  }

  private withComputedQueueMetrics(job: VideoJobRecord): VideoJobRecord {
    if (job.status !== 'queued') {
      return { ...job, queuePosition: 0, estimatedWaitSec: 0 };
    }
    const idx = this.waitingQueue.indexOf(job.id);
    const pos = idx >= 0 ? idx + 1 : 0;
    const batchesAhead = Math.ceil(Math.max(1, pos) / this.maxConcurrent);
    return {
      ...job,
      queuePosition: pos,
      estimatedWaitSec: pos > 0 ? batchesAhead * AVG_VIDEO_JOB_SECONDS : 0,
    };
  }

  private refreshQueuePositions(): void {
    this.waitingQueue.forEach((qid, idx) => {
      const job = this.jobs.get(qid);
      if (!job) return;
      const pos = idx + 1;
      const batchesAhead = Math.ceil(pos / this.maxConcurrent);
      job.queuePosition = pos;
      job.estimatedWaitSec = batchesAhead * AVG_VIDEO_JOB_SECONDS;
      if (job.status === 'queued') {
        job.stageMessage = `Waiting in queue (Position #${pos} • ~${job.estimatedWaitSec}s est.)`;
      }
      this.onPersist?.({ ...job });
    });
  }

  private drainQueue(): void {
    while (this.activeIds.size < this.maxConcurrent && this.waitingQueue.length > 0) {
      const nextId = this.waitingQueue.shift()!;
      const job = this.jobs.get(nextId);
      if (!job || job.status !== 'queued') continue;
      this.activeIds.add(nextId);
      this.refreshQueuePositions();
      void this.runJob(nextId);
    }
  }

  private async runJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      this.activeIds.delete(jobId);
      this.drainQueue();
      return;
    }

    const startNow = this.nowFn();
    job.status = 'processing';
    job.startedAtMs = job.startedAtMs || startNow;
    job.queuePosition = 0;
    job.estimatedWaitSec = 0;
    job.progress = 12;
    job.stageMessage = 'Designing AI scenes & script with OpenAI Responses API...';
    job.updatedAtMs = startNow;
    this.onPersist?.({ ...job });

    let lastError: unknown = null;
    let sawRateLimit = false;

    for (let attempt = 1; attempt <= job.maxAttempts; attempt++) {
      const latestBefore = this.jobs.get(jobId);
      if (!latestBefore || latestBefore.status === 'failed') {
        this.activeIds.delete(jobId);
        this.drainQueue();
        return;
      }
      job.attemptCount = attempt;
      if (attempt > 1) {
        job.status = 'retrying';
        job.progress = 15;
        job.stageMessage = `Temporary limit hit — retrying attempt ${attempt}/${job.maxAttempts}...`;
        job.updatedAtMs = this.nowFn();
        this.onPersist?.({ ...job });
      }

      try {
        const result = await this.executor(
          { ...job },
          {
            updateProgress: (progress, stageMessage, statusOverride) => {
              const current = this.jobs.get(jobId);
              if (!current || current.status === 'failed') return;
              current.progress = Math.max(0, Math.min(99, Math.round(progress)));
              current.stageMessage = stageMessage;
              if (statusOverride) current.status = statusOverride;
              current.updatedAtMs = this.nowFn();
              this.onPersist?.({ ...current });
            },
          }
        );

        const currentAfter = this.jobs.get(jobId);
        if (!currentAfter || currentAfter.status === 'failed') {
          this.activeIds.delete(jobId);
          this.drainQueue();
          return;
        }

        const doneNow = this.nowFn();
        job.status = 'completed';
        job.progress = 100;
        job.stageMessage = result.warningNote
          ? `Script & slides ready (${result.warningNote})`
          : 'AI scenes and voice-over synthesized! Rendering final video...';
        job.result = result;
        job.errorMessage = undefined;
        job.retryable = false;
        job.rateLimited = false;
        job.completedAtMs = doneNow;
        job.updatedAtMs = doneNow;
        this.onPersist?.({ ...job });

        this.activeIds.delete(jobId);
        this.drainQueue();
        return;
      } catch (err) {
        lastError = err;
        const info = isRateLimitOrTransientError(err);
        if (info.isRateLimit) sawRateLimit = true;
        if (attempt < job.maxAttempts && info.isTransient) {
          // Brief backoff inside worker without holding user blocked
          await new Promise((resolve) => setTimeout(resolve, info.isRateLimit ? 1200 : 500));
          continue;
        }
        break;
      }
    }

    const failNow = this.nowFn();
    const errInfo = isRateLimitOrTransientError(lastError);
    job.status = 'failed';
    job.retryable = true;
    job.rateLimited = sawRateLimit || errInfo.isRateLimit;
    job.errorMessage = job.rateLimited
      ? 'OpenAI API rate limit or capacity reached. Please retry in a moment.'
      : errInfo.message || 'Video generation failed due to a temporary server or API error.';
    job.stageMessage = 'Generation failed — click Retry to try again.';
    job.updatedAtMs = failNow;
    this.onPersist?.({ ...job });

    this.activeIds.delete(jobId);
    this.drainQueue();
  }
}
