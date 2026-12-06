import type { GeminiAiPerModelUsage, GeminiServiceKey } from '../types/index.ts';

export interface GeminiModelPricingRule {
  model: string;
  label: string;
  tier: 'free' | 'paid';
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  perImageUsd?: number;
  perVideoSecUsd?: number;
  freeTierZeroCost: boolean;
}

export const GEMINI_MODEL_PRICING: Record<string, GeminiModelPricingRule> = {
  'gemini-4-hydrogen': {
    model: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tier: 'free',
    inputPer1MUsd: 0,
    outputPer1MUsd: 0,
    freeTierZeroCost: true,
  },
  'gemini-3.1-flash-lite': {
    model: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    tier: 'free',
    inputPer1MUsd: 0,
    outputPer1MUsd: 0,
    freeTierZeroCost: true,
  },
  'gemini-4-neon': {
    model: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tier: 'paid',
    inputPer1MUsd: 1.25,
    outputPer1MUsd: 5.0,
    freeTierZeroCost: false,
  },
  'gemini-4-carbon': {
    model: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    tier: 'paid',
    inputPer1MUsd: 2.5,
    outputPer1MUsd: 10.0,
    freeTierZeroCost: false,
  },
  'gemini-3.1-flash-lite-image': {
    model: 'gemini-3.1-flash-lite-image',
    label: 'Gemini 3.1 Flash Lite Image',
    tier: 'paid',
    inputPer1MUsd: 0.15,
    outputPer1MUsd: 0.6,
    perImageUsd: 0.03,
    freeTierZeroCost: false,
  },
  'gemini-nano-banana-2.1': {
    model: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1',
    tier: 'paid',
    inputPer1MUsd: 0.3,
    outputPer1MUsd: 1.2,
    perImageUsd: 0.06,
    freeTierZeroCost: false,
  },
  'gemini-3-pro-image': {
    model: 'gemini-3-pro-image',
    label: 'Gemini 3 Pro Image',
    tier: 'paid',
    inputPer1MUsd: 0.3,
    outputPer1MUsd: 1.2,
    perImageUsd: 0.06,
    freeTierZeroCost: false,
  },
  'gemini-omni-1.2-flash': {
    model: 'gemini-omni-1.2-flash',
    label: 'Gemini Omni 1.2 Flash',
    tier: 'paid',
    inputPer1MUsd: 0.35,
    outputPer1MUsd: 1.4,
    perVideoSecUsd: 0.05,
    freeTierZeroCost: false,
  },
};

export interface ExtractedTokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

function toSafeNonNegInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

/**
 * Extracts real token counts from @google/genai GenerateContentResponse or Interactions API objects.
 * Never fabricates or estimates tokens when metadata is absent.
 */
export function extractGeminiTokenUsage(response: unknown): ExtractedTokenUsage {
  if (!response || typeof response !== 'object') {
    return { promptTokens: 0, outputTokens: 0, totalTokens: 0 };
  }
  const obj = response as Record<string, any>;
  const meta = obj.usageMetadata || obj.usage || obj.metadata?.usageMetadata || null;
  if (!meta || typeof meta !== 'object') {
    return { promptTokens: 0, outputTokens: 0, totalTokens: 0 };
  }

  const promptTokens = toSafeNonNegInt(
    meta.promptTokenCount ?? meta.inputTokenCount ?? meta.input_tokens ?? meta.prompt_tokens
  );
  const outputTokens = toSafeNonNegInt(
    meta.candidatesTokenCount ??
      meta.outputTokenCount ??
      meta.output_tokens ??
      meta.completion_tokens
  );
  const rawTotal = toSafeNonNegInt(
    meta.totalTokenCount ?? meta.total_tokens ?? promptTokens + outputTokens
  );
  const totalTokens = rawTotal > 0 ? rawTotal : promptTokens + outputTokens;

  return { promptTokens, outputTokens, totalTokens };
}

export function getModelPricingRule(model: string): GeminiModelPricingRule {
  const clean = (model || '').trim();
  if (GEMINI_MODEL_PRICING[clean]) {
    return GEMINI_MODEL_PRICING[clean];
  }
  if (clean.includes('hydrogen') || clean.includes('flash-lite')) {
    return {
      model: clean || 'gemini-4-hydrogen',
      label: clean || 'Gemini Free Tier',
      tier: 'free',
      inputPer1MUsd: 0,
      outputPer1MUsd: 0,
      freeTierZeroCost: true,
    };
  }
  return {
    model: clean || 'gemini-paid',
    label: clean || 'Gemini Model',
    tier: 'paid',
    inputPer1MUsd: 0.3,
    outputPer1MUsd: 1.2,
    freeTierZeroCost: false,
  };
}

export function calculateGeminiRequestCost(params: {
  model: string;
  promptTokens: number;
  outputTokens: number;
  generatedImages?: number;
  videoDurationSec?: number;
}): {
  estimatedCostUsd: number;
  isFreeTier: boolean;
} {
  const rule = getModelPricingRule(params.model);
  if (rule.freeTierZeroCost) {
    return { estimatedCostUsd: 0, isFreeTier: true };
  }

  const inTokens = Math.max(0, Number(params.promptTokens) || 0);
  const outTokens = Math.max(0, Number(params.outputTokens) || 0);
  const tokenCost =
    (inTokens / 1_000_000) * rule.inputPer1MUsd +
    (outTokens / 1_000_000) * rule.outputPer1MUsd;

  const imageCount = Math.max(0, Number(params.generatedImages) || 0);
  const imageCost = rule.perImageUsd ? imageCount * rule.perImageUsd : 0;

  const vidSec = Math.max(0, Number(params.videoDurationSec) || 0);
  const videoCost = rule.perVideoSecUsd ? vidSec * rule.perVideoSecUsd : 0;

  const rawCost = tokenCost + imageCost + videoCost;
  const rounded = Math.round(rawCost * 1_000_000) / 1_000_000;
  return {
    estimatedCostUsd: Number.isFinite(rounded) ? rounded : 0,
    isFreeTier: false,
  };
}

export function parseVideoDurationSeconds(durationStr?: string): number {
  const match = String(durationStr || '').match(/(\d+)/);
  if (!match) return 0;
  return Math.max(0, Math.min(60, Number(match[1]) || 0));
}

export type TrackedGeminiOperation =
  | 'tutor'
  | 'flashcards'
  | 'coding'
  | `workspace_${string}`
  | 'image_generate'
  | 'image_edit'
  | 'free_visual_svg'
  | 'video'
  | 'health_probe';

export function createEmptyPerModelEntry(model: string): GeminiAiPerModelUsage {
  const rule = getModelPricingRule(model);
  return {
    model,
    tier: rule.tier,
    requests: 0,
    successCount: 0,
    failures: 0,
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
  };
}

export function applyUsageSuccessToModelEntry(
  entry: GeminiAiPerModelUsage,
  params: {
    promptTokens: number;
    outputTokens: number;
    totalTokens: number;
    generatedImages?: number;
    videoDurationSec?: number;
  }
): GeminiAiPerModelUsage {
  const cost = calculateGeminiRequestCost({
    model: entry.model,
    promptTokens: params.promptTokens,
    outputTokens: params.outputTokens,
    generatedImages: params.generatedImages,
    videoDurationSec: params.videoDurationSec,
  });

  const nextCost =
    Math.round(((entry.estimatedCostUsd || 0) + cost.estimatedCostUsd) * 1_000_000) / 1_000_000;

  return {
    ...entry,
    tier: cost.isFreeTier ? 'free' : 'paid',
    requests: (entry.requests || 0) + 1,
    successCount: (entry.successCount || 0) + 1,
    promptTokens: (entry.promptTokens || 0) + Math.max(0, params.promptTokens),
    outputTokens: (entry.outputTokens || 0) + Math.max(0, params.outputTokens),
    totalTokens: (entry.totalTokens || 0) + Math.max(0, params.totalTokens),
    estimatedCostUsd: nextCost,
  };
}

export function formatCostStatusLabel(estimatedCostUsd: number, paidRequests: number, freeRequests: number): string {
  const safeCost = Number.isFinite(estimatedCostUsd) ? Math.max(0, estimatedCostUsd) : 0;
  if (safeCost > 0) {
    return `$${safeCost.toFixed(4)} (Paid usage)`;
  }
  if (freeRequests > 0 && paidRequests === 0) {
    return '$0.0000 (Free Tier)';
  }
  return '$0.0000';
}

export function serviceForOperation(op: TrackedGeminiOperation): GeminiServiceKey {
  if (op === 'image_generate' || op === 'image_edit' || op === 'free_visual_svg') return 'image';
  if (op === 'video') return 'video';
  return 'tutor';
}
