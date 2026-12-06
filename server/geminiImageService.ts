import type { GeminiImageRequest, GeminiImageResponse, ImageStudioStyleId } from '../src/types/index.ts';
import {
  buildEnhancedGeminiImagePrompt,
  classifyGeminiError,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  isValidImageDataUrl,
  resolveImageModelAndConfig,
  shouldFallbackToNextTutorModel,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage } from '../src/utils/aiCostMonitor.ts';
import {
  resolveSvgDimensionsForAspectRatio,
  sanitizeAndNormalizeVisualSvg,
  type VisualAspectRatio,
} from '../src/utils/freeVisualGenerator.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  isGeminiServiceEnabled,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  withGeminiRetry,
} from './geminiClient.ts';
import { GeminiServiceError } from './geminiTutorService.ts';

export async function generateGeminiProImage(reqBody: GeminiImageRequest): Promise<GeminiImageResponse> {
  if (!isGeminiServiceEnabled('image')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Image Pro has been disabled by the administrator in the Admin Control Center.',
    });
  }

  const prompt = typeof reqBody?.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt || prompt.length > 1400) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Image prompt must be between 1 and 1400 characters.',
    });
  }

  const config = getGeminiAdminConfig();
  const { model, aspectRatio, quality, imageConfig } = resolveImageModelAndConfig({
    configuredModel: config.imageModel,
    aspectRatio: reqBody?.aspectRatio,
    quality: reqBody?.quality,
  });

  const style: ImageStudioStyleId =
    typeof reqBody?.style === 'string' && reqBody.style.trim()
      ? (reqBody.style as ImageStudioStyleId)
      : 'realistic';

  const mode = reqBody?.mode === 'edit' ? 'edit' : 'generate';
  const enhancedPrompt = buildEnhancedGeminiImagePrompt({ prompt, style, mode });

  const rawRefB64 =
    typeof reqBody?.referenceImageBase64 === 'string' ? reqBody.referenceImageBase64.trim() : '';
  const cleanRefB64 = rawRefB64.includes(',') ? rawRefB64.split(',')[1] || '' : rawRefB64;
  const refMime =
    typeof reqBody?.referenceImageMimeType === 'string' && reqBody.referenceImageMimeType.startsWith('image/')
      ? reqBody.referenceImageMimeType
      : 'image/png';

  const startedAt = Date.now();
  try {
    const ai = createGeminiClient(30000);
    const parts: Array<Record<string, unknown>> = [];
    if (cleanRefB64) {
      parts.push({
        inlineData: {
          mimeType: refMime,
          data: cleanRefB64,
        },
      });
    }
    parts.push({ text: enhancedPrompt });

    // Never pass responseMimeType or responseSchema to Gemini Image models
    const response = await withGeminiRetry(
      () =>
        ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: parts as any }],
          config: {
            imageConfig: imageConfig as any,
          },
        }),
      { timeoutMs: 30000, model }
    );

    const candidateParts = response.candidates?.[0]?.content?.parts ?? [];
    let foundImageData = '';
    let foundMimeType = 'image/png';

    for (const part of candidateParts) {
      if (typeof part.inlineData?.data === 'string' && part.inlineData.data.trim().length >= 24) {
        foundImageData = part.inlineData.data.trim();
        if (typeof part.inlineData.mimeType === 'string' && part.inlineData.mimeType.startsWith('image/')) {
          foundMimeType = part.inlineData.mimeType;
        }
        break;
      }
    }

    const imageDataUrl = foundImageData ? `data:${foundMimeType};base64,${foundImageData}` : '';
    if (!foundImageData || !isValidImageDataUrl(imageDataUrl)) {
      const textMsg = candidateParts.find((p) => p.text)?.text;
      throw new Error(
        textMsg
          ? `Image generation did not produce an image: ${textMsg.slice(0, 180)}`
          : 'No valid image data returned from Gemini Image API.'
      );
    }

    const latencyMs = Date.now() - startedAt;
    recordGeminiRequestSuccess({
      service: 'image',
      model,
      latencyMs,
      operation: mode === 'edit' ? 'image_edit' : 'image_generate',
      usage: extractGeminiTokenUsage(response),
      generatedImages: 1,
    });

    return {
      ok: true,
      imageDataUrl,
      mimeType: foundMimeType,
      model,
      enhancedPrompt,
      style,
      aspectRatio,
      quality,
      sourceType: 'cloud_gemini_image',
      latencyMs,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    const classified = classifyGeminiError(err, model);
    recordGeminiRequestFailure('image', model, classified);
    throw new GeminiServiceError({
      httpStatus: classified.httpStatus,
      errorCode: classified.errorCode,
      message: classified.userMessage,
      billingRequired: classified.billingRequired,
      quotaExceeded: classified.quotaExceeded,
    });
  }
}

/**
 * Free-tier visual synthesis without mandatory billing: uses Gemini free text model
 * to author clean, labeled vector SVG artwork for client Canvas rasterization (PNG/JPG).
 */
export async function generateFreeTierVectorSvg(reqBody: GeminiImageRequest): Promise<GeminiImageResponse> {
  if (!isGeminiServiceEnabled('image')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Image Pro has been disabled by the administrator in the Admin Control Center.',
    });
  }

  const prompt = typeof reqBody?.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt || prompt.length > 1400) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Image prompt must be between 1 and 1400 characters.',
    });
  }

  const aspectRatio: VisualAspectRatio =
    reqBody?.aspectRatio === '16:9' || reqBody?.aspectRatio === '9:16' || reqBody?.aspectRatio === '4:3'
      ? reqBody.aspectRatio
      : '1:1';
  const style: ImageStudioStyleId =
    typeof reqBody?.style === 'string' && reqBody.style.trim()
      ? (reqBody.style as ImageStudioStyleId)
      : 'educational';
  const quality =
    reqBody?.quality === 'high' || reqBody?.quality === 'ultra' ? reqBody.quality : 'standard';

  const dims = resolveSvgDimensionsForAspectRatio(aspectRatio);
  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);

  const enhancedPrompt = buildEnhancedGeminiImagePrompt({
    prompt,
    style,
    mode: reqBody?.mode === 'edit' ? 'edit' : 'generate',
  });

  const svgPrompt = [
    `Create a detailed, artistic, museum-grade vector SVG illustration depicting: "${prompt}".`,
    `Visual Style: ${style}. Aspect Ratio: ${aspectRatio} (viewBox="0 0 ${dims.width} ${dims.height}").`,
    `Craft Requirements:`,
    `- Return ONLY raw valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.width} ${dims.height}" width="${dims.width}" height="${dims.height}">...</svg> markup (zero markdown fences or text outside SVG).`,
    `- Include rich multi-stop <linearGradient> / <radialGradient> lighting, layered foreground/midground/background depth, smooth organic <path> bezier curves, subtle glow/shadow filters or translucent overlays, and well-proportioned focal geometry.`,
    `- Do NOT scatter random unaligned rectangles or generic circles. Make shapes cohesive and faithful to the subject (e.g. scientific equipment/rays/molecules, landscapes/architecture, characters/avatars, or 3D geometric shading).`,
    style === 'educational'
      ? `- Place concise crisp labels cleanly outside/beside focal elements with leader lines so text never overlaps artwork.`
      : `- Keep typography minimal or omit text unless specifically requested in the prompt.`,
    `- Never include <script>, <foreignObject>, external <image href="http...">, or event handlers.`,
  ].join('\n');

  const startedAt = Date.now();
  let activeModel = primaryModel;
  try {
    const ai = createGeminiClient(25000);
    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      try {
        // IMPORTANT: Never pass temperature, topP, topK, candidateCount, or thinkingBudget to Gemini 4 models.
        const response = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model: candidateModel,
              contents: svgPrompt,
            }),
          { timeoutMs: 25000, model: candidateModel }
        );

        const svgMarkup = sanitizeAndNormalizeVisualSvg(response.text || '', aspectRatio);
        if (!svgMarkup || svgMarkup.length < 60) {
          throw new Error('Gemini SVG visual generator did not produce valid SVG markup.');
        }

        const latencyMs = Date.now() - startedAt;
        recordGeminiRequestSuccess({
          service: 'image',
          model: candidateModel,
          latencyMs,
          operation: 'free_visual_svg',
          usage: extractGeminiTokenUsage(response),
        });

        const base64Svg = Buffer.from(svgMarkup, 'utf-8').toString('base64');
        return {
          ok: true,
          imageDataUrl: `data:image/svg+xml;base64,${base64Svg}`,
          svgMarkup,
          mimeType: 'image/svg+xml',
          model: candidateModel,
          enhancedPrompt,
          style,
          aspectRatio,
          quality,
          sourceType: 'gemini_svg',
          latencyMs,
          createdAt: new Date().toISOString(),
        };
      } catch (err) {
        const classified = classifyGeminiError(err, candidateModel);
        if (!shouldFallbackToNextTutorModel(classified) || i === candidateModels.length - 1) {
          throw err;
        }
      }
    }
    throw new Error('Failed to generate free-tier visual diagram.');
  } catch (err) {
    const classified = classifyGeminiError(err, activeModel);
    recordGeminiRequestFailure('image', activeModel, classified);
    throw new GeminiServiceError({
      httpStatus: classified.httpStatus,
      errorCode: classified.errorCode,
      message: classified.userMessage,
      billingRequired: classified.billingRequired,
      quotaExceeded: classified.quotaExceeded,
    });
  }
}

export async function testGeminiImageConnection(): Promise<{
  ok: boolean;
  service: 'image';
  model: string;
  latencyMs: number;
  message: string;
  errorCode?: string;
  billingRequired?: boolean;
}> {
  const startedAt = Date.now();
  const config = getGeminiAdminConfig();
  const model = config.imageModel || 'gemini-3.1-flash-lite-image';
  try {
    const ai = createGeminiClient();
    const response = await ai.models.generateContent({
      model,
      contents: 'A minimalist clean blue geometric cube icon on white background',
      config: {
        imageConfig: { aspectRatio: '1:1' },
      },
    });
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const hasImg = parts.some((p) => Boolean(p.inlineData?.data));
    const latencyMs = Date.now() - startedAt;
    if (!hasImg) {
      throw new Error('Gemini Image API responded without image bytes.');
    }
    recordGeminiRequestSuccess({
      service: 'image',
      model,
      latencyMs,
      operation: 'health_probe',
      usage: extractGeminiTokenUsage(response),
      generatedImages: 1,
      isHealthProbe: true,
    });
    return {
      ok: true,
      service: 'image',
      model,
      latencyMs,
      message: `Connected to ${model} and verified image output (${latencyMs}ms).`,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, model);
    recordGeminiRequestFailure('image', model, classified);
    return {
      ok: false,
      service: 'image',
      model,
      latencyMs: Date.now() - startedAt,
      message: classified.userMessage,
      errorCode: classified.errorCode,
      billingRequired: classified.billingRequired,
    };
  }
}
