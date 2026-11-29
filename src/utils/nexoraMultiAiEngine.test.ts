import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_HF_CHAT_MODEL,
  FAST_GEMINI_MODEL,
  GEMINI_IMAGE_BILLING_MODEL,
  isPaidGeminiModel,
  resolveMultiAiProviderOrder,
} from './aiRouter.ts';
import {
  HuggingFaceProviderAdapter,
  NexoraMultiAiEngine,
  isPlaceholderSecret,
  type AiProviderAdapter,
} from '../../server/nexoraMultiAiEngine.ts';
import { redactSecretStrings } from './aiDiagnostics.ts';

function makeMockAdapter(opts: {
  id: 'gemini' | 'huggingface' | 'openai';
  configured: boolean;
  failWith?: any;
  replyText?: string;
}): AiProviderAdapter {
  const model = opts.id === 'gemini' ? DEFAULT_GEMINI_MODEL : opts.id === 'huggingface' ? DEFAULT_HF_CHAT_MODEL : 'gpt-4.1-mini';
  return {
    providerId: opts.id,
    label: `Mock ${opts.id}`,
    tier: opts.id === 'openai' ? 'paid' : 'free',
    isConfigured: () => opts.configured,
    getPrimaryModel: () => model,
    getFastModel: () => model,
    async streamChatResponse(req) {
      if (opts.failWith) throw opts.failWith;
      const text = opts.replyText || `Reply from ${opts.id}`;
      req.onStageChange?.('writing');
      req.onChunk?.(text);
      return { replyText: text, modelUsed: model, promptTokens: 20, outputTokens: 30 };
    },
    async createTextResponse() {
      if (opts.failWith) throw opts.failWith;
      return {
        text: opts.replyText || `Text from ${opts.id}`,
        modelUsed: model,
        promptTokens: 20,
        outputTokens: 30,
      };
    },
    async runHealthCheck() {
      return {
        providerId: opts.id,
        label: `Mock ${opts.id}`,
        tier: opts.id === 'openai' ? 'paid' : 'free',
        configured: opts.configured,
        ok: opts.configured && !opts.failWith,
        httpStatus: opts.configured ? 200 : 503,
        latencyMs: 5,
        model,
      };
    },
  };
}

test('isPaidGeminiModel strictly separates free text/TTS models from paid image/media models', () => {
  assert.equal(isPaidGeminiModel(DEFAULT_GEMINI_MODEL), false);
  assert.equal(isPaidGeminiModel(FAST_GEMINI_MODEL), false);
  assert.equal(isPaidGeminiModel('gemini-3.8-flash-lite-tts'), false);
  assert.equal(isPaidGeminiModel(GEMINI_IMAGE_BILLING_MODEL), true);
  assert.equal(isPaidGeminiModel('gemini-nano-banana-2.1'), true);
  assert.equal(isPaidGeminiModel('lyria-3-clip'), true);
});

test('resolveMultiAiProviderOrder respects gemini -> huggingface -> openai priority', () => {
  assert.deepEqual(
    resolveMultiAiProviderOrder({ geminiConfigured: true, huggingFaceConfigured: true, openAiConfigured: true }),
    ['gemini', 'huggingface', 'openai']
  );
  assert.deepEqual(
    resolveMultiAiProviderOrder({ geminiConfigured: false, huggingFaceConfigured: true, openAiConfigured: false }),
    ['huggingface']
  );
  assert.deepEqual(
    resolveMultiAiProviderOrder({ geminiConfigured: false, huggingFaceConfigured: false, openAiConfigured: false }),
    []
  );
});

test('NexoraMultiAiEngine fails over cleanly from Gemini rate limit to Hugging Face without losing answers', async () => {
  const engine = new NexoraMultiAiEngine({
    geminiAdapter: makeMockAdapter({
      id: 'gemini',
      configured: true,
      failWith: Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429, code: 'RATE_LIMITED' }),
    }) as any,
    huggingFaceAdapter: makeMockAdapter({
      id: 'huggingface',
      configured: true,
      replyText: 'Photosynthesis converts sunlight into chemical energy.',
    }) as any,
    openAiAdapter: makeMockAdapter({ id: 'openai', configured: false }) as any,
  });

  const chunks: string[] = [];
  const res = await engine.streamChatResponse({
    turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Explain photosynthesis' }] }],
    instructions: 'Be clear and concise.',
    onChunk: (acc) => chunks.push(acc),
  });

  assert.equal(res.providerUsed, 'huggingface');
  assert.equal(res.failoverUsed, true);
  assert.equal(res.replyText, 'Photosynthesis converts sunlight into chemical energy.');
  assert.equal(chunks.length, 1);
});

test('NexoraMultiAiEngine returns honest 503 ALL_AI_PROVIDERS_UNCONFIGURED when zero providers configured', async () => {
  const engine = new NexoraMultiAiEngine({
    geminiAdapter: makeMockAdapter({ id: 'gemini', configured: false }) as any,
    huggingFaceAdapter: makeMockAdapter({ id: 'huggingface', configured: false }) as any,
    openAiAdapter: makeMockAdapter({ id: 'openai', configured: false }) as any,
  });

  assert.equal(engine.isConfigured(), false);
  await assert.rejects(
    () =>
      engine.createTextResponse({
        turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Explain photosynthesis' }] }],
        instructions: 'Test',
      }),
    (err: any) => err?.code === 'ALL_AI_PROVIDERS_UNCONFIGURED' && err?.status === 503
  );
});

test('HuggingFaceProviderAdapter parses router response & redactSecretStrings masks all key formats', async () => {
  assert.equal(isPlaceholderSecret('your_secret_key'), true);
  assert.equal(isPlaceholderSecret('AIzaSyFakeExampleKeyValue123456'), false);

  const redacted = redactSecretStrings(
    'Failed using AIzaSyTestGoogleKey1234567890123 and hf_TestHuggingFaceToken123456 and sk-proj-TestOpenAiKey123456'
  );
  assert.equal(redacted.includes('AIzaSyTest'), false);
  assert.equal(redacted.includes('hf_Test'), false);
  assert.equal(redacted.includes('sk-proj-Test'), false);

  const origToken = process.env.HF_TOKEN;
  process.env.HF_TOKEN = 'hf_MockUnitTestTokenValue123456';
  try {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Speed is scalar; velocity has direction.' } }],
          usage: { prompt_tokens: 15, completion_tokens: 10 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as unknown as typeof fetch;

    const hf = new HuggingFaceProviderAdapter(mockFetch);
    const out = await hf.createTextResponse({
      turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Speed vs velocity' }] }],
      instructions: 'Compare concisely.',
    });
    assert.equal(out.text, 'Speed is scalar; velocity has direction.');
  } finally {
    if (origToken === undefined) delete process.env.HF_TOKEN;
    else process.env.HF_TOKEN = origToken;
  }
});

test('getConfigured* sanitizes invalid numeric env models and AI_PRIMARY_PROVIDER prioritizes OpenAI when requested', async () => {
  const {
    getConfiguredGeminiModel,
    getConfiguredGeminiFastModel,
    getConfiguredHfChatModel,
  } = await import('../../server/nexoraMultiAiEngine.ts');

  const prevG = process.env.GEMINI_MODEL;
  const prevGF = process.env.GEMINI_FAST_MODEL;
  const prevHF = process.env.HF_CHAT_MODEL;
  const prevPref = process.env.AI_PRIMARY_PROVIDER;

  process.env.GEMINI_MODEL = '5555666';
  process.env.GEMINI_FAST_MODEL = '7777556';
  process.env.HF_CHAT_MODEL = '987654';
  process.env.AI_PRIMARY_PROVIDER = 'openai';

  try {
    assert.equal(getConfiguredGeminiModel(), DEFAULT_GEMINI_MODEL);
    assert.equal(getConfiguredGeminiFastModel(), FAST_GEMINI_MODEL);
    assert.equal(getConfiguredHfChatModel(), DEFAULT_HF_CHAT_MODEL);

    const engine = new NexoraMultiAiEngine({
      geminiAdapter: makeMockAdapter({ id: 'gemini', configured: true }) as any,
      huggingFaceAdapter: makeMockAdapter({ id: 'huggingface', configured: true }) as any,
      openAiAdapter: makeMockAdapter({ id: 'openai', configured: true }) as any,
    });
    assert.equal(engine.getOrderedAdapters()[0].providerId, 'openai');
    assert.equal(engine.getActivePrimaryModel(), 'gpt-4.1-mini');
  } finally {
    if (prevG === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = prevG;
    if (prevGF === undefined) delete process.env.GEMINI_FAST_MODEL;
    else process.env.GEMINI_FAST_MODEL = prevGF;
    if (prevHF === undefined) delete process.env.HF_CHAT_MODEL;
    else process.env.HF_CHAT_MODEL = prevHF;
    if (prevPref === undefined) delete process.env.AI_PRIMARY_PROVIDER;
    else process.env.AI_PRIMARY_PROVIDER = prevPref;
  }
});
