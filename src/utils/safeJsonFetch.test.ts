import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonResponseSafe } from './safeJsonFetch.ts';

function mockResponse(body: string, status = 200, contentType = 'application/json') {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': contentType }),
    text: async () => body,
  };
}

test('parseJsonResponseSafe parses valid JSON cleanly', async () => {
  const res = await parseJsonResponseSafe<{ reply: string }>(
    mockResponse(JSON.stringify({ reply: 'x = 3' }), 200, 'application/json; charset=utf-8')
  );
  assert.equal(res.ok, true);
  assert.equal(res.isJson, true);
  assert.equal(res.data?.reply, 'x = 3');
});

test('parseJsonResponseSafe rejects HTML <!doctype responses even on HTTP 200 without throwing', async () => {
  const res = await parseJsonResponseSafe(
    mockResponse('<!doctype html><html><body>NEXORA</body></html>', 200, 'text/html')
  );
  assert.equal(res.ok, false);
  assert.equal(res.isJson, false);
  assert.equal(res.data, null);
  assert.match(res.errorMessage || '', /HTML instead of JSON/i);
});

test('parseJsonResponseSafe handles malformed JSON without throwing SyntaxError', async () => {
  const res = await parseJsonResponseSafe(
    mockResponse('{broken-json', 502, 'application/json')
  );
  assert.equal(res.ok, false);
  assert.equal(res.isJson, false);
  assert.equal(res.data, null);
  assert.match(res.errorMessage || '', /invalid JSON/i);
});
