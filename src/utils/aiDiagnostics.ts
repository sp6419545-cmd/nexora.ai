export type OpenAiDiagnosticCategory =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'INSUFFICIENT_CREDITS'
  | 'RATE_LIMITED'
  | 'MODEL_UNAVAILABLE'
  | 'PERMISSION_DENIED'
  | 'INVALID_REQUEST'
  | 'TIMEOUT_ERROR'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

export interface ClassifiedOpenAiError {
  category: OpenAiDiagnosticCategory;
  httpStatus: number;
  retryable: boolean;
  adminSummary: string;
  userMessage: string;
}

export function redactSecretStrings(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/sk-(?:proj-|svcacct-|admin-)?[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/hf_[0-9A-Za-z]{16,}/g, '[REDACTED_HF_TOKEN]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 320);
}

export function classifyOpenAiError(input: {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
  type?: string;
}): ClassifiedOpenAiError {
  const code = String(input.code || '').toUpperCase().trim();
  const type = String(input.type || '').toLowerCase().trim();
  const msg = String(input.message || '').trim();
  const lower = msg.toLowerCase();
  const status = input.status;

  if (
    code === 'ALL_AI_PROVIDERS_UNCONFIGURED' ||
    code === 'GEMINI_API_KEY_MISSING' ||
    code === 'HF_TOKEN_MISSING' ||
    code === 'OPENAI_API_KEY_MISSING' ||
    code === 'MISSING_API_KEY' ||
    lower.includes('all_ai_providers_unconfigured') ||
    lower.includes('gemini_api_key_missing') ||
    lower.includes('openai_api_key_missing') ||
    lower.includes('missing openai_api_key')
  ) {
    return {
      category: 'MISSING_API_KEY',
      httpStatus: 503,
      retryable: false,
      adminSummary:
        'No server AI key is configured yet. Add free-tier GEMINI_API_KEY (primary) and/or HF_TOKEN (fallback) in server Secrets.',
      userMessage: 'NEXORA AI service is not configured yet. Please contact the administrator.',
    };
  }

  if (
    code === 'INVALID_API_KEY' ||
    code === 'AI_KEY_INVALID' ||
    code === 'OPENAI_INVALID_API_KEY' ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    status === 401
  ) {
    return {
      category: 'INVALID_API_KEY',
      httpStatus: 401,
      retryable: false,
      adminSummary: 'Configured server AI API key was rejected by upstream provider (401 Unauthorized).',
      userMessage: 'AI authentication is currently unavailable. Please contact the administrator.',
    };
  }

  if (
    code === 'INSUFFICIENT_CREDITS' ||
    code === 'INSUFFICIENT_QUOTA' ||
    code === 'OPENAI_INSUFFICIENT_CREDITS' ||
    type === 'insufficient_quota' ||
    lower.includes('insufficient_quota') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('billing hard limit') ||
    lower.includes('billing_not_active') ||
    lower.includes('paid api key required')
  ) {
    return {
      category: 'INSUFFICIENT_CREDITS',
      httpStatus: 402,
      retryable: false,
      adminSummary: 'Upstream AI provider reported exhausted quota or paid billing requirement.',
      userMessage: 'NEXORA AI cloud capacity is temporarily paused due to provider quota limits.',
    };
  }

  if (
    code === 'PERMISSION_DENIED' ||
    code === 'OPENAI_PERMISSION_DENIED' ||
    status === 403 ||
    lower.includes('country, region, or territory not supported') ||
    lower.includes('permission')
  ) {
    return {
      category: 'PERMISSION_DENIED',
      httpStatus: 403,
      retryable: false,
      adminSummary: 'OpenAI API declined the request due to account/project permissions (403).',
      userMessage: 'The AI service declined this request due to project permissions.',
    };
  }

  if (
    code === 'MODEL_UNAVAILABLE' ||
    code === 'OPENAI_MODEL_UNAVAILABLE' ||
    lower.includes('model_not_found') ||
    lower.includes('does not exist') ||
    lower.includes('model not found') ||
    status === 404
  ) {
    return {
      category: 'MODEL_UNAVAILABLE',
      httpStatus: 502,
      retryable: true,
      adminSummary: 'Configured OPENAI_MODEL is unavailable or unsupported for this project (404).',
      userMessage: 'The selected AI model is temporarily unavailable. Switching to a backup model.',
    };
  }

  if (
    code === 'INVALID_REQUEST' ||
    code === 'OPENAI_INVALID_REQUEST' ||
    type === 'invalid_request_error' ||
    status === 400
  ) {
    return {
      category: 'INVALID_REQUEST',
      httpStatus: 400,
      retryable: false,
      adminSummary: redactSecretStrings(msg) || 'OpenAI Responses API rejected request parameters (400).',
      userMessage: 'That request format could not be processed. Please rephrase your question or use a smaller file.',
    };
  }

  if (
    code === 'RATE_LIMITED' ||
    code === 'OPENAI_RATE_LIMITED' ||
    type === 'rate_limit_error' ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    status === 429
  ) {
    return {
      category: 'RATE_LIMITED',
      httpStatus: 429,
      retryable: true,
      adminSummary: 'OpenAI API rate limit reached (429). Transient throttling active.',
      userMessage: 'NEXORA AI is busy for a moment. Please wait a few seconds and tap Retry.',
    };
  }

  if (
    code === 'TIMEOUT_ERROR' ||
    code === 'OPENAI_TIMEOUT' ||
    input.name === 'APIConnectionTimeoutError' ||
    input.name === 'AbortError' ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    status === 504 ||
    status === 408
  ) {
    return {
      category: 'TIMEOUT_ERROR',
      httpStatus: 504,
      retryable: true,
      adminSummary: 'OpenAI Responses API request exceeded the server timeout window.',
      userMessage: 'That AI request took too long to complete. Please tap Retry or simplify your prompt.',
    };
  }

  if (
    code === 'NETWORK_ERROR' ||
    input.name === 'APIConnectionError' ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('network')
  ) {
    return {
      category: 'NETWORK_ERROR',
      httpStatus: 503,
      retryable: true,
      adminSummary: 'Temporary network connectivity error reaching OpenAI API.',
      userMessage: 'Temporary network interruption reaching NEXORA AI. Please tap Retry.',
    };
  }

  return {
    category: 'SERVER_ERROR',
    httpStatus: typeof status === 'number' && status >= 500 ? status : 500,
    retryable: true,
    adminSummary: redactSecretStrings(msg) || 'Unexpected upstream OpenAI API server error.',
    userMessage: "I couldn't complete that answer right now. Please try again in a moment.",
  };
}

export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly hits = new Map<string, number[]>();

  constructor(maxRequests: number = 45, windowMs: number = 60_000) {
    this.maxRequests = Math.max(1, Math.floor(maxRequests));
    this.windowMs = Math.max(1000, Math.floor(windowMs));
  }

  check(key: string, nowMs: number = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
  } {
    const cleanKey = (key || 'anonymous').trim().slice(0, 140);
    const cutoff = nowMs - this.windowMs;
    const prev = (this.hits.get(cleanKey) || []).filter((ts) => ts > cutoff);

    if (prev.length >= this.maxRequests) {
      const oldest = prev[0] || nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(cleanKey, prev);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    prev.push(nowMs);
    this.hits.set(cleanKey, prev);
    if (this.hits.size > 1500) {
      for (const [k, list] of this.hits.entries()) {
        if (!list.some((ts) => ts > cutoff)) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - prev.length),
      retryAfterSec: 0,
    };
  }
}
