import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRODUCTION_BACKEND_URL,
  resolveBackendApiUrl,
} from './apiBridge.ts';

test('resolveBackendApiUrl keeps /api/* relative on web origins', () => {
  assert.equal(
    resolveBackendApiUrl('/api/chat', {
      currentOrigin: 'https://ais-dev-cnen3iqbj4nprju7er3qlt-978898831848.asia-southeast1.run.app',
      isNativeCapacitor: false,
    }),
    '/api/chat'
  );
});

test('resolveBackendApiUrl rewrites /api/* to configured backend URL inside native Capacitor APK', () => {
  assert.equal(
    resolveBackendApiUrl('/api/chat', {
      configuredBaseUrl: 'https://nexora-live.example.com/',
      currentOrigin: 'https://localhost',
      isNativeCapacitor: true,
    }),
    'https://nexora-live.example.com/api/chat'
  );

  assert.equal(
    resolveBackendApiUrl('/api/health', {
      currentOrigin: 'capacitor://localhost',
      isNativeCapacitor: true,
    }),
    `${DEFAULT_PRODUCTION_BACKEND_URL}/api/health`
  );
});

test('resolveBackendApiUrl leaves non-API URLs untouched', () => {
  assert.equal(
    resolveBackendApiUrl('/pwa-192x192.png', {
      configuredBaseUrl: 'https://nexora-live.example.com',
      currentOrigin: 'https://localhost',
      isNativeCapacitor: true,
    }),
    '/pwa-192x192.png'
  );
});
