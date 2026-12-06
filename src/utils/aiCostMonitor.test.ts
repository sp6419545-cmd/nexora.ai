import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUsageSuccessToModelEntry,
  calculateGeminiRequestCost,
  createEmptyPerModelEntry,
  extractGeminiTokenUsage,
  formatCostStatusLabel,
  parseVideoDurationSeconds,
} from './aiCostMonitor.ts';

describe('extractGeminiTokenUsage', () => {
  it('extracts standard usageMetadata token counts accurately', () => {
    const tokens = extractGeminiTokenUsage({
      usageMetadata: {
        promptTokenCount: 120,
        candidatesTokenCount: 380,
        totalTokenCount: 500,
      },
    });
    assert.deepEqual(tokens, {
      promptTokens: 120,
      outputTokens: 380,
      totalTokens: 500,
    });
  });

  it('computes totalTokens when omitted and never invents tokens when metadata is absent', () => {
    const computed = extractGeminiTokenUsage({
      usage: { input_tokens: 45, output_tokens: 155 },
    });
    assert.deepEqual(computed, {
      promptTokens: 45,
      outputTokens: 155,
      totalTokens: 200,
    });

    assert.deepEqual(extractGeminiTokenUsage(null), {
      promptTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    });
  });
});

describe('calculateGeminiRequestCost & per-model accumulation', () => {
  it('calculates $0.0000 for free-tier models (gemini-4-hydrogen & gemini-3.1-flash-lite)', () => {
    const res = calculateGeminiRequestCost({
      model: 'gemini-4-hydrogen',
      promptTokens: 2500,
      outputTokens: 4500,
    });
    assert.equal(res.isFreeTier, true);
    assert.equal(res.estimatedCostUsd, 0);

    const lite = calculateGeminiRequestCost({
      model: 'gemini-3.1-flash-lite',
      promptTokens: 1000,
      outputTokens: 1000,
    });
    assert.equal(lite.isFreeTier, true);
    assert.equal(lite.estimatedCostUsd, 0);
  });

  it('calculates accurate non-zero cost for paid text, image, and video models', () => {
    const neon = calculateGeminiRequestCost({
      model: 'gemini-4-neon',
      promptTokens: 1_000_000,
      outputTokens: 1_000_000,
    });
    assert.equal(neon.isFreeTier, false);
    assert.equal(neon.estimatedCostUsd, 6.25);

    const img = calculateGeminiRequestCost({
      model: 'gemini-3.1-flash-lite-image',
      promptTokens: 0,
      outputTokens: 0,
      generatedImages: 2,
    });
    assert.equal(img.isFreeTier, false);
    assert.equal(img.estimatedCostUsd, 0.06);

    const vid = calculateGeminiRequestCost({
      model: 'gemini-omni-1.2-flash',
      promptTokens: 0,
      outputTokens: 0,
      videoDurationSec: 8,
    });
    assert.equal(vid.isFreeTier, false);
    assert.equal(vid.estimatedCostUsd, 0.4);
  });

  it('accumulates tokens and requests cleanly across applyUsageSuccessToModelEntry', () => {
    let entry = createEmptyPerModelEntry('gemini-4-hydrogen');
    entry = applyUsageSuccessToModelEntry(entry, {
      promptTokens: 50,
      outputTokens: 150,
      totalTokens: 200,
    });
    entry = applyUsageSuccessToModelEntry(entry, {
      promptTokens: 25,
      outputTokens: 75,
      totalTokens: 100,
    });
    assert.equal(entry.requests, 2);
    assert.equal(entry.successCount, 2);
    assert.equal(entry.promptTokens, 75);
    assert.equal(entry.outputTokens, 225);
    assert.equal(entry.totalTokens, 300);
    assert.equal(entry.estimatedCostUsd, 0);
  });

  it('formats cost status label cleanly for Free Tier vs Paid usage', () => {
    assert.equal(formatCostStatusLabel(0, 0, 5), '$0.0000 (Free Tier)');
    assert.equal(formatCostStatusLabel(0.12345, 2, 3), '$0.1235 (Paid usage)');
    assert.equal(formatCostStatusLabel(0, 0, 0), '$0.0000');
    assert.equal(parseVideoDurationSeconds('15s'), 15);
  });
});
