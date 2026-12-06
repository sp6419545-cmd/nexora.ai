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
  History,
  Hourglass,
  Upload,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AiStudioLanguage,
  AiStudioLength,
  AiStudioQuality,
  AiStudioScene,
  AiStudioVideoRecord,
  AiStudioVoice,
  AiVideoAspectRatio,
  AiVideoDurationOption,
  AiVideoJobRecord,
  AiVideoStyleOption,
  GeminiAiStatusResponse,
} from '../../types';
import {
  STUDIO_TOPIC_PRESETS,
  computeTotalSceneDuration,
  inferDiagramTypeFromText,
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
import {
  cancelGeminiVideoJob,
  clearFinishedGeminiVideoJobs,
  createGeminiVideoJob,
  deleteAiVideoJobFromFirestore,
  fetchGeminiAiStatus,
  GeminiClientApiError,
  getGeminiVideoJob,
  listGeminiVideoJobs,
  saveAiVideoJobToFirestore,
  subscribeUserAiVideoJobs,
} from '../../services/geminiAiService';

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

  const [geminiStatus, setGeminiStatus] = useState<GeminiAiStatusResponse | null>(null);
  const [studioEngine, setStudioEngine] = useState<'free_explainer' | 'cloud_omni'>('free_explainer');
  const [videoAspectRatio, setVideoAspectRatio] = useState<AiVideoAspectRatio>('16:9');
  const [videoDuration, setVideoDuration] = useState<AiVideoDurationOption>('8s');
  const [videoStyle, setVideoStyle] = useState<AiVideoStyleOption>('educational');
  const [refImagePreview, setRefImagePreview] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    dataUrl: string;
  } | null>(null);
  const refImageInputRef = useRef<HTMLInputElement | null>(null);

  const [geminiJobs, setGeminiJobs] = useState<AiVideoJobRecord[]>([]);
  const [firestoreJobs, setFirestoreJobs] = useState<AiVideoJobRecord[]>([]);
  const [activeGeminiJobId, setActiveGeminiJobId] = useState<string | null>(null);
  const [submittingJob, setSubmittingJob] = useState<boolean>(false);
  const [clearingJobs, setClearingJobs] = useState<boolean>(false);

  // Legacy scene/saved video controls
  const [quotaInfo, setQuotaInfo] = useState<StudioQuotaInfo>({
    dailyLimit: 7,
    usedToday: 0,
    remainingToday: 7,
    activeCount: 0,
    maxConcurrent: 2,
    queuedCount: 0,
  });
  const [jobHistory] = useState<ServerVideoJobView[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeQueuePosition] = useState<number>(0);
  const [activeEstimatedWaitSec] = useState<number>(0);
  const renderedJobIdsRef = useRef<Set<string>>(new Set());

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
  const isMountedRef = useRef<boolean>(true);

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
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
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
    const unsubJobs = subscribeUserAiVideoJobs(user.uid, (items) => {
      if (isMountedRef.current) setFirestoreJobs(items);
    });
    return () => {
      unsub();
      unsubJobs();
    };
  }, [isAuthenticated, user?.uid]);

  const fetchStudioJobsAndQuota = async () => {
    try {
      const [statusData, jobsData] = await Promise.all([
        fetchGeminiAiStatus().catch(() => null),
        listGeminiVideoJobs().catch(() => null),
      ]);
      if (!isMountedRef.current) return;
      if (statusData) setGeminiStatus(statusData);
      if (jobsData) {
        setGeminiJobs(jobsData.jobs);
        setQuotaInfo((prev) => ({
          ...prev,
          activeCount: jobsData.queue.activeCount,
          queuedCount: jobsData.queue.queuedCount,
          maxConcurrent: statusData?.videoQueue?.maxConcurrentPerUser ?? 2,
        }));
      }
    } catch {}
  };

  useEffect(() => {
    void fetchStudioJobsAndQuota();
  }, [isAuthenticated, user?.uid]);

  const mergedGeminiJobs = useMemo(() => {
    const map = new Map<string, AiVideoJobRecord>();
    for (const fj of firestoreJobs) map.set(fj.id, fj);
    for (const lj of geminiJobs) map.set(lj.id, lj);
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [firestoreJobs, geminiJobs]);

  const activeGeminiJob = useMemo(() => {
    if (activeGeminiJobId) {
      return mergedGeminiJobs.find((j) => j.id === activeGeminiJobId) || null;
    }
    return mergedGeminiJobs[0] || null;
  }, [activeGeminiJobId, mergedGeminiJobs]);

  // Non-blocking polling for queued/processing Gemini video jobs
  useEffect(() => {
    const activeIds = geminiJobs
      .filter((j) => j.status === 'queued' || j.status === 'processing')
      .map((j) => j.id);
    if (activeIds.length === 0) return;

    const timer = window.setInterval(async () => {
      for (const jId of activeIds) {
        try {
          const updated = await getGeminiVideoJob(jId);
          if (!isMountedRef.current) return;
          setGeminiJobs((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
          if (isAuthenticated && user?.uid) {
            void saveAiVideoJobToFirestore(user.uid, updated).catch(() => {});
          }
          if (updated.id === activeGeminiJobId) {
            setRenderProgress(updated.progress);
            setStatusMessage(updated.statusMessage || `Video job ${updated.status}`);
            if (updated.status === 'completed') {
              setStage('ready');
              setErrorMsg(null);
            } else if (updated.status === 'failed') {
              setStage('error');
              setErrorMsg(updated.errorMessage || 'Video generation failed.');
            } else if (updated.status === 'cancelled') {
              setStage('idle');
            }
          }
        } catch {}
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [geminiJobs, activeGeminiJobId, isAuthenticated, user?.uid]);

  const buildExplainerScenesForPrompt = (
    promptText: string,
    durationOpt: AiVideoDurationOption,
    selectedLanguage: AiStudioLanguage
  ): AiStudioScene[] => {
    const diagramType = inferDiagramTypeFromText(promptText);
    const totalTargetSec =
      durationOpt === '5s' ? 5 : durationOpt === '10s' ? 10 : durationOpt === '15s' ? 15 : 8;
    const sceneCount = durationOpt === '15s' ? 3 : 2;
    const perSceneSec = Number((totalTargetSec / sceneCount).toFixed(1));
    const palettes: AiStudioScene['palette'][] = ['indigo', 'cyan', 'emerald'];

    const drafts = [
      {
        heading:
          selectedLanguage === 'hi'
            ? 'मुख्य अवधारणा एवं सिद्धांत'
            : selectedLanguage === 'hinglish'
              ? 'Core Concept & Principle'
              : 'Core Principle & Visual Setup',
        narration:
          selectedLanguage === 'hi'
            ? `${promptText} को मुख्य वैज्ञानिक नियमों और आरेख की सहायता से स्पष्ट रूप से समझते हैं।`
            : `${promptText}: breaking down the governing principle, key variables, and physical intuition.`,
        subtitle: promptText.slice(0, 96),
        diagramType,
        palette: palettes[0],
        primaryLabel: promptText.slice(0, 34),
        callouts: ['Key Mechanism', 'Core Principle'],
      },
      {
        heading:
          selectedLanguage === 'hi'
            ? 'कार्यप्रणाली एवं उदाहरण'
            : selectedLanguage === 'hinglish'
              ? 'Step-by-Step Working'
              : 'Step-by-Step Dynamics & Insight',
        narration:
          selectedLanguage === 'hi'
            ? `अब देखते हैं कि ${promptText} में प्रत्येक घटक किस प्रकार संतुलन और परिणाम बनाता है।`
            : `Visualizing how inputs transform into the final outcome in ${promptText.slice(0, 80)}.`,
        subtitle: `Key takeaway for ${promptText.slice(0, 72)}`,
        diagramType,
        palette: palettes[1],
        primaryLabel: 'Dynamics & Cause',
        callouts: ['Cause -> Effect', 'Exam Takeaway'],
      },
    ];

    if (sceneCount >= 3) {
      drafts.push({
        heading:
          selectedLanguage === 'hi'
            ? 'त्वरित पुनरावृत्ति सारांश'
            : selectedLanguage === 'hinglish'
              ? 'Quick Revision Summary'
              : 'Quick Revision & Application',
        narration: `Review the core takeaway and real-world application of ${promptText.slice(0, 85)}.`,
        subtitle: 'Summary & Real-World Check',
        diagramType,
        palette: palettes[2],
        primaryLabel: 'Concept Check',
        callouts: ['Remember Formula', 'Apply Concept'],
      });
    }

    const normalized = normalizeStudioScenes(drafts, promptText, selectedLanguage);
    return normalized.map((sc) => ({ ...sc, durationSec: perSceneSec }));
  };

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
    selectedAspectRatio?: AiVideoAspectRatio;
    selectedStyle?: AiVideoStyleOption;
    referenceImageDataUrl?: string;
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
      selectedAspectRatio = videoAspectRatio,
      selectedStyle = videoStyle,
      referenceImageDataUrl = refImagePreview?.dataUrl,
      enableSubtitles = subtitlesEnabled,
    } = params;

    const audioClips: SceneAudioClip[] = scenes.map((sc) => ({ sceneNumber: sc.sceneNumber }));
    setStage('rendering');
    setRenderProgress(0);
    setStatusMessage(
      `Rendering ${selectedQuality} ${selectedAspectRatio} explainer video (${scenes.length} scenes)...`
    );
    const { blob, durationSec } = await renderExplainerVideoWebm({
      title,
      scenes,
      audioClips,
      quality: selectedQuality,
      aspectRatio: selectedAspectRatio,
      style: selectedStyle,
      referenceImageDataUrl,
      subtitlesEnabled: enableSubtitles,
      onProgress: (pct) => {
        if (isMountedRef.current) setRenderProgress(pct);
      },
    });

    if (!isMountedRef.current) return;
    replaceActiveVideoUrl(blob);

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
      aspectRatio: selectedAspectRatio,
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

    if (isMountedRef.current) {
      setActiveGeminiJobId(null);
      setActiveRecord(record);
      setStage('ready');
      setStatusMessage(`Saved ${selectedAspectRatio} explainer video ready to play and download.`);
    }
  };

  const finalizeCompletedJobRender = async (_job: ServerVideoJobView) => {};

  const handleSelectReferenceImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setErrorMsg('Reference image must be PNG, JPG, or WEBP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('Reference image must be 6 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = url.indexOf(',');
      const b64 = commaIdx >= 0 ? url.slice(commaIdx + 1) : '';
      if (b64 && isMountedRef.current) {
        setRefImagePreview({
          name: file.name,
          mimeType: file.type || 'image/png',
          dataBase64: b64,
          dataUrl: url,
        });
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateFreeExplainerVideo = async (promptToSend: string) => {
    if (isBusy || submittingJob) return;
    setSubmittingJob(true);
    setErrorMsg(null);
    setActiveGeminiJobId(null);
    setStage('planning');
    setRenderProgress(5);
    setStatusMessage('Preparing animated multi-scene storyboard...');

    try {
      const scenes = buildExplainerScenesForPrompt(promptToSend, videoDuration, language);
      const vidId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await synthesizeClipsAndRender({
        videoId: vidId,
        topicText: promptToSend,
        title: promptToSend.slice(0, 120),
        summary: `Explainer animation (${videoAspectRatio} • ${videoStyle.replace('_', ' ')}) created with Free Explainer Studio.`,
        scenes,
        selectedLanguage: language,
        selectedLength: videoDuration === '5s' ? 'short' : videoDuration === '15s' ? 'detailed' : 'standard',
        selectedVoice: voice,
        selectedQuality: quality,
        selectedAspectRatio: videoAspectRatio,
        selectedStyle: videoStyle,
        referenceImageDataUrl: refImagePreview?.dataUrl,
        enableSubtitles: subtitlesEnabled,
      });
    } catch (err: any) {
      if (isMountedRef.current) {
        setStage('error');
        setErrorMsg(err?.message || 'Unable to render explainer video in this browser.');
      }
    } finally {
      if (isMountedRef.current) setSubmittingJob(false);
    }
  };

  const handleGenerateVideo = async (customInstruction?: string) => {
    if (submittingJob || isBusy) return;
    const promptToSend = customInstruction
      ? `${topic.trim()} (${customInstruction})`
      : topic.trim();

    if (promptToSend.length < 3) {
      setErrorMsg('Please enter a video prompt (at least 3 characters).');
      return;
    }

    if (studioEngine === 'free_explainer') {
      await handleGenerateFreeExplainerVideo(promptToSend);
      return;
    }

    const duplicate = mergedGeminiJobs.find(
      (j) =>
        (j.status === 'queued' || j.status === 'processing') &&
        j.prompt.trim().toLowerCase() === promptToSend.toLowerCase() &&
        j.aspectRatio === videoAspectRatio &&
        j.duration === videoDuration &&
        j.style === videoStyle
    );
    if (duplicate) {
      setActiveGeminiJobId(duplicate.id);
      setErrorMsg('A matching Gemini video job is already active. Wait for completion or cancel it first.');
      return;
    }

    setSubmittingJob(true);
    setErrorMsg(null);
    setStage('queued');
    setRenderProgress(10);
    setStatusMessage('Submitting video job to Gemini Video Studio (gemini-omni-1.2-flash)...');

    try {
      const created = await createGeminiVideoJob({
        prompt: promptToSend,
        aspectRatio: videoAspectRatio,
        duration: videoDuration,
        style: videoStyle,
        referenceImageBase64: refImagePreview?.dataBase64,
        referenceImageMimeType: refImagePreview?.mimeType,
      });

      if (!isMountedRef.current) return;
      replaceActiveVideoUrl(null);
      setActiveRecord(null);
      setActiveGeminiJobId(created.id);
      setActiveJobId(created.id);
      setGeminiJobs((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setStage(created.status === 'processing' ? 'planning' : 'queued');
      setRenderProgress(created.progress || 12);
      setStatusMessage(created.statusMessage || 'Queued for Gemini Video Studio...');

      if (isAuthenticated && user?.uid) {
        void saveAiVideoJobToFirestore(user.uid, created).catch(() => {});
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setStage('error');
      const msg =
        err instanceof GeminiClientApiError
          ? `${err.message} (${err.errorCode})`
          : err?.message || 'Unable to start Gemini Video Studio job.';
      setErrorMsg(msg);
    } finally {
      if (isMountedRef.current) setSubmittingJob(false);
    }
  };

  const handleClearFinishedJobs = async () => {
    if (clearingJobs) return;
    setClearingJobs(true);
    try {
      const finishedIds = mergedGeminiJobs
        .filter((j) => j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled')
        .map((j) => j.id);
      const res = await clearFinishedGeminiVideoJobs().catch(() => null);
      if (!isMountedRef.current) return;
      if (res) {
        setGeminiJobs(res.jobs);
      } else {
        setGeminiJobs((prev) =>
          prev.filter((j) => j.status === 'queued' || j.status === 'processing')
        );
      }
      const targetUid = user?.uid;
      if (isAuthenticated && targetUid && finishedIds.length > 0) {
        await Promise.all(
          finishedIds.map((id) => deleteAiVideoJobFromFirestore(targetUid, id).catch(() => {}))
        );
      }
      if (activeGeminiJobId && finishedIds.includes(activeGeminiJobId)) {
        setActiveGeminiJobId(null);
      }
    } finally {
      if (isMountedRef.current) setClearingJobs(false);
    }
  };

  const handleRetryJob = async (_jobId: string) => {
    await handleGenerateVideo();
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const cancelled = await cancelGeminiVideoJob(jobId);
      if (isMountedRef.current) {
        setGeminiJobs((prev) => [cancelled, ...prev.filter((p) => p.id !== cancelled.id)]);
        if (activeGeminiJobId === jobId) {
          setStage('idle');
          setStatusMessage('Video generation cancelled.');
        }
        if (isAuthenticated && user?.uid) {
          void saveAiVideoJobToFirestore(user.uid, cancelled).catch(() => {});
        }
      }
    } catch {
      setActiveJobId(null);
      setStage('idle');
    }
  };

  const handleRegenerateSingleScene = async (scene: AiStudioScene) => {
    await handleGenerateVideo(`Focus on Scene ${scene.sceneNumber}: ${scene.heading}`);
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
    setActiveGeminiJobId(null);
    setActiveRecord(record);
    setTopic(record.topic);
    setLanguage(record.language);
    setLength(record.length);
    setVoice(record.voice);
    if (record.quality) setQuality(record.quality);
    if (record.aspectRatio) setVideoAspectRatio(record.aspectRatio);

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
        selectedAspectRatio: record.aspectRatio || videoAspectRatio,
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
              <span>NEXORA AI VIDEO STUDIO • Free Explainer Studio + Cloud Gemini Omni</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AI Video Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Render playable 16:9 and 9:16 animated explainer WebM videos free without billing, or submit paid-tier jobs to Cloud Gemini (<code className="font-mono text-indigo-200">gemini-omni-1.2-flash</code>).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span
              data-testid="studio-coming-soon-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
                studioEngine === 'free_explainer'
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : geminiStatus?.services?.video?.status === 'ready'
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : geminiStatus?.services?.video?.status === 'error' || geminiStatus?.services?.video?.tierBlocked
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      : geminiStatus?.services?.video?.status === 'disabled'
                        ? 'bg-slate-500/20 border-slate-400/40 text-slate-200'
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {studioEngine === 'free_explainer'
                  ? 'Free Explainer Studio Ready'
                  : !geminiStatus
                    ? 'Checking Cloud Video...'
                    : geminiStatus.services?.video?.status === 'ready'
                      ? `Cloud Omni Ready (${quotaInfo.activeCount}/${quotaInfo.maxConcurrent} slots)`
                      : geminiStatus.services?.video?.requiresPaidTier || geminiStatus.services?.video?.tierBlocked
                        ? 'Cloud Paid Tier Required'
                        : geminiStatus.services?.video?.status === 'error'
                          ? 'Cloud Video Unavailable'
                          : geminiStatus.services?.video?.status === 'disabled'
                            ? 'Paused by Admin'
                            : 'Gemini API Key Required'}
              </span>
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
        {/* Left: Prompt Builder, Reference Image, Controls & Pipeline */}
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            {/* Engine Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-200/70 dark:border-slate-800">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                Video Rendering Engine
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                <button
                  type="button"
                  data-testid="video-engine-free"
                  disabled={isBusy || submittingJob}
                  onClick={() => {
                    setStudioEngine('free_explainer');
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    studioEngine === 'free_explainer'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Free Explainer Studio (No Billing)
                </button>
                <button
                  type="button"
                  data-testid="video-engine-cloud"
                  disabled={isBusy || submittingJob}
                  onClick={() => {
                    setStudioEngine('cloud_omni');
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    studioEngine === 'cloud_omni'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Cloud Gemini Omni (Paid Tier)
                </button>
              </div>
            </div>

            {studioEngine === 'cloud_omni' &&
              (!geminiStatus?.keyConfigured ||
                geminiStatus?.services?.video?.requiresPaidTier ||
                geminiStatus?.services?.video?.tierBlocked) && (
                <div
                  data-testid="video-cloud-tier-disclosure"
                  className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2.5 flex-1 min-w-[200px]">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-amber-900 dark:text-amber-100 leading-relaxed">
                      {!geminiStatus?.keyConfigured
                        ? 'GEMINI_API_KEY is not configured for cloud Omni video jobs. Use Free Explainer Studio for instant playable WebM videos.'
                        : 'Cloud Gemini Omni (gemini-omni-1.2-flash) requires a paid-tier or billing-enabled Gemini project. Use Free Explainer Studio for zero-cost animated explainer videos.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStudioEngine('free_explainer');
                      setErrorMsg(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 cursor-pointer"
                  >
                    Use Free Explainer Studio
                  </button>
                </div>
              )}

            <div className="space-y-2">
              <label
                htmlFor="studio-topic-input"
                className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
              >
                Video Prompt (Text-to-Video or Image-to-Video)
              </label>
              <textarea
                id="studio-topic-input"
                data-testid="video-studio-prompt-input"
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Describe a physics demonstration, historical timeline, or educational animation..."
                className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            {/* Optional Reference Image for Image-to-Video */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-3 min-w-0">
                {refImagePreview ? (
                  <img
                    src={refImagePreview.dataUrl}
                    alt={refImagePreview.name}
                    className="w-12 h-12 rounded-xl object-cover border border-indigo-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                    {refImagePreview
                      ? `Image-to-Video: ${refImagePreview.name}`
                      : 'Optional Reference Image (Image-to-Video)'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {refImagePreview
                      ? 'Gemini will animate from this reference frame.'
                      : 'Upload PNG/JPG/WEBP to animate a diagram or scene.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={refImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  className="hidden"
                  onChange={handleSelectReferenceImage}
                />
                <button
                  type="button"
                  onClick={() => refImageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{refImagePreview ? 'Replace' : 'Upload Image'}</span>
                </button>
                {refImagePreview && (
                  <button
                    type="button"
                    aria-label="Remove reference image"
                    onClick={() => setRefImagePreview(null)}
                    className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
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
                    disabled={submittingJob}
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

            {/* Gemini Video Studio Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Aspect Ratio
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['16:9', '9:16'] as const).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      data-testid={`video-aspect-${ar}`}
                      onClick={() => setVideoAspectRatio(ar)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        videoAspectRatio === ar
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {ar === '16:9' ? '16:9 Wide' : '9:16 Vertical'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="gemini-video-duration"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Duration
                </label>
                <select
                  id="gemini-video-duration"
                  data-testid="video-duration-select"
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value as AiVideoDurationOption)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  <option value="5s">5 seconds</option>
                  <option value="8s">8 seconds</option>
                  <option value="10s">10 seconds</option>
                  <option value="15s">15 seconds</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="gemini-video-style"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Visual Style
                </label>
                <select
                  id="gemini-video-style"
                  data-testid="video-style-select"
                  value={videoStyle}
                  onChange={(e) => setVideoStyle(e.target.value as AiVideoStyleOption)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  <option value="educational">Educational Diagram</option>
                  <option value="cinematic">Cinematic Science</option>
                  <option value="3d_animation">3D Animation</option>
                  <option value="realistic">Realistic Lab</option>
                  <option value="anime">Anime Storyboard</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                data-testid="video-studio-generate-btn"
                disabled={submittingJob || isBusy}
                onClick={() => void handleGenerateVideo()}
                className="flex-1 min-w-[200px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                {submittingJob || isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                <span>
                  {submittingJob || isBusy
                    ? studioEngine === 'free_explainer'
                      ? `Rendering ${videoAspectRatio} Video (${renderProgress}%)...`
                      : 'Starting Gemini Video Job...'
                    : studioEngine === 'free_explainer'
                      ? `Generate Free ${videoAspectRatio} Explainer Video`
                      : refImagePreview
                        ? 'Generate Image-to-Video with Gemini'
                        : 'Generate AI Video with Gemini'}
                </span>
              </button>
              <button
                type="button"
                data-testid="open-studio-image-editor-top"
                onClick={() => openStudyVisualEditor(0)}
                className="px-4 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Crop className="w-4 h-4" />
                <span>Edit Study Visual</span>
              </button>
            </div>

            {isBusy && studioEngine === 'free_explainer' && (
              <div
                data-testid="free-video-render-progress"
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-300">
                  <span>{statusMessage || 'Rendering WebM explainer video...'}</span>
                  <span className="tabular-nums">{renderProgress}%</span>
                </div>
                <progress
                  value={Math.max(4, renderProgress)}
                  max={100}
                  aria-label="Free video render progress"
                  className="w-full h-2 rounded-full overflow-hidden accent-emerald-600"
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                data-testid="video-studio-error-alert"
                className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 flex-1 min-w-[200px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {studioEngine === 'cloud_omni' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudioEngine('free_explainer');
                      setErrorMsg(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Switch to Free Explainer Studio
                  </button>
                )}
              </div>
            )}

            {/* Active Gemini Video Job Progress */}
            {activeGeminiJob && (activeGeminiJob.status === 'queued' || activeGeminiJob.status === 'processing') && (
              <div
                data-testid="studio-job-status-panel"
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
                    <Hourglass className="w-4 h-4 animate-pulse" />
                    <span>
                      {activeGeminiJob.statusMessage || 'Processing Gemini Omni video...'} ({activeGeminiJob.progress}%)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCancelJob(activeGeminiJob.id)}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <progress
                  value={Math.max(5, activeGeminiJob.progress)}
                  max={100}
                  aria-label="Gemini video progress"
                  className="w-full h-2 rounded-full overflow-hidden accent-indigo-600"
                />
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

        {/* Right: Video Preview Player & My Videos Library */}
        <div className="space-y-6">
          <div className="p-5 rounded-3xl bg-slate-950 text-white border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
                <Film className="w-4 h-4" />
                <span>
                  {activeGeminiJob?.videoUrl
                    ? `Gemini Video (${activeGeminiJob.aspectRatio})`
                    : activeVideoUrl
                      ? 'Saved Video Preview'
                      : `${videoAspectRatio} Video Preview`}
                </span>
              </div>
              {activeGeminiJob?.status === 'completed' ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  {activeGeminiJob.duration} • {activeGeminiJob.style}
                </span>
              ) : (
                activeRecord && (
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold">
                    {activeRecord.durationSec}s • {activeRecord.voice}
                  </span>
                )
              )}
            </div>

            {activeGeminiJob?.status === 'completed' && activeGeminiJob.videoUrl ? (
              <div className="space-y-3">
                <video
                  controls
                  playsInline
                  src={activeGeminiJob.videoUrl}
                  data-testid="studio-video-player"
                  className={`w-full mx-auto rounded-2xl bg-black border border-white/15 shadow-lg ${
                    activeGeminiJob.aspectRatio === '9:16'
                      ? 'max-w-[280px] aspect-[9/16]'
                      : 'aspect-[16/9]'
                  }`}
                />
                <div className="flex flex-wrap gap-2">
                  <a
                    href={activeGeminiJob.downloadUrl || activeGeminiJob.videoUrl}
                    download={`nexora-gemini-${activeGeminiJob.id}.mp4`}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download MP4</span>
                  </a>
                  <button
                    type="button"
                    disabled={submittingJob}
                    onClick={() => void handleGenerateVideo()}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Regenerate</span>
                  </button>
                </div>
              </div>
            ) : activeVideoUrl ? (
              <div className="space-y-3">
                <video
                  controls
                  playsInline
                  src={activeVideoUrl}
                  data-testid="studio-video-player"
                  className={`w-full mx-auto rounded-2xl bg-black border border-white/15 shadow-lg ${
                    (activeRecord?.aspectRatio || videoAspectRatio) === '9:16'
                      ? 'max-w-[280px] aspect-[9/16]'
                      : 'aspect-[16/9]'
                  }`}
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
              <div
                className={`w-full mx-auto rounded-2xl border border-dashed border-slate-700 bg-slate-900/70 flex flex-col items-center justify-center p-6 text-center space-y-3 ${
                  videoAspectRatio === '9:16' ? 'max-w-[280px] aspect-[9/16]' : 'aspect-[16/9]'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                  <Video className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-200">
                  {studioEngine === 'free_explainer' ? 'Explainer Video Preview' : 'Gemini Video Preview'}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {studioEngine === 'free_explainer'
                    ? `Enter a prompt on the left and click Generate Free ${videoAspectRatio} Explainer Video (${videoDuration}).`
                    : `Enter a prompt on the left and click Generate AI Video with Gemini (${videoAspectRatio}, ${videoDuration}).`}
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

          {/* Gemini Video Jobs Queue & History */}
          <div
            data-testid="studio-job-history-panel"
            className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-500" />
                <span>Gemini Video Jobs ({mergedGeminiJobs.length})</span>
              </h3>
              <div className="flex items-center gap-1.5">
                {mergedGeminiJobs.some(
                  (j) => j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled'
                ) && (
                  <button
                    type="button"
                    data-testid="clear-finished-video-jobs-btn"
                    disabled={clearingJobs}
                    onClick={() => void handleClearFinishedJobs()}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    {clearingJobs ? 'Clearing...' : 'Clear Finished'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void fetchStudioJobsAndQuota()}
                  aria-label="Refresh video queue"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {mergedGeminiJobs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                Your queued, active, completed, and failed Gemini video jobs appear here. Max 2 run simultaneously per user.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {mergedGeminiJobs.map((job) => (
                  <div
                    key={job.id}
                    data-testid={`studio-job-row-${job.id}`}
                    className={`p-3 rounded-2xl border space-y-1.5 ${
                      activeGeminiJob?.id === job.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {job.prompt}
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
                        {job.status === 'processing' ? `${job.progress}%` : job.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {job.errorMessage || job.statusMessage || `${job.aspectRatio} • ${job.duration} • ${job.style}`}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(job.createdAtMs).toLocaleTimeString()} • {job.aspectRatio}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(job.status === 'queued' || job.status === 'processing') && (
                          <button
                            type="button"
                            onClick={() => void handleCancelJob(job.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {job.status === 'completed' && job.videoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              replaceActiveVideoUrl(null);
                              setActiveGeminiJobId(job.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Watch</span>
                          </button>
                        )}
                        {isAuthenticated && user?.uid && (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') && (
                          <button
                            type="button"
                            aria-label={`Delete video job ${job.id}`}
                            onClick={() => {
                              const targetUid = user.uid;
                              setGeminiJobs((prev) => prev.filter((p) => p.id !== job.id));
                              if (targetUid) {
                                void deleteAiVideoJobFromFirestore(targetUid, job.id).catch(() => {});
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
