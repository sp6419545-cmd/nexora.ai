import { auth } from '../firebase';

const CLIENT_ID_STORAGE_KEY = 'nexora_client_instance_id';
let fallbackEphemeralClientId = '';

export function getOrCreateNexoraClientId(): string {
  if (typeof window === 'undefined') {
    if (!fallbackEphemeralClientId) {
      fallbackEphemeralClientId = `srv_${Math.random().toString(36).slice(2, 12)}`;
    }
    return fallbackEphemeralClientId;
  }
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof window.crypto?.randomUUID === 'function'
        ? window.crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `nx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    if (!fallbackEphemeralClientId) {
      fallbackEphemeralClientId = `nx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    return fallbackEphemeralClientId;
  }
}

/**
 * Returns an Authorization header carrying the signed-in user's current Firebase ID token
 * when available, or an empty object in guest preview mode.
 */
export async function getOptionalFirebaseAuthHeaders(): Promise<Record<string, string>> {
  const clientId = getOrCreateNexoraClientId();
  const baseHeaders: Record<string, string> = {
    'x-nexora-client-id': clientId,
  };
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return baseHeaders;
  }
  try {
    const idToken = await currentUser.getIdToken();
    return idToken
      ? { ...baseHeaders, Authorization: `Bearer ${idToken}` }
      : baseHeaders;
  } catch {
    return baseHeaders;
  }
}

export async function getRequiredFirebaseIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google to use this feature.');
  }
  const idToken = await currentUser.getIdToken();
  if (!idToken) {
    throw new Error('Unable to verify your login session. Please sign in again.');
  }
  return idToken;
}
