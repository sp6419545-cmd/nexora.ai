import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Wand2,
  Image as ImageIcon,
  Upload,
  Download,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Maximize2,
  X,
  RotateCcw,
  StopCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getOptionalFirebaseAuthHeaders } from '../../services/authHeaders';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';
import {
  deleteImageCreation,
  saveImageCreation,
  subscribeImageCreations,
} from '../../services/imageCreationService';
import {
  containsDevanagariScript,
  getDefaultProviderCapabilities,
  IMAGE_ASPECT_RATIOS,
  IMAGE_EDIT_PRESETS,
  IMAGE_JOB_STAGE_LABELS,
  IMAGE_STUDIO_STYLES,
} from '../../utils/imageStudioUtils';
import type {
  ImageCreationRecord,
  ImageStudioAspectRatio,
  ImageStudioJobStage,
  ImageStudioStyleId,
  NaroxaImageAdminConfig,
  NaroxaImageProviderCapability,
} from '../../types';

interface ImageStudioConfigPayload {
  ready: boolean;
  setupMessage: string;
  config: NaroxaImageAdminConfig;
  activeProvider: NaroxaImageProviderCapability;
  providers: NaroxaImageProviderCapability[];
}

interface GeneratedImageVariation {
  dataUrl: string;
  mimeType: string;
  width?: number;
  height?: number;
}

interface JobPollResponse {
  jobId: string;
  status: 'processing' | 'completed' | 'failed' | 'cancelled';
  stage: ImageStudioJobStage;
  stageLabel: string;
  mode: 'generate' | 'edit';
  providerId: NaroxaImageAdminConfig['activeProviderId'];
  model: string;
  originalPrompt: string;
  enhancedPrompt: string;
  images: GeneratedImageVariation[];
  errorCode?: string;
  errorMessage?: string;
  setupRequired?: boolean;
  elapsedMs?: number;
}

const ORDERED_STAGES: ImageStudioJobStage[] = [
  'preparing_prompt',
  'sending_request',
  'generating_image',
  'processing_result',
];

const QUICK_SAMPLE_PROMPTS = [
  'Photorealistic solar system diorama in a modern science museum, dramatic lighting',
  'हिमालय की बर्फीली पहाड़ियों के ऊपर सुनहरा सूर्योदय, वास्तविक फोटोग्राफी',
  'Minimalist botanical poster of lotus anatomy with clean botanical linework',
  'Isometric 3D physics laboratory bench with optical prism dispersing rainbow light',
];

export const ImageStudioView: React.FC = () => {
  const { user, isAuthenticated, isAdmin, setActiveView, setIsAuthModalOpen } = useApp();
  const uid = user?.uid || (user?.id !== 'guest-student' ? user?.id : '') || '';

  // Server config & readiness
  const [studioConfig, setStudioConfig] = useState<ImageStudioConfigPayload | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  // Studio Workspace State
  const [mode, setMode] = useState<'generate' | 'edit'>('generate');
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<ImageStudioStyleId>('realistic');
  const [aspectRatio, setAspectRatio] = useState<ImageStudioAspectRatio>('1:1');
  const [quality, setQuality] = useState<string>('standard');
  const [variations, setVariations] = useState<number>(1);
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [enhancedPreview, setEnhancedPreview] = useState<string | null>(null);
  const [enhancedByAi, setEnhancedByAi] = useState(false);
  const [enhancing, setEnhancing] = useState(false);

  // Reference image (Edit mode)
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [referenceFileName, setReferenceFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active generation job
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [jobStage, setJobStage] = useState<ImageStudioJobStage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);
  const [setupRequiredBanner, setSetupRequiredBanner] = useState<string | null>(null);

  // Output & Creations Gallery
  const [generatedResults, setGeneratedResults] = useState<GeneratedImageVariation[]>([]);
  const [lastCompletedMeta, setLastCompletedMeta] = useState<{
    prompt: string;
    enhancedPrompt: string;
    style: ImageStudioStyleId;
    aspectRatio: ImageStudioAspectRatio;
    quality: string;
    mode: 'generate' | 'edit';
    providerId: NaroxaImageAdminConfig['activeProviderId'];
    model: string;
  } | null>(null);
  const [creations, setCreations] = useState<ImageCreationRecord[]>([]);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewModalItem, setPreviewModalItem] = useState<ImageCreationRecord | null>(null);

  const pollTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const fallbackCapabilities = useMemo(() => getDefaultProviderCapabilities(), []);
  const activeProvider = studioConfig?.activeProvider || fallbackCapabilities[0];

  const loadConfig = async () => {
    setLoadingConfig(true);
    setConfigError(null);
    try {
      const resp = await fetch('/api/naroxa/image/config', { cache: 'no-store' });
      const parsed = await parseJsonResponseSafe<ImageStudioConfigPayload>(resp);
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.errorMessage || 'Unable to load Image Studio configuration.');
      }
      if (!isMountedRef.current) return;
      setStudioConfig(parsed.data);

      // Keep aspectRatio, quality & variations aligned with active provider capabilities
      const cap = parsed.data.activeProvider;
      if (cap) {
        if (!cap.supportedAspectRatios.includes(aspectRatio)) {
          setAspectRatio(cap.supportedAspectRatios[0] || '1:1');
        }
        if (cap.supportedQualities.length > 0 && !cap.supportedQualities.some((q) => q.id === quality)) {
          setQuality(cap.supportedQualities[0].id);
        }
        const allowedVars = cap.supportedVariations.filter(
          (v) => v <= (parsed.data?.config?.maxVariationsPerRequest || 4)
        );
        if (allowedVars.length > 0 && !allowedVars.includes(variations)) {
          setVariations(allowedVars[0]);
        }
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setConfigError(err?.message || 'Could not reach Image Studio server.');
    } finally {
      if (isMountedRef.current) setLoadingConfig(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    void loadConfig();
    return () => {
      isMountedRef.current = false;
      if (pollTimeoutRef.current) window.clearTimeout(pollTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !uid) {
      setCreations([]);
      return;
    }
    const unsub = subscribeImageCreations(
      uid,
      (items) => {
        if (isMountedRef.current) setCreations(items);
      },
      () => {}
    );
    return () => unsub();
  }, [isAuthenticated, uid]);

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        if (isMountedRef.current) setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleEnhancePrompt = async (): Promise<string | null> => {
    const clean = prompt.trim();
    if (!clean) {
      setJobError('Enter an image prompt first before enhancing.');
      return null;
    }
    setEnhancing(true);
    setJobError(null);
    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch('/api/naroxa/image/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          prompt: clean,
          style,
          aspectRatio,
          mode,
        }),
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        enhancedPrompt?: string;
        enhancedByAi?: boolean;
        message?: string;
      }>(resp);
      if (!parsed.ok || !parsed.data?.enhancedPrompt) {
        throw new Error(parsed.data?.message || 'Unable to enhance prompt right now.');
      }
      if (!isMountedRef.current) return null;
      setEnhancedPreview(parsed.data.enhancedPrompt);
      setEnhancedByAi(Boolean(parsed.data.enhancedByAi));
      return parsed.data.enhancedPrompt;
    } catch (err: any) {
      if (isMountedRef.current) {
        setJobError(err?.message || 'Failed to enhance prompt.');
      }
      return null;
    } finally {
      if (isMountedRef.current) setEnhancing(false);
    }
  };

  const handleReferenceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setJobError('Please upload a valid PNG, JPG, or WEBP reference image.');
      e.target.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setJobError('Reference image must be 8 MB or smaller.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isMountedRef.current) {
        setReferenceImageUrl(reader.result);
        setReferenceFileName(file.name);
        setMode('edit');
        setJobError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const pollJobStatus = async (jobId: string) => {
    if (!isMountedRef.current) return;
    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch(`/api/naroxa/image/jobs/${encodeURIComponent(jobId)}`, {
        headers: authHeaders,
        cache: 'no-store',
      });
      const parsed = await parseJsonResponseSafe<JobPollResponse>(resp);
      if (!isMountedRef.current) return;

      if (!parsed.ok || !parsed.data) {
        setIsGenerating(false);
        setActiveJobId(null);
        setJobError(parsed.errorMessage || 'Lost track of image generation job.');
        return;
      }

      const job = parsed.data;
      setJobStage(job.stage);
      if (job.enhancedPrompt) {
        setEnhancedPreview(job.enhancedPrompt);
      }

      if (job.status === 'processing') {
        pollTimeoutRef.current = window.setTimeout(() => {
          void pollJobStatus(jobId);
        }, 1200);
        return;
      }

      setIsGenerating(false);
      setActiveJobId(null);

      if (job.status === 'cancelled') {
        setJobError('Image generation was cancelled.');
        return;
      }

      if (job.status === 'failed') {
        if (job.setupRequired) {
          setSetupRequiredBanner(
            job.errorMessage || 'An active free-tier (HF_TOKEN) or paid image provider must be configured on the server.'
          );
        } else {
          setJobError(job.errorMessage || 'Image generation failed. Please adjust your prompt and retry.');
        }
        return;
      }

      // Completed!
      setGeneratedResults(job.images || []);
      setLastCompletedMeta({
        prompt: job.originalPrompt,
        enhancedPrompt: job.enhancedPrompt,
        style,
        aspectRatio,
        quality,
        mode: job.mode,
        providerId: job.providerId,
        model: job.model,
      });

      // Automatically persist to Firebase My Creations when signed in
      if (isAuthenticated && uid && (job.images || []).length > 0) {
        for (const img of job.images) {
          const newRec: ImageCreationRecord = {
            id: `creation_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            userId: uid,
            prompt: job.originalPrompt,
            enhancedPrompt: job.enhancedPrompt,
            style,
            aspectRatio,
            quality,
            mode: job.mode,
            providerId: job.providerId,
            model: job.model,
            imageUrl: img.dataUrl,
            createdAt: new Date().toISOString(),
            createdAtMs: Date.now(),
          };
          void saveImageCreation(uid, newRec).catch(() => {});
        }
      }
    } catch {
      if (!isMountedRef.current) return;
      setIsGenerating(false);
      setActiveJobId(null);
      setJobError('Network interruption while polling image generation status.');
    }
  };

  const handleGenerateOrEdit = async () => {
    if (isGenerating) return;
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setJobError('Please enter a prompt describing the image you want to create.');
      return;
    }
    if (mode === 'edit' && !referenceImageUrl) {
      setJobError('Upload or select a reference image first to edit it.');
      return;
    }

    setJobError(null);
    setSetupRequiredBanner(null);
    setSavedNotice(null);

    let promptToSend = cleanPrompt;
    if (autoEnhance) {
      const enhanced = await handleEnhancePrompt();
      if (enhanced) {
        promptToSend = enhanced;
      }
    }

    setIsGenerating(true);
    setJobStage('preparing_prompt');
    setGeneratedResults([]);

    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch('/api/naroxa/image/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          prompt: promptToSend,
          style,
          aspectRatio,
          quality,
          variations,
          mode,
          ...(mode === 'edit' && referenceImageUrl ? { referenceImage: referenceImageUrl } : {}),
          clientRequestId: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        }),
      });

      const parsed = await parseJsonResponseSafe<{
        jobId?: string;
        stage?: ImageStudioJobStage;
        error?: string;
        setupRequired?: boolean;
        message?: string;
      }>(resp);

      if (!parsed.ok || !parsed.data?.jobId) {
        setIsGenerating(false);
        setJobStage(null);
        if (parsed.data?.setupRequired || parsed.data?.error === 'IMAGE_PROVIDER_NOT_CONFIGURED') {
          setSetupRequiredBanner(
            parsed.data?.message ||
              'Real AI image generation requires an active billing-enabled provider configured in server settings.'
          );
        } else {
          setJobError(parsed.data?.message || parsed.errorMessage || 'Unable to start image generation.');
        }
        return;
      }

      setActiveJobId(parsed.data.jobId);
      setJobStage(parsed.data.stage || 'sending_request');
      void pollJobStatus(parsed.data.jobId);
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setIsGenerating(false);
      setJobStage(null);
      setJobError(err?.message || 'Unable to reach NAROXA Image Studio server.');
    }
  };

  const handleCancelJob = async () => {
    if (!activeJobId) return;
    if (pollTimeoutRef.current) {
      window.clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      await fetch(`/api/naroxa/image/jobs/${encodeURIComponent(activeJobId)}/cancel`, {
        method: 'POST',
        headers: authHeaders,
      });
    } catch {
      // Ignore cancel error
    }
    if (isMountedRef.current) {
      setIsGenerating(false);
      setActiveJobId(null);
      setJobStage('cancelled');
    }
  };

  const handleDownloadUrl = (url: string, filenamePrefix = 'naroxa-image') => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}-${Date.now()}.png`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleManualSaveCreation = async (img: GeneratedImageVariation, index: number) => {
    if (!isAuthenticated || !uid) {
      setIsAuthModalOpen(true);
      return;
    }
    setSavingId(index);
    try {
      await saveImageCreation(uid, {
        id: `creation_${Date.now()}_${index}`,
        userId: uid,
        prompt: lastCompletedMeta?.prompt || prompt.trim(),
        enhancedPrompt: lastCompletedMeta?.enhancedPrompt || enhancedPreview || prompt.trim(),
        style: lastCompletedMeta?.style || style,
        aspectRatio: lastCompletedMeta?.aspectRatio || aspectRatio,
        quality: lastCompletedMeta?.quality || quality,
        mode: lastCompletedMeta?.mode || mode,
        providerId: lastCompletedMeta?.providerId || activeProvider.providerId,
        model: lastCompletedMeta?.model || studioConfig?.config?.activeModel || activeProvider.models[0],
        imageUrl: img.dataUrl,
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
      });
      setSavedNotice('Saved creation to My Creations gallery.');
      window.setTimeout(() => {
        if (isMountedRef.current) setSavedNotice(null);
      }, 2600);
    } catch (err: any) {
      setJobError(err?.message || 'Unable to save image to My Creations.');
    } finally {
      if (isMountedRef.current) setSavingId(null);
    }
  };

  const handleDeleteCreation = async (record: ImageCreationRecord) => {
    if (!uid) return;
    try {
      await deleteImageCreation(uid, record);
      if (previewModalItem?.id === record.id) {
        setPreviewModalItem(null);
      }
    } catch (err: any) {
      setJobError(err?.message || 'Could not delete creation.');
    }
  };

  const handleReusePrompt = (record: ImageCreationRecord) => {
    setPrompt(record.prompt);
    setEnhancedPreview(record.enhancedPrompt);
    setStyle(record.style);
    if (activeProvider.supportedAspectRatios.includes(record.aspectRatio)) {
      setAspectRatio(record.aspectRatio);
    }
    setMode('generate');
    setPreviewModalItem(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditFromImage = (url: string, label = 'gallery-image.png') => {
    setReferenceImageUrl(url);
    setReferenceFileName(label);
    setMode('edit');
    setPreviewModalItem(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const allowedAspectRatios = IMAGE_ASPECT_RATIOS.filter((ratio) =>
    activeProvider.supportedAspectRatios.includes(ratio.id)
  );
  const allowedVariations = activeProvider.supportedVariations.filter(
    (v) => v <= (studioConfig?.config?.maxVariationsPerRequest || 4)
  );
  const isHindiInput = containsDevanagariScript(prompt);

  return (
    <div data-testid="image-studio-view" className="space-y-6 pb-12">
      {/* Studio Header Banner */}
      <section className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white border border-indigo-500/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
              <ImageIcon className="w-3.5 h-3.5 text-cyan-300" />
              <span>NAROXA IMAGE STUDIO • Prompt-Accurate AI Art &amp; Visual Engine</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AI Image Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Generate high-clarity artwork, educational diagrams, photography, 3D renders, or upload reference images to edit them — with bilingual Hindi &amp; English Smart Prompt Enhancement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            {loadingConfig ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Checking Engine...</span>
              </span>
            ) : studioConfig?.ready ? (
              <span
                data-testid="image-studio-status-ready"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {activeProvider.label} ({activeProvider.tier === 'free' ? 'Free Tier' : 'Paid Tier'}) • {studioConfig.config.activeModel}
                </span>
              </span>
            ) : (
              <span
                data-testid="image-studio-status-setup"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  Setup Pending ({activeProvider.label} • {activeProvider.tier === 'free' ? 'Free Key Needed' : 'Paid Key'})
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
            >
              <span>9:16 Video Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Honest Provider Setup Banner */}
      {!loadingConfig && (studioConfig && !studioConfig.ready || setupRequiredBanner) && (
        <div
          data-testid="image-provider-setup-banner"
          className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                Image Provider Setup Required
              </h2>
              <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                {setupRequiredBanner || studioConfig?.setupMessage}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Smart Prompt Enhancement (Hindi &amp; English), Reference Image Upload, and My Creations remain active.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadConfig()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-100/60 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-check</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                <span>Open AI Configuration</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {configError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{configError}</span>
          <button type="button" onClick={() => void loadConfig()} className="underline font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-6 items-start">
        {/* Left Column: Prompt, Enhancement, Style & Controls */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          {/* Mode Switch */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                data-testid="image-studio-mode-generate"
                onClick={() => setMode('generate')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'generate'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Image
              </button>
              <button
                type="button"
                data-testid="image-studio-mode-edit"
                onClick={() => setMode('edit')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Edit Reference Image
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoEnhance}
                onChange={(e) => setAutoEnhance(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Auto-Enhance Prompt</span>
            </label>
          </div>

          {/* Reference Upload Panel when in Edit Mode */}
          {mode === 'edit' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    Reference Image for Editing
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Upload a PNG, JPG, or WEBP image (max 8 MB) or pick one from My Creations below.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  className="hidden"
                  onChange={handleReferenceUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{referenceImageUrl ? 'Replace Image' : 'Upload Image'}</span>
                </button>
              </div>

              {referenceImageUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <img
                    src={referenceImageUrl}
                    alt="Reference preview"
                    className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {referenceFileName || 'Selected reference image'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {IMAGE_EDIT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setPrompt(preset.instruction)}
                          className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold hover:bg-indigo-100 cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Clear reference image"
                    onClick={() => {
                      setReferenceImageUrl(null);
                      setReferenceFileName(null);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Prompt Box + Smart Prompt Enhancement */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="image-studio-prompt"
                className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {mode === 'edit' ? 'Describe Your Edit Instruction (Hindi or English)' : 'Describe Your Image (Hindi or English)'}
              </label>
              {isHindiInput && (
                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  Hindi Prompt Detected
                </span>
              )}
            </div>

            <textarea
              id="image-studio-prompt"
              data-testid="image-studio-prompt-input"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'edit'
                  ? 'e.g. Change background to golden hour mountain sunset while keeping portrait lighting natural'
                  : 'e.g. Photorealistic wooden study desk by a rainy window, warm desk lamp, open physics notebook'
              }
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500 resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_SAMPLE_PROMPTS.slice(0, 2).map((sample, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[230px] cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="image-studio-enhance-btn"
                disabled={enhancing || !prompt.trim()}
                onClick={() => void handleEnhancePrompt()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-200 text-xs font-bold hover:bg-purple-100 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Wand2 className={`w-3.5 h-3.5 ${enhancing ? 'animate-spin' : ''}`} />
                <span>{enhancing ? 'Enhancing...' : 'Enhance Prompt'}</span>
              </button>
            </div>

            {enhancedPreview && (
              <div
                data-testid="image-studio-enhanced-box"
                className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {enhancedByAi ? 'AI-Enhanced Studio Prompt' : 'Smart Structured Prompt'}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrompt(enhancedPreview)}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      Apply to Input
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(enhancedPreview, 'enhanced')}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {copiedKey === 'enhanced' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {enhancedPreview}
                </p>
              </div>
            )}
          </div>

          {/* 12 Visual Styles Grid */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Visual Style (12 Presets)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {IMAGE_STUDIO_STYLES.map((st) => {
                const selected = style === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`image-style-${st.id}`}
                    onClick={() => setStyle(st.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    <p className="text-xs font-extrabold truncate">{st.label}</p>
                    <p
                      className={`text-[10px] truncate mt-0.5 ${
                        selected ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {st.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio, Quality & Variations (Strictly Provider-Supported) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                Aspect Ratio
              </span>
              <div className="flex flex-wrap gap-1.5">
                {allowedAspectRatios.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAspectRatio(r.id)}
                    title={r.hint}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      aspectRatio === r.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="image-quality-select"
                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Quality Preset
              </label>
              <select
                id="image-quality-select"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none"
              >
                {activeProvider.supportedQualities.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                Variations
              </span>
              <div className="flex items-center gap-1.5">
                {allowedVariations.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setVariations(count)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      variations === count
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {count}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {jobError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
              <span>{jobError}</span>
              <button type="button" onClick={() => setJobError(null)} className="p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Action CTA Row */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="image-studio-generate-btn"
              disabled={isGenerating || !prompt.trim()}
              onClick={() => void handleGenerateOrEdit()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-indigo-500/20 disabled:opacity-50 cursor-pointer transition-all"
            >
              <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>
                {isGenerating
                  ? jobStage
                    ? IMAGE_JOB_STAGE_LABELS[jobStage]
                    : 'Generating...'
                  : mode === 'edit'
                  ? 'Apply AI Image Edit'
                  : 'Generate Image'}
              </span>
            </button>

            {isGenerating && activeJobId && (
              <button
                type="button"
                data-testid="image-studio-cancel-btn"
                onClick={() => void handleCancelJob()}
                className="inline-flex items-center gap-1.5 py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                <StopCircle className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Live Stage Progress & Output Canvas */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Studio Output Canvas
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real-time pipeline stages &amp; high-resolution preview
              </p>
            </div>
            {savedNotice && (
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {savedNotice}
              </span>
            )}
          </div>

          {/* Honest Real Stage Timeline (Zero fake percentage progress) */}
          {(isGenerating || (jobStage && jobStage !== 'completed')) && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Generation Pipeline
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ORDERED_STAGES.map((st, idx) => {
                  const activeIdx = jobStage ? ORDERED_STAGES.indexOf(jobStage) : -1;
                  const done = activeIdx > idx;
                  const active = activeIdx === idx && isGenerating;
                  return (
                    <div
                      key={st}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : done
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{IMAGE_JOB_STAGE_LABELS[st]}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Output Canvas */}
          {generatedResults.length === 0 ? (
            <div className="min-h-[320px] rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center p-6 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <ImageIcon className="w-7 h-7" />
              </div>
              <div className="max-w-sm space-y-1">
                <p className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                  {studioConfig?.ready
                    ? 'Ready to Generate Real AI Artwork'
                    : 'Waiting for Active Image Provider'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {studioConfig?.ready
                    ? 'Enter your scene or concept on the left, optionally enhance your prompt, and click Generate Image.'
                    : 'Configure a free HF_TOKEN (FLUX.1-schnell) or optional paid image provider in server Secrets to render high-resolution AI images here.'}
                </p>
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-4 ${
                generatedResults.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {generatedResults.map((img, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 space-y-2.5 p-3"
                >
                  <img
                    src={img.dataUrl}
                    alt={lastCompletedMeta?.prompt || 'Generated artwork'}
                    className="w-full max-h-[420px] object-contain rounded-xl bg-slate-900/5"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadUrl(img.dataUrl, 'naroxa-studio')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditFromImage(img.dataUrl, `generated-${idx + 1}.png`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={savingId === idx}
                      onClick={() => void handleManualSaveCreation(img, idx)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingId === idx ? 'Saving...' : 'Save Copy'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* My Creations Personal History Gallery */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              My Creations ({creations.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAuthenticated
                ? 'Your saved AI image creations synced privately in Cloud Firestore & Firebase Storage.'
                : 'Sign in with Google to save and manage your generated creations across devices.'}
            </p>
          </div>
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Sign In to Sync Gallery
            </button>
          )}
        </div>

        {creations.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
            No saved image creations yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {creations.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setPreviewModalItem(item)}
                  className="relative group block w-full aspect-square bg-slate-900/10 overflow-hidden cursor-pointer"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.prompt}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3.5 h-3.5" />
                  </span>
                </button>
                <div className="p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                    {item.prompt}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span className="uppercase font-bold">{item.style.replace('_', ' ')}</span>
                    <span>{item.aspectRatio}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => handleReusePrompt(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reuse</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownloadUrl(item.imageUrl, 'naroxa-creation')}
                        aria-label="Download creation"
                        className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCreation(item)}
                        aria-label="Delete creation"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Fullscreen Creation Preview Modal */}
      {previewModalItem && (
        <div
          onClick={() => setPreviewModalItem(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {previewModalItem.prompt}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {previewModalItem.style.replace('_', ' ')} • {previewModalItem.aspectRatio} • {previewModalItem.model}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewModalItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-4">
              <img
                src={previewModalItem.imageUrl}
                alt={previewModalItem.prompt}
                className="max-h-[60vh] max-w-full object-contain rounded-xl"
              />
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleReusePrompt(previewModalItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reuse Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEditFromImage(previewModalItem.imageUrl, `${previewModalItem.id}.png`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Edit This Image</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadUrl(previewModalItem.imageUrl, 'naroxa-creation')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCreation(previewModalItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
