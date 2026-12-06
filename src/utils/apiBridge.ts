export const DEFAULT_PRODUCTION_BACKEND_URL =
  'https://ais-pre-cnen3iqbj4nprju7er3qlt-978898831848.asia-southeast1.run.app';

export function normalizeBaseUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function isNativeCapacitorOrigin(
  currentOrigin: string,
  hasCapacitorNativePlatform: boolean
): boolean {
  if (hasCapacitorNativePlatform) return true;
  const lower = (currentOrigin || '').toLowerCase();
  return lower.startsWith('capacitor://') || lower.startsWith('ionic://');
}

export function resolveBackendApiUrl(
  inputUrl: string,
  options: {
    configuredBaseUrl?: string | null;
    currentOrigin?: string;
    isNativeCapacitor?: boolean;
  } = {}
): string {
  if (!inputUrl.startsWith('/api')) {
    return inputUrl;
  }

  const useNativeBridge = isNativeCapacitorOrigin(
    options.currentOrigin || '',
    Boolean(options.isNativeCapacitor)
  );
  if (!useNativeBridge) {
    return inputUrl;
  }

  const base =
    normalizeBaseUrl(options.configuredBaseUrl) || DEFAULT_PRODUCTION_BACKEND_URL;
  return `${base}${inputUrl}`;
}

let fetchBridgeInstalled = false;

export function installCapacitorApiFetchBridge(): void {
  if (typeof window === 'undefined' || fetchBridgeInstalled) return;
  const cap = (window as any).Capacitor;
  const isNative =
    typeof cap?.isNativePlatform === 'function'
      ? Boolean(cap.isNativePlatform())
      : isNativeCapacitorOrigin(window.location.origin, false);

  if (!isNative) return;
  fetchBridgeInstalled = true;

  const envBase =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL
      ? String((import.meta as any).env.VITE_API_BASE_URL)
      : '';
  let savedBase = '';
  try {
    savedBase = window.localStorage.getItem('nexora_api_base_url') || '';
  } catch {
    savedBase = '';
  }
  const configuredBaseUrl = normalizeBaseUrl(savedBase) || normalizeBaseUrl(envBase);

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string' && input.startsWith('/api')) {
      const target = resolveBackendApiUrl(input, {
        configuredBaseUrl,
        currentOrigin: window.location.origin,
        isNativeCapacitor: true,
      });
      return originalFetch(target, init);
    }
    return originalFetch(input, init);
  };
}
