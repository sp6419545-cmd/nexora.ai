import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubsystemHealthSummaries,
  formatAdminAuthError,
  formatUptimeDuration,
} from './systemStatusUtils.ts';

test('formatAdminAuthError translates raw auth codes into readable messages', () => {
  assert.match(formatAdminAuthError('MISSING_TOKEN', 401), /initializing|sign in/i);
  assert.match(formatAdminAuthError('INVALID_TOKEN', 401), /expired|renew/i);
  assert.match(formatAdminAuthError('ADMIN_ACCESS_REQUIRED', 403), /Super Admin/i);
  assert.match(formatAdminAuthError('AUTH_SERVICE_UNREACHABLE', 503), /unreachable/i);
  assert.equal(formatAdminAuthError('Custom status error'), 'Custom status error');
});

test('formatUptimeDuration formats seconds, minutes, and hours cleanly', () => {
  assert.equal(formatUptimeDuration(42), '42s');
  assert.equal(formatUptimeDuration(125), '2m 5s');
  assert.equal(formatUptimeDuration(3725), '1h 2m');
  assert.equal(formatUptimeDuration(null), 'Unavailable');
});

test('computeSubsystemHealthSummaries classifies setup_pending cleanly instead of error', () => {
  const cards = computeSubsystemHealthSummaries({
    loading: false,
    backendReachable: true,
    firestoreConnected: true,
    firebaseConfigured: true,
    adminAuthenticated: true,
    openAiStatus: 'not_configured',
    openAiModel: 'gpt-4.1-mini',
    imageGenerationEnabled: true,
    imageProviderConfigured: false,
    imageModel: 'gpt-image-1',
    videoActiveCount: 0,
    videoMaxConcurrent: 2,
    videoQueuedCount: 0,
    videoDailyLimit: 7,
  });

  const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
  assert.equal(byId.backend.tone, 'healthy');
  assert.equal(byId.firestore.tone, 'healthy');
  assert.equal(byId.auth.tone, 'healthy');
  assert.equal(byId.openai.tone, 'setup_pending');
  assert.equal(byId.openai.statusLabel, 'Setup Pending');
  assert.equal(byId.image_studio.tone, 'setup_pending');
  assert.equal(byId.video_queue.tone, 'healthy');
});

test('computeSubsystemHealthSummaries marks degraded backend and offline firestore', () => {
  const cards = computeSubsystemHealthSummaries({
    loading: false,
    backendReachable: false,
    firestoreConnected: false,
    firebaseConfigured: true,
    adminAuthenticated: true,
    openAiStatus: 'error',
  });

  const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
  assert.equal(byId.backend.tone, 'degraded');
  assert.equal(byId.firestore.tone, 'degraded');
  assert.equal(byId.openai.tone, 'degraded');
});

test('computeSubsystemHealthSummaries marks AI subsystems as Coming Soon in Phase 1', () => {
  const cards = computeSubsystemHealthSummaries({
    loading: false,
    backendReachable: true,
    firestoreConnected: true,
    firebaseConfigured: true,
    adminAuthenticated: true,
    aiDisabledPhase1: true,
  });

  const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
  assert.equal(byId.backend.tone, 'healthy');
  assert.equal(byId.firestore.tone, 'healthy');
  assert.equal(byId.auth.tone, 'healthy');
  assert.equal(byId.openai.statusLabel, 'Coming Soon (Phase 2)');
  assert.equal(byId.image_studio.statusLabel, 'Coming Soon (Phase 2)');
  assert.equal(byId.video_queue.statusLabel, 'Coming Soon (Phase 2)');
});

test('computeSubsystemHealthSummaries marks offline-first NEXORA Intelligence Engine as healthy', () => {
  const cards = computeSubsystemHealthSummaries({
    loading: false,
    backendReachable: true,
    firestoreConnected: true,
    firebaseConfigured: true,
    adminAuthenticated: true,
    offlineIntelligenceActive: true,
  });

  const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
  assert.equal(byId.backend.tone, 'healthy');
  assert.equal(byId.openai.tone, 'healthy');
  assert.equal(byId.openai.statusLabel, 'Active (Offline-First)');
  assert.equal(byId.image_studio.tone, 'healthy');
});
