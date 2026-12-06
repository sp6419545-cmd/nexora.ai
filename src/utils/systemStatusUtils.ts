export interface AdminDiagnosticEntry {
  id: string;
  timestamp: string;
  route: string;
  code: string;
  status: number;
  model?: string;
  jobId?: string;
  elapsedMs?: number;
  detail: string;
}

export type SubsystemHealthTone = 'healthy' | 'setup_pending' | 'degraded' | 'checking';

export interface SubsystemHealthCard {
  id: 'backend' | 'firestore' | 'auth' | 'openai' | 'image_studio' | 'video_queue';
  name: string;
  tone: SubsystemHealthTone;
  statusLabel: string;
  detail: string;
}

export function formatAdminAuthError(rawCodeOrMessage?: string | null, httpStatus?: number): string {
  const code = String(rawCodeOrMessage || '').trim();
  const upper = code.toUpperCase();

  if (upper === 'MISSING_TOKEN') {
    return 'Admin authentication session is still initializing or signed out. Please sign in and retry.';
  }
  if (upper === 'INVALID_TOKEN' || upper === 'USER_NOT_FOUND') {
    return 'Your admin Firebase ID token expired or could not be verified. Click Refresh Health to renew.';
  }
  if (upper === 'ADMIN_ACCESS_REQUIRED') {
    return 'Super Admin account privileges are required to view this diagnostic panel.';
  }
  if (upper === 'FIREBASE_CONFIG_MISSING') {
    return 'Server Firebase web configuration is missing from firebase-applet-config.json.';
  }
  if (upper === 'AUTH_SERVICE_UNREACHABLE' || httpStatus === 503) {
    return 'Identity verification service is temporarily unreachable. Please retry in a few seconds.';
  }
  if (httpStatus === 401) {
    return 'Session authentication required. Please refresh your sign-in session.';
  }
  if (httpStatus && httpStatus >= 500 && !code) {
    return `Backend status endpoint returned HTTP ${httpStatus}.`;
  }
  if (code.startsWith('{') && code.includes('"error"')) {
    try {
      const parsed = JSON.parse(code);
      if (parsed?.error) {
        return `Firestore access notice: ${String(parsed.error)}`;
      }
    } catch {
      // Fall through to raw string
    }
  }
  return code || 'Unable to retrieve platform health telemetry.';
}

export function formatUptimeDuration(totalSeconds?: number | null): string {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return 'Unavailable';
  }
  const secs = Math.floor(totalSeconds);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) return `${mins}m ${remSecs}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

export function computeSubsystemHealthSummaries(input: {
  loading: boolean;
  backendReachable: boolean;
  firestoreConnected: boolean | null;
  firebaseConfigured: boolean;
  adminAuthenticated: boolean;
  openAiStatus?: 'connected' | 'not_configured' | 'error' | null;
  openAiModel?: string;
  multiAiConfigured?: boolean;
  activeAiProviderLabel?: string;
  activeAiModel?: string;
  geminiConfigured?: boolean;
  huggingFaceConfigured?: boolean;
  imageGenerationEnabled?: boolean;
  imageProviderConfigured?: boolean;
  imageModel?: string;
  videoActiveCount?: number;
  videoMaxConcurrent?: number;
  videoQueuedCount?: number;
  videoDailyLimit?: number;
  aiDisabledPhase1?: boolean;
  offlineIntelligenceActive?: boolean;
}): SubsystemHealthCard[] {
  const backendCard: SubsystemHealthCard = input.loading && !input.backendReachable
    ? {
        id: 'backend',
        name: 'Express API Server',
        tone: 'checking',
        statusLabel: 'Checking...',
        detail: 'Contacting backend server telemetry...',
      }
    : input.backendReachable
    ? {
        id: 'backend',
        name: 'Express API Server',
        tone: 'healthy',
        statusLabel: 'Healthy',
        detail: input.offlineIntelligenceActive
          ? 'API gateway & zero-cost platform endpoints online'
          : input.aiDisabledPhase1
          ? 'API gateway and core platform endpoints online'
          : 'API gateway and SSE streaming routes online',
      }
    : {
        id: 'backend',
        name: 'Express API Server',
        tone: 'degraded',
        statusLabel: 'Unreachable',
        detail: 'Failed to reach /api/admin/naroxa/status',
      };

  const firestoreCard: SubsystemHealthCard =
    input.firestoreConnected === null
      ? {
          id: 'firestore',
          name: 'Cloud Firestore DB',
          tone: 'checking',
          statusLabel: 'Checking...',
          detail: 'Running live server connection probe...',
        }
      : input.firestoreConnected
      ? {
          id: 'firestore',
          name: 'Cloud Firestore DB',
          tone: 'healthy',
          statusLabel: 'Connected',
          detail: 'Live database read/write probe succeeded',
        }
      : {
          id: 'firestore',
          name: 'Cloud Firestore DB',
          tone: 'degraded',
          statusLabel: 'Offline / Blocked',
          detail: 'Live Firestore connectivity probe returned offline',
        };

  const authCard: SubsystemHealthCard = !input.firebaseConfigured
    ? {
        id: 'auth',
        name: 'Firebase Auth Guard',
        tone: 'degraded',
        statusLabel: 'Config Missing',
        detail: 'Server Firebase Web API key unavailable',
      }
    : input.adminAuthenticated
    ? {
        id: 'auth',
        name: 'Firebase Auth Guard',
        tone: 'healthy',
        statusLabel: 'Verified',
        detail: 'Super Admin ID token verified cleanly',
      }
    : {
        id: 'auth',
        name: 'Firebase Auth Guard',
        tone: 'checking',
        statusLabel: 'Sign-In Required',
        detail: 'Waiting for verified Admin session',
      };

  const usingMultiAiFields = typeof input.multiAiConfigured === 'boolean';
  const activeAiName = usingMultiAiFields ? 'Multi-AI Engine' : 'OpenAI Responses Engine';

  const openAiCard: SubsystemHealthCard = input.offlineIntelligenceActive
    ? {
        id: 'openai',
        name: 'NEXORA Intelligence Engine',
        tone: 'healthy',
        statusLabel: 'Active (Offline-First)',
        detail: '10 local modules active (Book Intelligence, 340+ Bank, STEM & Bio solvers — zero external keys)',
      }
    : input.aiDisabledPhase1
    ? {
        id: 'openai',
        name: 'AI Tutor & Reasoning',
        tone: 'setup_pending',
        statusLabel: 'Coming Soon (Phase 2)',
        detail: 'External AI APIs disabled for Phase 1 deployment preparation',
      }
    : usingMultiAiFields
    ? input.multiAiConfigured
      ? {
          id: 'openai',
          name: activeAiName,
          tone: 'healthy',
          statusLabel: 'Connected',
          detail: `${input.activeAiProviderLabel || 'Gemini / Hugging Face'} (${input.activeAiModel || 'gemini-4-hydrogen'}) ready`,
        }
      : {
          id: 'openai',
          name: activeAiName,
          tone: 'setup_pending',
          statusLabel: 'Setup Pending',
          detail: 'Set free GEMINI_API_KEY and/or HF_TOKEN in server environment',
        }
    : !input.openAiStatus
    ? {
        id: 'openai',
        name: activeAiName,
        tone: 'checking',
        statusLabel: 'Checking...',
        detail: 'Inspecting server model status...',
      }
    : input.openAiStatus === 'connected'
    ? {
        id: 'openai',
        name: activeAiName,
        tone: 'healthy',
        statusLabel: 'Connected',
        detail: `Model ${input.openAiModel || 'gpt-4.1-mini'} ready`,
      }
    : input.openAiStatus === 'not_configured'
    ? {
        id: 'openai',
        name: activeAiName,
        tone: 'setup_pending',
        statusLabel: 'Setup Pending',
        detail: 'Set OPENAI_API_KEY in server environment',
      }
    : {
        id: 'openai',
        name: activeAiName,
        tone: 'degraded',
        statusLabel: 'Error',
        detail: 'Latest OpenAI API request reported a failure',
      };

  const imageCard: SubsystemHealthCard = input.offlineIntelligenceActive
    ? {
        id: 'image_studio',
        name: 'NEXORA Image Pro',
        tone: 'healthy',
        statusLabel: 'Ready (Local + OCR)',
        detail: 'Local canvas study card editor, image preview & Tesseract OCR extraction active (cloud diffusion offline)',
      }
    : input.aiDisabledPhase1
    ? {
        id: 'image_studio',
        name: 'Image Studio Engine',
        tone: 'setup_pending',
        statusLabel: 'Coming Soon (Phase 2)',
        detail: 'External AI image generation paused for Phase 1 deployment',
      }
    : input.imageGenerationEnabled === false
      ? {
          id: 'image_studio',
          name: 'Image Studio Engine',
          tone: 'setup_pending',
          statusLabel: 'Paused by Admin',
          detail: 'Generation toggle is currently disabled',
        }
      : input.imageProviderConfigured === false
      ? {
          id: 'image_studio',
          name: 'Image Studio Engine',
          tone: 'setup_pending',
          statusLabel: 'Key Required',
          detail: `Model ${input.imageModel || 'FLUX.1-schnell'} waiting for HF_TOKEN / API key`,
        }
      : {
          id: 'image_studio',
          name: 'Image Studio Engine',
          tone: 'healthy',
          statusLabel: 'Ready',
          detail: `Active model: ${input.imageModel || 'black-forest-labs/FLUX.1-schnell'}`,
        };

  const active = input.videoActiveCount ?? 0;
  const maxC = input.videoMaxConcurrent ?? 2;
  const queued = input.videoQueuedCount ?? 0;
  const limit = input.videoDailyLimit ?? 7;
  const videoCard: SubsystemHealthCard = input.offlineIntelligenceActive
    ? {
        id: 'video_queue',
        name: 'Study Storyboards',
        tone: 'healthy',
        statusLabel: 'Offline Storyboards Ready',
        detail: 'Interactive study storyboards active; external cloud video API not required',
      }
    : input.aiDisabledPhase1
    ? {
        id: 'video_queue',
        name: 'AI Video Queue',
        tone: 'setup_pending',
        statusLabel: 'Coming Soon (Phase 2)',
        detail: 'External AI video generation disabled in Phase 1',
      }
    : {
        id: 'video_queue',
        name: 'AI Video Queue',
        tone: 'healthy',
        statusLabel: queued > 0 ? `${queued} Queued` : 'Idle / Ready',
        detail: `${active}/${maxC} workers active • Quota ${limit}/day`,
      };

  return [backendCard, firestoreCard, authCard, openAiCard, imageCard, videoCard];
}
