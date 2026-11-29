import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AiUsageMonitor,
  containsArtificialDailyRestrictionCopy,
  createAsyncConcurrencyLimiter,
  estimateRequestCostUsd,
  extractTextFromDocxXml,
  getRecommendedMaxOutputTokens,
  getVisualDimensions,
  isSupportedOpenAiTextModel,
  DEFAULT_OPENAI_MODEL,
  FAST_OPENAI_MODEL,
  TTS_OPENAI_MODEL,
  sanitizeSvgForAspectRatio,
  selectAiStrategy,
} from './aiRouter';

test('selectAiStrategy routes short prompts to fast nano model and complex prompts to deeper OpenAI model', () => {
  assert.equal(DEFAULT_OPENAI_MODEL, 'gpt-4.1-mini');
  assert.equal(FAST_OPENAI_MODEL, 'gpt-4.1-nano');
  assert.equal(TTS_OPENAI_MODEL, 'gpt-4o-mini-tts');
  assert.equal(isSupportedOpenAiTextModel(DEFAULT_OPENAI_MODEL), true);
  assert.equal(isSupportedOpenAiTextModel('gemini-4-hydrogen'), false);

  const trivial = selectAiStrategy({
    taskType: 'chat',
    message: 'What is 12 + 8?',
    academicLevel: '8',
  });
  assert.equal(trivial.primaryModel, FAST_OPENAI_MODEL);
  assert.equal(trivial.fallbackModel, DEFAULT_OPENAI_MODEL);
  assert.equal(trivial.thinkingDepth, 'MINIMAL');
  assert.equal(trivial.maxOutputTokens, 450);

  const conversational = selectAiStrategy({
    taskType: 'chat',
    message: 'Explain Newtons second law with an example from daily life for class 9 students',
    academicLevel: '9',
  });
  assert.equal(conversational.primaryModel, DEFAULT_OPENAI_MODEL);
  assert.equal(conversational.thinkingDepth, 'LOW');

  const complex = selectAiStrategy({
    taskType: 'chat',
    message:
      'Prove and derive Gauss law for a non-uniformly charged sphere using integration and explain boundary conditions for JEE Advanced.',
    academicLevel: 'jee_prep',
    hasAttachment: true,
  });
  assert.equal(complex.primaryModel, DEFAULT_OPENAI_MODEL);
  assert.equal(complex.fallbackModel, FAST_OPENAI_MODEL);
  assert.equal(complex.thinkingDepth, 'HIGH');
  assert.equal(complex.maxOutputTokens, 2400);

  // Legacy/non-OpenAI preferredModel overrides are safely ignored in favor of OpenAI defaults
  const overridden = selectAiStrategy({
    taskType: 'chat',
    message: 'Explain Ohm law',
    preferredModel: 'gemini-4-hydrogen',
  });
  assert.equal(overridden.primaryModel, FAST_OPENAI_MODEL);
  assert.equal(getRecommendedMaxOutputTokens('chat', 'MINIMAL', 5), 450);
});

test('createAsyncConcurrencyLimiter enforces concurrency cap and processes full queue cleanly', async () => {
  const limiter = createAsyncConcurrencyLimiter(2);
  let activeNow = 0;
  let maxObserved = 0;

  const jobs = Array.from({ length: 6 }, (_, idx) =>
    limiter.run(async () => {
      activeNow += 1;
      maxObserved = Math.max(maxObserved, activeNow);
      await new Promise((r) => setTimeout(r, 15));
      activeNow -= 1;
      return idx * 2;
    })
  );

  const results = await Promise.all(jobs);
  assert.deepEqual(results, [0, 2, 4, 6, 8, 10]);
  assert.ok(maxObserved <= 2, `Expected max concurrent <= 2, observed ${maxObserved}`);
  const stats = limiter.getStats();
  assert.equal(stats.active, 0);
  assert.equal(stats.queued, 0);
  assert.ok(stats.peakActive >= 1 && stats.peakActive <= 2);
});

test('AiUsageMonitor tracks questions, visuals, cache hits, error breakdowns, tokens, and USD cost accurately', () => {
  const monitor = new AiUsageMonitor();
  monitor.record({
    category: 'question',
    model: FAST_OPENAI_MODEL,
    promptTokens: 500,
    outputTokens: 600,
    latencyMs: 650,
    success: true,
  });
  monitor.record({
    category: 'question',
    model: FAST_OPENAI_MODEL,
    promptTokens: 0,
    outputTokens: 0,
    latencyMs: 2,
    success: true,
    cacheHit: true,
  });
  monitor.record({
    category: 'image_generate',
    model: DEFAULT_OPENAI_MODEL,
    promptTokens: 300,
    outputTokens: 1200,
    latencyMs: 2200,
    success: true,
  });
  monitor.record({
    category: 'image_edit',
    model: DEFAULT_OPENAI_MODEL,
    promptTokens: 600,
    outputTokens: 1000,
    latencyMs: 1800,
    success: false,
    errorCategory: 'RATE_LIMITED',
    usedFallback: true,
  });

  const snap = monitor.getSnapshot({ active: 1, queued: 0, peakActive: 3, maxConcurrent: 6 });
  assert.equal(snap.totalRequests, 4);
  assert.equal(snap.totalQuestionsSolved, 2);
  assert.equal(snap.totalVisualsGenerated, 1);
  assert.equal(snap.cacheHits, 1);
  assert.equal(snap.totalFailures, 1);
  assert.equal(snap.errorBreakdown.RATE_LIMITED, 1);
  assert.equal(snap.fallbackCount, 1);
  assert.equal(snap.totalTokens, 500 + 600 + 300 + 1200 + 600 + 1000);
  assert.ok(snap.estimatedCostUsd > 0);
  assert.equal(snap.perModel.length, 2);
  assert.ok(estimateRequestCostUsd(DEFAULT_OPENAI_MODEL, 1000, 1000) > 0);
});

test('sanitizeSvgForAspectRatio strips scripts and ensures requested aspect ratio viewBox', () => {
  const dirty =
    '```svg\n<svg xmlns="http://www.w3.org/2000/svg" onclick="alert(1)"><script>bad()</script><rect width="100" height="100"/></svg>\n```';
  const clean = sanitizeSvgForAspectRatio(dirty, '1:1');
  assert.ok(clean.startsWith('<svg'));
  assert.match(clean, /viewBox="0 0 720 720"/);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/onclick/i.test(clean), false);

  const dims2k = getVisualDimensions('16:9', '2K');
  assert.equal(dims2k.viewBoxWidth, 960);
  assert.equal(dims2k.exportWidth, 2400);
});

test('extractTextFromDocxXml cleanly reads paragraph text from DOCX XML', () => {
  const xml =
    '<w:document><w:body><w:p><w:r><w:t>Newton &amp; Force</w:t></w:r></w:p><w:p><w:r><w:t>F = m * a</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(extractTextFromDocxXml(xml), 'Newton & Force\nF = m * a');
});

test('containsArtificialDailyRestrictionCopy detects banned limit phrases', () => {
  assert.equal(containsArtificialDailyRestrictionCopy('Daily limit reached. Try again tomorrow.'), true);
  assert.equal(containsArtificialDailyRestrictionCopy('Free credits exhausted'), true);
  assert.equal(containsArtificialDailyRestrictionCopy('Image generation limit reached'), true);
  assert.equal(
    containsArtificialDailyRestrictionCopy('Ask unlimited questions and generate visuals anytime.'),
    false
  );
});

test('visual strategy routes cleanly to OpenAI models and sanitizes all aspect ratios', () => {
  const gen = selectAiStrategy({
    taskType: 'visual',
    message: 'Draw an accurately labeled human heart longitudinal section with valves for Class 10 Biology',
    academicLevel: '10',
  });
  assert.equal(gen.primaryModel, DEFAULT_OPENAI_MODEL);
  assert.equal(gen.fallbackModel, FAST_OPENAI_MODEL);
  assert.equal(gen.thinkingDepth, 'MINIMAL');

  const regen = selectAiStrategy({
    taskType: 'visual',
    message: 'Draw an accurately labeled human heart longitudinal section with valves for Class 10 Biology',
    academicLevel: '10',
    isRegenerate: true,
  });
  assert.equal(regen.primaryModel, DEFAULT_OPENAI_MODEL);
  assert.equal(regen.fallbackModel, FAST_OPENAI_MODEL);
  assert.equal(regen.thinkingDepth, 'LOW');

  const ratios = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
  for (const ratio of ratios) {
    const dims = getVisualDimensions(ratio, '2K');
    const clean = sanitizeSvgForAspectRatio(
      `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject>unsafe</foreignObject><circle cx="50" cy="50" r="20"/></svg>`,
      ratio
    );
    assert.ok(clean.includes(`viewBox="0 0 ${dims.viewBoxWidth} ${dims.viewBoxHeight}"`));
    assert.equal(/<foreignObject/i.test(clean), false);
  }
});

test('model validators reject bogus numeric env strings and allow valid models', async () => {
  const { isValidGeminiModelName, isValidHfRepoModelName, isValidImageModelName } = await import('./aiRouter');
  assert.equal(isValidGeminiModelName('5555666'), false);
  assert.equal(isValidGeminiModelName('7777556'), false);
  assert.equal(isValidGeminiModelName('gemini-3.1-flash-lite-image'), false);
  assert.equal(isValidGeminiModelName('gemini-4-hydrogen'), true);
  assert.equal(isValidGeminiModelName('gemini-3.1-flash-lite'), true);

  assert.equal(isValidHfRepoModelName('987654'), false);
  assert.equal(isValidHfRepoModelName('Qwen/Qwen2.5-72B-Instruct'), true);
  assert.equal(isValidHfRepoModelName('black-forest-labs/FLUX.1-schnell'), true);

  assert.equal(isValidImageModelName('5555666'), false);
  assert.equal(isValidImageModelName('gpt-image-1'), true);
});


