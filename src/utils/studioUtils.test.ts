import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_LENGTH_PRESETS,
  STUDIO_VOICES,
  STUDIO_LANGUAGE_OPTIONS,
  STUDIO_QUALITY_PRESETS,
  sanitizeGeneratedSvg,
  wrapSubtitleLines,
  computeTotalSceneDuration,
  normalizeStudioScenes,
  inferDiagramTypeFromText,
  stripUndefinedDeep,
  sanitizeStudioVideoForFirestore,
  buildVideoRecordingProfiles,
  clampVideoRenderProgress,
  findActiveVideoSegmentIndex,
  resolveStudioCanvasDimensions,
} from './studioUtils';

test('sanitizeGeneratedSvg removes scripts, event handlers, and keeps valid SVG viewBox', () => {
  const dirty = '```svg\n<svg onclick="alert(1)"><script>bad()</script><rect width="100" height="50" fill="#6366f1"/><text onload="hack()">Newton</text></svg>\n```';
  const clean = sanitizeGeneratedSvg(dirty);
  assert.ok(clean.startsWith('<svg'));
  assert.ok(clean.includes('viewBox="0 0 800 500"'));
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('onload'), false);
  assert.equal(sanitizeGeneratedSvg('not svg markup'), '');
});

test('wrapSubtitleLines splits captions cleanly within character budget', () => {
  const lines = wrapSubtitleLines(
    'Hot exhaust gases push downward so the rocket accelerates upward cleanly.',
    28
  );
  assert.ok(lines.length >= 2 && lines.length <= 3);
  for (const line of lines) {
    assert.ok(line.length <= 28);
  }
});

test('normalizeStudioScenes supports Hinglish and validates quality presets', () => {
  assert.equal(inferDiagramTypeFromText('Why does a rocket fly?'), 'rocket_thrust');
  assert.equal(STUDIO_LENGTH_PRESETS.short.sceneCount, 3);
  assert.ok(STUDIO_VOICES.some((v) => v.id === 'Kore'));
  assert.ok(STUDIO_LANGUAGE_OPTIONS.some((l) => l.id === 'hinglish'));
  assert.equal(STUDIO_QUALITY_PRESETS['1080p'].width, 720);
  assert.equal(STUDIO_QUALITY_PRESETS['1080p'].height, 1280);
  assert.equal(STUDIO_QUALITY_PRESETS['480p'].width, 360);

  const hinglishFallback = normalizeStudioScenes([], 'Photosynthesis Cycle', 'hinglish');
  assert.equal(hinglishFallback.length, 1);
  assert.ok(hinglishFallback[0].narration.includes('samajhte'));

  const scenes = normalizeStudioScenes(
    [
      {
        heading: 'Thrust vs Exhaust',
        narration: 'Action and reaction propel the rocket upward.',
        subtitle: 'Action & Reaction',
        durationSec: 9,
        diagramType: 'invalid_type',
        palette: 'unknown_palette',
        callouts: ['Exhaust Down', 'Thrust Up'],
      },
      {
        heading: 'Momentum Conservation',
        narration: 'Total momentum stays zero in deep space.',
        subtitle: 'mv = constant',
        durationSec: 10,
        diagramType: 'force_vectors',
        palette: 'cyan',
        formula: 'F = dp/dt',
      },
    ],
    'Why does a rocket fly in a particular direction?',
    'en'
  );

  assert.equal(scenes.length, 2);
  assert.equal(scenes[0].diagramType, 'rocket_thrust');
  assert.equal(scenes[0].palette, 'indigo');
  assert.equal('formula' in scenes[0], false);
  assert.equal(scenes[1].diagramType, 'force_vectors');
  assert.equal(scenes[1].formula, 'F = dp/dt');
  assert.equal(computeTotalSceneDuration(scenes), 19);
});

function hasUndefinedDeep(val: unknown): boolean {
  if (val === undefined) return true;
  if (Array.isArray(val)) return val.some(hasUndefinedDeep);
  if (val !== null && typeof val === 'object') {
    return Object.values(val).some(hasUndefinedDeep);
  }
  return false;
}

test('sanitizeStudioVideoForFirestore strips nested undefined values and satisfies Firestore constraints', () => {
  const scenesWithMissingFormulas = normalizeStudioScenes(
    [
      { heading: 'Hook', narration: 'Intro', formula: undefined },
      { heading: 'Law', narration: 'Core rule', formula: 'F = ma' },
    ],
    'Laws of Motion',
    'hinglish'
  );

  const sanitized = sanitizeStudioVideoForFirestore('user_123', {
    id: 'vjob_1795605398410_hrv70t',
    userId: 'guest',
    topic: 'Laws of Motion',
    title: 'Newton Laws Explained',
    summary: '',
    language: 'hinglish',
    length: 'standard',
    voice: 'Kore',
    quality: undefined,
    thumbnailDataUrl: undefined,
    durationSec: 16,
    sceneCount: 2,
    scenes: scenesWithMissingFormulas,
    createdAt: '2026-11-25T10:00:00.000Z',
    createdAtMs: 1795605398410,
  });

  assert.equal(hasUndefinedDeep(sanitized), false);
  assert.equal('quality' in sanitized, false);
  assert.equal('thumbnailDataUrl' in sanitized, false);
  assert.equal('formula' in sanitized.scenes[0], false);
  assert.equal(sanitized.scenes[1].formula, 'F = ma');
  assert.equal(sanitized.userId, 'user_123');
  assert.equal(sanitized.language, 'hinglish');
  assert.equal(stripUndefinedDeep({ a: 1, b: undefined, c: [{ x: undefined, y: 2 }] }).c[0].y, 2);
});

test('buildVideoRecordingProfiles avoids audio tracks when no narration audio exists and provides video-only fallback when audio exists', () => {
  const silentProfiles = buildVideoRecordingProfiles({
    hasAudio: false,
    presetBitrate: 1_900_000,
    isTypeSupported: (mime) => mime.includes('webm'),
  });
  assert.ok(silentProfiles.length >= 3);
  assert.equal(silentProfiles.every((p) => p.includeAudio === false), true);
  assert.equal(silentProfiles[0].mimeType, 'video/webm;codecs=vp8');

  const voicedProfiles = buildVideoRecordingProfiles({
    hasAudio: true,
    presetBitrate: 1_900_000,
    isTypeSupported: (mime) => mime.includes('webm') || mime === 'video/mp4',
  });
  assert.equal(voicedProfiles[0].includeAudio, true);
  assert.equal(voicedProfiles[0].mimeType, 'video/webm;codecs=vp8,opus');
  assert.equal(voicedProfiles.some((p) => p.includeAudio === false), true);
  assert.equal(voicedProfiles[voicedProfiles.length - 1].mimeType, '');
});

test('clampVideoRenderProgress and findActiveVideoSegmentIndex stay bounded', () => {
  assert.equal(clampVideoRenderProgress(-1, 10), 0);
  assert.equal(clampVideoRenderProgress(5, 10), 50);
  assert.equal(clampVideoRenderProgress(20, 10), 99);

  const segments = [
    { startSec: 0, durationSec: 5 },
    { startSec: 5, durationSec: 6 },
    { startSec: 11, durationSec: 4 },
  ];
  assert.equal(findActiveVideoSegmentIndex(segments, 0), 0);
  assert.equal(findActiveVideoSegmentIndex(segments, 4.9), 0);
  assert.equal(findActiveVideoSegmentIndex(segments, 5), 1);
  assert.equal(findActiveVideoSegmentIndex(segments, 13.5), 2);
  assert.equal(findActiveVideoSegmentIndex(segments, 99), 2);
});

test('resolveStudioCanvasDimensions swaps width and height cleanly for 16:9 vs 9:16', () => {
  const portrait = resolveStudioCanvasDimensions('720p', '9:16');
  assert.equal(portrait.width, 540);
  assert.equal(portrait.height, 960);

  const landscape = resolveStudioCanvasDimensions('720p', '16:9');
  assert.equal(landscape.width, 960);
  assert.equal(landscape.height, 540);

  const sanitizedLandscape = sanitizeStudioVideoForFirestore('u1', {
    id: 'vid_169',
    userId: 'u1',
    topic: 'Optics Wave',
    title: 'Optics Wave',
    summary: 'Wave optics',
    language: 'en',
    length: 'short',
    voice: 'Kore',
    aspectRatio: '16:9',
    durationSec: 5,
    sceneCount: 1,
    scenes: [],
    createdAt: '2026-12-03T00:00:00.000Z',
    createdAtMs: 1,
  });
  assert.equal(sanitizedLandscape.aspectRatio, '16:9');
});


