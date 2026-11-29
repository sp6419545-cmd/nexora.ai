import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import {
  AiUsageMonitor,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_HF_CHAT_MODEL,
  FALLBACK_HF_CHAT_MODEL,
  FAST_GEMINI_MODEL,
  TTS_GEMINI_MODEL,
  estimateTokenCountFromText,
  isPaidGeminiModel,
  isValidGeminiModelName,
  isValidHfRepoModelName,
  resolveMultiAiProviderOrder,
  type AiReasoningDepth,
  type MultiAiTextProviderId,
} from '../src/utils/aiRouter.ts';
import {
  classifyOpenAiError,
  redactSecretStrings,
  type OpenAiDiagnosticCategory,
} from '../src/utils/aiDiagnostics.ts';
import type { ChatJobStage } from '../src/utils/chatResilience.ts';
import {
  NexoraOpenAiEngine,
  type NexoraOpenAiTurn,
  type OpenAiConnectionState,
  type OpenAiResponseCacheEntry,
} from './nexoraOpenAiEngine.ts';

export const MULTI_AI_REQUEST_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS) || 85_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const ALLOWED_GEMINI_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

export interface MultiAiChatRequest {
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
}

export interface MultiAiTextRequest {
  turns: NexoraOpenAiTurn[];
  instructions: string;
  thinkingDepth?: AiReasoningDepth;
  primaryModel?: string;
  fallbackModel?: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
  jsonSchema?: { name: string; schema: Record<string, unknown>; strict?: boolean };
  category?: 'question' | 'workspace' | 'image_generate' | 'image_edit';
  signal?: AbortSignal;
}

export interface MultiAiStreamResult {
  replyText: string;
  modelUsed: string;
  providerUsed: MultiAiTextProviderId;
  cacheHit?: boolean;
  failoverUsed?: boolean;
}

export interface MultiAiTextResult {
  text: string;
  modelUsed: string;
  providerUsed: MultiAiTextProviderId;
  promptTokens: number;
  outputTokens: number;
  failoverUsed?: boolean;
}

export interface ProviderTestResult {
  providerId: MultiAiTextProviderId;
  label: string;
  tier: 'free' | 'paid';
  configured: boolean;
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  model: string;
  replyPreview?: string;
  diagnostic?: { code: OpenAiDiagnosticCategory; message: string };
}

export interface AiProviderAdapter {
  readonly providerId: MultiAiTextProviderId;
  readonly label: string;
  readonly tier: 'free' | 'paid';
  isConfigured(): boolean;
  getPrimaryModel(): string;
  getFastModel(): string;
  streamChatResponse(req: MultiAiChatRequest): Promise<{
    replyText: string;
    modelUsed: string;
    promptTokens?: number;
    outputTokens?: number;
  }>;
  createTextResponse(req: MultiAiTextRequest): Promise<{
    text: string;
    modelUsed: string;
    promptTokens: number;
    outputTokens: number;
  }>;
  runHealthCheck(): Promise<ProviderTestResult>;
}

export function isPlaceholderSecret(val?: string): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length < 12) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.includes('your_secret') ||
    lower.includes('your_actual') ||
    lower.includes('your_api_key') ||
    lower.includes('your_gemini') ||
    lower.includes('your_hf_token') ||
    lower.includes('placeholder') ||
    lower === 'changeme'
  );
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || isPlaceholderSecret(key)) return null;
  return key;
}

export function getHuggingFaceToken(): string | null {
  const key = (process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY || '').trim();
  if (!key || isPlaceholderSecret(key)) return null;
  return key;
}

const warnedInvalidEnvModels = new Set<string>();

function warnInvalidModelOnce(envName: string, rawVal: string, fallback: string): void {
  const key = `${envName}:${rawVal}`;
  if (warnedInvalidEnvModels.has(key)) return;
  warnedInvalidEnvModels.add(key);
  console.warn(
    `[NEXORA_MULTI_AI] Ignoring invalid ${envName}="${redactSecretStrings(rawVal)}"; using default "${fallback}".`
  );
}

export function getConfiguredGeminiModel(): string {
  const raw = (process.env.GEMINI_MODEL || '').trim();
  if (raw) {
    if (isValidGeminiModelName(raw)) {
      return raw;
    }
    warnInvalidModelOnce('GEMINI_MODEL', raw, DEFAULT_GEMINI_MODEL);
  }
  return DEFAULT_GEMINI_MODEL;
}

export function getConfiguredGeminiFastModel(): string {
  const raw = (process.env.GEMINI_FAST_MODEL || '').trim();
  if (raw) {
    if (isValidGeminiModelName(raw)) {
      return raw;
    }
    warnInvalidModelOnce('GEMINI_FAST_MODEL', raw, FAST_GEMINI_MODEL);
  }
  return FAST_GEMINI_MODEL;
}

export function getConfiguredHfChatModel(): string {
  const raw = (process.env.HF_CHAT_MODEL || '').trim();
  if (raw) {
    if (isValidHfRepoModelName(raw)) {
      return raw;
    }
    warnInvalidModelOnce('HF_CHAT_MODEL', raw, DEFAULT_HF_CHAT_MODEL);
  }
  return DEFAULT_HF_CHAT_MODEL;
}

export function getConfiguredHfFallbackModel(): string {
  const raw = (process.env.HF_FALLBACK_CHAT_MODEL || '').trim();
  if (raw) {
    if (isValidHfRepoModelName(raw)) {
      return raw;
    }
    warnInvalidModelOnce('HF_FALLBACK_CHAT_MODEL', raw, FALLBACK_HF_CHAT_MODEL);
  }
  return FALLBACK_HF_CHAT_MODEL;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const match = String(dataUrl || '').match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1].trim(),
    base64Data: match[2].replace(/\s+/g, ''),
  };
}

function buildGeminiContentsFromTurns(turns: NexoraOpenAiTurn[]): Content[] {
  const contents: Content[] = [];
  for (const turn of turns) {
    if (!turn || !Array.isArray(turn.parts) || turn.parts.length === 0) continue;
    const parts: Part[] = [];
    for (const part of turn.parts) {
      if (part.kind === 'text') {
        if (part.text) parts.push({ text: part.text });
      } else if (part.kind === 'image') {
        const parsed = parseDataUrl(part.dataUrl);
        if (parsed) {
          parts.push({
            inlineData: {
              mimeType: part.mimeType || parsed.mimeType || 'image/png',
              data: parsed.base64Data,
            },
          });
        }
      } else if (part.kind === 'file') {
        const parsed = parseDataUrl(part.fileDataUrl);
        if (parsed) {
          parts.push({
            inlineData: {
              mimeType: parsed.mimeType || 'application/pdf',
              data: parsed.base64Data,
            },
          });
        } else {
          parts.push({ text: `[Attached file: ${part.filename}]` });
        }
      }
    }
    if (parts.length > 0) {
      contents.push({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts,
      });
    }
  }
  return contents;
}

function sanitizeJsonSchemaForGemini(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(sanitizeJsonSchemaForGemini);
  const record = schema as Record<string, unknown>;
  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (key === 'additionalProperties' || key === '$schema') continue;
    copy[key] = sanitizeJsonSchemaForGemini(val);
  }
  return copy;
}

function mapThinkingDepthToLevel(depth?: AiReasoningDepth): ThinkingLevel {
  switch (depth) {
    case 'MINIMAL':
      return ThinkingLevel.MINIMAL;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'LOW':
    default:
      return ThinkingLevel.LOW;
  }
}

function buildHuggingFaceMessages(
  turns: NexoraOpenAiTurn[],
  instructions: string
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: instructions },
  ];

  for (const turn of turns) {
    const textChunks: string[] = [];
    for (const part of turn.parts || []) {
      if (part.kind === 'text' && part.text) {
        textChunks.push(part.text);
      } else if (part.kind === 'image') {
        textChunks.push('[User attached an image for reference]');
      } else if (part.kind === 'file') {
        textChunks.push(`[User attached file: ${part.filename}]`);
      }
    }
    const content = textChunks.join('\n').trim();
    if (content) {
      messages.push({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content,
      });
    }
  }
  return messages;
}

export class GeminiProviderAdapter implements AiProviderAdapter {
  readonly providerId: MultiAiTextProviderId = 'gemini';
  readonly label = 'Google Gemini (Free Tier)';
  readonly tier = 'free' as const;

  isConfigured(): boolean {
    return Boolean(getGeminiApiKey());
  }

  getPrimaryModel(): string {
    return getConfiguredGeminiModel();
  }

  getFastModel(): string {
    return getConfiguredGeminiFastModel();
  }

  private createClient(apiKey: string): GoogleGenAI {
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }

  private selectModels(thinkingDepth?: AiReasoningDepth): string[] {
    const primary = this.getPrimaryModel();
    const fast = this.getFastModel();
    const ordered =
      thinkingDepth === 'MINIMAL' ? [fast, primary] : [primary, fast];
    return Array.from(new Set(ordered.filter((m) => Boolean(m && !isPaidGeminiModel(m)))));
  }

  async streamChatResponse(req: MultiAiChatRequest): Promise<{
    replyText: string;
    modelUsed: string;
    promptTokens?: number;
    outputTokens?: number;
  }> {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      throw Object.assign(new Error('GEMINI_API_KEY_MISSING: GEMINI_API_KEY is not configured.'), {
        code: 'GEMINI_API_KEY_MISSING',
        status: 503,
      });
    }

    const ai = this.createClient(apiKey);
    const contents = buildGeminiContentsFromTurns(req.turns);
    const candidateModels = this.selectModels(req.thinkingDepth);
    let lastError: any;

    for (let idx = 0; idx < candidateModels.length; idx++) {
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      const modelToUse = candidateModels[idx];
      try {
        req.onStageChange?.(idx > 0 ? 'retrying' : 'thinking');

        const stream = await ai.models.generateContentStream({
          model: modelToUse,
          contents,
          config: {
            systemInstruction: req.instructions,
            maxOutputTokens: req.maxOutputTokens || 1600,
            thinkingConfig: {
              thinkingLevel: mapThinkingDepthToLevel(req.thinkingDepth),
            },
            abortSignal: req.signal,
          },
        });

        let accumulated = '';
        let promptTokens = 0;
        let outputTokens = 0;

        for await (const chunk of stream) {
          if (req.signal?.aborted) {
            throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
          }
          const delta = typeof chunk?.text === 'string' ? chunk.text : '';
          if (delta) {
            accumulated += delta;
            req.onStageChange?.('writing');
            req.onChunk?.(accumulated);
          }
          const usage = (chunk as any)?.usageMetadata;
          if (usage) {
            if (typeof usage.promptTokenCount === 'number') promptTokens = usage.promptTokenCount;
            if (typeof usage.candidatesTokenCount === 'number') outputTokens = usage.candidatesTokenCount;
          }
        }

        const trimmed = accumulated.trim();
        if (!trimmed) {
          throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE', status: 502 });
        }

        return {
          replyText: trimmed,
          modelUsed: modelToUse,
          promptTokens: promptTokens || estimateTokenCountFromText(req.instructions),
          outputTokens: outputTokens || estimateTokenCountFromText(trimmed),
        };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError;
  }

  async createTextResponse(req: MultiAiTextRequest): Promise<{
    text: string;
    modelUsed: string;
    promptTokens: number;
    outputTokens: number;
  }> {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      throw Object.assign(new Error('GEMINI_API_KEY_MISSING: GEMINI_API_KEY is not configured.'), {
        code: 'GEMINI_API_KEY_MISSING',
        status: 503,
      });
    }

    const ai = this.createClient(apiKey);
    const contents = buildGeminiContentsFromTurns(req.turns);
    const candidateModels = this.selectModels(req.thinkingDepth);
    let lastError: any;

    for (const modelToUse of candidateModels) {
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      try {
        const config: Record<string, unknown> = {
          systemInstruction: req.instructions,
          maxOutputTokens: req.maxOutputTokens || 1800,
          abortSignal: req.signal,
        };
        if (req.jsonSchema) {
          config.responseMimeType = 'application/json';
          config.responseSchema = sanitizeJsonSchemaForGemini(req.jsonSchema.schema);
        } else if (req.thinkingDepth) {
          config.thinkingConfig = {
            thinkingLevel: mapThinkingDepthToLevel(req.thinkingDepth),
          };
        }

        const resp = await ai.models.generateContent({
          model: modelToUse,
          contents,
          config: config as any,
        });

        const text = String(resp?.text || '').trim();
        if (!text) {
          throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE', status: 502 });
        }

        const usage = (resp as any)?.usageMetadata;
        const promptTokens =
          typeof usage?.promptTokenCount === 'number'
            ? usage.promptTokenCount
            : estimateTokenCountFromText(req.instructions);
        const outputTokens =
          typeof usage?.candidatesTokenCount === 'number'
            ? usage.candidatesTokenCount
            : estimateTokenCountFromText(text);

        return { text, modelUsed: modelToUse, promptTokens, outputTokens };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError;
  }

  async synthesizeSpeechAudio(options: {
    text: string;
    voice?: string;
  }): Promise<{ audioDataUrl: string; mimeType: string; voice: string }> {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      throw Object.assign(new Error('GEMINI_API_KEY_MISSING: GEMINI_API_KEY is not configured.'), {
        code: 'GEMINI_API_KEY_MISSING',
        status: 503,
      });
    }

    const requestedVoice = (options.voice || 'Kore').trim();
    const voiceName = ALLOWED_GEMINI_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const rawTtsModel = (process.env.GEMINI_TTS_MODEL || '').trim();
    const configuredTtsModel =
      rawTtsModel && /^gemini-[a-z0-9._-]+$/i.test(rawTtsModel)
        ? rawTtsModel
        : TTS_GEMINI_MODEL;
    const ttsCandidates = Array.from(new Set([configuredTtsModel, 'gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts']));

    const ai = this.createClient(apiKey);
    let lastErr: any;

    for (const ttsModel of ttsCandidates) {
      try {
        const resp = await ai.models.generateContent({
          model: ttsModel,
          contents: [
            {
              role: 'user',
              parts: [{ text: options.text.slice(0, 1500) }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const parts = resp?.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p: any) => p?.inlineData?.data);
        const base64Audio = audioPart?.inlineData?.data;
        const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';
        if (base64Audio) {
          return {
            audioDataUrl: `data:${mimeType};base64,${base64Audio}`,
            mimeType,
            voice: voiceName,
          };
        }
      } catch (err: any) {
        lastErr = err;
        console.warn(`[GEMINI_TTS_WARN] ${ttsModel}:`, redactSecretStrings(err?.message || String(err)));
      }
    }

    throw Object.assign(
      new Error(redactSecretStrings(lastErr?.message || 'Gemini TTS returned no audio payload.')),
      {
        code: lastErr?.code || 'TTS_EMPTY_OUTPUT',
        status: lastErr?.status || 502,
      }
    );
  }

  async runHealthCheck(): Promise<ProviderTestResult> {
    const model = this.getPrimaryModel();
    if (!this.isConfigured()) {
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: false,
        ok: false,
        httpStatus: 503,
        latencyMs: 0,
        model,
        diagnostic: {
          code: 'MISSING_API_KEY',
          message: 'GEMINI_API_KEY is not configured in server environment secrets.',
        },
      };
    }

    const t0 = Date.now();
    try {
      const resp = await this.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Reply with NEXORA_OK.' }] }],
        instructions: 'Respond concisely for a connectivity check.',
        thinkingDepth: 'MINIMAL',
        maxOutputTokens: 24,
      });
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: true,
        ok: true,
        httpStatus: 200,
        latencyMs: Date.now() - t0,
        model: resp.modelUsed,
        replyPreview: redactSecretStrings(resp.text).slice(0, 80),
      };
    } catch (err: any) {
      const classified = classifyOpenAiError({
        code: err?.code,
        status: err?.status,
        message: err?.message,
        name: err?.name,
      });
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: true,
        ok: false,
        httpStatus: classified.httpStatus,
        latencyMs: Date.now() - t0,
        model,
        diagnostic: {
          code: classified.category,
          message: classified.adminSummary,
        },
      };
    }
  }
}

export class HuggingFaceProviderAdapter implements AiProviderAdapter {
  readonly providerId: MultiAiTextProviderId = 'huggingface';
  readonly label = 'Hugging Face Inference (Free Tier)';
  readonly tier = 'free' as const;
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  isConfigured(): boolean {
    return Boolean(getHuggingFaceToken());
  }

  getPrimaryModel(): string {
    return getConfiguredHfChatModel();
  }

  getFastModel(): string {
    return getConfiguredHfFallbackModel();
  }

  private getCandidateModels(): string[] {
    return Array.from(new Set([this.getPrimaryModel(), this.getFastModel()]));
  }

  async streamChatResponse(req: MultiAiChatRequest): Promise<{
    replyText: string;
    modelUsed: string;
    promptTokens?: number;
    outputTokens?: number;
  }> {
    const token = getHuggingFaceToken();
    if (!token) {
      throw Object.assign(new Error('HF_TOKEN_MISSING: HF_TOKEN is not configured.'), {
        code: 'HF_TOKEN_MISSING',
        status: 503,
      });
    }

    const messages = buildHuggingFaceMessages(req.turns, req.instructions);
    const candidates = this.getCandidateModels();
    let lastError: any;

    for (let idx = 0; idx < candidates.length; idx++) {
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      const modelToUse = candidates[idx];
      try {
        req.onStageChange?.(idx > 0 ? 'retrying' : 'thinking');
        const resp = await this.fetchImpl('https://router.huggingface.co/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          signal: req.signal,
          body: JSON.stringify({
            model: modelToUse,
            messages,
            max_tokens: Math.min(2048, req.maxOutputTokens || 1400),
            temperature: 0.4,
            stream: true,
          }),
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw Object.assign(
            new Error(redactSecretStrings(errText || `Hugging Face error (${resp.status})`)),
            { status: resp.status, code: resp.status === 429 ? 'RATE_LIMITED' : 'HF_REQUEST_FAILED' }
          );
        }

        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/event-stream') || !resp.body) {
          const json: any = await resp.json().catch(() => ({}));
          const text = String(json?.choices?.[0]?.message?.content || '').trim();
          if (!text) {
            throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE', status: 502 });
          }
          req.onStageChange?.('writing');
          req.onChunk?.(text);
          return {
            replyText: text,
            modelUsed: modelToUse,
            promptTokens: Number(json?.usage?.prompt_tokens || 0) || estimateTokenCountFromText(req.instructions),
            outputTokens: Number(json?.usage?.completion_tokens || 0) || estimateTokenCountFromText(text),
          };
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr || payloadStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payloadStr);
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (typeof delta === 'string' && delta.length > 0) {
                accumulated += delta;
                req.onStageChange?.('writing');
                req.onChunk?.(accumulated);
              }
            } catch {
              // Ignore partial SSE JSON lines
            }
          }
        }

        const trimmed = accumulated.trim();
        if (!trimmed) {
          throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE', status: 502 });
        }

        return {
          replyText: trimmed,
          modelUsed: modelToUse,
          promptTokens: estimateTokenCountFromText(req.instructions),
          outputTokens: estimateTokenCountFromText(trimmed),
        };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError;
  }

  async createTextResponse(req: MultiAiTextRequest): Promise<{
    text: string;
    modelUsed: string;
    promptTokens: number;
    outputTokens: number;
  }> {
    const token = getHuggingFaceToken();
    if (!token) {
      throw Object.assign(new Error('HF_TOKEN_MISSING: HF_TOKEN is not configured.'), {
        code: 'HF_TOKEN_MISSING',
        status: 503,
      });
    }

    const instructionsWithSchema = req.jsonSchema
      ? `${req.instructions}\n\nIMPORTANT: Return ONLY valid JSON matching schema "${req.jsonSchema.name}" with no markdown fences.`
      : req.instructions;
    const messages = buildHuggingFaceMessages(req.turns, instructionsWithSchema);
    const candidates = this.getCandidateModels();
    let lastError: any;

    for (const modelToUse of candidates) {
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      try {
        const resp = await this.fetchImpl('https://router.huggingface.co/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          signal: req.signal,
          body: JSON.stringify({
            model: modelToUse,
            messages,
            max_tokens: Math.min(2048, req.maxOutputTokens || 1400),
            temperature: req.jsonSchema ? 0.2 : 0.4,
            ...(req.jsonSchema ? { response_format: { type: 'json_object' } } : {}),
            stream: false,
          }),
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw Object.assign(
            new Error(redactSecretStrings(errText || `Hugging Face error (${resp.status})`)),
            { status: resp.status, code: resp.status === 429 ? 'RATE_LIMITED' : 'HF_REQUEST_FAILED' }
          );
        }

        const json: any = await resp.json().catch(() => ({}));
        const text = String(json?.choices?.[0]?.message?.content || '').trim();
        if (!text) {
          throw Object.assign(new Error('AI_EMPTY_RESPONSE'), { code: 'AI_EMPTY_RESPONSE', status: 502 });
        }

        return {
          text,
          modelUsed: modelToUse,
          promptTokens: Number(json?.usage?.prompt_tokens || 0) || estimateTokenCountFromText(req.instructions),
          outputTokens: Number(json?.usage?.completion_tokens || 0) || estimateTokenCountFromText(text),
        };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError;
  }

  async runHealthCheck(): Promise<ProviderTestResult> {
    const model = this.getPrimaryModel();
    if (!this.isConfigured()) {
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: false,
        ok: false,
        httpStatus: 503,
        latencyMs: 0,
        model,
        diagnostic: {
          code: 'MISSING_API_KEY',
          message: 'HF_TOKEN is not configured in server environment secrets.',
        },
      };
    }

    const t0 = Date.now();
    try {
      const resp = await this.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Reply with NEXORA_OK.' }] }],
        instructions: 'Respond concisely for a connectivity check.',
        maxOutputTokens: 24,
      });
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: true,
        ok: true,
        httpStatus: 200,
        latencyMs: Date.now() - t0,
        model: resp.modelUsed,
        replyPreview: redactSecretStrings(resp.text).slice(0, 80),
      };
    } catch (err: any) {
      const classified = classifyOpenAiError({
        code: err?.code,
        status: err?.status,
        message: err?.message,
        name: err?.name,
      });
      return {
        providerId: this.providerId,
        label: this.label,
        tier: this.tier,
        configured: true,
        ok: false,
        httpStatus: classified.httpStatus,
        latencyMs: Date.now() - t0,
        model,
        diagnostic: {
          code: classified.category,
          message: classified.adminSummary,
        },
      };
    }
  }
}

export class OpenAiProviderAdapter implements AiProviderAdapter {
  readonly providerId: MultiAiTextProviderId = 'openai';
  readonly label = 'OpenAI Responses API (Optional)';
  readonly tier = 'paid' as const;
  private readonly openAiEngine: NexoraOpenAiEngine;

  constructor(openAiEngine: NexoraOpenAiEngine) {
    this.openAiEngine = openAiEngine;
  }

  isConfigured(): boolean {
    return this.openAiEngine.isConfigured();
  }

  getPrimaryModel(): string {
    return this.openAiEngine.startupValidation.configuredModel;
  }

  getFastModel(): string {
    return this.openAiEngine.startupValidation.fastModel;
  }

  async streamChatResponse(req: MultiAiChatRequest): Promise<{
    replyText: string;
    modelUsed: string;
    promptTokens?: number;
    outputTokens?: number;
  }> {
    const res = await this.openAiEngine.streamChatResponse({
      turns: req.turns,
      instructions: req.instructions,
      thinkingDepth: req.thinkingDepth,
      primaryModel: req.primaryModel,
      fallbackModel: req.fallbackModel,
      maxOutputTokens: req.maxOutputTokens,
      inputCharCount: req.inputCharCount,
      enableCache: false,
      signal: req.signal,
      onChunk: req.onChunk,
      onStageChange: req.onStageChange,
    });
    return {
      replyText: res.replyText,
      modelUsed: res.modelUsed,
    };
  }

  async createTextResponse(req: MultiAiTextRequest): Promise<{
    text: string;
    modelUsed: string;
    promptTokens: number;
    outputTokens: number;
  }> {
    return this.openAiEngine.createTextResponse({
      turns: req.turns,
      instructions: req.instructions,
      primaryModel: req.primaryModel,
      fallbackModel: req.fallbackModel,
      maxOutputTokens: req.maxOutputTokens,
      timeoutMs: req.timeoutMs,
      jsonSchema: req.jsonSchema,
      signal: req.signal,
    });
  }

  async runHealthCheck(): Promise<ProviderTestResult> {
    const res = await this.openAiEngine.runLiveConnectionTest();
    return {
      providerId: this.providerId,
      label: this.label,
      tier: this.tier,
      configured: this.isConfigured(),
      ok: res.ok,
      httpStatus: res.httpStatus,
      latencyMs: res.latencyMs,
      model: res.model,
      replyPreview: res.replyPreview,
      diagnostic: res.diagnostic,
    };
  }
}

export class NexoraMultiAiEngine {
  readonly state: OpenAiConnectionState = {
    lastSuccessAtMs: null,
    lastSuccessModel: null,
    lastLatencyMs: null,
    totalSuccessCount: 0,
    totalErrorCount: 0,
    errorsByCategory: {},
    lastError: null,
  };
  private lastSuccessProvider: MultiAiTextProviderId | null = null;
  private readonly responseCache = new Map<string, OpenAiResponseCacheEntry & { providerUsed: MultiAiTextProviderId }>();
  private readonly usageMonitor?: AiUsageMonitor;
  readonly geminiAdapter: GeminiProviderAdapter;
  readonly huggingFaceAdapter: HuggingFaceProviderAdapter;
  readonly openAiAdapter: OpenAiProviderAdapter;
  readonly openAiEngine: NexoraOpenAiEngine;

  constructor(options?: {
    usageMonitor?: AiUsageMonitor;
    openAiEngine?: NexoraOpenAiEngine;
    geminiAdapter?: GeminiProviderAdapter;
    huggingFaceAdapter?: HuggingFaceProviderAdapter;
    openAiAdapter?: OpenAiProviderAdapter;
  }) {
    this.usageMonitor = options?.usageMonitor;
    this.openAiEngine = options?.openAiEngine || new NexoraOpenAiEngine({ usageMonitor: options?.usageMonitor });
    this.geminiAdapter = options?.geminiAdapter || new GeminiProviderAdapter();
    this.huggingFaceAdapter = options?.huggingFaceAdapter || new HuggingFaceProviderAdapter();
    this.openAiAdapter = options?.openAiAdapter || new OpenAiProviderAdapter(this.openAiEngine);

    const configuredProviders = this.getOrderedAdapters().map((a) => `${a.providerId}(${a.getPrimaryModel()})`);
    if (configuredProviders.length === 0) {
      console.warn(
        '[NEXORA_MULTI_AI] No cloud AI key configured yet (set GEMINI_API_KEY and/or HF_TOKEN for free-tier AI; offline math engine remains active).'
      );
    } else {
      console.log(`[NEXORA_MULTI_AI] Active provider priority chain: ${configuredProviders.join(' -> ')}`);
    }
  }

  getOrderedAdapters(): AiProviderAdapter[] {
    const rawPref = (process.env.AI_PRIMARY_PROVIDER || '').trim().toLowerCase();
    const preferredOrder: MultiAiTextProviderId[] | undefined =
      rawPref === 'openai'
        ? ['openai', 'gemini', 'huggingface']
        : rawPref === 'huggingface'
        ? ['huggingface', 'gemini', 'openai']
        : rawPref === 'gemini'
        ? ['gemini', 'huggingface', 'openai']
        : undefined;

    const order = resolveMultiAiProviderOrder({
      geminiConfigured: this.geminiAdapter.isConfigured(),
      huggingFaceConfigured: this.huggingFaceAdapter.isConfigured(),
      openAiConfigured: this.openAiAdapter.isConfigured(),
      preferredOrder,
    });
    return order.map((id) => {
      if (id === 'gemini') return this.geminiAdapter;
      if (id === 'huggingface') return this.huggingFaceAdapter;
      return this.openAiAdapter;
    });
  }

  getActivePrimaryModel(): string {
    const first = this.getOrderedAdapters()[0];
    return first ? first.getPrimaryModel() : this.geminiAdapter.getPrimaryModel();
  }

  isConfigured(): boolean {
    return this.getOrderedAdapters().length > 0;
  }

  createUnconfiguredError(): Error {
    const err = new Error(
      'ALL_AI_PROVIDERS_UNCONFIGURED: Configure free-tier GEMINI_API_KEY and/or HF_TOKEN in server environment secrets to enable cloud AI.'
    );
    (err as any).code = 'ALL_AI_PROVIDERS_UNCONFIGURED';
    (err as any).status = 503;
    return err;
  }

  private getCacheKey(parts: { instructions: string; turns: NexoraOpenAiTurn[] }): string {
    const userText = parts.turns
      .flatMap((t) => t.parts)
      .filter((p): p is { kind: 'text'; text: string } => p.kind === 'text')
      .map((p) => p.text)
      .join('\n')
      .trim()
      .toLowerCase();
    return `${parts.instructions.slice(0, 80)}::${userText}`;
  }

  private recordSuccess(provider: MultiAiTextProviderId, model: string, latencyMs: number): void {
    this.lastSuccessProvider = provider;
    this.state.lastSuccessAtMs = Date.now();
    this.state.lastSuccessModel = model;
    this.state.lastLatencyMs = Math.max(0, Math.round(latencyMs));
    this.state.totalSuccessCount += 1;
    this.state.lastError = null;
  }

  private recordFailure(err: any, model: string): void {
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
      message: redactSecretStrings(classified.adminSummary),
      model,
      timestampMs: Date.now(),
    };
  }

  async streamChatResponse(req: MultiAiChatRequest): Promise<MultiAiStreamResult> {
    const adapters = this.getOrderedAdapters();
    if (adapters.length === 0) {
      throw this.createUnconfiguredError();
    }

    const cacheKey = req.enableCache
      ? this.getCacheKey({ instructions: req.instructions, turns: req.turns })
      : '';
    if (cacheKey) {
      const cached = this.responseCache.get(cacheKey);
      if (cached && Date.now() <= cached.expiresAtMs) {
        req.onStageChange?.('writing');
        req.onChunk?.(cached.replyText);
        this.usageMonitor?.record({
          category: 'question',
          model: cached.modelUsed,
          promptTokens: 0,
          outputTokens: 0,
          latencyMs: 2,
          success: true,
          cacheHit: true,
        });
        return {
          replyText: cached.replyText,
          modelUsed: cached.modelUsed,
          providerUsed: cached.providerUsed,
          cacheHit: true,
        };
      }
    }

    const startedAt = Date.now();
    let lastError: any;

    for (let idx = 0; idx < adapters.length; idx++) {
      const adapter = adapters[idx];
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      try {
        if (idx > 0) req.onStageChange?.('retrying');
        const res = await adapter.streamChatResponse(req);
        const promptTokens =
          res.promptTokens ?? estimateTokenCountFromText('x'.repeat(req.inputCharCount || 350));
        const outputTokens =
          res.outputTokens ?? estimateTokenCountFromText(res.replyText);

        this.usageMonitor?.record({
          category: 'question',
          model: res.modelUsed,
          promptTokens,
          outputTokens,
          latencyMs: Date.now() - startedAt,
          success: true,
          usedFallback: idx > 0,
        });
        this.recordSuccess(adapter.providerId, res.modelUsed, Date.now() - startedAt);

        if (cacheKey && res.replyText.length <= 12_000) {
          if (this.responseCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = this.responseCache.keys().next().value;
            if (oldestKey) this.responseCache.delete(oldestKey);
          }
          this.responseCache.set(cacheKey, {
            replyText: res.replyText,
            modelUsed: res.modelUsed,
            providerUsed: adapter.providerId,
            expiresAtMs: Date.now() + CACHE_TTL_MS,
          });
        }

        return {
          replyText: res.replyText,
          modelUsed: res.modelUsed,
          providerUsed: adapter.providerId,
          failoverUsed: idx > 0,
        };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
        this.recordFailure(err, adapter.getPrimaryModel());
      }
    }

    this.usageMonitor?.record({
      category: 'question',
      model: adapters[adapters.length - 1].getPrimaryModel(),
      latencyMs: Date.now() - startedAt,
      success: false,
      errorCategory: classifyOpenAiError({
        code: lastError?.code,
        status: lastError?.status,
        message: lastError?.message,
      }).category,
      usedFallback: adapters.length > 1,
    });
    throw lastError;
  }

  async createTextResponse(req: MultiAiTextRequest): Promise<MultiAiTextResult> {
    const adapters = this.getOrderedAdapters();
    if (adapters.length === 0) {
      throw this.createUnconfiguredError();
    }

    const startedAt = Date.now();
    let lastError: any;

    for (let idx = 0; idx < adapters.length; idx++) {
      const adapter = adapters[idx];
      if (req.signal?.aborted) {
        throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError', code: 'USER_CANCELLED' });
      }
      try {
        const res = await adapter.createTextResponse(req);
        this.recordSuccess(adapter.providerId, res.modelUsed, Date.now() - startedAt);
        if (req.category) {
          this.usageMonitor?.record({
            category: req.category,
            model: res.modelUsed,
            promptTokens: res.promptTokens,
            outputTokens: res.outputTokens,
            latencyMs: Date.now() - startedAt,
            success: true,
            usedFallback: idx > 0,
          });
        }
        return {
          ...res,
          providerUsed: adapter.providerId,
          failoverUsed: idx > 0,
        };
      } catch (err: any) {
        if (req.signal?.aborted || err?.name === 'AbortError' || err?.code === 'USER_CANCELLED') {
          throw err;
        }
        lastError = err;
        this.recordFailure(err, adapter.getPrimaryModel());
      }
    }

    if (req.category) {
      this.usageMonitor?.record({
        category: req.category,
        model: adapters[adapters.length - 1].getPrimaryModel(),
        latencyMs: Date.now() - startedAt,
        success: false,
        errorCategory: classifyOpenAiError({
          code: lastError?.code,
          status: lastError?.status,
          message: lastError?.message,
        }).category,
        usedFallback: adapters.length > 1,
      });
    }
    throw lastError;
  }

  async synthesizeSpeechAudio(options: {
    text: string;
    voice?: string;
    timeoutMs?: number;
  }): Promise<{ audioDataUrl: string; mimeType: string; voice: string; providerUsed: MultiAiTextProviderId }> {
    const errors: string[] = [];

    if (this.geminiAdapter.isConfigured()) {
      try {
        const res = await this.geminiAdapter.synthesizeSpeechAudio({
          text: options.text,
          voice: options.voice,
        });
        return { ...res, providerUsed: 'gemini' };
      } catch (err: any) {
        errors.push(`Gemini TTS: ${redactSecretStrings(err?.message || 'failed')}`);
      }
    }

    if (this.openAiEngine.isConfigured()) {
      try {
        const res = await this.openAiEngine.synthesizeSpeechAudio({
          text: options.text,
          voice: options.voice,
          timeoutMs: options.timeoutMs,
        });
        return { ...res, providerUsed: 'openai' };
      } catch (err: any) {
        errors.push(`OpenAI TTS: ${redactSecretStrings(err?.message || 'failed')}`);
      }
    }

    const msg =
      errors.length > 0
        ? `Voice narration failed (${errors.join('; ')})`
        : 'Voice TTS requires free GEMINI_API_KEY (gemini-3.8-flash-lite-tts) or optional OPENAI_API_KEY in server secrets.';
    throw Object.assign(new Error(msg), {
      code: errors.length > 0 ? 'TTS_FAILED' : 'ALL_AI_PROVIDERS_UNCONFIGURED',
      status: errors.length > 0 ? 502 : 503,
    });
  }

  async runLiveConnectionTest(): Promise<{
    ok: boolean;
    httpStatus: number;
    latencyMs: number;
    model: string;
    providerUsed?: MultiAiTextProviderId;
    replyPreview?: string;
    providers: ProviderTestResult[];
    diagnostic?: { code: OpenAiDiagnosticCategory; message: string };
  }> {
    const allAdapters: AiProviderAdapter[] = [
      this.geminiAdapter,
      this.huggingFaceAdapter,
      this.openAiAdapter,
    ];
    const configuredAdapters = this.getOrderedAdapters();
    const providerResults: ProviderTestResult[] = [];

    for (const adapter of allAdapters) {
      if (adapter.isConfigured()) {
        providerResults.push(await adapter.runHealthCheck());
      } else {
        providerResults.push({
          providerId: adapter.providerId,
          label: adapter.label,
          tier: adapter.tier,
          configured: false,
          ok: false,
          httpStatus: 503,
          latencyMs: 0,
          model: adapter.getPrimaryModel(),
          diagnostic: {
            code: 'MISSING_API_KEY',
            message:
              adapter.providerId === 'gemini'
                ? 'Set GEMINI_API_KEY (Free Tier) in server Secrets.'
                : adapter.providerId === 'huggingface'
                ? 'Set HF_TOKEN (Free Tier) in server Secrets.'
                : 'Optional: Set OPENAI_API_KEY in server Secrets.',
          },
        });
      }
    }

    const firstPassing = providerResults.find((r) => r.ok);
    if (firstPassing) {
      return {
        ok: true,
        httpStatus: 200,
        latencyMs: firstPassing.latencyMs,
        model: firstPassing.model,
        providerUsed: firstPassing.providerId,
        replyPreview: firstPassing.replyPreview,
        providers: providerResults,
      };
    }

    const firstConfigured = configuredAdapters[0];
    return {
      ok: false,
      httpStatus: 503,
      latencyMs: 0,
      model: firstConfigured ? firstConfigured.getPrimaryModel() : DEFAULT_GEMINI_MODEL,
      providers: providerResults,
      diagnostic: {
        code: configuredAdapters.length === 0 ? 'MISSING_API_KEY' : 'SERVER_ERROR',
        message:
          configuredAdapters.length === 0
            ? 'No cloud AI provider key is configured. Add free GEMINI_API_KEY or HF_TOKEN in server Secrets.'
            : 'Configured AI providers failed live health checks. Inspect per-provider diagnostics below.',
      },
    };
  }

  buildStatusSnapshot(firebaseProjectId: string, firebaseConfigured: boolean) {
    const geminiConfigured = this.geminiAdapter.isConfigured();
    const huggingFaceConfigured = this.huggingFaceAdapter.isConfigured();
    const openAiConfigured = this.openAiAdapter.isConfigured();
    const ordered = this.getOrderedAdapters();
    const primary = ordered[0] || this.geminiAdapter;
    const configured = ordered.length > 0;

    const hasRecentFailure =
      this.state.lastError &&
      (!this.state.lastSuccessAtMs || this.state.lastError.timestampMs > this.state.lastSuccessAtMs);

    const status: 'connected' | 'not_configured' | 'error' = !configured
      ? 'not_configured'
      : hasRecentFailure
      ? 'error'
      : 'connected';

    const activeProviderId = this.lastSuccessProvider || primary.providerId;
    const activeAdapter =
      ordered.find((a) => a.providerId === activeProviderId) || primary;

    return {
      authorized: true,
      provider: configured
        ? `Multi-AI (${ordered.map((a) => a.providerId.toUpperCase()).join(' → ')})`
        : 'Multi-AI Engine (Gemini Free • Hugging Face Free • Optional OpenAI)',
      configured,
      multiAiConfigured: configured,
      openaiConfigured: openAiConfigured,
      geminiConfigured,
      huggingFaceConfigured,
      activeProviderId,
      activeProviderLabel: activeAdapter.label,
      keySource: geminiConfigured
        ? ('GEMINI_API_KEY' as const)
        : huggingFaceConfigured
        ? ('HF_TOKEN' as const)
        : openAiConfigured
        ? ('OPENAI_API_KEY' as const)
        : ('none' as const),
      activeModel: activeAdapter.getPrimaryModel(),
      fastModel: activeAdapter.getFastModel(),
      providers: {
        gemini: {
          configured: geminiConfigured,
          tier: 'free',
          primaryModel: this.geminiAdapter.getPrimaryModel(),
          fastModel: this.geminiAdapter.getFastModel(),
          ttsModel: TTS_GEMINI_MODEL,
        },
        huggingface: {
          configured: huggingFaceConfigured,
          tier: 'free',
          primaryModel: this.huggingFaceAdapter.getPrimaryModel(),
          fallbackModel: this.huggingFaceAdapter.getFastModel(),
        },
        openai: {
          configured: openAiConfigured,
          tier: 'paid',
          primaryModel: this.openAiAdapter.getPrimaryModel(),
          fastModel: this.openAiAdapter.getFastModel(),
        },
      },
      status,
      backendHealthy: true,
      firebaseConfigured,
      firebaseProjectId,
      startupValidation: {
        checkedAt: new Date().toISOString(),
        configured,
        validModelConfig: true,
        configuredModel: activeAdapter.getPrimaryModel(),
        fastModel: activeAdapter.getFastModel(),
        warnings: configured
          ? []
          : ['Add free GEMINI_API_KEY or HF_TOKEN in server Secrets to activate cloud AI answers.'],
      },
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
