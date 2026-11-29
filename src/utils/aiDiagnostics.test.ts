import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyOpenAiError,
  redactSecretStrings,
  SlidingWindowRateLimiter,
} from './aiDiagnostics';

test('redactSecretStrings masks OpenAI API keys and Bearer tokens', () => {
  const sample = 'Error using sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz123456 and Bearer mySecretJwtToken123';
  const cleaned = redactSecretStrings(sample);
  assert.equal(cleaned.includes('sk-proj-AbCdEf'), false);
  assert.equal(cleaned.includes('mySecretJwtToken123'), false);
  assert.match(cleaned, /\[REDACTED_KEY\]/);
  assert.match(cleaned, /Bearer \[REDACTED\]/);
});

test('classifyOpenAiError categorizes all critical OpenAI API failure types accurately', () => {
  assert.equal(classifyOpenAiError({ code: 'OPENAI_API_KEY_MISSING' }).category, 'MISSING_API_KEY');
  assert.equal(classifyOpenAiError({ status: 401, message: 'Incorrect API key provided' }).category, 'INVALID_API_KEY');
  assert.equal(
    classifyOpenAiError({ status: 429, type: 'insufficient_quota', message: 'You exceeded your current quota' }).category,
    'INSUFFICIENT_CREDITS'
  );
  assert.equal(classifyOpenAiError({ status: 403, message: 'Permission denied' }).category, 'PERMISSION_DENIED');
  assert.equal(classifyOpenAiError({ status: 404, message: 'model_not_found' }).category, 'MODEL_UNAVAILABLE');
  assert.equal(classifyOpenAiError({ status: 400, type: 'invalid_request_error', message: 'Invalid schema' }).category, 'INVALID_REQUEST');
  assert.equal(classifyOpenAiError({ status: 429, type: 'rate_limit_error', message: 'Rate limit reached' }).category, 'RATE_LIMITED');
  assert.equal(classifyOpenAiError({ name: 'APIConnectionTimeoutError', message: 'Request timed out' }).category, 'TIMEOUT_ERROR');
  assert.equal(classifyOpenAiError({ message: 'fetch failed ECONNRESET' }).category, 'NETWORK_ERROR');
});

test('SlidingWindowRateLimiter enforces sliding limit and resets after window elapses', () => {
  const limiter = new SlidingWindowRateLimiter(3, 10_000);
  const t0 = 1_000_000;

  assert.equal(limiter.check('uid_1', t0).allowed, true);
  assert.equal(limiter.check('uid_1', t0 + 500).allowed, true);
  assert.equal(limiter.check('uid_1', t0 + 900).allowed, true);

  const blocked = limiter.check('uid_1', t0 + 1200);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 1);

  // Different user remains unaffected
  assert.equal(limiter.check('uid_2', t0 + 1200).allowed, true);

  // After window expires, requests are allowed again
  assert.equal(limiter.check('uid_1', t0 + 10_500).allowed, true);
});
