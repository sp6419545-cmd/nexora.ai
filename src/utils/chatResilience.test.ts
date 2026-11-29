import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRetryDelayMs,
  containsTechnicalErrorLeak,
  createClientRequestId,
  extractFollowUpQuestions,
  formatElapsedThinkingTime,
  getPollDelayMs,
  getThinkingStageLabel,
  isRetryableUpstreamError,
  shouldGiveUpPolling,
  toUserSafeChatError,
} from './chatResilience';

test('toUserSafeChatError strips raw error codes, secrets prompts, HTML, and stack traces', () => {
  const cases = [
    { code: 'AI_KEY_INVALID', status: 401, rawMessage: 'API_KEY_INVALID AIzaSyAbCdEf1234567890123456 Settings > Secrets' },
    { code: 'AI_TIMEOUT', status: 504, rawMessage: 'Request timed out HTTP 504 ETIMEDOUT' },
    { code: 'AI_INVALID_JSON', status: 502, rawMessage: '<!doctype html> SyntaxError: Unexpected token < at parse (app.ts:12:4)' },
    { code: 'AI_RATE_LIMITED', status: 429, rawMessage: 'RESOURCE_EXHAUSTED quota exceeded' },
    { code: 'AI_EMPTY_RESPONSE', status: 502, rawMessage: 'Model returned empty text' },
    { code: 'NETWORK_UNREACHABLE', rawMessage: 'TypeError: Failed to fetch ECONNRESET' },
  ];

  for (const c of cases) {
    const res = toUserSafeChatError(c);
    assert.ok(res.userMessage.length > 10, `Expected non-empty safe message for ${c.code}`);
    assert.equal(
      containsTechnicalErrorLeak(res.userMessage),
      false,
      `Safe message leaked technical detail for ${c.code}: ${res.userMessage}`
    );
  }
});

test('toUserSafeChatError returns empty message for user cancellations', () => {
  const res = toUserSafeChatError({ code: 'USER_CANCELLED', rawMessage: 'AbortError: user_cancelled' });
  assert.equal(res.category, 'cancelled');
  assert.equal(res.userMessage, '');
  assert.equal(res.retryable, false);
});

test('getThinkingStageLabel remains calm across 2m, 5m, and 10m+ runs with zero connectivity alarms', () => {
  const durationsMs = [2_000, 20_000, 60_000, 120_000, 300_000, 600_000, 900_000];
  for (const ms of durationsMs) {
    const label = getThinkingStageLabel(ms, 'thinking', false);
    assert.ok(label.length > 5);
    assert.equal(containsTechnicalErrorLeak(label), false);
    assert.equal(/connectivity|connection lost|offline|timed out/i.test(label), false);
  }
  const writingLabel = getThinkingStageLabel(180_000, 'writing', true);
  assert.match(writingLabel, /Writing/i);
});

test('shouldGiveUpPolling never terminates early on valid long runs and survives temporary network drops', () => {
  // Even after 1000 polls, if server responds (0 consecutive failures), never give up
  assert.equal(shouldGiveUpPolling(0), false);
  // Temporary drops of 1..15 consecutive poll failures must NOT give up
  assert.equal(shouldGiveUpPolling(1), false);
  assert.equal(shouldGiveUpPolling(5), false);
  assert.equal(shouldGiveUpPolling(15), false);
  // Only give up after sustained dead connection threshold
  assert.equal(shouldGiveUpPolling(45), true);
});

test('getPollDelayMs scales gently with elapsed time and backs off during transient errors', () => {
  assert.ok(getPollDelayMs(1000, 0) <= 1000);
  assert.ok(getPollDelayMs(180_000, 0) >= 2000);
  assert.ok(getPollDelayMs(5000, 1) >= 1000);
  assert.ok(getPollDelayMs(5000, 4) > getPollDelayMs(5000, 1));
  assert.ok(getPollDelayMs(5000, 10) <= 8000);
});

test('isRetryableUpstreamError retries transient failures but never user cancellation or invalid key', () => {
  assert.equal(isRetryableUpstreamError({ status: 503, message: 'Service Unavailable' }), true);
  assert.equal(isRetryableUpstreamError({ status: 429, message: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isRetryableUpstreamError({ message: 'socket hang up ECONNRESET' }), true);
  assert.equal(isRetryableUpstreamError({ code: 'USER_CANCELLED', message: 'user_cancelled' }), false);
  assert.equal(isRetryableUpstreamError({ status: 401, message: 'API_KEY_INVALID' }), false);
  assert.equal(isRetryableUpstreamError({ status: 400, message: 'INVALID_ARGUMENT' }), false);
});

test('computeRetryDelayMs stays bounded and positive across attempts', () => {
  for (let i = 0; i < 6; i++) {
    const delay = computeRetryDelayMs(i, 1000, 10000, 0.1);
    assert.ok(delay >= 250 && delay <= 11000);
  }
});

test('formatElapsedThinkingTime formats seconds and minutes cleanly', () => {
  assert.equal(formatElapsedThinkingTime(0), '0s');
  assert.equal(formatElapsedThinkingTime(45_000), '45s');
  assert.equal(formatElapsedThinkingTime(120_000), '2m');
  assert.equal(formatElapsedThinkingTime(185_000), '3m 5s');
});

test('extractFollowUpQuestions parses follow-up block cleanly', () => {
  const sample = `Here is the derivation.\n\n💡 **Follow-up Questions:**\n- How does this change if mass doubles?\n- Can we apply conservation of energy here?`;
  const parsed = extractFollowUpQuestions(sample);
  assert.deepEqual(parsed, [
    'How does this change if mass doubles?',
    'Can we apply conservation of energy here?',
  ]);
});

test('createClientRequestId produces distinct non-empty IDs', () => {
  const a = createClientRequestId();
  const b = createClientRequestId();
  assert.ok(a.startsWith('chat_'));
  assert.notEqual(a, b);
});

test('consumeSseBuffer parses chunked frames, skips keepalive pings, and flushes trailing done frames cleanly', async () => {
  const { consumeSseBuffer } = await import('./chatResilience');
  let buffer = ': keepalive\n\nevent: stage\ndata: {"stage":"writing"}\n\nevent: done\ndata: {"reply":"Final';
  const step1 = consumeSseBuffer(buffer, false);
  assert.equal(step1.events.length, 1);
  assert.equal(step1.events[0].event, 'stage');
  buffer = step1.remainingBuffer + ' answer"}';

  const step2 = consumeSseBuffer(buffer, true);
  assert.equal(step2.remainingBuffer, '');
  assert.equal(step2.events.length, 1);
  assert.equal(step2.events[0].event, 'done');
  assert.equal(step2.events[0].payload.reply, 'Final answer');
});
