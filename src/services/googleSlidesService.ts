import {
  auth,
  GoogleAuthProvider,
  signInWithPopup,
} from '../firebase';
import { runGeminiWorkspaceToolClient } from './geminiAiService';
import {
  buildAppendSlideBatchRequests,
  buildCreateDeckBatchRequests,
  buildDrivePresentationSearchQuery,
  buildGoogleSlidesEditUrl,
  buildReplaceAllTextRequest,
  GOOGLE_WORKSPACE_SCOPES,
  normalizeGoogleWorkspaceError,
  parseSlideOutlineFromMarkdown,
  parseSlidesPresentationToSummary,
  type DrivePresentationSummary,
  type ParsedGooglePresentation,
  type SlideDraftItem,
} from '../utils/googleSlidesUtils';

export interface WorkspaceAuthState {
  connected: boolean;
  accountEmail: string | null;
  accountName: string | null;
  uid: string | null;
}

export class GoogleWorkspaceApiError extends Error {
  status: number;
  needsAuth: boolean;
  isQuotaOrRateLimit: boolean;

  constructor(params: {
    status: number;
    message: string;
    needsAuth?: boolean;
    isQuotaOrRateLimit?: boolean;
  }) {
    super(params.message);
    this.name = 'GoogleWorkspaceApiError';
    this.status = params.status;
    this.needsAuth = Boolean(params.needsAuth);
    this.isQuotaOrRateLimit = Boolean(params.isQuotaOrRateLimit);
  }
}

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceUid: string | null = null;
let cachedWorkspaceEmail: string | null = null;
let cachedWorkspaceName: string | null = null;

const authListeners = new Set<(state: WorkspaceAuthState) => void>();

function notifyAuthListeners(): void {
  const snapshot = getWorkspaceAuthState();
  authListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore listener errors
    }
  });
}

export function getWorkspaceAuthState(): WorkspaceAuthState {
  return {
    connected: Boolean(cachedWorkspaceAccessToken),
    accountEmail: cachedWorkspaceEmail,
    accountName: cachedWorkspaceName,
    uid: cachedWorkspaceUid,
  };
}

export function subscribeWorkspaceAuth(
  listener: (state: WorkspaceAuthState) => void
): () => void {
  authListeners.add(listener);
  listener(getWorkspaceAuthState());
  return () => {
    authListeners.delete(listener);
  };
}

export function clearWorkspaceAccessToken(): void {
  if (
    cachedWorkspaceAccessToken === null &&
    cachedWorkspaceUid === null &&
    cachedWorkspaceEmail === null
  ) {
    return;
  }
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceUid = null;
  cachedWorkspaceEmail = null;
  cachedWorkspaceName = null;
  notifyAuthListeners();
}

export function syncWorkspaceTokenWithFirebaseUser(uid: string | null): void {
  if (!uid || (cachedWorkspaceUid && cachedWorkspaceUid !== uid)) {
    clearWorkspaceAccessToken();
  }
}

export function createWorkspaceGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach((scope) => {
    provider.addScope(scope);
  });
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

export async function connectGoogleSlidesWorkspace(): Promise<WorkspaceAuthState> {
  const provider = createWorkspaceGoogleProvider();
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken || null;

  if (!accessToken) {
    throw new GoogleWorkspaceApiError({
      status: 401,
      message:
        'Google did not return a Workspace OAuth access token. Please allow Google Slides and Drive permissions and try again.',
      needsAuth: true,
    });
  }

  cachedWorkspaceAccessToken = accessToken;
  cachedWorkspaceUid = result.user?.uid || null;
  cachedWorkspaceEmail = result.user?.email || null;
  cachedWorkspaceName = result.user?.displayName || null;
  notifyAuthListeners();

  return getWorkspaceAuthState();
}

function requireInMemoryAccessToken(): string {
  if (!cachedWorkspaceAccessToken) {
    throw new GoogleWorkspaceApiError({
      status: 401,
      message: 'Connect your Google account first to access Google Slides and Drive.',
      needsAuth: true,
    });
  }
  return cachedWorkspaceAccessToken;
}

async function googleWorkspaceFetch<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const accessToken = requireInMemoryAccessToken();
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(url, {
    ...init,
    headers,
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const normalized = normalizeGoogleWorkspaceError(resp.status, payload);
    if (normalized.needsAuth) {
      clearWorkspaceAccessToken();
    }
    throw new GoogleWorkspaceApiError(normalized);
  }

  return payload as T;
}

export async function listGooglePresentations(
  searchText?: string
): Promise<DrivePresentationSummary[]> {
  const q = buildDrivePresentationSearchQuery(searchText);
  const params = new URLSearchParams({
    q,
    orderBy: 'modifiedTime desc',
    pageSize: '24',
    fields: 'files(id,name,modifiedTime,webViewLink,thumbnailLink,owners(displayName))',
  });

  const data = await googleWorkspaceFetch<{ files?: any[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`
  );

  return (Array.isArray(data.files) ? data.files : []).map((file) => ({
    id: String(file.id || ''),
    name: String(file.name || 'Untitled Presentation'),
    modifiedTime: String(file.modifiedTime || ''),
    webViewLink: String(file.webViewLink || buildGoogleSlidesEditUrl(String(file.id || ''))),
    thumbnailLink: file.thumbnailLink ? String(file.thumbnailLink) : undefined,
    ownerName: file.owners?.[0]?.displayName
      ? String(file.owners[0].displayName)
      : undefined,
  }));
}

export async function getGooglePresentationDetail(
  presentationId: string
): Promise<ParsedGooglePresentation> {
  const safeId = encodeURIComponent(presentationId.trim());
  const raw = await googleWorkspaceFetch<any>(
    `https://slides.googleapis.com/v1/presentations/${safeId}`
  );
  return parseSlidesPresentationToSummary(raw);
}

export async function createGoogleStudyPresentation(params: {
  title: string;
  subtitle?: string;
  slides: SlideDraftItem[];
}): Promise<ParsedGooglePresentation> {
  const deckTitle = params.title.trim() || 'NEXORA Study Deck';
  const created = await googleWorkspaceFetch<any>(
    'https://slides.googleapis.com/v1/presentations',
    {
      method: 'POST',
      body: JSON.stringify({ title: deckTitle }),
    }
  );

  const presentationId = String(created?.presentationId || '');
  if (!presentationId) {
    throw new GoogleWorkspaceApiError({
      status: 500,
      message: 'Google Slides created a response without a presentation ID.',
    });
  }

  const requests = buildCreateDeckBatchRequests({
    initialPresentation: created,
    deckTitle,
    subtitle: params.subtitle,
    slides: params.slides,
  });

  if (requests.length > 0) {
    await googleWorkspaceFetch<any>(
      `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  return getGooglePresentationDetail(presentationId);
}

export async function appendSlideToGooglePresentation(params: {
  presentationId: string;
  slide: SlideDraftItem;
  insertionIndex?: number;
}): Promise<ParsedGooglePresentation> {
  const { requests } = buildAppendSlideBatchRequests({
    slide: params.slide,
    insertionIndex: params.insertionIndex,
  });

  await googleWorkspaceFetch<any>(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(
      params.presentationId
    )}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }
  );

  return getGooglePresentationDetail(params.presentationId);
}

export async function replaceTextInGooglePresentation(params: {
  presentationId: string;
  findText: string;
  replaceText: string;
  matchCase?: boolean;
}): Promise<{ occurrencesChanged: number; presentation: ParsedGooglePresentation }> {
  const resp = await googleWorkspaceFetch<any>(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(
      params.presentationId
    )}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          buildReplaceAllTextRequest(
            params.findText,
            params.replaceText,
            Boolean(params.matchCase)
          ),
        ],
      }),
    }
  );

  const changed = Number(resp?.replies?.[0]?.replaceAllText?.occurrencesChanged || 0);
  const presentation = await getGooglePresentationDetail(params.presentationId);
  return { occurrencesChanged: changed, presentation };
}

export async function trashGooglePresentationFile(presentationId: string): Promise<void> {
  await googleWorkspaceFetch<any>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(presentationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ trashed: true }),
    }
  );
}

export async function generateAiStudySlideOutline(params: {
  topic: string;
  subjectId?: string;
  classLevel?: string;
  sourceNotes?: string;
  slideCount?: number;
}): Promise<{ slides: SlideDraftItem[]; model: string }> {
  const slideCount = Math.min(10, Math.max(3, params.slideCount || 5));
  const prompt = [
    `Create a clean ${slideCount}-slide presentation outline about "${params.topic.trim()}".`,
    `Format strictly using Markdown headings "## Slide 1: <Title>", "## Slide 2: <Title>", etc.`,
    `Under each heading, list 3 to 4 concise bullet points ("- ...") suitable for presentation slides.`,
    `Include formulas or key exam facts clearly where relevant.`,
  ].join('\n');

  const res = await runGeminiWorkspaceToolClient({
    toolId: 'notes_generator',
    subjectId: params.subjectId || 'physics',
    classLevel: params.classLevel || '8',
    board: 'ICSE',
    prompt,
    sourceText: params.sourceNotes?.trim() || undefined,
  });

  const slides = parseSlideOutlineFromMarkdown(params.topic, res.markdown || '');
  return { slides, model: res.model };
}
