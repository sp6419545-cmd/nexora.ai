export type ChatJobStatus = 'processing' | 'completed' | 'cancelled' | 'failed';

export type ChatJobStage =
  | 'queued'
  | 'thinking'
  | 'writing'
  | 'retrying'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type SafeChatErrorCategory =
  | 'cancelled'
  | 'validation'
  | 'service_config'
  | 'rate_limit'
  | 'model_unanswered'
  | 'network'
  | 'server';

export interface SafeChatErrorResult {
  userMessage: string;
  retryable: boolean;
  category: SafeChatErrorCategory;
}

const RAW_LEAK_PATTERNS = [
  /sk-(?:proj-|svcacct-|admin-)?[0-9A-Za-z_-]{10,}/i,
  /AIza[0-9A-Za-z_-]{16,}/i,
  /hf_[0-9A-Za-z]{14,}/i,
  /\b(?:ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|UND_ERR_[A-Z_]+)\b/i,
  /\bHTTP\s*[45]\d{2}\b/i,
  /Settings\s*>\s*Secrets/i,
  /\bAPI_KEY\b|\bOPENAI_API_KEY\b|\bGEMINI_API_KEY\b|\bHF_TOKEN\b/i,
  /<!doctype|<html/i,
  /\bat\s+[A-Za-z0-9_.$]+\s*\([^)]+:\d+:\d+\)/,
  /\b(?:SyntaxError|TypeError|ReferenceError|FetchError)\b/i,
  /Connectivity Notice|Connection Lost|Connectivity Error/i,
];

export function containsTechnicalErrorLeak(text: string): boolean {
  if (!text) return false;
  return RAW_LEAK_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Converts any backend/SDK error code, HTTP status, or exception text into a calm,
 * student-friendly message with zero raw keys, stack traces, or developer hints.
 */
export function toUserSafeChatError(input: {
  code?: string;
  rawMessage?: string;
  status?: number;
  isOffline?: boolean;
}): SafeChatErrorResult {
  const code = (input.code || '').toUpperCase().trim();
  const raw = (input.rawMessage || '').trim();
  const lower = raw.toLowerCase();
  const status = input.status;

  if (code === 'USER_CANCELLED' || code === 'CANCELLED' || lower.includes('user_cancelled')) {
    return {
      userMessage: '',
      retryable: false,
      category: 'cancelled',
    };
  }

  if (
    code === 'EMPTY_PROMPT' ||
    code === 'PROMPT_TOO_LONG' ||
    code === 'ATTACHMENT_TOO_LARGE' ||
    code === 'INVALID_REQUEST' ||
    code === 'OPENAI_INVALID_REQUEST'
  ) {
    const cleanValidation =
      code === 'ATTACHMENT_TOO_LARGE'
        ? 'That file is a bit too large to analyze. Please choose a file under 7.5 MB.'
        : code === 'PROMPT_TOO_LONG'
        ? 'That question is slightly longer than our maximum limit. Please shorten it or split it into two parts.'
        : code === 'EMPTY_PROMPT'
        ? 'Please type a question or attach an image, PDF, or study notes file.'
        : 'That request could not be processed cleanly. Please rephrase your question or attach a standard study file.';
    return {
      userMessage: cleanValidation,
      retryable: false,
      category: 'validation',
    };
  }

  if (
    code === 'ALL_AI_PROVIDERS_UNCONFIGURED' ||
    code === 'GEMINI_API_KEY_MISSING' ||
    code === 'HF_TOKEN_MISSING' ||
    code === 'OPENAI_API_KEY_MISSING' ||
    code === 'MISSING_API_KEY' ||
    code === 'INVALID_API_KEY' ||
    code === 'AI_KEY_INVALID' ||
    code === 'OPENAI_INVALID_API_KEY' ||
    code === 'PERMISSION_DENIED' ||
    code === 'OPENAI_PERMISSION_DENIED' ||
    status === 401 ||
    status === 403 ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('openai_api_key_missing') ||
    lower.includes('gemini_api_key_missing') ||
    lower.includes('all_ai_providers_unconfigured') ||
    lower.includes('unauthorized')
  ) {
    return {
      userMessage:
        'The AI tutor service is not configured or authenticated yet. Local math calculations remain available while the administrator adds a free Gemini or Hugging Face key.',
      retryable: false,
      category: 'service_config',
    };
  }

  if (
    code === 'INSUFFICIENT_CREDITS' ||
    code === 'INSUFFICIENT_QUOTA' ||
    code === 'OPENAI_INSUFFICIENT_CREDITS' ||
    status === 402 ||
    lower.includes('insufficient_quota') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('billing hard limit')
  ) {
    return {
      userMessage:
        'NEXORA AI cloud service is currently paused due to billing limits on the server account. Local math calculations still run instantly.',
      retryable: false,
      category: 'service_config',
    };
  }

  if (
    code === 'RATE_LIMITED' ||
    code === 'OPENAI_RATE_LIMITED' ||
    code === 'AI_RATE_LIMITED' ||
    status === 429 ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return {
      userMessage:
        'NEXORA AI is handling high traffic right now — please wait a few seconds and tap Retry.',
      retryable: true,
      category: 'rate_limit',
    };
  }

  if (
    code === 'AI_EMPTY_RESPONSE' ||
    code === 'AI_INVALID_JSON' ||
    code === 'MODEL_UNAVAILABLE' ||
    code === 'OPENAI_MODEL_UNAVAILABLE'
  ) {
    return {
      userMessage:
        'That response paused before finishing cleanly. Tap Retry and I will answer right away.',
      retryable: true,
      category: 'model_unanswered',
    };
  }

  if (
    code === 'TIMEOUT_ERROR' ||
    code === 'OPENAI_TIMEOUT' ||
    code === 'AI_TIMEOUT' ||
    status === 504 ||
    lower.includes('timed out') ||
    lower.includes('timeout')
  ) {
    return {
      userMessage:
        'This question took longer than our processing window before finishing cleanly. Please tap Retry or break it into smaller steps.',
      retryable: true,
      category: 'server',
    };
  }

  if (
    input.isOffline ||
    code === 'NETWORK_ERROR' ||
    code === 'NETWORK_UNREACHABLE' ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('econn') ||
    lower.includes('socket')
  ) {
    return {
      userMessage:
        "We couldn't complete that response because the network connection was interrupted. Please tap Retry once connected.",
      retryable: true,
      category: 'network',
    };
  }

  if (code === 'JOB_NOT_FOUND') {
    return {
      userMessage:
        'Your study session refreshed before that answer finished. Please tap Retry to send your question again.',
      retryable: true,
      category: 'server',
    };
  }

  return {
    userMessage:
      "I couldn't complete a reliable answer for that request right now. Please try again in a moment.",
    retryable: true,
    category: 'server',
  };
}

/**
 * Determines whether an upstream OpenAI SDK / HTTP failure is transient and safe to retry automatically.
 * NEVER retries invalid API key (401), bad requests (400), permissions (403), or insufficient credits.
 */
export function isRetryableUpstreamError(
  error: { status?: number; code?: string; name?: string; message?: string; type?: string } | null | undefined
): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  const code = (error.code || '').toUpperCase();
  const type = (error.type || '').toLowerCase();
  const status = error.status;

  if (
    code === 'USER_CANCELLED' ||
    code === 'OPENAI_API_KEY_MISSING' ||
    code === 'MISSING_API_KEY' ||
    code === 'INVALID_API_KEY' ||
    code === 'OPENAI_INVALID_API_KEY' ||
    code === 'INSUFFICIENT_CREDITS' ||
    code === 'INSUFFICIENT_QUOTA' ||
    code === 'PERMISSION_DENIED' ||
    code === 'INVALID_REQUEST' ||
    type === 'insufficient_quota' ||
    type === 'invalid_request_error' ||
    msg.includes('user_cancelled') ||
    msg.includes('incorrect api key') ||
    msg.includes('invalid_api_key') ||
    msg.includes('insufficient_quota') ||
    msg.includes('exceeded your current quota') ||
    status === 400 ||
    status === 401 ||
    status === 402 ||
    status === 403
  ) {
    return false;
  }

  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 408 ||
    code === 'AI_EMPTY_RESPONSE' ||
    code === 'RATE_LIMITED' ||
    code === 'TIMEOUT_ERROR' ||
    code === 'NETWORK_ERROR' ||
    error.name === 'APIConnectionError' ||
    error.name === 'APIConnectionTimeoutError' ||
    msg.includes('rate limit') ||
    msg.includes('overloaded') ||
    msg.includes('unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('eai_again') ||
    msg.includes('socket hang up') ||
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('timed out')
  ) {
    return true;
  }

  return false;
}

export function computeRetryDelayMs(
  attemptIndex: number,
  baseDelayMs: number = 1200,
  maxDelayMs: number = 12000,
  jitterFactor: number = 0.15
): number {
  const safeAttempt = Math.max(0, Math.floor(attemptIndex));
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, safeAttempt));
  const clampedJitter = Math.max(0, Math.min(0.5, jitterFactor));
  const jitterOffset = exp * clampedJitter * (Math.random() * 2 - 1);
  return Math.max(250, Math.round(exp + jitterOffset));
}

export function formatElapsedThinkingTime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function getThinkingStageLabel(
  elapsedMs: number,
  stage: ChatJobStage = 'thinking',
  hasPartialText: boolean = false
): string {
  if (hasPartialText || stage === 'writing') {
    return 'Writing your step-by-step response...';
  }
  if (stage === 'retrying') {
    return 'Retrying transient upstream interruption...';
  }
  const sec = Math.max(0, Math.floor(elapsedMs / 1000));
  if (sec < 10) {
    return 'NEXORA AI is analyzing your request...';
  }
  if (sec < 35) {
    return 'Thinking carefully through the concepts and steps...';
  }
  if (sec < 90) {
    return 'Working through a deeper calculation — please wait...';
  }
  return 'Still verifying this detailed answer...';
}

export function getPollDelayMs(elapsedMs: number, consecutiveTransientErrors: number): number {
  if (consecutiveTransientErrors > 0) {
    return Math.min(8000, 1200 * Math.pow(1.5, Math.min(5, consecutiveTransientErrors - 1)));
  }
  if (elapsedMs < 8000) return 650;
  if (elapsedMs < 30000) return 1100;
  if (elapsedMs < 120000) return 1800;
  return 2500;
}

export function shouldGiveUpPolling(
  consecutiveNetworkFailures: number,
  maxConsecutiveFailures: number = 45
): boolean {
  return consecutiveNetworkFailures >= maxConsecutiveFailures;
}

export function extractFollowUpQuestions(replyText: string): string[] {
  const followUps: string[] = [];
  if (!replyText) return followUps;
  const followUpMatch = replyText.match(/💡\s*\*{0,2}Follow-up Questions:?\*{0,2}\s*([\s\S]+)$/i);
  if (followUpMatch) {
    const lines = followUpMatch[1].split('\n').filter((l: string) => l.trim().length > 0);
    for (const line of lines) {
      const cleaned = line.replace(/^[-*•\d.]+\s*/, '').replace(/\*\*/g, '').trim();
      if (cleaned && cleaned.length > 5) {
        followUps.push(cleaned);
      }
    }
  }
  return followUps.slice(0, 3);
}

export function createClientRequestId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `chat_${Date.now()}_${rand}`;
}

export interface ParsedSseFrame {
  event: string;
  payload: any;
}

/**
 * Incrementally parses SSE event blocks from a buffered text stream.
 * Pass `flush = true` when the reader finishes so a trailing event without trailing `\n\n` is never dropped.
 */
export function consumeSseBuffer(
  buffer: string,
  flush: boolean = false
): { remainingBuffer: string; events: ParsedSseFrame[] } {
  const events: ParsedSseFrame[] = [];
  const rawBlocks = buffer.split(/\r?\n\r?\n/);
  const remainingBuffer = flush ? '' : rawBlocks.pop() ?? '';

  for (const block of rawBlocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;

    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const rawLine of lines) {
      if (rawLine.startsWith(':')) continue; // Keepalive comment
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim() || 'message';
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trim());
      }
    }

    if (dataLines.length === 0) continue;
    const rawData = dataLines.join('\n');
    try {
      const payload = JSON.parse(rawData);
      events.push({ event: eventName, payload });
    } catch {
      // Ignore malformed/incomplete JSON frame
    }
  }

  return { remainingBuffer, events };
}
