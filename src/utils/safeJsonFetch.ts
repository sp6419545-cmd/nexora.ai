export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: T | null;
  errorMessage?: string;
}

/**
 * Safely parses a Fetch Response that is expected to be JSON.
 * Prevents `SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON`
 * when a proxy, CDN, or SPA fallback returns HTML instead of JSON.
 */
export async function parseJsonResponseSafe<T = Record<string, unknown>>(
  response: Pick<Response, 'ok' | 'status' | 'headers' | 'text'>
): Promise<SafeJsonResult<T>> {
  const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
  let rawText = '';

  try {
    rawText = await response.text();
  } catch {
    return {
      ok: false,
      status: response.status,
      isJson: false,
      data: null,
      errorMessage: 'Failed to read response body from the server.',
    };
  }

  const trimmed = rawText.trim();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html');

  if (looksLikeHtml) {
    return {
      ok: false,
      status: response.status,
      isJson: false,
      data: null,
      errorMessage:
        'Received HTML instead of JSON from the API endpoint. Ensure the backend API server is running.',
    };
  }

  if (!trimmed) {
    return {
      ok: response.ok,
      status: response.status,
      isJson: false,
      data: null,
      errorMessage: response.ok ? undefined : `Server returned empty response (HTTP ${response.status}).`,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      ok: response.ok,
      status: response.status,
      isJson: true,
      data: parsed,
    };
  } catch {
    return {
      ok: false,
      status: response.status,
      isJson: false,
      data: null,
      errorMessage: `Server returned an invalid JSON response (HTTP ${response.status}).`,
    };
  }
}
