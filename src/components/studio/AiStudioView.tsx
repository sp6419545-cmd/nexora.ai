import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Video,
  Sparkles,
  Download,
  Copy,
  Check,
  RefreshCw,
  Film,
  Trash2,
  Volume2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Play,
  Wand2,
  Crop,
  RotateCw,
  RotateCcw,
  Sliders,
  Image as ImageIcon,
  X,
  Users,
  History,
  Hourglass,
} from 'lucide-react';
import { auth } from '../../firebase';
import { useApp } from '../../context/AppContext';
import { getOptionalFirebaseAuthHeaders } from '../../services/authHeaders';
import {
  AiStudioLanguage,
  AiStudioLength,
  AiStudioQuality,
  AiStudioScene,
  AiStudioVideoRecord,
  AiStudioVoice,
} from '../../types';
import {
  STUDIO_LANGUAGE_OPTIONS,
  STUDIO_LENGTH_PRESETS,
  STUDIO_QUALITY_PRESETS,
  STUDIO_TOPIC_PRESETS,
  STUDIO_VOICES,
  computeTotalSceneDuration,
  normalizeStudioScenes,
} from '../../utils/studioUtils';
import {
  deleteStudioVideoBlob,
  loadStudioVideoBlob,
  saveStudioVideoBlob,
} from '../../utils/studioBlobStore';
import { renderExplainerVideoWebm, SceneAudioClip } from '../../utils/studioVideoRenderer';
import {
  deleteStudioVideoRecord,
  saveStudioVideoRecord,
  subscribeStudioVideos,
} from '../../services/studioService';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';

type GenerationStage =
  | 'idle'
  | 'queued'
  | 'planning'
  | 'voicing'
  | 'rendering'
  | 'saving'
  | 'ready'
  | 'error';

interface ServerVideoJobView {
  id: string;
  userId: string;
  topic: string;
  language: string;
  length: string;
  voice: string;
  quality: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  stageMessage: string;
  queuePosition: number;
  estimatedWaitSec: number;
  errorMessage?: string;
  errorCode?: string;
  retryCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  result?: {
    title: string;
    summary: string;
    scenes: any[];
    audioClips: Array<{ sceneNumber: number; audioDataUrl?: string }>;
    warningNote?: string;
  };
}

interface StudioQuotaInfo {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  activeCount: number;
  maxConcurrent: number;
  queuedCount: number;
}

function normalizeStudioQuota(
  rawQuota: any,
  rawQueue?: any,
  prev?: StudioQuotaInfo
): StudioQuotaInfo {
  const dailyLimit = Number(
    rawQuota?.dailyLimit ?? rawQueue?.dailyLimit ?? prev?.dailyLimit ?? 7
  );
  const usedToday = Number(rawQuota?.usedToday ?? prev?.usedToday ?? 0);
  const remainingToday = Number(
    rawQuota?.remainingToday ?? Math.max(0, dailyLimit - usedToday)
  );
  const activeCount = Number(
    rawQuota?.activeCount ??
      rawQuota?.activeJobsCount ??
      rawQueue?.activeCount ??
      prev?.activeCount ??
      0
  );
  const maxConcurrent = Number(
    rawQuota?.maxConcurrent ??
      rawQuota?.maxConcurrentJobs ??
      rawQueue?.maxConcurrent ??
      prev?.maxConcurrent ??
      2
  );
  const queuedCount = Number(
    rawQuota?.queuedCount ??
      rawQuota?.queuedJobsCount ??
      rawQueue?.queuedCount ??
      prev?.queuedCount ??
      0
  );
  return {
    dailyLimit,
    usedToday,
    remainingToday,
    activeCount,
    maxConcurrent,
    queuedCount,
  };
}

type StudioCropAspect = 'original' | '1:1' | '4:3' | '16:9';
type StudioFilterPreset = 'none' | 'contrast' | 'grayscale' | 'sepia' | 'warm' | 'blueprint';

const CROP_DIMENSIONS: Record<StudioCropAspect, { w: number; h: number; label: string }> = {
  original: { w: 540, h: 720, label: '3:4 Portrait' },
  '1:1': { w: 600, h: 600, label: '1:1 Square' },
  '4:3': { w: 640, h: 480, label: '4:3 Slide' },
  '16:9': { w: 640, h: 360, label: '16:9 Banner' },
};

const FILTER_CSS_MAP: Record<StudioFilterPreset, { label: string; filter: string }> = {
  none: { label: 'Original', filter: 'none' },
  contrast: { label: 'High Contrast', filter: 'contrast(1.28) saturate(1.18)' },
  grayscale: { label: 'Mono Ink', filter: 'grayscale(1) contrast(1.15)' },
  sepia: { label: 'Vintage Paper', filter: 'sepia(0.75) contrast(1.06)' },
  warm: { label: 'Warm Glow', filter: 'saturate(1.25) brightness(1.04) hue-rotate(-8deg)' },
  blueprint: { label: 'Cool Blueprint', filter: 'sepia(0.4) hue-rotate(175deg) saturate(1.75) contrast(1.14)' },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function createStudyVisualSourceCanvas(params: {
  title: string;
  heading: string;
  narration: string;
  formula?: string;
  visualPrompt?: string;
  sceneNumber: number;
}): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = 540;
  off.height = 720;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const grad = ctx.createLinearGradient(0, 0, 540, 720);
  grad.addColorStop(0, '#090d24');
  grad.addColorStop(0.55, '#191446');
  grad.addColorStop(1, '#2d124e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 540, 720);

  // Subtle technical grid
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = 36; gx < 540; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 720);
    ctx.stroke();
  }
  for (let gy = 36; gy < 720; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(540, gy);
    ctx.stroke();
  }

  // Top badge
  ctx.fillStyle = 'rgba(99, 102, 241, 0.25)';
  ctx.fillRect(36, 36, 220, 32);
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.6)';
  ctx.strokeRect(36, 36, 220, 32);
  ctx.fillStyle = '#c7d2fe';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`NEXORA VISUAL • SCENE ${params.sceneNumber}`, 48, 57);

  // Concept Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  const titleLines = wrapCanvasText(ctx, params.title, 468).slice(0, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, 36, 114 + i * 32));

  // Decorative Physics/STEM Vector Emblem
  ctx.save();
  ctx.translate(270, 285);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 120, 44, Math.PI / 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#c084fc';
  ctx.beginPath();
  ctx.ellipse(0, 0, 120, 44, -Math.PI / 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Heading
  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 18px sans-serif';
  const headLines = wrapCanvasText(ctx, params.heading, 468).slice(0, 2);
  headLines.forEach((l, i) => ctx.fillText(l, 36, 405 + i * 24));

  // Formula box
  let yCursor = 468;
  if (params.formula) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.fillRect(36, yCursor - 24, 468, 44);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.strokeRect(36, yCursor - 24, 468, 44);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(params.formula.slice(0, 44), 50, yCursor + 4);
    yCursor += 52;
  }

  // Narration summary
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '15px sans-serif';
  const bodyLines = wrapCanvasText(ctx, params.narration, 468).slice(0, 5);
  bodyLines.forEach((l, i) => ctx.fillText(l, 36, yCursor + i * 23));

  // Visual prompt caption footer
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(36, 628, 468, 56);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px sans-serif';
  const promptLines = wrapCanvasText(
    ctx,
    params.visualPrompt || 'Generated with NEXORA Multi-AI Studio',
    444
  ).slice(0, 2);
  promptLines.forEach((l, i) => ctx.fillText(l, 48, 650 + i * 17));

  return off;
}

export const AiStudioView: React.FC = () => {
  const { user, isAuthenticated, setActiveView } = useApp();

  const [topic, setTopic] = useState<string>('Why does a rocket fly in a particular direction?');
  const [language, setLanguage] = useState<AiStudioLanguage>('en');
  const [length, setLength] = useState<AiStudioLength>('standard');
  const [voice, setVoice] = useState<AiStudioVoice>('Kore');
  const [quality, setQuality] = useState<AiStudioQuality>('720p');
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(true);
  const [followUpTweak, setFollowUpTweak] = useState<string>('');
  const [regeneratingSceneNum, setRegeneratingSceneNum] = useState<number | null>(null);
  const [previewingAudioScene, setPreviewingAudioScene] = useState<number | null>(null);

  const [stage, setStage] = useState<GenerationStage>('idle');
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeRecord, setActiveRecord] = useState<AiStudioVideoRecord | null>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [savedVideos, setSavedVideos] = useState<AiStudioVideoRecord[]>([]);

  // Multi-user video queue & history state
  const [quotaInfo, setQuotaInfo] = useState<StudioQuotaInfo>({
    dailyLimit: 7,
    usedToday: 0,
    remainingToday: 7,
    activeCount: 0,
    maxConcurrent: 2,
    queuedCount: 0,
  });
  const [jobHistory, setJobHistory] = useState<ServerVideoJobView[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeQueuePosition, setActiveQueuePosition] = useState<number>(0);
  const [activeEstimatedWaitSec, setActiveEstimatedWaitSec] = useState<number>(0);
  const renderedJobIdsRef = useRef<Set<string>>(new Set());
  const clientIdRef = useRef<string>('');

  const getStudioHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (!clientIdRef.current && typeof window !== 'undefined') {
      const existing = window.localStorage.getItem('nexora_studio_client_id');
      if (existing) {
        clientIdRef.current = existing;
      } else {
        const created = `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem('nexora_studio_client_id', created);
        clientIdRef.current = created;
      }
    }
    if (clientIdRef.current) {
      headers['X-Nexora-Client-Id'] = clientIdRef.current;
    }
    try {
      if (isAuthenticated && auth.currentUser) {
        const token = await auth.currentUser.getIdToken(false);
        if (token) headers['Authorization'] = `Bearer ${token}`;
      }
    } catch {
      // Guest or offline fallback uses X-Nexora-Client-Id
    }
    return headers;
  };

  // Image Editing Overlay State
  const [editingImageOpen, setEditingImageOpen] = useState<boolean>(false);
  const [editorSceneIndex, setEditorSceneIndex] = useState<number>(0);
  const [editorCropAspect, setEditorCropAspect] = useState<StudioCropAspect>('original');
  const [editorZoom, setEditorZoom] = useState<number>(100);
  const [editorPanX, setEditorPanX] = useState<number>(0);
  const [editorPanY, setEditorPanY] = useState<number>(0);
  const [editorRotationDeg, setEditorRotationDeg] = useState<number>(0);
  const [editorFilterPreset, setEditorFilterPreset] = useState<StudioFilterPreset>('none');
  const [editorSavedNotice, setEditorSavedNotice] = useState<string | null>(null);
  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeUrlRef = useRef<string | null>(null);

  const replaceActiveVideoUrl = (blob: Blob | null) => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    if (!blob) {
      setActiveVideoUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    activeUrlRef.current = nextUrl;
    setActiveVideoUrl(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.uid) {
      return;
    }
    const unsub = subscribeStudioVideos(user.uid, (items) => {
      setSavedVideos(items);
    });
    return () => unsub();
  }, [isAuthenticated, user?.uid]);

  const fetchStudioJobsAndQuota = async () => {
    try {
      const headers = await getStudioHeaders();
      const resp = await fetch('/api/studio/jobs', { headers });
      const parsed = await parseJsonResponseSafe<{
        jobs?: ServerVideoJobView[];
        quota?: StudioQuotaInfo;
        queue?: { activeCount: number; maxConcurrent: number; queuedCount: number; dailyLimit: number };
      }>(resp);
      if (parsed.ok && parsed.data) {
        if (Array.isArray(parsed.data.jobs)) {
          setJobHistory(parsed.data.jobs);
        }
        if (parsed.data.quota || parsed.data.queue) {
          setQuotaInfo((prev) => normalizeStudioQuota(parsed.data?.quota, parsed.data?.queue, prev));
        }
      }
    } catch {
      // Ignore transient polling failures
    }
  };

  useEffect(() => {
    void fetchStudioJobsAndQuota();
  }, [isAuthenticated, user?.uid]);

  const synthesizeClipsAndRender = async (params: {
    videoId: string;
    topicText: string;
    title: string;
    summary: string;
    scenes: AiStudioScene[];
    selectedLanguage: AiStudioLanguage;
    selectedLength: AiStudioLength;
    selectedVoice: AiStudioVoice;
    selectedQuality?: AiStudioQuality;
    enableSubtitles?: boolean;
  }) => {
    const {
      videoId,
      topicText,
      title,
      summary,
      scenes,
      selectedLanguage,
      selectedLength,
      selectedVoice,
      selectedQuality = quality,
      enableSubtitles = subtitlesEnabled,
    } = params;

    // Step 2: Generate Multi-AI Speech narration clips (Gemini TTS / OpenAI fallback)
    setStage('voicing');
    const audioClips: SceneAudioClip[] = [];
    let ttsRateLimited = false;
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      if (ttsRateLimited) {
        audioClips.push({ sceneNumber: sc.sceneNumber });
        continue;
      }
      if (i > 0) {
        await new Promise((r) => setTimeout(r, 300));
      }
      setStatusMessage(`Recording AI voice-over (${i + 1}/${scenes.length}) with ${selectedVoice}...`);
      try {
        const authHeaders = await getOptionalFirebaseAuthHeaders();
        const ttsResp = await fetch('/api/studio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            text: sc.narration,
            voice: selectedVoice,
            language: selectedLanguage,
          }),
        });
        if (ttsResp.status === 429) {
          ttsRateLimited = true;
          audioClips.push({ sceneNumber: sc.sceneNumber });
          continue;
        }
        const parsedTts = await parseJsonResponseSafe<{ audioDataUrl?: string }>(ttsResp);
        if (parsedTts.ok && parsedTts.data?.audioDataUrl) {
          audioClips.push({
            sceneNumber: sc.sceneNumber,
            audioDataUrl: parsedTts.data.audioDataUrl,
          });
        } else {
          audioClips.push({ sceneNumber: sc.sceneNumber });
        }
      } catch {
        audioClips.push({ sceneNumber: sc.sceneNumber });
      }
    }

    // Step 3: Render animated 9:16 video + audio into WebM Blob
    setStage('rendering');
    setRenderProgress(0);
    setStatusMessage(`Rendering ${selectedQuality} 9:16 portrait explainer video & syncing narration...`);
    const { blob, durationSec } = await renderExplainerVideoWebm({
      title,
      scenes,
      audioClips,
      quality: selectedQuality,
      subtitlesEnabled: enableSubtitles,
      onProgress: (pct) => setRenderProgress(pct),
    });

    replaceActiveVideoUrl(blob);

    // Step 4: Persist locally (IndexedDB) + Firestore metadata
    setStage('saving');
    setStatusMessage('Saving explainer video to My Videos Library...');
    const now = new Date();
    const record: AiStudioVideoRecord = {
      id: videoId,
      userId: user?.uid || 'guest',
      topic: topicText,
      title,
      summary,
      language: selectedLanguage,
      length: selectedLength,
      voice: selectedVoice,
      quality: selectedQuality,
      durationSec,
      sceneCount: scenes.length,
      scenes,
      createdAt: now.toISOString(),
      createdAtMs: now.getTime(),
    };

    try {
      await saveStudioVideoBlob(record.id, blob);
    } catch {
      // Non-fatal if browser blocks IndexedDB in private context
    }

    if (isAuthenticated && user?.uid) {
      await saveStudioVideoRecord(user.uid, record);
    } else {
      setSavedVideos((prev) => [record, ...prev.filter((v) => v.id !== record.id)]);
    }

    setActiveRecord(record);
    setStage('ready');
    setStatusMessage('Explainer video ready to play and download.');
  };

  const finalizeCompletedJobRender = async (job: ServerVideoJobView) => {
    if (!job.result || renderedJobIdsRef.current.has(job.id)) return;
    renderedJobIdsRef.current.add(job.id);
    const jobLang: AiStudioLanguage =
      job.language === 'hi' || job.language === 'hinglish' ? job.language : 'en';
    const normalizedScenes = normalizeStudioScenes(
      job.result.scenes || [],
      job.topic,
      jobLang
    );
    const audioClips: SceneAudioClip[] = (job.result.audioClips || []).map((c) => ({
      sceneNumber: c.sceneNumber,
      audioDataUrl: c.audioDataUrl,
    }));

    setStage('rendering');
    setRenderProgress(5);
    setStatusMessage(
      job.result.warningNote
        ? `${job.result.warningNote} Rendering ${job.quality} 9:16 explainer video...`
        : `Rendering ${job.quality} 9:16 portrait explainer video...`
    );

    const { blob, durationSec } = await renderExplainerVideoWebm({
      title: job.result.title || job.topic,
      scenes: normalizedScenes,
      audioClips,
      quality: (job.quality as AiStudioQuality) || quality,
      subtitlesEnabled,
      onProgress: (pct) => setRenderProgress(pct),
    });

    replaceActiveVideoUrl(blob);
    setStage('saving');
    setStatusMessage('Saving explainer video to My Videos Library...');

    const now = new Date();
    const record: AiStudioVideoRecord = {
      id: job.id,
      userId: user?.uid || 'guest',
      topic: job.topic.slice(0, 600),
      title: (job.result.title || job.topic).slice(0, 160),
      summary: (job.result.summary || '').slice(0, 1000),
      language: jobLang,
      length: (job.length as AiStudioLength) || 'standard',
      voice: (job.voice as AiStudioVoice) || 'Kore',
      quality: (job.quality as AiStudioQuality) || '720p',
      durationSec,
      sceneCount: normalizedScenes.length,
      scenes: normalizedScenes,
      createdAt: now.toISOString(),
      createdAtMs: now.getTime(),
    };

    try {
      await saveStudioVideoBlob(record.id, blob);
    } catch {
      // Ignore private browsing IndexedDB limits
    }

    if (isAuthenticated && user?.uid) {
      await saveStudioVideoRecord(user.uid, record);
    } else {
      setSavedVideos((prev) => [record, ...prev.filter((v) => v.id !== record.id)]);
    }

    setActiveRecord(record);
    setStage('ready');
    setActiveJobId(null);
    setStatusMessage('Explainer video ready to play and download.');
    void fetchStudioJobsAndQuota();
  };

  useEffect(() => {
    if (!activeJobId) return;
    let cancelled = false;

    const pollOnce = async () => {
      try {
        const headers = await getStudioHeaders();
        const resp = await fetch(`/api/studio/jobs/${encodeURIComponent(activeJobId)}`, { headers });
        const parsed = await parseJsonResponseSafe<{
          job?: ServerVideoJobView;
          quota?: StudioQuotaInfo;
          message?: string;
        }>(resp);
        if (cancelled) return;
        if (parsed.data?.quota) {
          setQuotaInfo((prev) => normalizeStudioQuota(parsed.data?.quota, undefined, prev));
        }
        const job = parsed.data?.job;
        if (!job) return;

        setJobHistory((prev) => {
          const filtered = prev.filter((j) => j.id !== job.id);
          return [job, ...filtered].slice(0, 25);
        });

        setActiveQueuePosition(job.queuePosition || 0);
        setActiveEstimatedWaitSec(job.estimatedWaitSec || 0);

        if (job.status === 'queued') {
          setStage('queued');
          setStatusMessage(
            `Queued (#${Math.max(1, job.queuePosition)} in line • ~${Math.max(5, job.estimatedWaitSec)}s estimated wait). Max 2 jobs run at once.`
          );
        } else if (job.status === 'processing') {
          setStage(job.progress >= 45 ? 'voicing' : 'planning');
          setRenderProgress(job.progress);
          setStatusMessage(job.stageMessage || 'Generating your video with Multi-AI Studio Engine...');
        } else if (job.status === 'completed') {
          await finalizeCompletedJobRender(job);
        } else if (job.status === 'failed') {
          setStage('error');
          setActiveJobId(null);
          setErrorMsg(
            job.errorMessage || 'Video generation encountered a temporary error. You can retry below.'
          );
          void fetchStudioJobsAndQuota();
        }
      } catch {
        // Keep polling gracefully on transient network hiccup
      }
    };

    void pollOnce();
    const timer = window.setInterval(pollOnce, 1400);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJobId]);

  const handleGenerateVideo = async (customInstruction?: string) => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setErrorMsg('Please enter an educational topic or question first.');
      return;
    }

    setErrorMsg(null);
    setStage('queued');
    setRenderProgress(0);
    setStatusMessage('Submitting video generation request to queue...');

    try {
      const headers = await getStudioHeaders();
      const resp = await fetch('/api/studio/jobs', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topic: cleanTopic,
          language,
          length,
          voice,
          quality,
          followUpInstruction: customInstruction,
        }),
      });
      const parsed = await parseJsonResponseSafe<{
        accepted?: boolean;
        job?: ServerVideoJobView;
        quota?: StudioQuotaInfo;
        message?: string;
      }>(resp);

      if (parsed.data?.quota) {
        setQuotaInfo((prev) => normalizeStudioQuota(parsed.data?.quota, undefined, prev));
      }

      if (!parsed.ok || !parsed.data?.job) {
        throw new Error(
          parsed.data?.message ||
            parsed.errorMessage ||
            'Unable to queue video generation request right now.'
        );
      }

      const job = parsed.data.job;
      renderedJobIdsRef.current.delete(job.id);
      setActiveJobId(job.id);
      setActiveQueuePosition(job.queuePosition || 0);
      setActiveEstimatedWaitSec(job.estimatedWaitSec || 0);
      setStatusMessage(
        job.status === 'queued'
          ? `Placed in waiting queue (#${job.queuePosition} • ~${job.estimatedWaitSec}s wait)`
          : job.stageMessage || 'Starting video generation...'
      );
      setJobHistory((prev) => [job, ...prev.filter((j) => j.id !== job.id)].slice(0, 25));

      if (customInstruction) {
        setFollowUpTweak('');
      }
    } catch (err: any) {
      setStage('error');
      setErrorMsg(err?.message || 'Failed to queue explainer video. Please try again.');
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setErrorMsg(null);
    try {
      const headers = await getStudioHeaders();
      const resp = await fetch(`/api/studio/jobs/${encodeURIComponent(jobId)}/retry`, {
        method: 'POST',
        headers,
      });
      const parsed = await parseJsonResponseSafe<{
        accepted?: boolean;
        job?: ServerVideoJobView;
        quota?: StudioQuotaInfo;
        message?: string;
      }>(resp);
      if (parsed.data?.quota) {
        setQuotaInfo((prev) => normalizeStudioQuota(parsed.data?.quota, undefined, prev));
      }
      if (!parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.message || 'Unable to retry this video job.');
      }
      renderedJobIdsRef.current.delete(parsed.data.job.id);
      setActiveJobId(parsed.data.job.id);
      setStage('queued');
      setStatusMessage('Retrying video generation job in queue...');
      setJobHistory((prev) =>
        [parsed.data!.job!, ...prev.filter((j) => j.id !== parsed.data!.job!.id)].slice(0, 25)
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not retry this video job.');
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const headers = await getStudioHeaders();
      const resp = await fetch(`/api/studio/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
        headers,
      });
      const parsed = await parseJsonResponseSafe<{
        cancelled?: boolean;
        job?: ServerVideoJobView;
        quota?: StudioQuotaInfo;
      }>(resp);
      if (parsed.data?.quota) {
        setQuotaInfo((prev) => normalizeStudioQuota(parsed.data?.quota, undefined, prev));
      }
      if (parsed.data?.job) {
        setJobHistory((prev) =>
          [parsed.data!.job!, ...prev.filter((j) => j.id !== parsed.data!.job!.id)].slice(0, 25)
        );
      }
      setActiveJobId(null);
      setStage('idle');
      setStatusMessage('');
      setErrorMsg('Video generation cancelled.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to cancel video job right now.');
    }
  };

  const handleRegenerateSingleScene = async (scene: AiStudioScene) => {
    if (!activeRecord || isBusy || regeneratingSceneNum !== null) return;
    setErrorMsg(null);
    setRegeneratingSceneNum(scene.sceneNumber);
    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch('/api/studio/regenerate-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          topic: activeRecord.topic,
          language: activeRecord.language,
          sceneNumber: scene.sceneNumber,
          currentHeading: scene.heading,
          instruction: followUpTweak.trim(),
        }),
      });
      const parsed = await parseJsonResponseSafe<{ scene?: any; message?: string }>(resp);
      if (!parsed.ok || !parsed.data?.scene) {
        throw new Error(parsed.data?.message || 'Unable to regenerate this scene.');
      }
      const normalized = normalizeStudioScenes([parsed.data.scene], activeRecord.topic, activeRecord.language)[0];
      const updatedScenes = activeRecord.scenes.map((sc) =>
        sc.sceneNumber === scene.sceneNumber ? { ...normalized, sceneNumber: scene.sceneNumber } : sc
      );
      await synthesizeClipsAndRender({
        videoId: activeRecord.id,
        topicText: activeRecord.topic,
        title: activeRecord.title,
        summary: activeRecord.summary,
        scenes: updatedScenes,
        selectedLanguage: activeRecord.language,
        selectedLength: activeRecord.length,
        selectedVoice: voice,
        selectedQuality: quality,
        enableSubtitles: subtitlesEnabled,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to regenerate scene.');
    } finally {
      setRegeneratingSceneNum(null);
    }
  };

  const handlePreviewSceneAudio = (scene: AiStudioScene) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (previewingAudioScene === scene.sceneNumber) {
      setPreviewingAudioScene(null);
      return;
    }
    const utter = new SpeechSynthesisUtterance(scene.narration);
    utter.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 0.96;
    utter.onend = () => setPreviewingAudioScene(null);
    utter.onerror = () => setPreviewingAudioScene(null);
    setPreviewingAudioScene(scene.sceneNumber);
    window.speechSynthesis.speak(utter);
  };

  const handleLoadSavedVideo = async (record: AiStudioVideoRecord) => {
    setErrorMsg(null);
    setActiveRecord(record);
    setTopic(record.topic);
    setLanguage(record.language);
    setLength(record.length);
    setVoice(record.voice);
    if (record.quality) setQuality(record.quality);

    try {
      const cachedBlob = await loadStudioVideoBlob(record.id);
      if (cachedBlob) {
        replaceActiveVideoUrl(cachedBlob);
        setStage('ready');
        setStatusMessage('Loaded saved video from device library.');
        return;
      }
    } catch {
      // Fallback to re-rendering from saved scenes
    }

    // Re-render video cleanly from saved Firestore scene plan
    try {
      await synthesizeClipsAndRender({
        videoId: record.id,
        topicText: record.topic,
        title: record.title,
        summary: record.summary,
        scenes: record.scenes,
        selectedLanguage: record.language,
        selectedLength: record.length,
        selectedVoice: record.voice,
        selectedQuality: record.quality || quality,
        enableSubtitles: subtitlesEnabled,
      });
    } catch (err: any) {
      setStage('error');
      setErrorMsg(err?.message || 'Unable to re-render saved video.');
    }
  };

  const handleDeleteSavedVideo = async (record: AiStudioVideoRecord) => {
    try {
      await deleteStudioVideoBlob(record.id);
    } catch {
      // ignore
    }
    if (isAuthenticated && user?.uid) {
      await deleteStudioVideoRecord(user.uid, record.id);
    } else {
      setSavedVideos((prev) => prev.filter((v) => v.id !== record.id));
    }
    if (activeRecord?.id === record.id) {
      setActiveRecord(null);
      replaceActiveVideoUrl(null);
      setStage('idle');
    }
  };

  const fullScriptText = useMemo(() => {
    if (!activeRecord) return '';
    const header = `${activeRecord.title}\n${activeRecord.summary}\n`;
    const body = activeRecord.scenes
      .map(
        (sc) =>
          `\nScene ${sc.sceneNumber}: ${sc.heading}\nNarration: ${sc.narration}${
            sc.formula ? `\nFormula: ${sc.formula}` : ''
          }`
      )
      .join('\n');
    return `${header}${body}`;
  }, [activeRecord]);

  const handleCopyScript = async () => {
    if (!fullScriptText) return;
    try {
      await navigator.clipboard.writeText(fullScriptText);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // ignore
    }
  };

  const isBusy =
    stage === 'queued' ||
    stage === 'planning' ||
    stage === 'voicing' ||
    stage === 'rendering' ||
    stage === 'saving';

  const openStudyVisualEditor = (sceneIdx = 0) => {
    setEditorSceneIndex(sceneIdx);
    setEditorCropAspect('original');
    setEditorZoom(100);
    setEditorPanX(0);
    setEditorPanY(0);
    setEditorRotationDeg(0);
    setEditorFilterPreset('none');
    setEditorSavedNotice(null);
    setEditingImageOpen(true);
  };

  // Re-render live crop + rotation + filter onto editor canvas
  useEffect(() => {
    if (!editingImageOpen) return;
    const canvas = editorCanvasRef.current;
    if (!canvas) return;

    const dims = CROP_DIMENSIONS[editorCropAspect];
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chosenScene = activeRecord?.scenes?.[editorSceneIndex];
    const source = createStudyVisualSourceCanvas({
      title: activeRecord?.title || topic.trim() || 'NEXORA STEM Study Visual',
      heading: chosenScene?.heading || 'Core Scientific Concept & Visual Breakdown',
      narration:
        chosenScene?.narration ||
        `Study summary for "${topic.trim() || 'STEM Concept'}" formatted cleanly for quick visual revision.`,
      formula: chosenScene?.formula,
      visualPrompt: chosenScene?.primaryLabel || chosenScene?.subtitle || 'Edited STEM Concept Visual',
      sceneNumber: chosenScene?.sceneNumber || 1,
    });

    ctx.clearRect(0, 0, dims.w, dims.h);
    ctx.fillStyle = '#090d24';
    ctx.fillRect(0, 0, dims.w, dims.h);

    ctx.save();
    ctx.filter = FILTER_CSS_MAP[editorFilterPreset].filter;
    const normRot = ((editorRotationDeg % 360) + 360) % 360;
    const isQuarterTurn = normRot === 90 || normRot === 270;
    const effW = isQuarterTurn ? source.height : source.width;
    const effH = isQuarterTurn ? source.width : source.height;
    const scaleBase = Math.max(dims.w / effW, dims.h / effH);
    const scale = scaleBase * (editorZoom / 100);
    const tx = dims.w / 2 + (editorPanX / 100) * dims.w * 0.45;
    const ty = dims.h / 2 + (editorPanY / 100) * dims.h * 0.45;
    ctx.translate(tx, ty);
    ctx.rotate((editorRotationDeg * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(source, -source.width / 2, -source.height / 2);
    ctx.restore();
  }, [
    editingImageOpen,
    activeRecord,
    topic,
    editorSceneIndex,
    editorCropAspect,
    editorZoom,
    editorPanX,
    editorPanY,
    editorRotationDeg,
    editorFilterPreset,
  ]);

  const handleSaveEditedVisualToLibrary = async () => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const nowIso = new Date().toISOString();

    const updatedRecord: AiStudioVideoRecord = activeRecord
      ? {
          ...activeRecord,
          thumbnailDataUrl: dataUrl,
        }
      : {
          id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: user?.uid || 'guest',
          topic: topic.trim() || 'STEM Visual Card',
          title: (topic.trim() || 'NEXORA Study Visual').slice(0, 120),
          summary: 'Custom cropped & filtered study visual saved from NAXORA AI Studio.',
          language,
          length: 'short',
          voice,
          durationSec: 15,
          sceneCount: 1,
          scenes: [
            {
              sceneNumber: 1,
              heading: topic.trim() || 'Study Visual',
              narration: topic.trim() || 'Custom edited study material graphic.',
              subtitle: topic.trim() || 'Edited study material card',
              durationSec: 15,
              diagramType: 'timeline_concept',
              palette: 'indigo',
              primaryLabel: topic.trim() || 'Edited Study Card',
              callouts: ['Concept', 'Formula', 'Exam Tip'],
            },
          ],
          thumbnailDataUrl: dataUrl,
          createdAt: nowIso,
          createdAtMs: Date.now(),
        };

    setActiveRecord(updatedRecord);
    setSavedVideos((prev) => [
      updatedRecord,
      ...prev.filter((v) => v.id !== updatedRecord.id),
    ]);

    if (isAuthenticated && user?.uid) {
      await saveStudioVideoRecord(user.uid, updatedRecord);
    }

    setEditorSavedNotice('Saved edited visual cover to My Videos Library!');
  };

  const handleDownloadEditedPng = () => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-visual-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Banner */}
      <section className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[#070a18] via-[#131135] to-[#23103e] text-white border border-indigo-500/30 shadow-2xl relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-fuchsia-600/20 blur-3xl pointer-events-none"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
              <Video className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>NAXORA AI STUDIO • 9:16 Educational Video Engine</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              NAXORA AI STUDIO
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Turn any Physics, Chemistry, Biology, or Math question into a playable 9:16 portrait explainer video with animated vector diagrams, subtitles, and AI voice-over.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span
              data-testid="studio-concurrency-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 tabular-nums"
            >
              <Users className="w-3.5 h-3.5 text-cyan-300" />
              Active Slots: {quotaInfo.activeCount}/{quotaInfo.maxConcurrent}
              {quotaInfo.queuedCount > 0 ? ` (${quotaInfo.queuedCount} queued)` : ''}
            </span>
            <span
              data-testid="studio-quota-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 tabular-nums"
            >
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              Daily Allowance: {quotaInfo.remainingToday}/{quotaInfo.dailyLimit} left
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
              Multi-AI Studio Engine
            </span>
            <button
              type="button"
              onClick={() => setActiveView('imagestudio')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/30 hover:bg-indigo-500/45 border border-indigo-400/40 text-white cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>AI Image Studio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start">
        {/* Left: Prompt Builder, Pipeline & Storyboard */}
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="studio-topic-input"
                className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
              >
                Topic or Educational Question
              </label>
              <textarea
                id="studio-topic-input"
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Why does a rocket fly in a particular direction?"
                className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            {/* Topic Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Try a Curated STEM Topic:
              </p>
              <div className="flex flex-wrap gap-2">
                {STUDIO_TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setTopic(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      topic === preset
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Configuration Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label
                  htmlFor="studio-language"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Narration Language
                </label>
                <select
                  id="studio-language"
                  value={language}
                  disabled={isBusy}
                  onChange={(e) => setLanguage(e.target.value as AiStudioLanguage)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  {STUDIO_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="studio-length"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Video Length
                </label>
                <select
                  id="studio-length"
                  value={length}
                  disabled={isBusy}
                  onChange={(e) => setLength(e.target.value as AiStudioLength)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  {(Object.keys(STUDIO_LENGTH_PRESETS) as AiStudioLength[]).map((key) => (
                    <option key={key} value={key}>
                      {STUDIO_LENGTH_PRESETS[key].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="studio-voice"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  AI Narrator Voice
                </label>
                <select
                  id="studio-voice"
                  value={voice}
                  disabled={isBusy}
                  onChange={(e) => setVoice(e.target.value as AiStudioVoice)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  {STUDIO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.tone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="studio-quality"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Export Quality
                </label>
                <select
                  id="studio-quality"
                  data-testid="studio-quality-select"
                  value={quality}
                  disabled={isBusy}
                  onChange={(e) => setQuality(e.target.value as AiStudioQuality)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  {(Object.keys(STUDIO_QUALITY_PRESETS) as AiStudioQuality[]).map((qKey) => (
                    <option key={qKey} value={qKey}>
                      {STUDIO_QUALITY_PRESETS[qKey].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  On-Screen Subtitles
                </span>
                <button
                  type="button"
                  data-testid="studio-subtitles-toggle"
                  disabled={isBusy}
                  onClick={() => setSubtitlesEnabled((s) => !s)}
                  className={`w-full p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    subtitlesEnabled
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {subtitlesEnabled ? 'Subtitles: ON' : 'Subtitles: OFF'}
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleGenerateVideo()}
              className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              {isBusy ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{statusMessage || 'Generating explainer video...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Generate 9:16 Explainer Video</span>
                </>
              )}
            </button>

            {/* Stage Progress Stepper */}
            {stage !== 'idle' && (
              <div
                data-testid="studio-job-status-panel"
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                {stage === 'queued' && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                    <span className="inline-flex items-center gap-2">
                      <Hourglass className="w-4 h-4 animate-pulse shrink-0" />
                      <span>
                        In Waiting Queue (Position #{Math.max(1, activeQueuePosition)}) • Est. wait ~
                        {Math.max(5, activeEstimatedWaitSec)}s
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[11px]">
                        {quotaInfo.activeCount}/{quotaInfo.maxConcurrent} slots running
                      </span>
                      {activeJobId && (
                        <button
                          type="button"
                          onClick={() => void handleCancelJob(activeJobId)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-bold">
                  {[
                    { key: 'queued', label: '1. Queue Slot' },
                    { key: 'planning', label: '2. Script Plan' },
                    { key: 'voicing', label: '3. AI Voice' },
                    { key: 'rendering', label: '4. 9:16 Render' },
                    { key: 'ready', label: '5. Ready' },
                  ].map((step) => {
                    const order = ['queued', 'planning', 'voicing', 'rendering', 'saving', 'ready'];
                    const currIdx = order.indexOf(stage);
                    const stepIdx = order.indexOf(step.key);
                    const isDone = stage === 'ready' || currIdx > stepIdx;
                    const isCurrent =
                      stage === step.key || (stage === 'saving' && step.key === 'rendering');
                    return (
                      <div
                        key={step.key}
                        className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 ${
                          isDone
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : isCurrent
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'animate-pulse' : ''}`} />
                        )}
                        <span className="truncate">{step.label}</span>
                      </div>
                    );
                  })}
                </div>

                {(stage === 'rendering' || stage === 'planning' || stage === 'voicing') && (
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-[11px] font-bold text-slate-500 dark:text-slate-400 gap-2">
                      <span>{statusMessage || 'Processing frames & audio'}</span>
                      <div className="flex items-center gap-2">
                        <span>{Math.max(5, Math.round(renderProgress))}%</span>
                        {activeJobId && (stage === 'planning' || stage === 'voicing') && (
                          <button
                            type="button"
                            onClick={() => void handleCancelJob(activeJobId)}
                            className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                    <progress
                      value={Math.max(5, renderProgress)}
                      max={100}
                      aria-label="Video rendering progress"
                      className="w-full h-2 rounded-full overflow-hidden accent-indigo-600"
                    />
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                    {jobHistory[0]?.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => void handleRetryJob(jobHistory[0].id)}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Active Storyboard & Follow-Up Refinement */}
          {activeRecord && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {activeRecord.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {activeRecord.summary}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="open-studio-image-editor"
                    onClick={() => openStudyVisualEditor(0)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-xs font-bold text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700 cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>Edit Study Visual</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Script Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Script</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Follow-up Tweak / Regenerate */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Follow-up refinement instruction"
                  value={followUpTweak}
                  disabled={isBusy}
                  onChange={(e) => setFollowUpTweak(e.target.value)}
                  placeholder="Refine this video (e.g. Make it simpler for Class 8, Add formula derivation)..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    handleGenerateVideo(
                      followUpTweak.trim() || 'Regenerate with clearer visual analogies and pacing.'
                    )
                  }
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              </div>

              {/* Scene Breakdown */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Storyboard ({activeRecord.scenes.length} Scenes • ~
                  {computeTotalSceneDuration(activeRecord.scenes)}s)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeRecord.scenes.map((sc) => (
                    <div
                      key={sc.sceneNumber}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-indigo-600 dark:text-indigo-400">
                          Scene {sc.sceneNumber}: {sc.heading}
                        </span>
                        <span className="text-slate-400">{sc.durationSec}s</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {sc.narration}
                      </p>
                      {sc.formula && (
                        <p className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                          {sc.formula}
                        </p>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handlePreviewSceneAudio(sc)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>{previewingAudioScene === sc.sceneNumber ? 'Stop Voice' : 'Preview Voice'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || regeneratingSceneNum !== null}
                          onClick={() => handleRegenerateSingleScene(sc)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${regeneratingSceneNum === sc.sceneNumber ? 'animate-spin' : ''}`}
                          />
                          <span>
                            {regeneratingSceneNum === sc.sceneNumber ? 'Refining...' : 'Regenerate Scene'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: 9:16 Video Player & My Videos Library */}
        <div className="space-y-6">
          <div className="p-5 rounded-3xl bg-slate-950 text-white border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
                <Film className="w-4 h-4" />
                <span>9:16 Preview Player</span>
              </div>
              {activeRecord && (
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold">
                  {activeRecord.durationSec}s • {activeRecord.voice}
                </span>
              )}
            </div>

            {activeVideoUrl ? (
              <div className="space-y-3">
                <video
                  controls
                  playsInline
                  src={activeVideoUrl}
                  data-testid="studio-video-player"
                  className="w-full max-w-[280px] aspect-[9/16] mx-auto rounded-2xl bg-black border border-white/15 shadow-lg"
                />
                <a
                  href={activeVideoUrl}
                  download={`${(activeRecord?.title || 'nexora-explainer')
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .slice(0, 48)}.webm`}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download .webm Video</span>
                </a>
              </div>
            ) : (
              <div className="w-full max-w-[280px] aspect-[9/16] mx-auto rounded-2xl border border-dashed border-slate-700 bg-slate-900/70 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                  <Video className="w-7 h-7" />
                </div>
                <p className="text-sm font-bold text-slate-200">Ready to Create</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter a concept on the left and click Generate to produce a playable 9:16 explainer video with narration.
                </p>
                <button
                  type="button"
                  data-testid="open-studio-image-editor-idle"
                  onClick={() => openStudyVisualEditor(0)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/80 hover:bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Edit &amp; Export Study Visual</span>
                </button>
              </div>
            )}
          </div>

          {/* My Videos Library */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>My Videos Library ({savedVideos.length})</span>
              </h3>
            </div>

            {savedVideos.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Generated videos will appear here for instant replay and re-export.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {savedVideos.map((vid) => (
                  <div
                    key={vid.id}
                    className={`p-3 rounded-2xl border transition-all space-y-2 ${
                      activeRecord?.id === vid.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      {vid.thumbnailDataUrl && (
                        <img
                          src={vid.thumbnailDataUrl}
                          alt={vid.title}
                          className="w-12 h-12 rounded-xl object-cover border border-indigo-500/30 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {vid.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{vid.durationSec}s</span>
                          </span>
                          <span>•</span>
                          <span>
                            {vid.language === 'hi'
                              ? 'Hindi'
                              : vid.language === 'hinglish'
                              ? 'Hinglish'
                              : 'English'}
                          </span>
                          <span>•</span>
                          <span>{vid.quality || '720p'}</span>
                          <span>•</span>
                          <span>{vid.voice}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete video ${vid.title}`}
                        onClick={() => handleDeleteSavedVideo(vid)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleLoadSavedVideo(vid)}
                      className="w-full py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-bold text-indigo-600 dark:text-indigo-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Load / Replay Video</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Generation Queue & Job History */}
          <div
            data-testid="studio-job-history-panel"
            className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-500" />
                <span>My Generation Queue &amp; History ({jobHistory.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => void fetchStudioJobsAndQuota()}
                aria-label="Refresh video queue"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {jobHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                Your queued, active, completed, and failed video jobs appear here. Max 2 run simultaneously across users.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {jobHistory.map((job) => (
                  <div
                    key={job.id}
                    data-testid={`studio-job-row-${job.id}`}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {job.topic}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase shrink-0 ${
                          job.status === 'completed'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : job.status === 'failed'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : job.status === 'processing'
                            ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {job.status === 'queued'
                          ? `Queued #${Math.max(1, job.queuePosition)}`
                          : job.status === 'processing'
                          ? `${job.progress}%`
                          : job.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {job.errorMessage || job.stageMessage}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(job.createdAtMs).toLocaleTimeString()}
                        {job.retryCount > 0 ? ` • Retry #${job.retryCount}` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {job.status === 'failed' && (
                          <button
                            type="button"
                            data-testid={`retry-job-${job.id}`}
                            onClick={() => void handleRetryJob(job.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                        {job.status === 'completed' && job.result && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              renderedJobIdsRef.current.delete(job.id);
                              void finalizeCompletedJobRender(job);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3 h-3" />
                            <span>Render</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Study Visual Image Editing Overlay Modal */}
      {editingImageOpen && (
        <div
          data-testid="studio-image-editor-modal"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="w-full max-w-4xl bg-slate-900 text-slate-100 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <header className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/20 text-indigo-300 flex items-center justify-center">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold">
                    Study Material Visual Editor
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Crop, rotate, and apply color filters before saving to your library
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close image editor"
                onClick={() => setEditingImageOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
              {/* Live Edited Canvas Preview */}
              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-950 border border-slate-800 min-h-[320px]">
                <canvas
                  ref={editorCanvasRef}
                  data-testid="studio-image-editor-canvas"
                  className="max-w-full max-h-[58vh] rounded-xl shadow-lg border border-slate-700 object-contain"
                />
              </div>

              {/* Editor Controls */}
              <div className="space-y-4">
                {activeRecord && activeRecord.scenes.length > 1 && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Select Storyboard Slide
                    </label>
                    <select
                      value={editorSceneIndex}
                      onChange={(e) => setEditorSceneIndex(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold outline-none"
                    >
                      {activeRecord.scenes.map((sc, i) => (
                        <option key={sc.sceneNumber} value={i}>
                          Scene {sc.sceneNumber}: {sc.heading}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Crop Presets */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Crop className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Crop Aspect Ratio</span>
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(CROP_DIMENSIONS) as StudioCropAspect[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        data-testid={`editor-crop-${key}`}
                        onClick={() => setEditorCropAspect(key)}
                        className={`px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          editorCropAspect === key
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {CROP_DIMENSIONS[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Zoom & Pan */}
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Crop Zoom</span>
                      <span className="font-mono">{editorZoom}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Crop Zoom"
                      min={100}
                      max={220}
                      value={editorZoom}
                      onChange={(e) => setEditorZoom(Number(e.target.value))}
                      className="w-full accent-indigo-500 cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <span>Pan X</span>
                        <span className="font-mono">{editorPanX}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Crop Pan X"
                        min={-50}
                        max={50}
                        value={editorPanX}
                        onChange={(e) => setEditorPanX(Number(e.target.value))}
                        className="w-full accent-indigo-500 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <span>Pan Y</span>
                        <span className="font-mono">{editorPanY}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Crop Pan Y"
                        min={-50}
                        max={50}
                        value={editorPanY}
                        onChange={(e) => setEditorPanY(Number(e.target.value))}
                        className="w-full accent-indigo-500 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* Rotate */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Rotate ({editorRotationDeg}°)
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      data-testid="editor-rotate-left"
                      onClick={() => setEditorRotationDeg((d) => (d - 90 + 360) % 360)}
                      className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>-90°</span>
                    </button>
                    <button
                      type="button"
                      data-testid="editor-rotate-right"
                      onClick={() => setEditorRotationDeg((d) => (d + 90) % 360)}
                      className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>+90°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorRotationDeg(0)}
                      className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Filters */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Color & Study Filters
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(FILTER_CSS_MAP) as StudioFilterPreset[]).map((fKey) => (
                      <button
                        key={fKey}
                        type="button"
                        data-testid={`editor-filter-${fKey}`}
                        onClick={() => setEditorFilterPreset(fKey)}
                        className={`px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          editorFilterPreset === fKey
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {FILTER_CSS_MAP[fKey].label}
                      </button>
                    ))}
                  </div>
                </div>

                {editorSavedNotice && (
                  <div
                    data-testid="editor-saved-notice"
                    className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{editorSavedNotice}</span>
                  </div>
                )}

                {/* Export / Save */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    data-testid="editor-save-library-btn"
                    onClick={handleSaveEditedVisualToLibrary}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Visual to Library</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadEditedPng}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download PNG</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
