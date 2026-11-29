import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NexoraOpenAiEngine,
  buildResponsesInputFromTurns,
  isPlaceholderOpenAiKey,
} from '../../server/nexoraOpenAiEngine';
import { isRetryableUpstreamError, toUserSafeChatError } from './chatResilience';
import { solveMathOrScienceQuery } from './mathSolverEngine';
import { AiUsageMonitor } from './aiRouter';

test('isPlaceholderOpenAiKey detects unset and placeholder secrets', () => {
  assert.equal(isPlaceholderOpenAiKey(undefined), true);
  assert.equal(isPlaceholderOpenAiKey(''), true);
  assert.equal(isPlaceholderOpenAiKey('your_secret_key'), true);
  assert.equal(isPlaceholderOpenAiKey('my_openai_api_key_placeholder'), true);
  assert.equal(isPlaceholderOpenAiKey('sk-proj-actualKeyValue1234567890'), false);
});

test('buildResponsesInputFromTurns converts text, images, and PDFs cleanly for OpenAI Responses API', () => {
  const input = buildResponsesInputFromTurns([
    {
      role: 'user',
      parts: [
        { kind: 'text', text: 'Solve this circuit problem' },
        { kind: 'image', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAA' },
        { kind: 'file', filename: 'notes.pdf', fileDataUrl: 'data:application/pdf;base64,BBB' },
      ],
    },
    {
      role: 'assistant',
      parts: [{ kind: 'text', text: 'Let us calculate equivalent resistance.' }],
    },
  ]);

  assert.equal(input.length, 2);
  assert.equal(input[0].role, 'user');
  assert.ok(Array.isArray(input[0].content));
  assert.equal((input[0].content as any[])[0].type, 'input_text');
  assert.equal((input[0].content as any[])[1].type, 'input_image');
  assert.equal((input[0].content as any[])[2].type, 'input_file');
  assert.equal(input[1].role, 'assistant');
  assert.equal(input[1].content, 'Let us calculate equivalent resistance.');
});

test('NexoraOpenAiEngine throws honest OPENAI_API_KEY_MISSING when key is absent', async () => {
  const prev = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const engine = new NexoraOpenAiEngine();
    assert.equal(engine.isConfigured(), false);
    await assert.rejects(
      () =>
        engine.streamChatResponse({
          turns: [{ role: 'user', parts: [{ kind: 'text', text: 'Explain photosynthesis' }] }],
          instructions: 'Be concise.',
        }),
      (err: any) => err?.code === 'OPENAI_API_KEY_MISSING' && err?.status === 503
    );
  } finally {
    if (prev !== undefined) process.env.OPENAI_API_KEY = prev;
  }
});

test('NexoraOpenAiEngine tracks non-retryable failures and cooldowns without retrying 401/400/insufficient_quota', () => {
  assert.equal(isRetryableUpstreamError({ status: 401, code: 'INVALID_API_KEY' }), false);
  assert.equal(isRetryableUpstreamError({ status: 400, type: 'invalid_request_error' }), false);
  assert.equal(isRetryableUpstreamError({ status: 429, type: 'insufficient_quota' }), false);
  assert.equal(isRetryableUpstreamError({ status: 403, code: 'PERMISSION_DENIED' }), false);
  assert.equal(isRetryableUpstreamError({ status: 429, type: 'rate_limit_error' }), true);
  assert.equal(isRetryableUpstreamError({ status: 503, message: 'Temporary error' }), true);

  const safe401 = toUserSafeChatError({ status: 401, rawMessage: 'sk-proj-secret1234567890abcd' });
  assert.equal(safe401.userMessage.includes('sk-proj-'), false);

  const monitor = new AiUsageMonitor();
  const engine = new NexoraOpenAiEngine({ usageMonitor: monitor });
  engine.markModelCooldown('gpt-4.1-mini', 'MODEL_UNAVAILABLE');
  assert.equal(engine.isModelInCooldown('gpt-4.1-mini'), true);
  const candidates = engine.getOrderedCandidateModels('gpt-4.1-mini', 'gpt-4.1-nano');
  assert.equal(candidates[0], 'gpt-4.1-nano');
});

test('mathSolverEngine deterministically solves arithmetic, linear equations, quadratic factorisation, and chemistry', () => {
  const arith = solveMathOrScienceQuery('2 + 4');
  assert.equal(arith.handled, true);
  assert.ok(arith.answerText.includes('6'));

  const linear = solveMathOrScienceQuery('Solve 3x + 7 = 22');
  assert.equal(linear.handled, true);
  assert.ok(linear.answerText.includes('5'));

  const factor = solveMathOrScienceQuery('factorize x^2 - 5x + 6');
  assert.equal(factor.handled, true);
  assert.ok(factor.finalAnswer.includes('(x - 3)(x - 2)') || factor.finalAnswer.includes('(x - 2)(x - 3)'));

  const chem = solveMathOrScienceQuery('Balance Fe + O2 -> Fe2O3');
  assert.equal(chem.handled, true);
  assert.ok(chem.answerText.includes('4Fe + 3O2 -> 2Fe2O3'));
});

test('NexoraOpenAiEngine TTL response cache serves repeated normalized queries without upstream call', async () => {
  const prev = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-openai-key-for-cache-hit-verification-only';
  try {
    const monitor = new AiUsageMonitor();
    const engine = new NexoraOpenAiEngine({ usageMonitor: monitor });
    const turns = [{ role: 'user' as const, parts: [{ kind: 'text' as const, text: 'Define inertia' }] }];
    const instructions = 'Explain briefly.';
    const model = 'gpt-4.1-nano';
    const cacheKey = `${model}::${instructions.slice(0, 80)}::define inertia`;
    engine.setCachedReply(cacheKey, 'Inertia is an object tendency to resist changes in motion.', model);

    let chunkText = '';
    const res = await engine.streamChatResponse({
      turns,
      instructions,
      primaryModel: model,
      fallbackModel: 'gpt-4.1-mini',
      enableCache: true,
      onChunk: (txt) => {
        chunkText = txt;
      },
    });
    assert.equal(res.cacheHit, true);
    assert.equal(res.modelUsed, model);
    assert.ok(chunkText.includes('Inertia'));
    const snap = monitor.getSnapshot();
    assert.equal(snap.cacheHits, 1);
  } finally {
    if (prev !== undefined) process.env.OPENAI_API_KEY = prev;
    else delete process.env.OPENAI_API_KEY;
  }
});

test('extractResponsesApiText extracts top-level output_text and nested output content text blocks', async () => {
  const { extractResponsesApiText } = await import('../../server/nexoraOpenAiEngine');
  assert.equal(extractResponsesApiText({ output_text: '  Hello Newton  ' }), 'Hello Newton');
  assert.equal(
    extractResponsesApiText({
      output: [
        {
          type: 'message',
          content: [
            { type: 'output_text', text: 'Force equals ' },
            { type: 'output_text', text: { value: 'mass times acceleration.' } },
          ],
        },
      ],
    }),
    'Force equals mass times acceleration.'
  );
  assert.equal(extractResponsesApiText(null), '');
});
