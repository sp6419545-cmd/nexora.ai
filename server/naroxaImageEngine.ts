import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import OpenAI, { toFile } from 'openai';
import { GoogleGenAI } from '@google/genai';
import type {
  ImageStudioAspectRatio,
  ImageStudioJobStage,
  ImageStudioStyleId,
  NaroxaImageAdminConfig,
  NaroxaImageProviderCapability,
  NaroxaImageProviderId,
} from '../src/types/index.ts';
import {
  buildLocalEnhancedImagePrompt,
  getDefaultProviderCapabilities,
  IMAGE_JOB_STAGE_LABELS,
  IMAGE_STUDIO_STYLES,
} from '../src/utils/imageStudioUtils.ts';
import {
  DEFAULT_HF_IMAGE_MODEL,
  FALLBACK_HF_IMAGE_MODEL,
  GEMINI_IMAGE_BILLING_MODEL,
  isValidHfRepoModelName,
  isValidImageModelName,
} from '../src/utils/aiRouter.ts';
import { classifyOpenAiError, redactSecretStrings } from '../src/utils/aiDiagnostics.ts';
import {
  createOpenAiClient,
  getOpenAiApiKey,
} from './nexoraOpenAiEngine.ts';
import {
  getGeminiApiKey,
  getHuggingFaceToken,
  isPlaceholderSecret,
  type NexoraMultiAiEngine,
} from './nexoraMultiAiEngine.ts';

export interface ImageJobResultImage {
  dataUrl: string;
  mimeType: string;
  width?: number;
  height?: number;
}

export interface NaroxaImageJobRecord {
  jobId: string;
  userId: string;
  ownerKey: string;
  clientRequestId?: string;
  mode: 'generate' | 'edit';
  originalPrompt: string;
  enhancedPrompt: string;
  style: ImageStudioStyleId;
  aspectRatio: ImageStudioAspectRatio;
  quality: string;
  variations: number;
  providerId: NaroxaImageProviderId;
  model: string;
  status: 'processing' | 'completed' | 'failed' | 'cancelled';
  stage: ImageStudioJobStage;
  stageLabel: string;
  images: ImageJobResultImage[];
  errorCode?: string;
  errorMessage?: string;
  setupRequired?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  completedAtMs?: number;
  abortController: AbortController;
}

export interface ImageEngineErrorEntry {
  id: string;
  timestamp: string;
  providerId: NaroxaImageProviderId;
  code: string;
  message: string;
}

export interface ImageEngineDeps {
  multiAiEngine: NexoraMultiAiEngine;
  verifyUser: (
    req: Request
  ) => Promise<{ ok: true; uid: string; email: string; isSuperAdmin: boolean } | { ok: false; status: number; reason: string }>;
  enforceAiEnabled: (req: Request, res: Response) => Promise<boolean>;
}

const IMAGE_CONFIG_FILE = path.resolve(process.cwd(), '.nexora_image_config.json');
const MAX_JOBS_TO_KEEP = 80;
const JOB_RETENTION_MS = 30 * 60 * 1000;
const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_PROVIDER_IDS = new Set<NaroxaImageProviderId>([
  'huggingface_free',
  'gemini_image',
  'openai_image',
  'stability_image',
]);

function parseValidatedReferenceImage(dataUrl: string): { mimeType: string; base64Data: string; buffer: Buffer } | null {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_REFERENCE_IMAGE_BYTES) return null;
  return { mimeType, base64Data, buffer };
}

function getStabilityApiKey(): string | null {
  const key = (process.env.STABILITY_API_KEY || '').trim();
  if (!key || isPlaceholderSecret(key) || key.length < 20 || /^\d+$/.test(key)) {
    return null;
  }
  return key;
}

function getDefaultModelForProvider(providerId: NaroxaImageProviderId): string {
  switch (providerId) {
    case 'huggingface_free': {
      const envModel = (process.env.HF_IMAGE_MODEL || '').trim();
      return envModel && isValidHfRepoModelName(envModel) ? envModel : DEFAULT_HF_IMAGE_MODEL;
    }
    case 'gemini_image':
      return GEMINI_IMAGE_BILLING_MODEL;
    case 'stability_image':
      return 'sd3.5-large';
    case 'openai_image':
    default:
      return 'gpt-image-1';
  }
}

export function createNaroxaImageRouter(deps: ImageEngineDeps) {
  const router = express.Router();

  let adminConfig: NaroxaImageAdminConfig = loadPersistedImageConfig();
  const jobs = new Map<string, NaroxaImageJobRecord>();
  const requestDedupe = new Map<string, string>();
  const dailyUserCounts = new Map<string, number>();
  const errorHistory: ImageEngineErrorEntry[] = [];
  let totalGenerated = 0;
  let totalEdited = 0;
  let totalFailed = 0;

  function loadPersistedImageConfig(): NaroxaImageAdminConfig {
    const defaultProvider: NaroxaImageProviderId = 'huggingface_free';
    const defaults: NaroxaImageAdminConfig = {
      activeProviderId: defaultProvider,
      activeModel: getDefaultModelForProvider(defaultProvider),
      imageGenerationEnabled: true,
      promptEnhancementEnabled: true,
      maxVariationsPerRequest: 2,
      dailyUserLimit: 30,
      updatedAt: new Date().toISOString(),
    };
    try {
      if (fs.existsSync(IMAGE_CONFIG_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(IMAGE_CONFIG_FILE, 'utf-8'));
        if (parsed && typeof parsed === 'object') {
          const validProvider: NaroxaImageProviderId = ALLOWED_PROVIDER_IDS.has(parsed.activeProviderId)
            ? parsed.activeProviderId
            : defaultProvider;
          const rawModel = typeof parsed.activeModel === 'string' ? parsed.activeModel.trim() : '';
          const safeModel =
            rawModel && isValidImageModelName(rawModel)
              ? rawModel
              : getDefaultModelForProvider(validProvider);
          return {
            ...defaults,
            activeProviderId: validProvider,
            activeModel: safeModel,
            imageGenerationEnabled:
              typeof parsed.imageGenerationEnabled === 'boolean' ? parsed.imageGenerationEnabled : true,
            promptEnhancementEnabled:
              typeof parsed.promptEnhancementEnabled === 'boolean' ? parsed.promptEnhancementEnabled : true,
            maxVariationsPerRequest:
              Number(parsed.maxVariationsPerRequest) >= 1 && Number(parsed.maxVariationsPerRequest) <= 4
                ? Math.round(Number(parsed.maxVariationsPerRequest))
                : 2,
            dailyUserLimit:
              Number(parsed.dailyUserLimit) >= 1 && Number(parsed.dailyUserLimit) <= 500
                ? Math.round(Number(parsed.dailyUserLimit))
                : 30,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
            updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : undefined,
          };
        }
      }
    } catch {
      // Fallback safely to defaults
    }
    return defaults;
  }

  function persistImageConfig(next: NaroxaImageAdminConfig) {
    try {
      fs.writeFileSync(IMAGE_CONFIG_FILE, JSON.stringify(next, null, 2), 'utf-8');
    } catch {
      // Read-only fs safe fallback
    }
  }

  function recordImageError(providerId: NaroxaImageProviderId, code: string, message: string) {
    totalFailed += 1;
    errorHistory.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      providerId,
      code,
      message: redactSecretStrings(String(message || 'Image generation failed')).slice(0, 300),
    });
    if (errorHistory.length > 40) errorHistory.length = 40;
  }

  function getEnvProviderFlags() {
    const huggingFaceConfigured = Boolean(getHuggingFaceToken());
    const geminiImageConfigured = Boolean(getGeminiApiKey());
    const openaiConfigured = Boolean(getOpenAiApiKey());
    const stabilityConfigured = Boolean(getStabilityApiKey());
    return {
      huggingFaceConfigured,
      geminiImageConfigured,
      openaiConfigured,
      stabilityConfigured,
    };
  }

  function getCapabilities(): NaroxaImageProviderCapability[] {
    const flags = getEnvProviderFlags();
    return getDefaultProviderCapabilities({
      ...flags,
      activeProviderId: adminConfig.activeProviderId,
    }).map((cap) => ({
      ...cap,
      enabled: cap.configured && adminConfig.imageGenerationEnabled && cap.providerId === adminConfig.activeProviderId,
    }));
  }

  function resolveActiveProviderStatus(): {
    ready: boolean;
    activeProvider: NaroxaImageProviderCapability;
    setupMessage: string;
  } {
    const caps = getCapabilities();
    const configuredPrimary = caps.find((c) => c.providerId === adminConfig.activeProviderId) || caps[0];
    if (!adminConfig.imageGenerationEnabled) {
      return {
        ready: false,
        activeProvider: configuredPrimary,
        setupMessage: 'Image Studio generation is currently paused by the platform administrator.',
      };
    }

    // If active provider has a key, use it; otherwise fail over cleanly to Hugging Face Free Tier or any configured provider
    if (configuredPrimary.configured) {
      return { ready: true, activeProvider: configuredPrimary, setupMessage: '' };
    }

    const fallbackOrder: NaroxaImageProviderId[] = ['huggingface_free', 'openai_image', 'stability_image', 'gemini_image'];
    for (const candidateId of fallbackOrder) {
      const candidate = caps.find((c) => c.providerId === candidateId);
      if (candidate?.configured) {
        return { ready: true, activeProvider: candidate, setupMessage: '' };
      }
    }

    return {
      ready: false,
      activeProvider: configuredPrimary,
      setupMessage: `Real AI image generation requires HF_TOKEN (Free Tier FLUX.1-schnell) or an optional paid image key configured in server Secrets. ${configuredPrimary.setupHint}`,
    };
  }

  async function resolveCallerIdentity(req: Request): Promise<{ ownerKey: string; userId: string; isSuperAdmin: boolean }> {
    const auth = await deps.verifyUser(req).catch(() => ({ ok: false as const, status: 401, reason: 'UNAUTHENTICATED' }));
    if (auth.ok) {
      return {
        ownerKey: `uid:${auth.uid}`,
        userId: auth.uid,
        isSuperAdmin: auth.isSuperAdmin,
      };
    }
    const rawClientId = String(req.headers['x-nexora-client-id'] || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const clientSuffix = rawClientId || String(req.ip || 'anon');
    return {
      ownerKey: `guest:${clientSuffix}`,
      userId: `guest:${clientSuffix}`,
      isSuperAdmin: false,
    };
  }

  function pruneOldJobs() {
    const now = Date.now();
    for (const [id, job] of jobs.entries()) {
      if (job.status !== 'processing' && now - job.updatedAtMs > JOB_RETENTION_MS) {
        jobs.delete(id);
      }
    }
    if (jobs.size > MAX_JOBS_TO_KEEP) {
      const sorted = Array.from(jobs.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
      for (const j of sorted.slice(0, jobs.size - MAX_JOBS_TO_KEEP)) {
        if (j.status !== 'processing') jobs.delete(j.jobId);
      }
    }
  }

  async function enhancePromptWithAi(params: {
    prompt: string;
    style: ImageStudioStyleId;
    aspectRatio: ImageStudioAspectRatio;
    mode: 'generate' | 'edit';
    editInstruction?: string;
  }): Promise<{ enhancedPrompt: string; enhancedByAi: boolean }> {
    const localFallback = buildLocalEnhancedImagePrompt(params);
    if (!adminConfig.promptEnhancementEnabled) {
      return { enhancedPrompt: params.prompt.trim(), enhancedByAi: false };
    }

    if (!deps.multiAiEngine.isConfigured()) {
      return { enhancedPrompt: localFallback, enhancedByAi: false };
    }

    const styleMeta = IMAGE_STUDIO_STYLES.find((s) => s.id === params.style) || IMAGE_STUDIO_STYLES[0];
    const userInstruction =
      params.mode === 'edit'
        ? `User wants to edit an existing image with instruction: "${params.editInstruction || params.prompt}". Preferred style: ${styleMeta.label}.`
        : `User prompt: "${params.prompt}". Style: ${styleMeta.label} (${styleMeta.promptModifiers}). Aspect ratio: ${params.aspectRatio}.`;

    const sysPrompt =
      'You are an expert AI Image Prompt Enhancer. Rewrite the user prompt into one vivid, accurate English image-generation prompt (max 85 words). If the user prompt is in Hindi or Hinglish, accurately preserve every object, cultural detail, and scene meaning in clear English. Emphasize realistic lighting, natural textures, accurate proportions, clean edges, cohesive depth, and NO unwanted random text. Output ONLY the enhanced prompt string.';

    try {
      const resp = await deps.multiAiEngine.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: userInstruction }] }],
        instructions: sysPrompt,
        thinkingDepth: 'MINIMAL',
        maxOutputTokens: 180,
        timeoutMs: 12_000,
      });
      const text = resp.text.trim().replace(/^["']|["']$/g, '');
      if (text && text.length >= 12) {
        return { enhancedPrompt: text.slice(0, 700), enhancedByAi: true };
      }
    } catch {
      // Safe fallback to deterministic enhancement engine
    }
    return { enhancedPrompt: localFallback, enhancedByAi: false };
  }

  async function invokeHuggingFaceFreeImage(params: {
    model: string;
    prompt: string;
    aspectRatio: ImageStudioAspectRatio;
    quality: string;
    variations: number;
    signal: AbortSignal;
  }): Promise<ImageJobResultImage[]> {
    const hfToken = getHuggingFaceToken();
    if (!hfToken) {
      throw Object.assign(new Error('HF_TOKEN is not configured on server.'), {
        code: 'IMAGE_PROVIDER_NOT_CONFIGURED',
        setupRequired: true,
      });
    }

    const hfDimensions: Record<string, { width: number; height: number }> = {
      '1:1': { width: 1024, height: 1024 },
      '16:9': { width: 1024, height: 576 },
      '9:16': { width: 576, height: 1024 },
      '4:3': { width: 1024, height: 768 },
      '3:2': { width: 1024, height: 688 },
    };
    const dims = hfDimensions[params.aspectRatio] || hfDimensions['1:1'];
    const modelsToTry = Array.from(
      new Set([
        params.model || DEFAULT_HF_IMAGE_MODEL,
        DEFAULT_HF_IMAGE_MODEL,
        FALLBACK_HF_IMAGE_MODEL,
      ])
    );

    const count = Math.min(Math.max(1, params.variations), 2);
    const results: ImageJobResultImage[] = [];

    for (let i = 0; i < count; i++) {
      let generated: ImageJobResultImage | null = null;
      let lastErr: any;

      for (const candidateModel of modelsToTry) {
        if (params.signal.aborted) {
          throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError' });
        }
        try {
          const url = `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(candidateModel).replace(/%2F/g, '/')}`;
          const bodyPayload = {
            inputs: count > 1 ? `${params.prompt} (variation ${i + 1})` : params.prompt,
            parameters: {
              width: dims.width,
              height: dims.height,
              num_inference_steps: params.quality === 'high' && !candidateModel.includes('schnell') ? 24 : 4,
            },
          };

          let resp = await fetch(url, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${hfToken}`,
              'Content-Type': 'application/json',
              Accept: 'image/png',
            },
            signal: params.signal,
            body: JSON.stringify(bodyPayload),
          });

          // Handle HF model cold-start 503 with short polite wait
          if (resp.status === 503) {
            const loadingJson: any = await resp.json().catch(() => ({}));
            const waitSec = Math.min(12, Math.max(3, Math.ceil(Number(loadingJson?.estimated_time || 5))));
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            if (params.signal.aborted) throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError' });
            resp = await fetch(url, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${hfToken}`,
                'Content-Type': 'application/json',
                Accept: 'image/png',
              },
              signal: params.signal,
              body: JSON.stringify(bodyPayload),
            });
          }

          if (!resp.ok) {
            const errTxt = redactSecretStrings(await resp.text().catch(() => `HTTP ${resp.status}`));
            throw Object.assign(new Error(errTxt || `Hugging Face image error (${resp.status})`), {
              code: resp.status === 401 || resp.status === 403 ? 'AI_KEY_INVALID' : 'HF_IMAGE_FAILED',
              setupRequired: resp.status === 401 || resp.status === 403,
            });
          }

          const contentType = (resp.headers.get('content-type') || 'image/png').split(';')[0].trim();
          if (!contentType.startsWith('image/')) {
            const nonImg = redactSecretStrings(await resp.text().catch(() => 'Unexpected response format'));
            throw Object.assign(new Error(nonImg), { code: 'HF_IMAGE_FAILED' });
          }

          const buf = Buffer.from(await resp.arrayBuffer());
          if (buf.length === 0) {
            throw Object.assign(new Error('Empty image buffer returned by Hugging Face'), { code: 'IMAGE_EMPTY_OUTPUT' });
          }

          generated = {
            mimeType: contentType,
            dataUrl: `data:${contentType};base64,${buf.toString('base64')}`,
            width: dims.width,
            height: dims.height,
          };
          break;
        } catch (err: any) {
          if (err?.name === 'AbortError' || params.signal.aborted) throw err;
          lastErr = err;
        }
      }

      if (!generated) {
        throw lastErr || new Error('Hugging Face Free Tier image inference failed.');
      }
      results.push(generated);
    }

    return results;
  }

  async function invokeGeminiImage(params: {
    prompt: string;
    aspectRatio: ImageStudioAspectRatio;
    variations: number;
    mode: 'generate' | 'edit';
    referenceImageDataUrl?: string;
    signal: AbortSignal;
  }): Promise<ImageJobResultImage[]> {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      throw Object.assign(new Error('GEMINI_API_KEY is not configured on server.'), {
        code: 'IMAGE_PROVIDER_NOT_CONFIGURED',
        setupRequired: true,
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contents: any[] = [];
    if (params.mode === 'edit' && params.referenceImageDataUrl) {
      const parsed = parseValidatedReferenceImage(params.referenceImageDataUrl);
      if (!parsed) {
        throw Object.assign(new Error('Invalid reference image payload (PNG/JPEG/WEBP <= 8MB only).'), {
          code: 'INVALID_REQUEST',
        });
      }
      contents.push({
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.base64Data,
        },
      });
    }
    contents.push(params.prompt);

    const ratio = params.aspectRatio === 'custom' ? '1:1' : params.aspectRatio;
    const count = Math.min(Math.max(1, params.variations), 2);
    const images: ImageJobResultImage[] = [];

    for (let i = 0; i < count; i++) {
      if (params.signal.aborted) throw Object.assign(new Error('USER_CANCELLED'), { name: 'AbortError' });
      try {
        const resp = await ai.models.generateContent({
          model: GEMINI_IMAGE_BILLING_MODEL,
          contents,
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: {
              aspectRatio: ratio,
            },
            abortSignal: params.signal,
          },
        });
        const parts = resp?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p: any) => p?.inlineData?.data);
        if (!imgPart?.inlineData?.data) {
          throw Object.assign(new Error('Gemini Image returned no image data.'), { code: 'IMAGE_EMPTY_OUTPUT' });
        }
        const mimeType = imgPart.inlineData.mimeType || 'image/png';
        images.push({
          mimeType,
          dataUrl: `data:${mimeType};base64,${imgPart.inlineData.data}`,
        });
      } catch (err: any) {
        if (err?.name === 'AbortError' || params.signal.aborted) throw err;
        const rawMsg = redactSecretStrings(err?.message || '');
        const needsBilling = /billing|billed|payment|quota|permission/i.test(rawMsg);
        throw Object.assign(
          new Error(
            needsBilling
              ? 'Gemini Image generation requires a billing-enabled Cloud project. Switch active provider to Hugging Face Free Tier (HF_TOKEN) for $0 image generation.'
              : rawMsg || 'Gemini Image generation failed.'
          ),
          {
            code: needsBilling ? 'BILLING_REQUIRED' : 'GEMINI_IMAGE_FAILED',
            setupRequired: needsBilling,
          }
        );
      }
    }

    return images;
  }

  async function invokeConfiguredImageProvider(params: {
    providerId: NaroxaImageProviderId;
    model: string;
    prompt: string;
    aspectRatio: ImageStudioAspectRatio;
    quality: string;
    variations: number;
    mode: 'generate' | 'edit';
    referenceImageDataUrl?: string;
    signal: AbortSignal;
  }): Promise<ImageJobResultImage[]> {
    if (params.providerId === 'huggingface_free') {
      if (params.mode === 'edit') {
        throw Object.assign(
          new Error('Image-to-image editing is available when a paid editing provider (OpenAI / Stability / Gemini Image) is enabled, or generate a new image from text prompt on Hugging Face Free Tier.'),
          { code: 'EDIT_UNSUPPORTED_ON_FREE_TIER' }
        );
      }
      return invokeHuggingFaceFreeImage(params);
    }

    if (params.providerId === 'gemini_image') {
      return invokeGeminiImage(params);
    }

    if (params.providerId === 'openai_image') {
      const apiKey = getOpenAiApiKey();
      if (!apiKey) {
        throw Object.assign(new Error('OPENAI_API_KEY is not configured on server.'), {
          code: 'IMAGE_PROVIDER_NOT_CONFIGURED',
          setupRequired: true,
        });
      }

      const client: OpenAI = createOpenAiClient(apiKey, 90_000);
      const sizeMap: Record<string, '1024x1024' | '1536x1024' | '1024x1536'> = {
        '1:1': '1024x1024',
        '16:9': '1536x1024',
        '9:16': '1024x1536',
        '4:3': '1536x1024',
        '3:2': '1536x1024',
      };
      const imageSize = sizeMap[params.aspectRatio] || '1024x1024';
      const imageQuality: 'medium' | 'high' = params.quality === 'high' ? 'high' : 'medium';
      const count = Math.min(Math.max(1, params.variations), 4);
      const imageModel =
        params.model && !params.model.toLowerCase().includes('gemini')
          ? params.model
          : 'gpt-image-1';

      try {
        let resp: OpenAI.Images.ImagesResponse;
        if (params.mode === 'edit' && params.referenceImageDataUrl) {
          const parsed = parseValidatedReferenceImage(params.referenceImageDataUrl);
          if (!parsed) {
            throw Object.assign(new Error('Invalid reference image payload (PNG/JPEG/WEBP <= 8MB only).'), {
              code: 'INVALID_REQUEST',
            });
          }
          const ext = parsed.mimeType.split('/')[1] || 'png';
          const uploadable = await toFile(parsed.buffer, `reference.${ext}`, { type: parsed.mimeType });
          resp = await client.images.edit(
            {
              model: imageModel,
              image: uploadable,
              prompt: params.prompt,
              n: count,
              size: imageSize,
              quality: imageQuality,
            },
            { signal: params.signal }
          );
        } else {
          resp = await client.images.generate(
            {
              model: imageModel,
              prompt: params.prompt,
              n: count,
              size: imageSize,
              quality: imageQuality,
            },
            { signal: params.signal }
          );
        }

        const images: ImageJobResultImage[] = (resp.data || [])
          .filter((d) => typeof d?.b64_json === 'string' && d.b64_json.length > 0)
          .map((d) => ({
            mimeType: 'image/png',
            dataUrl: `data:image/png;base64,${d.b64_json}`,
          }));

        if (images.length === 0) {
          throw Object.assign(new Error('OpenAI returned no image payload.'), { code: 'IMAGE_EMPTY_OUTPUT' });
        }
        return images;
      } catch (err: any) {
        if (err?.name === 'AbortError' || params.signal.aborted) throw err;
        const classified = classifyOpenAiError({
          code: err?.code,
          status: err?.status,
          message: err?.message,
          name: err?.name,
          type: err?.type || err?.error?.type,
        });
        throw Object.assign(new Error(classified.adminSummary), {
          code: classified.category,
          setupRequired:
            classified.category === 'MISSING_API_KEY' ||
            classified.category === 'INVALID_API_KEY' ||
            classified.category === 'INSUFFICIENT_CREDITS',
        });
      }
    }

    // stability_image
    const stabilityKey = getStabilityApiKey();
    if (!stabilityKey) {
      throw Object.assign(new Error('STABILITY_API_KEY is not configured or invalid on server.'), {
        code: 'IMAGE_PROVIDER_NOT_CONFIGURED',
        setupRequired: true,
      });
    }
    const formData = new FormData();
    formData.append('prompt', params.prompt);
    formData.append('aspect_ratio', params.aspectRatio === 'custom' ? '1:1' : params.aspectRatio);
    formData.append('output_format', 'png');

    const stabResp = await fetch('https://api.stability.ai/v2beta/stable-image/generate/core', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stabilityKey}`,
        Accept: 'application/json',
      },
      signal: params.signal,
      body: formData,
    });
    const stabJson: any = await stabResp.json().catch(() => ({}));
    if (!stabResp.ok || !stabJson?.image) {
      throw Object.assign(new Error(redactSecretStrings(stabJson?.errors?.[0] || `Stability error (${stabResp.status})`)), {
        code: 'STABILITY_IMAGE_FAILED',
      });
    }
    return [
      {
        mimeType: 'image/png',
        dataUrl: `data:image/png;base64,${stabJson.image}`,
      },
    ];
  }

  async function processJobAsync(job: NaroxaImageJobRecord, referenceImageDataUrl?: string) {
    try {
      const setStage = (stage: ImageStudioJobStage) => {
        if (job.status !== 'processing') return;
        job.stage = stage;
        job.stageLabel = IMAGE_JOB_STAGE_LABELS[stage];
        job.updatedAtMs = Date.now();
      };

      setStage('preparing_prompt');
      if (job.abortController.signal.aborted) return;

      const enhanced = await enhancePromptWithAi({
        prompt: job.originalPrompt,
        style: job.style,
        aspectRatio: job.aspectRatio,
        mode: job.mode,
        editInstruction: job.mode === 'edit' ? job.originalPrompt : undefined,
      });
      job.enhancedPrompt = enhanced.enhancedPrompt;

      if (job.abortController.signal.aborted) return;
      setStage('sending_request');

      setStage('generating_image');
      const images = await invokeConfiguredImageProvider({
        providerId: job.providerId,
        model: job.model,
        prompt: job.enhancedPrompt,
        aspectRatio: job.aspectRatio,
        quality: job.quality,
        variations: job.variations,
        mode: job.mode,
        referenceImageDataUrl,
        signal: job.abortController.signal,
      });

      if (job.abortController.signal.aborted) return;
      setStage('processing_result');

      job.images = images;
      job.status = 'completed';
      job.stage = 'completed';
      job.stageLabel = IMAGE_JOB_STAGE_LABELS.completed;
      job.completedAtMs = Date.now();
      job.updatedAtMs = Date.now();

      if (job.mode === 'edit') totalEdited += images.length;
      else totalGenerated += images.length;
    } catch (err: any) {
      if (job.abortController.signal.aborted || err?.name === 'AbortError') {
        job.status = 'cancelled';
        job.stage = 'cancelled';
        job.stageLabel = IMAGE_JOB_STAGE_LABELS.cancelled;
        job.completedAtMs = Date.now();
        job.updatedAtMs = Date.now();
        return;
      }

      const code = String(err?.code || 'IMAGE_GENERATION_FAILED');
      const msg = redactSecretStrings(String(err?.message || 'Unable to generate image with current provider.'));
      recordImageError(job.providerId, code, msg);
      job.status = 'failed';
      job.stage = 'failed';
      job.stageLabel = IMAGE_JOB_STAGE_LABELS.failed;
      job.errorCode = code;
      job.errorMessage = msg;
      job.setupRequired = Boolean(err?.setupRequired || code === 'IMAGE_PROVIDER_NOT_CONFIGURED');
      job.completedAtMs = Date.now();
      job.updatedAtMs = Date.now();
    }
  }

  // Public/User Image Studio config & provider readiness
  router.get('/config', (_req: Request, res: Response) => {
    const providerStatus = resolveActiveProviderStatus();
    res.json({
      ready: providerStatus.ready,
      setupMessage: providerStatus.setupMessage,
      config: {
        activeProviderId: providerStatus.activeProvider.providerId,
        activeModel:
          providerStatus.activeProvider.providerId === adminConfig.activeProviderId
            ? adminConfig.activeModel
            : providerStatus.activeProvider.models[0],
        imageGenerationEnabled: adminConfig.imageGenerationEnabled,
        promptEnhancementEnabled: adminConfig.promptEnhancementEnabled,
        maxVariationsPerRequest: adminConfig.maxVariationsPerRequest,
        dailyUserLimit: adminConfig.dailyUserLimit,
      },
      activeProvider: providerStatus.activeProvider,
      providers: getCapabilities(),
    });
  });

  // Smart Prompt Enhancement (Multi-AI Engine + bilingual local fallback)
  router.post('/enhance-prompt', async (req: Request, res: Response) => {
    if (!(await deps.enforceAiEnabled(req, res))) return;
    const rawPrompt = String(req.body?.prompt || '').trim();
    const style = (req.body?.style || 'realistic') as ImageStudioStyleId;
    const aspectRatio = (req.body?.aspectRatio || '1:1') as ImageStudioAspectRatio;
    const mode = req.body?.mode === 'edit' ? 'edit' : 'generate';

    if (!rawPrompt) {
      res.status(400).json({ error: 'EMPTY_PROMPT', message: 'Please enter a prompt first.' });
      return;
    }
    if (rawPrompt.length > 2000) {
      res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Prompt must be 2,000 characters or fewer.' });
      return;
    }

    const result = await enhancePromptWithAi({
      prompt: rawPrompt,
      style,
      aspectRatio,
      mode,
    });
    res.json({
      ok: true,
      originalPrompt: rawPrompt,
      enhancedPrompt: result.enhancedPrompt,
      enhancedByAi: result.enhancedByAi,
    });
  });

  // Start async Image Generation / Editing Job
  router.post('/jobs', async (req: Request, res: Response) => {
    if (!(await deps.enforceAiEnabled(req, res))) return;
    pruneOldJobs();

    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'EMPTY_PROMPT', message: 'Please describe the image you want to create.' });
      return;
    }
    if (prompt.length > 2000) {
      res.status(400).json({ error: 'PROMPT_TOO_LONG', message: 'Prompt must be 2,000 characters or fewer.' });
      return;
    }

    const mode: 'generate' | 'edit' = req.body?.mode === 'edit' ? 'edit' : 'generate';
    const referenceImageDataUrl =
      typeof req.body?.referenceImage === 'string' ? req.body.referenceImage : undefined;

    if (mode === 'edit') {
      if (!referenceImageDataUrl) {
        res.status(400).json({
          error: 'REFERENCE_IMAGE_REQUIRED',
          message: 'Please upload or select a reference image to edit.',
        });
        return;
      }
      if (!parseValidatedReferenceImage(referenceImageDataUrl)) {
        res.status(400).json({
          error: 'INVALID_REFERENCE_IMAGE',
          message: 'Reference image must be a valid PNG, JPEG, or WEBP data URL under 8 MB.',
        });
        return;
      }
    }

    const providerStatus = resolveActiveProviderStatus();
    if (!providerStatus.ready) {
      res.status(503).json({
        error: 'IMAGE_PROVIDER_NOT_CONFIGURED',
        setupRequired: true,
        message: providerStatus.setupMessage,
        activeProvider: providerStatus.activeProvider,
      });
      return;
    }

    const caller = await resolveCallerIdentity(req);
    const dateKey = new Date().toISOString().slice(0, 10);
    const limitKey = `${caller.userId}:${dateKey}`;
    const usedToday = dailyUserCounts.get(limitKey) || 0;
    if (usedToday >= adminConfig.dailyUserLimit) {
      res.status(429).json({
        error: 'USER_DAILY_IMAGE_LIMIT',
        message: `Daily studio allowance (${adminConfig.dailyUserLimit} requests) reached. Administrator can adjust this in AI Configuration.`,
      });
      return;
    }

    const clientRequestId =
      typeof req.body?.clientRequestId === 'string' ? req.body.clientRequestId.trim().slice(0, 80) : '';
    if (clientRequestId) {
      const prevId = requestDedupe.get(`${caller.ownerKey}:${clientRequestId}`);
      const prevJob = prevId ? jobs.get(prevId) : undefined;
      if (prevJob && prevJob.status === 'processing') {
        res.status(202).json({
          jobId: prevJob.jobId,
          status: prevJob.status,
          stage: prevJob.stage,
          stageLabel: prevJob.stageLabel,
          deduplicated: true,
        });
        return;
      }
    }

    const requestedVariations = Number(req.body?.variations) || 1;
    const allowedVariations = providerStatus.activeProvider.supportedVariations;
    const safeVariations = allowedVariations.includes(requestedVariations)
      ? Math.min(requestedVariations, adminConfig.maxVariationsPerRequest)
      : allowedVariations[0] || 1;

    dailyUserCounts.set(limitKey, usedToday + 1);

    const jobId = crypto.randomUUID();
    const now = Date.now();
    const activeProviderId = providerStatus.activeProvider.providerId;
    const selectedModel =
      activeProviderId === adminConfig.activeProviderId && adminConfig.activeModel
        ? adminConfig.activeModel
        : providerStatus.activeProvider.models[0];

    const job: NaroxaImageJobRecord = {
      jobId,
      userId: caller.userId,
      ownerKey: caller.ownerKey,
      ...(clientRequestId ? { clientRequestId } : {}),
      mode,
      originalPrompt: prompt.slice(0, 1500),
      enhancedPrompt: prompt.slice(0, 1500),
      style: (req.body?.style || 'realistic') as ImageStudioStyleId,
      aspectRatio: (req.body?.aspectRatio || '1:1') as ImageStudioAspectRatio,
      quality: String(req.body?.quality || 'standard'),
      variations: safeVariations,
      providerId: activeProviderId,
      model: selectedModel,
      status: 'processing',
      stage: 'preparing_prompt',
      stageLabel: IMAGE_JOB_STAGE_LABELS.preparing_prompt,
      images: [],
      createdAtMs: now,
      updatedAtMs: now,
      abortController: new AbortController(),
    };

    jobs.set(jobId, job);
    if (clientRequestId) requestDedupe.set(`${caller.ownerKey}:${clientRequestId}`, jobId);

    void processJobAsync(job, referenceImageDataUrl);

    res.status(202).json({
      jobId: job.jobId,
      status: job.status,
      stage: job.stage,
      stageLabel: job.stageLabel,
      providerId: job.providerId,
      model: job.model,
    });
  });

  // Poll job status (ownership-enforced to prevent cross-session IDOR)
  router.get('/jobs/:jobId', async (req: Request, res: Response) => {
    const job = jobs.get(String(req.params.jobId || '').trim());
    if (!job) {
      res.status(404).json({ error: 'JOB_NOT_FOUND', message: 'Image job expired or not found.' });
      return;
    }
    const caller = await resolveCallerIdentity(req);
    if (job.ownerKey !== caller.ownerKey && !caller.isSuperAdmin) {
      res.status(403).json({ error: 'FORBIDDEN_JOB_ACCESS', message: 'Not authorized to access this image job.' });
      return;
    }

    res.json({
      jobId: job.jobId,
      status: job.status,
      stage: job.stage,
      stageLabel: job.stageLabel,
      mode: job.mode,
      providerId: job.providerId,
      model: job.model,
      originalPrompt: job.originalPrompt,
      enhancedPrompt: job.enhancedPrompt,
      images: job.images,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
      setupRequired: job.setupRequired,
      elapsedMs: Math.max(0, (job.completedAtMs ?? Date.now()) - job.createdAtMs),
    });
  });

  // Cancel active job (ownership-enforced)
  router.post('/jobs/:jobId/cancel', async (req: Request, res: Response) => {
    const job = jobs.get(String(req.params.jobId || '').trim());
    if (!job) {
      res.status(404).json({ error: 'JOB_NOT_FOUND', message: 'Image job expired or not found.' });
      return;
    }
    const caller = await resolveCallerIdentity(req);
    if (job.ownerKey !== caller.ownerKey && !caller.isSuperAdmin) {
      res.status(403).json({ error: 'FORBIDDEN_JOB_ACCESS', message: 'Not authorized to cancel this image job.' });
      return;
    }
    if (job.status === 'processing') {
      job.status = 'cancelled';
      job.stage = 'cancelled';
      job.stageLabel = IMAGE_JOB_STAGE_LABELS.cancelled;
      job.completedAtMs = Date.now();
      job.updatedAtMs = Date.now();
      job.abortController.abort();
    }
    res.json({ ok: true, cancelled: true });
  });

  // Admin Image Studio Configuration & Telemetry
  async function requireAdmin(req: Request, res: Response) {
    try {
      const auth = await deps.verifyUser(req);
      if (!auth.ok) {
        res.status(auth.status).json({ error: auth.reason, message: 'Authentication required.' });
        return null;
      }
      if (!auth.isSuperAdmin) {
        res.status(403).json({ error: 'ADMIN_ACCESS_REQUIRED', message: 'Super Admin access required.' });
        return null;
      }
      return auth;
    } catch (err) {
      console.error('Image Studio admin verification error:', err);
      if (!res.headersSent) {
        res.status(503).json({
          error: 'AUTH_SERVICE_UNREACHABLE',
          message: 'Unable to verify admin credentials right now.',
        });
      }
      return null;
    }
  }

  router.get('/admin/config', async (req: Request, res: Response) => {
    try {
      if (!(await requireAdmin(req, res))) return;
      res.json({
        config: adminConfig,
        providers: getCapabilities(),
        stats: {
          totalGenerated,
          totalEdited,
          totalFailed,
          activeJobs: Array.from(jobs.values()).filter((j) => j.status === 'processing').length,
        },
        errorHistory: errorHistory.slice(0, 20),
      });
    } catch (err) {
      console.error('Image Studio GET /admin/config error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'IMAGE_CONFIG_LOAD_FAILED', message: 'Unable to load Image Studio configuration.' });
      }
    }
  });

  router.post('/admin/config', async (req: Request, res: Response) => {
    try {
      const admin = await requireAdmin(req, res);
      if (!admin) return;

      const body = req.body || {};
      const nextProvider: NaroxaImageProviderId = ALLOWED_PROVIDER_IDS.has(body.activeProviderId)
        ? body.activeProviderId
        : 'huggingface_free';
      const nextModel =
        typeof body.activeModel === 'string' && body.activeModel.trim()
          ? body.activeModel.trim()
          : getDefaultModelForProvider(nextProvider);

      adminConfig = {
        activeProviderId: nextProvider,
        activeModel: nextModel,
        imageGenerationEnabled:
          typeof body.imageGenerationEnabled === 'boolean'
            ? body.imageGenerationEnabled
            : adminConfig.imageGenerationEnabled,
        promptEnhancementEnabled:
          typeof body.promptEnhancementEnabled === 'boolean'
            ? body.promptEnhancementEnabled
            : adminConfig.promptEnhancementEnabled,
        maxVariationsPerRequest:
          Math.min(4, Math.max(1, Math.round(Number(body.maxVariationsPerRequest) || adminConfig.maxVariationsPerRequest))),
        dailyUserLimit:
          Math.min(500, Math.max(1, Math.round(Number(body.dailyUserLimit) || adminConfig.dailyUserLimit))),
        updatedAt: new Date().toISOString(),
        updatedBy: admin.email,
      };
      persistImageConfig(adminConfig);
      res.json({
        ok: true,
        config: adminConfig,
        providers: getCapabilities(),
      });
    } catch (err) {
      console.error('Image Studio POST /admin/config error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'IMAGE_CONFIG_SAVE_FAILED', message: 'Unable to update Image Studio configuration.' });
      }
    }
  });

  return {
    router,
    getSnapshot: () => {
      const resolved = resolveActiveProviderStatus();
      return {
        config: adminConfig,
        providers: getCapabilities(),
        activeProviderReady: resolved.ready,
        activeProvider: resolved.activeProvider,
        stats: {
          totalGenerated,
          totalEdited,
          totalFailed,
          activeJobs: Array.from(jobs.values()).filter((j) => j.status === 'processing').length,
        },
        errorHistory: errorHistory.slice(0, 15),
      };
    },
  };
}
