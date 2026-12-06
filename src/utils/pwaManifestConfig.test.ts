import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEXORA_PWA_MANIFEST,
  validatePwaManifestForPwaBuilder,
  resolveShortcutViewFromSearch,
  type NexoraPwaManifestSpec,
} from './pwaManifestConfig.ts';

test('NEXORA_PWA_MANIFEST passes PWABuilder validation checks', () => {
  const result = validatePwaManifestForPwaBuilder(NEXORA_PWA_MANIFEST);
  assert.equal(result.valid, true, `Validation errors: ${result.errors.join(', ')}`);
  assert.equal(result.errors.length, 0);
  assert.equal(NEXORA_PWA_MANIFEST.display, 'standalone');
  assert.ok(NEXORA_PWA_MANIFEST.short_name.length <= 12);
});

test('validatePwaManifestForPwaBuilder flags missing icons, long short_name, and combined purpose', () => {
  const invalid: NexoraPwaManifestSpec = {
    ...NEXORA_PWA_MANIFEST,
    short_name: 'NEXORA AI SUPER LONG NAME',
    display: 'browser',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable' as unknown as 'any',
      },
    ],
  };

  const result = validatePwaManifestForPwaBuilder(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('short_name')));
  assert.ok(result.errors.some((e) => e.includes('standalone')));
  assert.ok(result.errors.some((e) => e.includes('separate')));
  assert.ok(result.errors.some((e) => e.includes('512x512')));
});

test('resolveShortcutViewFromSearch resolves valid shortcut views and rejects invalid ones', () => {
  assert.equal(resolveShortcutViewFromSearch('?view=chatbot'), 'chatbot');
  assert.equal(resolveShortcutViewFromSearch('?autostart=1&view=WORKSPACE'), 'workspace');
  assert.equal(resolveShortcutViewFromSearch('?view=labs'), 'labs');
  assert.equal(resolveShortcutViewFromSearch('?view=unknown_hack'), null);
  assert.equal(resolveShortcutViewFromSearch(''), null);
});
