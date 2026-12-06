import type {
  ImageStudioAspectRatio,
  ImageStudioJobStage,
  ImageStudioStyleId,
  NaroxaImageProviderCapability,
  NaroxaImageProviderId,
} from '../types/index.ts';

export interface ImageStudioStyleOption {
  id: ImageStudioStyleId;
  label: string;
  subtitle: string;
  promptModifiers: string;
}

export const IMAGE_STUDIO_STYLES: ImageStudioStyleOption[] = [
  {
    id: 'realistic',
    label: 'Realistic',
    subtitle: 'True-to-life natural lighting & textures',
    promptModifiers: 'photorealistic, natural lighting, authentic surface textures, sharp focus, accurate proportions',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    subtitle: 'Dramatic film depth, bokeh & lighting',
    promptModifiers: 'cinematic composition, atmospheric depth, volumetric lighting, balanced color grading, crisp detail',
  },
  {
    id: '3d_render',
    label: '3D Render',
    subtitle: 'Physically based studio 3D visualization',
    promptModifiers: 'physically based 3D render, global illumination, realistic material shaders, clean studio lighting',
  },
  {
    id: '3d',
    label: '3D Studio',
    subtitle: 'Dimensional isometric & volumetric 3D scene',
    promptModifiers: 'clean 3D stylized render, soft volumetric shadows, smooth studio lighting, sharp geometry',
  },
  {
    id: 'educational',
    label: 'Educational',
    subtitle: 'Clear textbook diagrams, science & study charts',
    promptModifiers: 'clear educational textbook illustration, neat clean composition, accurate scientific anatomy, high legibility',
  },
  {
    id: 'artistic',
    label: 'Artistic',
    subtitle: 'Expressive fine-art painting & gallery palette',
    promptModifiers: 'expressive fine art masterpiece, rich painterly texture, intentional color harmony, dramatic depth',
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    subtitle: 'Vibrant playful cartoon character & scene art',
    promptModifiers: 'crisp vibrant cartoon illustration, clean bold outlines, expressive color palette, clean shading',
  },
  {
    id: 'anime',
    label: 'Anime',
    subtitle: 'Clean cel-shaded anime & manga art',
    promptModifiers: 'high-craft anime illustration, expressive linework, vibrant cel shading, detailed background scene',
  },
  {
    id: 'digital_art',
    label: 'Digital Art',
    subtitle: 'Polished modern concept illustration',
    promptModifiers: 'masterwork digital painting, dynamic composition, refined brushwork, cohesive palette',
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    subtitle: 'Organic pigment washes on textured paper',
    promptModifiers: 'traditional watercolor painting, soft pigment bleeds, cold-press paper texture, luminous highlights',
  },
  {
    id: 'minimalist',
    label: 'Minimalist',
    subtitle: 'Clean editorial negative space & clarity',
    promptModifiers: 'minimalist design, generous negative space, crisp geometric precision, harmonious muted palette',
  },
  {
    id: 'fantasy',
    label: 'Fantasy',
    subtitle: 'Imaginative worlds, lore & epic scale',
    promptModifiers: 'epic fantasy concept art, intricate architectural details, dramatic scale, atmospheric lighting',
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    subtitle: 'Futuristic neon & sci-fi environments',
    promptModifiers: 'high-detail sci-fi cyberpunk aesthetic, neon reflections, rainy urban atmosphere, sharp perspective',
  },
  {
    id: 'professional_photo',
    label: 'Professional Photography',
    subtitle: 'Editorial product, portrait & nature lens',
    promptModifiers: 'editorial DSLR photography, 50mm lens depth of field, studio softbox lighting, crisp fine textures',
  },
  {
    id: 'illustration',
    label: 'Illustration',
    subtitle: 'Educational, scientific & book visuals',
    promptModifiers: 'clear editorial illustration, accurate visual structure, rich layered detail, balanced visual hierarchy',
  },
  {
    id: 'custom',
    label: 'Custom Style',
    subtitle: 'Follow user prompt style verbatim',
    promptModifiers: 'high visual clarity, accurate details, coherent composition',
  },
];

export const IMAGE_ASPECT_RATIOS: Array<{
  id: ImageStudioAspectRatio;
  label: string;
  hint: string;
}> = [
  { id: '1:1', label: '1:1', hint: 'Square • Logos & Posts' },
  { id: '16:9', label: '16:9', hint: 'Widescreen • Banners & Slides' },
  { id: '9:16', label: '9:16', hint: 'Vertical • Stories & Wallpapers' },
  { id: '4:3', label: '4:3', hint: 'Classic • Diagrams & Prints' },
  { id: '3:2', label: '3:2', hint: 'Photo • DSLR Landscape' },
];

export const IMAGE_EDIT_PRESETS: Array<{ id: string; label: string; instruction: string }> = [
  { id: 'enhance_lighting', label: 'Studio Lighting', instruction: 'Enhance natural lighting, shadows, and clarity while preserving the exact subject.' },
  { id: 'clean_bg', label: 'Clean Background', instruction: 'Refine and simplify the background smoothly while keeping the main subject sharp and intact.' },
  { id: 'cinematic_grade', label: 'Cinematic Color', instruction: 'Apply balanced cinematic color grading and atmospheric depth without distorting details.' },
  { id: 'upscale_detail', label: 'Crisp Detail', instruction: 'Sharpen fine textures, edges, and material realism across the scene.' },
];

export const IMAGE_JOB_STAGE_LABELS: Record<ImageStudioJobStage, string> = {
  preparing_prompt: 'Preparing prompt',
  sending_request: 'Sending generation request',
  generating_image: 'Generating image',
  processing_result: 'Processing result',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export function containsDevanagariScript(text: string): boolean {
  return /[\u0900-\u097F]/.test(text || '');
}

export function buildLocalEnhancedImagePrompt(params: {
  prompt: string;
  style: ImageStudioStyleId;
  aspectRatio: ImageStudioAspectRatio;
  mode: 'generate' | 'edit';
  editInstruction?: string;
}): string {
  const raw = (params.prompt || '').trim();
  const styleMeta = IMAGE_STUDIO_STYLES.find((s) => s.id === params.style) || IMAGE_STUDIO_STYLES[0];
  const isCustom = params.style === 'custom';

  if (params.mode === 'edit') {
    const instr = (params.editInstruction || raw).trim();
    return `${instr}. Keep the original subject identity and anatomy accurate. ${styleMeta.promptModifiers}. Clean edges, natural lighting, no unwanted text artifacts.`;
  }

  const baseSubject = raw || 'High-detail creative scene';
  const qualityTail =
    'sharp focus, realistic lighting and shadows, coherent composition, accurate proportions, clean edges, no blurry artifacts or random unwanted text';

  if (isCustom) {
    return `${baseSubject}. ${qualityTail}.`;
  }
  return `${baseSubject}, in ${styleMeta.label} style (${styleMeta.promptModifiers}), ${qualityTail}.`;
}

export function getDefaultProviderCapabilities(flags?: {
  huggingFaceConfigured?: boolean;
  geminiImageConfigured?: boolean;
  openaiConfigured?: boolean;
  stabilityConfigured?: boolean;
  activeProviderId?: NaroxaImageProviderId;
}): NaroxaImageProviderCapability[] {
  const active = flags?.activeProviderId || 'huggingface_free';
  return [
    {
      providerId: 'huggingface_free',
      label: 'Hugging Face Free Tier (FLUX.1-schnell / SDXL)',
      configured: Boolean(flags?.huggingFaceConfigured),
      enabled: active === 'huggingface_free' && Boolean(flags?.huggingFaceConfigured),
      tier: 'free',
      models: ['black-forest-labs/FLUX.1-schnell', 'stabilityai/stable-diffusion-xl-base-1.0'],
      supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
      supportsCustomAspectRatio: false,
      supportedQualities: [
        { id: 'standard', label: 'Fast Free Tier' },
        { id: 'high', label: 'Detailed Inference' },
      ],
      supportedVariations: [1, 2],
      supportsImageEditing: false,
      setupHint: 'Free Tier: Set HF_TOKEN (Hugging Face Inference token) in server environment secrets. No credit card required.',
    },
    {
      providerId: 'gemini_image',
      label: 'Google Gemini Image Pro (gemini-3.1-flash-lite-image / nano-banana-2.1)',
      configured: Boolean(flags?.geminiImageConfigured),
      enabled: active === 'gemini_image' && Boolean(flags?.geminiImageConfigured),
      tier: 'paid',
      models: ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1'],
      supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3'],
      supportsCustomAspectRatio: false,
      supportedQualities: [
        { id: 'standard', label: 'Standard (1K)' },
        { id: 'high', label: 'High Detail' },
        { id: 'ultra', label: 'Ultra (2K)' },
      ],
      supportedVariations: [1],
      supportsImageEditing: true,
      setupHint: 'Configure GEMINI_API_KEY in server environment secrets. High/2K models may require Google Cloud billing or quota.',
    },
    {
      providerId: 'openai_image',
      label: 'OpenAI Image API (gpt-image-1 • Optional Paid)',
      configured: Boolean(flags?.openaiConfigured),
      enabled: active === 'openai_image' && Boolean(flags?.openaiConfigured),
      tier: 'paid',
      models: ['gpt-image-1'],
      supportedAspectRatios: ['1:1', '16:9', '9:16'],
      supportsCustomAspectRatio: false,
      supportedQualities: [
        { id: 'standard', label: 'Medium Quality' },
        { id: 'high', label: 'High Quality' },
      ],
      supportedVariations: [1, 2, 4],
      supportsImageEditing: true,
      setupHint: 'Optional Paid Tier: Requires OPENAI_API_KEY with OpenAI Images API access in server secrets.',
    },
    {
      providerId: 'stability_image',
      label: 'Stability AI SD3 / Core (Optional Paid)',
      configured: Boolean(flags?.stabilityConfigured),
      enabled: active === 'stability_image' && Boolean(flags?.stabilityConfigured),
      tier: 'paid',
      models: ['sd3.5-large', 'stable-image-core'],
      supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
      supportsCustomAspectRatio: false,
      supportedQualities: [{ id: 'standard', label: 'Standard' }],
      supportedVariations: [1],
      supportsImageEditing: true,
      setupHint: 'Optional Paid Tier: Requires STABILITY_API_KEY configured in server environment secrets.',
    },
  ];
}
