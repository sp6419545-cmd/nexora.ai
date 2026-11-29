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

