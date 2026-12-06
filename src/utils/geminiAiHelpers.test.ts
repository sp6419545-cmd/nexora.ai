import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnhancedGeminiImagePrompt,
  buildTutorSystemInstruction,
  checkVideoConcurrencyLimit,
  classifyGeminiError,
  DEFAULT_IMAGE_MODEL,
  getExamOptionsForClass,
  getTutorCandidateModels,
  isValidImageDataUrl,
  normalizeExamPrepForClass,
  normalizeTutorAnswerMode,
  normalizeTutorBoard,
  normalizeTutorClassLevel,
  normalizeTutorLanguage,
  normalizeTutorMode,
  normalizeVideoJobInput,
  resolveImageModelAndConfig,
  shouldFallbackToNextTutorModel,
  ULTRA_IMAGE_MODEL,
} from './geminiAiHelpers.ts';

describe('classifyGeminiError', () => {
  it('classifies missing GEMINI_API_KEY honestly as 503 MISSING_GEMINI_API_KEY', () => {
    const res = classifyGeminiError(new Error('MISSING_GEMINI_API_KEY: GEMINI_API_KEY is not configured'));
    assert.equal(res.httpStatus, 503);
    assert.equal(res.errorCode, 'MISSING_GEMINI_API_KEY');
    assert.equal(res.billingRequired, false);
    assert.equal(res.retryable, false);
  });

  it('classifies invalid API keys as 401 API_KEY_INVALID', () => {
    const res = classifyGeminiError(new Error('401 API_KEY_INVALID: API key not valid'));
    assert.equal(res.httpStatus, 401);
    assert.equal(res.errorCode, 'API_KEY_INVALID');
    assert.equal(res.retryable, false);
  });

  it('classifies billing-required errors as 402 PERMISSION_DENIED with billingRequired=true', () => {
    const res = classifyGeminiError(new Error('403 Billing must be enabled for this model'));
    assert.equal(res.httpStatus, 402);
    assert.equal(res.errorCode, 'PERMISSION_DENIED');
    assert.equal(res.billingRequired, true);
  });

  it('distinguishes hard limit:0 quota exhaustion from retryable 429 rate limits', () => {
    const hardQuota = classifyGeminiError(
      new Error('429 RESOURCE_EXHAUSTED: quota exceeded for metric requests, limit: 0')
    );
    assert.equal(hardQuota.httpStatus, 429);
    assert.equal(hardQuota.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(hardQuota.quotaExceeded, true);
    assert.equal(hardQuota.billingRequired, true);
    assert.equal(hardQuota.retryable, false);

    const transientRate = classifyGeminiError(new Error('429 Rate limit reached, slow down'));
    assert.equal(transientRate.httpStatus, 429);
    assert.equal(transientRate.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(transientRate.quotaExceeded, true);
    assert.equal(transientRate.retryable, true);
  });

  it('marks 503 connectivity timeouts as retryable', () => {
    const res = classifyGeminiError(new Error('503 Service unavailable timeout'));
    assert.equal(res.httpStatus, 503);
    assert.equal(res.errorCode, 'CONNECTIVITY_ERROR');
    assert.equal(res.retryable, true);
  });

  it('classifies safety filter blocks honestly', () => {
    const res = classifyGeminiError(new Error('Request blocked due to safety policy'));
    assert.equal(res.httpStatus, 400);
    assert.equal(res.errorCode, 'SAFETY_BLOCKED');
  });

  it('marks paid-only model 404 availability errors with billingRequired=true and 402', () => {
    const paid404 = classifyGeminiError(
      new Error('404 NOT_FOUND: model not found'),
      'gemini-omni-1.2-flash'
    );
    assert.equal(paid404.httpStatus, 402);
    assert.equal(paid404.errorCode, 'MODEL_UNAVAILABLE');
    assert.equal(paid404.billingRequired, true);
  });

  it('orders tutor candidate models uniquely and falls back across model tier errors', () => {
    const list = getTutorCandidateModels('gemini-4-hydrogen');
    assert.equal(list[0], 'gemini-4-hydrogen');
    assert.ok(list.includes('gemini-3.1-flash-lite'));
    assert.equal(new Set(list).size, list.length);

    assert.equal(shouldFallbackToNextTutorModel(classifyGeminiError(new Error('402 Payment required'))), true);
    assert.equal(shouldFallbackToNextTutorModel(classifyGeminiError(new Error('404 NOT_FOUND'))), true);
    assert.equal(shouldFallbackToNextTutorModel(classifyGeminiError(new Error('401 API_KEY_INVALID'))), false);
    assert.equal(shouldFallbackToNextTutorModel(classifyGeminiError(new Error('MISSING_GEMINI_API_KEY'))), false);
  });
});

describe('resolveImageModelAndConfig', () => {
  it('omits imageSize for default gemini-3.1-flash-lite-image model', () => {
    const cfg = resolveImageModelAndConfig({
      configuredModel: DEFAULT_IMAGE_MODEL,
      aspectRatio: '16:9',
      quality: 'high',
    });
    assert.equal(cfg.model, DEFAULT_IMAGE_MODEL);
    assert.equal(cfg.aspectRatio, '16:9');
    assert.equal(cfg.quality, 'high');
    assert.equal('imageSize' in cfg.imageConfig, false);
  });

  it('selects gemini-nano-banana-2.1 and 2K imageSize when ultra quality is requested', () => {
    const cfg = resolveImageModelAndConfig({
      configuredModel: DEFAULT_IMAGE_MODEL,
      aspectRatio: '9:16',
      quality: 'ultra',
    });
    assert.equal(cfg.model, ULTRA_IMAGE_MODEL);
    assert.equal(cfg.imageConfig.aspectRatio, '9:16');
    assert.equal(cfg.imageConfig.imageSize, '2K');
  });

  it('falls back invalid aspect ratio cleanly to 1:1', () => {
    const cfg = resolveImageModelAndConfig({
      configuredModel: ULTRA_IMAGE_MODEL,
      aspectRatio: '21:9',
      quality: 'standard',
    });
    assert.equal(cfg.model, ULTRA_IMAGE_MODEL);
    assert.equal(cfg.aspectRatio, '1:1');
    assert.equal(cfg.imageConfig.imageSize, '1K');
  });
});

describe('buildTutorSystemInstruction & prompt helpers', () => {
  it('normalizes tutor boards, modes, and languages safely', () => {
    assert.equal(normalizeTutorBoard('CBSE'), 'CBSE');
    assert.equal(normalizeTutorBoard('unknown'), 'ICSE');
    assert.equal(normalizeTutorMode('revision'), 'revision');
    assert.equal(normalizeTutorMode('invalid'), 'tutor');
    assert.equal(normalizeTutorLanguage('hi'), 'hi');
    assert.equal(normalizeTutorLanguage('fr'), 'en');
  });

  it('includes Class, Board, Mode, and Hindi/English directives in system instruction', () => {
    const instruction = buildTutorSystemInstruction({
      classLevel: '10',
      board: 'ICSE',
      subjectId: 'physics',
      chapterTitle: 'Refraction of Light',
      mode: 'notes',
      language: 'hi',
    });
    assert.match(instruction, /Class 10/);
    assert.match(instruction, /ICSE/);
    assert.match(instruction, /physics/);
    assert.match(instruction, /Refraction of Light/);
    assert.match(instruction, /Hindi/);
    assert.match(instruction, /LaTeX/);
  });

  it('enhances Gemini image prompt cleanly with style guidance', () => {
    const enhanced = buildEnhancedGeminiImagePrompt({
      prompt: 'Cross section of a plant cell',
      style: '3d',
      mode: 'generate',
    });
    assert.match(enhanced, /Cross section of a plant cell/);
    assert.match(enhanced, /3D/);
  });
});

describe('normalizeVideoJobInput & checkVideoConcurrencyLimit', () => {
  it('rejects prompts shorter than 3 characters', () => {
    const bad = normalizeVideoJobInput({ prompt: 'ab' });
    assert.equal(bad.ok, false);
  });

  it('normalizes text_to_video vs image_to_video and preserves 16:9 / 9:16', () => {
    const t2v = normalizeVideoJobInput({
      prompt: 'Rocket propulsion Newton third law',
      aspectRatio: '9:16',
      duration: '10s',
      style: 'cinematic',
    });
    assert.equal(t2v.ok, true);
    if (t2v.ok) {
      assert.equal(t2v.mode, 'text_to_video');
      assert.equal(t2v.aspectRatio, '9:16');
      assert.equal(t2v.duration, '10s');
      assert.equal(t2v.style, 'cinematic');
    }

    const i2v = normalizeVideoJobInput({
      prompt: 'Animate this wave diagram',
      aspectRatio: '16:9',
      duration: '5s',
      style: 'educational',
      referenceImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
      referenceImageMimeType: 'image/png',
    });
    assert.equal(i2v.ok, true);
    if (i2v.ok) {
      assert.equal(i2v.mode, 'image_to_video');
      assert.equal(i2v.aspectRatio, '16:9');
      assert.ok(i2v.referenceImageBase64);
    }
  });

  it('enforces max 2 concurrent video jobs per user', () => {
    assert.deepEqual(checkVideoConcurrencyLimit(0), { allowed: true, maxConcurrentPerUser: 2 });
    assert.deepEqual(checkVideoConcurrencyLimit(1), { allowed: true, maxConcurrentPerUser: 2 });
    assert.deepEqual(checkVideoConcurrencyLimit(2), { allowed: false, maxConcurrentPerUser: 2 });
    assert.deepEqual(checkVideoConcurrencyLimit(3), { allowed: false, maxConcurrentPerUser: 2 });
  });
});

describe('Class 6-12 exam options, Fast vs Deep Answer Mode & Image data URL validator', () => {
  it('shows dynamic exam options matched to Class 6-12 without inappropriate options', () => {
    assert.deepEqual(getExamOptionsForClass('6'), ['Foundation', 'Olympiad / School Exam']);
    assert.equal(getExamOptionsForClass('6').includes('JEE Advanced'), false);

    assert.deepEqual(getExamOptionsForClass('8'), ['Foundation', 'JEE Foundation', 'NEET Foundation']);
    assert.deepEqual(getExamOptionsForClass('11'), ['Board Exam', 'JEE Main', 'JEE Advanced', 'NEET']);
    assert.deepEqual(getExamOptionsForClass('12'), ['Board Exam', 'JEE Main', 'JEE Advanced', 'NEET']);

    assert.equal(normalizeTutorClassLevel('Class 12'), '12');
    assert.equal(normalizeExamPrepForClass('6', 'JEE Advanced'), 'Foundation');
    assert.equal(normalizeExamPrepForClass('12', 'NEET'), 'NEET');
  });

  it('switches tutor prompt directives cleanly between Fast Answer and Deep Answer', () => {
    assert.equal(normalizeTutorAnswerMode('fast'), 'fast');
    assert.equal(normalizeTutorAnswerMode('anything'), 'deep');

    const fastInstruction = buildTutorSystemInstruction({
      classLevel: '9',
      board: 'ICSE',
      examPrep: 'JEE Foundation',
      subjectId: 'physics',
      mode: 'tutor',
      answerMode: 'fast',
      language: 'en',
    });
    assert.match(fastInstruction, /Fast Answer \(Short & Direct\)/);
    assert.match(fastInstruction, /2–5 crisp lines/);

    const deepInstruction = buildTutorSystemInstruction({
      classLevel: '12',
      board: 'CBSE',
      examPrep: 'JEE Main',
      subjectId: 'physics',
      mode: 'tutor',
      answerMode: 'deep',
      language: 'en',
    });
    assert.match(deepInstruction, /Deep Answer \(Detailed Concept & Step-by-Step\)/);
    assert.match(deepInstruction, /Step-by-step solution/);
  });

  it('validates base64 image data URLs safely without throwing on empty/corrupted strings', () => {
    assert.equal(isValidImageDataUrl(undefined), false);
    assert.equal(isValidImageDataUrl(''), false);
    assert.equal(isValidImageDataUrl('data:image/png;base64,short'), false);
    assert.equal(
      isValidImageDataUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'),
      true
    );
  });
});
