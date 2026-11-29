import OpenAI from 'openai';
import type { EasyInputMessage, ResponseInputContent } from 'openai/resources/responses/responses';
import {
  AiUsageMonitor,
  DEFAULT_OPENAI_MODEL,
  FAST_OPENAI_MODEL,
  TTS_OPENAI_MODEL,
  estimateTokenCountFromText,
  isSupportedOpenAiTextModel,
  type AiReasoningDepth,
} from '../src/utils/aiRouter.ts';
import {
  classifyOpenAiError,
  redactSecretStrings,
  type OpenAiDiagnosticCategory,
} from '../src/utils/aiDiagnostics.ts';
import {
  computeRetryDelayMs,
  isRetryableUpstreamError,
} from '../src/utils/chatResilience.ts';
import type { ChatJobStage } from '../src/utils/chatResilience.ts';

export type NexoraOpenAiInputPart =
  | { kind: 'text'; text: string }
  | { kind: 'image'; mimeType: string; dataUrl: string }
  | { kind: 'file'; filename: string; fileDataUrl: string };

export interface NexoraOpenAiTurn {
  role: 'user' | 'assistant';
  parts: NexoraOpenAiInputPart[];
}

export interface OpenAiStartupValidation {
  checkedAt: string;
  configured: boolean;
  validModelConfig: boolean;
  configuredModel: string;
  fastModel: string;
  warnings: string[];
}

export interface OpenAiConnectionState {
  lastSuccessAtMs: number | null;
  lastSuccessModel: string | null;
  lastLatencyMs: number | null;
  totalSuccessCount: number;
  totalErrorCount: number;
  errorsByCategory: Partial<Record<OpenAiDiagnosticCategory, number>>;
  lastError: {
    category: OpenAiDiagnosticCategory;
    code: string;
    message: string;
    model: string;
    timestampMs: number;
  } | null;
}

export interface OpenAiResponseCacheEntry {
  replyText: string;
  modelUsed: string;
  expiresAtMs: number;
}

export const OPENAI_REQUEST_TIMEOUT_MS = Number(process.env.OPENAI_TIMEOUT_MS) || 90_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

export function isPlaceholderOpenAiKey(val?: string): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.includes('your_secret_key') ||
    lower.includes('your_actual') ||
    lower.includes('my_openai_api_key') ||
    lower.includes('placeholder') ||
    lower === 'your_api_key' ||
    trimmed.length < 18
  );
}

export function getOpenAiApiKey(): string | null {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key || isPlaceholderOpenAiKey(key)) {
    return null;
  }
  return key;
}

export function getConfiguredOpenAiModel(): string {
  const envModel = process.env.OPENAI_MODEL?.trim();
  if (envModel && isSupportedOpenAiTextModel(envModel)) {
    return envModel;
  }
  return DEFAULT_OPENAI_MODEL;
}

export function getConfiguredOpenAiFastModel(): string {
  const envFast = process.env.OPENAI_FAST_MODEL?.trim();
  if (envFast && isSupportedOpenAiTextModel(envFast)) {
    return envFast;
  }
  return FAST_OPENAI_MODEL;
}

export function validateOpenAiConfigOnStartup(): OpenAiStartupValidation {
  const warnings: string[] = [];
  const key = getOpenAiApiKey();
  const rawEnvModel = (process.env.OPENAI_MODEL || '').trim();
  const rawFastModel = (process.env.OPENAI_FAST_MODEL || '').trim();

  if (!key) {
    warnings.push('OPENAI_API_KEY is not configured in server environment variables.');
  }

  let validModelConfig = true;
  if (rawEnvModel && !isSupportedOpenAiTextModel(rawEnvModel)) {
    validModelConfig = false;
    warnings.push(
      `Configured OPENAI_MODEL "${rawEnvModel}" is not a supported OpenAI model; defaulting to ${DEFAULT_OPENAI_MODEL}.`
    );
  }
  if (rawFastModel && !isSupportedOpenAiTextModel(rawFastModel)) {
    warnings.push(
      `Configured OPENAI_FAST_MODEL "${rawFastModel}" is not supported; defaulting to ${FAST_OPENAI_MODEL}.`
    );
  }

  return {
    checkedAt: new Date().toISOString(),
    configured: Boolean(key),
    validModelConfig,
    configuredModel: getConfiguredOpenAiModel(),
    fastModel: getConfiguredOpenAiFastModel(),
    warnings,
  };
}

export function createOpenAiClient(apiKey: string, timeoutMs: number = OPENAI_REQUEST_TIMEOUT_MS): OpenAI {
  return new OpenAI({
    apiKey,
    maxRetries: 0, // Controlled explicit transient-only retry loop handles model fallback safely
    timeout: timeoutMs,
  });
}

export function buildResponsesInputFromTurns(turns: NexoraOpenAiTurn[]): EasyInputMessage[] {
  const items: EasyInputMessage[] = [];
  for (const turn of turns) {
    if (!turn || !Array.isArray(turn.parts) || turn.parts.length === 0) continue;

    if (
      turn.parts.length === 1 &&
      turn.parts[0].kind === 'text'
    ) {
      items.push({
        role: turn.role,
        content: turn.parts[0].text,
      });
      continue;
    }

    const contentList: ResponseInputContent[] = [];
    for (const part of turn.parts) {
      if (part.kind === 'text') {
        if (part.text) {
          contentList.push({ type: 'input_text', text: part.text });
        }
      } else if (part.kind === 'image') {
        contentList.push({
          type: 'input_image',
          detail: 'auto',
          image_url: part.dataUrl,
        });
      } else if (part.kind === 'file') {
        contentList.push({
          type: 'input_file',
          filename: part.filename,
          file_data: part.fileDataUrl,
        });
      }
    }

    if (contentList.length > 0) {
      items.push({
        role: turn.role,
        content: contentList,
      });
    }
  }
  return items;
}

/**
 * Extracts text cleanly from an OpenAI Responses API object (`resp` or `event.response`),
 * supporting both top-level `output_text` and nested `output[].content[].text` items.
 */
export function extractResponsesApiText(responseObj: any): string {
  if (!responseObj || typeof responseObj !== 'object') return '';
  if (typeof responseObj.output_text === 'string' && responseObj.output_text.trim()) {
    return responseObj.output_text.trim();
  }
  const chunks: string[] = [];
  if (Array.isArray(responseObj.output)) {
    for (const item of responseObj.output) {
      if (!item || typeof item !== 'object') continue;
      if (Array.isArray(item.content)) {
        for (const contentPart of item.content) {
          if (typeof contentPart?.text === 'string' && contentPart.text) {
            chunks.push(contentPart.text);
          } else if (typeof contentPart?.text?.value === 'string' && contentPart.text.value) {
            chunks.push(contentPart.text.value);
          }
        }
      } else if (typeof item.text === 'string' && item.text) {
        chunks.push(item.text);
      }
    }
  }
  return chunks.join('').trim();
}

export class NexoraOpenAiEngine {
  readonly startupValidation: OpenAiStartupValidation;
  readonly state: OpenAiConnectionState = {
    lastSuccessAtMs: null,
    lastSuccessModel: null,
    lastLatencyMs: null,
    totalSuccessCount: 0,
    totalErrorCount: 0,
    errorsByCategory: {},
    lastError: null,
  };
  private readonly responseCache = new Map<string, OpenAiResponseCacheEntry>();
  private readonly usageMonitor?: AiUsageMonitor;
  private readonly modelCooldownUntil = new Map<string, number>();

  constructor(options?: { usageMonitor?: AiUsageMonitor }) {
    this.usageMonitor = options?.usageMonitor;
    this.startupValidation = validateOpenAiConfigOnStartup();
    if (this.startupValidation.warnings.length > 0) {
      console.warn('[NEXORA_OPENAI_ENGINE]', this.startupValidation.warnings.join(' | '));
    } else {
      console.log(
        `[NEXORA_OPENAI_ENGINE] Ready with Responses API model="${this.startupValidation.configuredModel}", fastModel="${this.startupValidation.fastModel}"`
      );
    }
  }

  isConfigured(): boolean {
    return Boolean(getOpenAiApiKey());
  }

  createMissingKeyError(): Error {
    const err = new Error('OPENAI_API_KEY_MISSING: Server environment variable OPENAI_API_KEY is not set.');
    (err as any).code = 'OPENAI_API_KEY_MISSING';
    (err as any).status = 503;
    return err;
  }

  recordSuccess(model: string, latencyMs: number): void {
    this.state.lastSuccessAtMs = Date.now();
    this.state.lastSuccessModel = model;
    this.state.lastLatencyMs = Math.max(0, Math.round(latencyMs));
    this.state.totalSuccessCount += 1;
    this.state.lastError = null;
  }

  clearLastError(): void {
    this.state.lastError = null;
  }

  recordFailure(err: any, model: string): void {
    const classified = classifyOpenAiError({
      code: err?.code,
      status: err?.status,
      message: typeof err?.message === 'string' ? err.message : String(err || ''),
      name: err?.name,
      type: err?.type || err?.error?.type,
    });
    this.state.totalErrorCount += 1;
    this.state.errorsByCategory[classified.category] =
      (this.state.errorsByCategory[classified.category] || 0) + 1;
    this.state.lastError = {
      category: classified.category,
      code: classified.category,
      message: classified.adminSummary,
      model,
      timestampMs: Date.now(),
    };
  }

  isModelInCooldown(model: string): boolean {
    const until = this.modelCooldownUntil.get(model);
    if (!until) return false;
    if (Date.now() >= until) {
      this.modelCooldownUntil.delete(model);
      return false;
    }
    return true;
  }

  markModelCooldown(model: string, category: OpenAiDiagnosticCategory): void {
    if (category === 'MODEL_UNAVAILABLE') {
      this.modelCooldownUntil.set(model, Date.now() + 10 * 60_000);
    } else if (category === 'RATE_LIMITED') {
      this.modelCooldownUntil.set(model, Date.now() + 30_000);
    }
  }

  getOrderedCandidateModels(primaryModel?: string, fallbackModel?: string): string[] {
    const rawList = [
      primaryModel || getConfiguredOpenAiModel(),
      fallbackModel || getConfiguredOpenAiFastModel(),
      getConfiguredOpenAiFastModel(),
    ].filter((m): m is string => Boolean(m && isSupportedOpenAiTextModel(m)));
    const unique = Array.from(new Set(rawList));
    const ready = unique.filter((m) => !this.isModelInCooldown(m));
    const cooled = unique.filter((m) => this.isModelInCooldown(m));
    return ready.length > 0 ? [...ready, ...cooled] : unique;
  }

  private getCacheKey(parts: {
    model: string;
    instructions: string;
    turns: NexoraOpenAiTurn[];
  }): string {
    const userText = parts.turns
      .flatMap((t) => t.parts)
      .filter((p): p is { kind: 'text'; text: string } => p.kind === 'text')
      .map((p) => p.text)
      .join('\n')
      .trim()
      .toLowerCase();
    return `${parts.model}::${parts.instructions.slice(0, 80)}::${userText}`;
  }

  getCachedReply(key: string): OpenAiResponseCacheEntry | null {
    const entry = this.responseCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.responseCache.delete(key);
      return null;
    }
    return entry;
  }

  setCachedReply(key: string, replyText: string, modelUsed: string): void {
    if (!replyText || replyText.length > 12_000) return;
    if (this.responseCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.responseCache.keys().next().value;
      if (oldestKey) this.responseCache.delete(oldestKey);
    }
    this.responseCache.set(key, {
      replyText,
      modelUsed,
      expiresAtMs: Date.now() + CACHE_TTL_MS,
    });
  }

  private createAbortCancelledError(): Error {
    const err = new Error('USER_CANCELLED');
    err.name = 'AbortError';
    (err as any).code = 'USER_CANCELLED';
    return err;
  }

  private async sleepWithAbort(delayMs: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw this.createAbortCancelledError();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, delayMs);
      const onAbort = () => {
        clearTimeout(timer);
        reject(this.createAbortCancelledError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * Streams or generates text using the official OpenAI Responses API (`client.responses.create`).
   * Retries ONLY transient failures (rate limit, 5xx, timeout, network) — NEVER 401, 400, 403, or insufficient credits.
   */
  async streamChatResponse(options: {
    turns: NexoraOpenAiTurn[];
    instructions: string;
    thinkingDepth?: AiReasoningDepth;
    primaryModel?: string;
    fallbackModel?: string;
    maxOutputTokens?: number;
    inputCharCount?: number;
    enableCache?: boolean;
    signal?: AbortSignal;
    onChunk?: (accumulatedText: string) => void;
    onStageChange?: (stage: ChatJobStage) => void;
  }): Promise<{ replyText: string; modelUsed: string; cacheHit?: boolean }> {
    const apiKey = getOpenAiApiKey();
    if (!apiKey) {
      throw this.createMissingKeyError();
    }

    const candidateModels = this.getOrderedCandidateModels(options.primaryModel, options.fallbackModel);
    const cacheKey = options.enableCache
      ? this.getCacheKey({
          model: candidateModels[0] || getConfiguredOpenAiModel(),
          instructions: options.instructions,
          turns: options.turns,
        })
      : '';

    if (cacheKey) {
      const cached = this.getCachedReply(cacheKey);
      if (cached) {
        options.onStageChange?.('writing');
        options.onChunk?.(cached.replyText);
        this.usageMonitor?.record({
          category: 'question',
          model: cached.modelUsed,
          promptTokens: 0,
          outputTokens: 0,
          latencyMs: 2,
          success: true,
          cacheHit: true,
        });
        return { replyText: cached.replyText, modelUsed: cached.modelUsed, cacheHit: true };
      }
    }

    const startedAt = Date.now();
    const inputItems = buildResponsesInputFromTurns(options.turns);
    const client = createOpenAiClient(apiKey, OPENAI_REQUEST_TIMEOUT_MS);
    let lastError: any;
    let modelIdx = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (options.signal?.aborted) {
        throw this.createAbortCancelledError();
      }
      const modelToUse = candidateModels[Math.min(modelIdx, candidateModels.length - 1)];

      const attemptController = new AbortController();
      let timedOut = false;
      const timeoutTimer = setTimeout(() => {
        timedOut = true;
        attemptController.abort();
      }, OPENAI_REQUEST_TIMEOUT_MS);
      const onExternalAbort = () => attemptController.abort(this.createAbortCancelledError());
      options.signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        options.onStageChange?.(attempt > 0 ? 'retrying' : 'thinking');

        const stream = await client.responses.create(
          {
            model: modelToUse,
            instructions: options.instructions,
            input: inputItems,
            max_output_tokens: options.maxOutputTokens || 1400,
            stream: true,
          },
          { signal: attemptController.signal }
        );

        let accumulated = '';
        let inputTokens = 0;
        let outputTokens = 0;

        for await (const event of stream) {
          if (options.signal?.aborted) {
            throw this.createAbortCancelledError();
          }
          if (event.type === 'response.output_text.delta') {
            if (event.delta) {
              accumulated += event.delta;
              options.onStageChange?.('writing');
              options.onChunk?.(accumulated);
            }
          } else if (event.type === 'response.completed' || event.type === 'response.incomplete') {
            if (event.response?.usage) {
              inputTokens = Number(event.response.usage.input_tokens || 0);
              outputTokens = Number(event.response.usage.output_tokens || 0);
            }
            if (!accumulated && event.response) {
              const recovered = extractResponsesApiText(event.response);
              if (recovered) {
                accumulated = recovered;
                options.onStageChange?.('writing');
                options.onChunk?.(accumulated);
              }
            }
          } else if (event.type === 'response.failed') {
            const errInfo = event.response?.error;
            const streamErr = new Error(errInfo?.message || 'OpenAI streaming response failed.');
            (streamErr as any).code = errInfo?.code || 'SERVER_ERROR';
            throw streamErr;
          } else if (event.type === 'error') {
            const streamErr = new Error(event.message || 'OpenAI stream error');
            (streamErr as any).code = event.code || 'SERVER_ERROR';
            throw streamErr;
          }
        }

        const trimmed = accumulated.trim();
        if (!trimmed) {
          const emptyErr = new Error('AI_EMPTY_RESPONSE');
          (emptyErr as any).code = 'AI_EMPTY_RESPONSE';
          throw emptyErr;
        }

        const promptTokens =
          inputTokens > 0
            ? inputTokens
            : estimateTokenCountFromText('x'.repeat(options.inputCharCount || 350));
        const finalOutputTokens =
          outputTokens > 0 ? outputTokens : estimateTokenCountFromText(trimmed);

        this.usageMonitor?.record({
          category: 'question',
          model: modelToUse,
          promptTokens,
          outputTokens: finalOutputTokens,
          latencyMs: Date.now() - startedAt,
          success: true,
          usedFallback: modelToUse !== candidateModels[0],
        });
        this.recordSuccess(modelToUse, Date.now() - startedAt);
        if (cacheKey) {
          this.setCachedReply(cacheKey, trimmed, modelToUse);
        }

        return { replyText: trimmed, modelUsed: modelToUse };
      } catch (err: any) {
        if (options.signal?.aborted && !timedOut) {
          throw this.createAbortCancelledError();
        }
        lastError = timedOut
          ? Object.assign(new Error('OpenAI Responses request timed out'), {
              name: 'APIConnectionTimeoutError',
              code: 'TIMEOUT_ERROR',
              status: 504,
            })
          : err;

        this.recordFailure(lastError, modelToUse);
        const classified = classifyOpenAiError({
          code: lastError?.code,
          status: lastError?.status,
          message: lastError?.message,
          name: lastError?.name,
          type: lastError?.type || lastError?.error?.type,
        });

        let switchedModel = false;
        if (
          (classified.category === 'MODEL_UNAVAILABLE' || classified.category === 'RATE_LIMITED') &&
          modelIdx < candidateModels.length - 1
        ) {
          this.markModelCooldown(modelToUse, classified.category);
          modelIdx += 1;
          switchedModel = true;
        }

        const shouldRetry =
          attempt < 2 &&
          (switchedModel ||
            (classified.retryable &&
              isRetryableUpstreamError({
                status: lastError?.status,
                code: classified.category,
                name: lastError?.name,
                message: lastError?.message,
                type: lastError?.type || lastError?.error?.type,
              })));

        if (!shouldRetry) {
          this.usageMonitor?.record({
            category: 'question',
            model: modelToUse,
            latencyMs: Date.now() - startedAt,
            success: false,
            errorCategory: classified.category,
            usedFallback: modelToUse !== candidateModels[0],
          });
          throw lastError;
        }

        options.onStageChange?.('retrying');
        if (!switchedModel) {
          await this.sleepWithAbort(computeRetryDelayMs(attempt, 350, 1500), options.signal);
        }
      } finally {
        clearTimeout(timeoutTimer);
        options.signal?.removeEventListener('abort', onExternalAbort);
      }
    }

    throw lastError;
  }

  /**
   * Non-streaming Responses API request (supports JSON Schema structured output & workspace tasks).
   */
  async createTextResponse(options: {
    turns: NexoraOpenAiTurn[];
    instructions: string;
    primaryModel?: string;
    fallbackModel?: string;
    maxOutputTokens?: number;
    timeoutMs?: number;
    jsonSchema?: { name: string; schema: Record<string, unknown>; strict?: boolean };
    category?: 'question' | 'workspace' | 'image_generate' | 'image_edit';
    signal?: AbortSignal;
  }): Promise<{ text: string; modelUsed: string; promptTokens: number; outputTokens: number }> {
    const apiKey = getOpenAiApiKey();
    if (!apiKey) {
      throw this.createMissingKeyError();
    }

    const startedAt = Date.now();
    const candidateModels = this.getOrderedCandidateModels(options.primaryModel, options.fallbackModel);
    const timeoutMs = options.timeoutMs ?? OPENAI_REQUEST_TIMEOUT_MS;
    const client = createOpenAiClient(apiKey, timeoutMs);
    const inputItems = buildResponsesInputFromTurns(options.turns);
    let lastError: any;
    let modelIdx = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (options.signal?.aborted) {
        throw this.createAbortCancelledError();
      }
      const modelToUse = candidateModels[Math.min(modelIdx, candidateModels.length - 1)];

      try {
        const resp = await client.responses.create(
          {
            model: modelToUse,
            instructions: options.instructions,
            input: inputItems,
            max_output_tokens: options.maxOutputTokens || 1800,
            ...(options.jsonSchema
              ? {
                  text: {
                    format: {
                      type: 'json_schema' as const,
                      name: options.jsonSchema.name,
                      schema: options.jsonSchema.schema,
                      strict: options.jsonSchema.strict ?? false,
                    },
                  },
                }
              : {}),
          },
          { signal: options.signal }
        );

        const text = extractResponsesApiText(resp);
        if (!text) {
          throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE' });
        }

        const promptTokens =
          Number(resp.usage?.input_tokens || 0) || estimateTokenCountFromText(options.instructions);
        const outputTokens =
          Number(resp.usage?.output_tokens || 0) || estimateTokenCountFromText(text);

        this.recordSuccess(modelToUse, Date.now() - startedAt);
        if (options.category) {
          this.usageMonitor?.record({
            category: options.category,
            model: modelToUse,
            promptTokens,
            outputTokens,
            latencyMs: Date.now() - startedAt,
            success: true,
            usedFallback: modelToUse !== candidateModels[0],
          });
        }

        return { text, modelUsed: modelToUse, promptTokens, outputTokens };
      } catch (err: any) {
        if (options.signal?.aborted) throw this.createAbortCancelledError();
        lastError = err;
        this.recordFailure(err, modelToUse);

        const classified = classifyOpenAiError({
          code: err?.code,
          status: err?.status,
          message: err?.message,
          name: err?.name,
          type: err?.type || err?.error?.type,
        });

        let switchedModel = false;
        if (
          (classified.category === 'MODEL_UNAVAILABLE' || classified.category === 'RATE_LIMITED') &&
          modelIdx < candidateModels.length - 1
        ) {
          this.markModelCooldown(modelToUse, classified.category);
          modelIdx += 1;
          switchedModel = true;
        }

        const shouldRetry =
          attempt < 2 &&
          (switchedModel ||
            (classified.retryable &&
              isRetryableUpstreamError({
                status: err?.status,
                code: classified.category,
                name: err?.name,
                message: err?.message,
                type: err?.type || err?.error?.type,
              })));

        if (!shouldRetry) {
          if (options.category) {
            this.usageMonitor?.record({
              category: options.category,
              model: modelToUse,
              latencyMs: Date.now() - startedAt,
              success: false,
              errorCategory: classified.category,
              usedFallback: modelToUse !== candidateModels[0],
            });
          }
          throw err;
        }

        if (!switchedModel) {
          await this.sleepWithAbort(computeRetryDelayMs(attempt, 350, 1400), options.signal);
        }
      }
    }

    throw lastError;
  }

  /**
   * Synthesizes spoken audio narration using OpenAI Audio Speech API (`gpt-4o-mini-tts`).
   */
  async synthesizeSpeechAudio(options: {
    text: string;
    voice?: string;
    timeoutMs?: number;
  }): Promise<{ audioDataUrl: string; mimeType: string; voice: string }> {
    const apiKey = getOpenAiApiKey();
    if (!apiKey) {
      throw this.createMissingKeyError();
    }

    const legacyToOpenAiVoice: Record<string, 'alloy' | 'ash' | 'echo' | 'nova' | 'shimmer'> = {
      Kore: 'nova',
      Puck: 'echo',
      Charon: 'alloy',
      Fenrir: 'ash',
      Zephyr: 'shimmer',
    };
    const requestedVoice = (options.voice || 'Kore').trim();
    const mappedVoice = legacyToOpenAiVoice[requestedVoice] || 'nova';

    const client = createOpenAiClient(apiKey, options.timeoutMs ?? 25_000);
    const speech = await client.audio.speech.create({
      model: TTS_OPENAI_MODEL,
      voice: mappedVoice,
      input: options.text.slice(0, 1500),
      response_format: 'mp3',
    });

    const buf = Buffer.from(await speech.arrayBuffer());
    return {
      audioDataUrl: `data:audio/mpeg;base64,${buf.toString('base64')}`,
      mimeType: 'audio/mpeg',
      voice: requestedVoice,
    };
  }

  /**
   * Executes a live lightweight OpenAI Responses API health check for Super Admin verification.
   */
  async runLiveConnectionTest(): Promise<{
    ok: boolean;
    httpStatus: number;
    latencyMs: number;
    model: string;
    replyPreview?: string;
    diagnostic?: { code: OpenAiDiagnosticCategory; message: string };
  }> {
    const activeModel = getConfiguredOpenAiModel();
    const apiKey = getOpenAiApiKey();
    if (!apiKey) {
      return {
        ok: false,
        httpStatus: 503,
        latencyMs: 0,
        model: activeModel,
        diagnostic: {
          code: 'MISSING_API_KEY',
          message: 'OPENAI_API_KEY is not configured in server environment variables.',
        },
      };
    }

    const t0 = Date.now();
    try {
      const resp = await this.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Reply with NEXORA_OK in two words.' }] }],
        instructions: 'Respond cleanly and concisely for an API connectivity test.',
        primaryModel: activeModel,
        fallbackModel: getConfiguredOpenAiFastModel(),
        maxOutputTokens: 32,
        timeoutMs: 25_000,
      });
      return {
        ok: true,
        httpStatus: 200,
        latencyMs: Date.now() - t0,
        model: resp.modelUsed,
        replyPreview: redactSecretStrings(resp.text).slice(0, 80) || 'NEXORA_OK',
      };
    } catch (err: any) {
      const classified = classifyOpenAiError({
        code: err?.code,
        status: err?.status,
        message: err?.message,
        name: err?.name,
        type: err?.type || err?.error?.type,
      });
      return {
        ok: false,
        httpStatus: classified.httpStatus,
        latencyMs: Date.now() - t0,
        model: activeModel,
        diagnostic: {
          code: classified.category,
          message: classified.adminSummary,
        },
      };
    }
  }

  buildStatusSnapshot(firebaseProjectId: string, firebaseConfigured: boolean) {
    const configured = this.isConfigured();
    const activeModel = getConfiguredOpenAiModel();
    const fastModel = getConfiguredOpenAiFastModel();
    const hasRecentFailure =
      this.state.lastError &&
      (!this.state.lastSuccessAtMs || this.state.lastError.timestampMs > this.state.lastSuccessAtMs);

    const status: 'connected' | 'not_configured' | 'error' = !configured
      ? 'not_configured'
      : hasRecentFailure
      ? 'error'
      : 'connected';

    return {
      authorized: true,
      provider: 'OpenAI Responses API',
      configured,
      openaiConfigured: configured,
      keySource: configured ? ('OPENAI_API_KEY' as const) : ('none' as const),
      activeModel,
      fastModel,
      status,
      backendHealthy: true,
      firebaseConfigured,
      firebaseProjectId,
      startupValidation: this.startupValidation,
      totalSuccessCount: this.state.totalSuccessCount,
      totalErrorCount: this.state.totalErrorCount,
      errorsByCategory: { ...this.state.errorsByCategory },
      lastCheckedAt: this.state.lastError
        ? new Date(this.state.lastError.timestampMs).toISOString()
        : this.state.lastSuccessAtMs
        ? new Date(this.state.lastSuccessAtMs).toISOString()
        : null,
      lastSuccessAt: this.state.lastSuccessAtMs
        ? new Date(this.state.lastSuccessAtMs).toISOString()
        : null,
      lastLatencyMs: this.state.lastLatencyMs,
      lastError: this.state.lastError
        ? {
            code: this.state.lastError.code,
            message: this.state.lastError.message,
            timestamp: new Date(this.state.lastError.timestampMs).toISOString(),
          }
        : null,
      serverUptimeSec: Math.round(process.uptime()),
    };
  }
}
