import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalEnhancedImagePrompt,
  containsDevanagariScript,
  getDefaultProviderCapabilities,
  IMAGE_STUDIO_STYLES,
} from './imageStudioUtils.ts';

test('IMAGE_STUDIO_STYLES covers all 16 visual styles including Gemini Image Pro styles', () => {
  assert.equal(IMAGE_STUDIO_STYLES.length, 16);
  const ids = IMAGE_STUDIO_STYLES.map((s) => s.id);
  assert.ok(ids.includes('realistic'));
  assert.ok(ids.includes('cinematic'));
  assert.ok(ids.includes('3d'));
  assert.ok(ids.includes('educational'));
  assert.ok(ids.includes('artistic'));
  assert.ok(ids.includes('cartoon'));
  assert.ok(ids.includes('3d_render'));
  assert.ok(ids.includes('anime'));
  assert.ok(ids.includes('custom'));
});

test('buildLocalEnhancedImagePrompt preserves user subject and supports generate/edit modes', () => {
  const gen = buildLocalEnhancedImagePrompt({
    prompt: 'Golden hour mountain lake',
    style: 'cinematic',
    aspectRatio: '16:9',
    mode: 'generate',
  });
  assert.ok(gen.includes('Golden hour mountain lake'));
  assert.ok(gen.includes('Cinematic style'));

  const edit = buildLocalEnhancedImagePrompt({
    prompt: 'Add soft sunset reflection',
    style: 'realistic',
    aspectRatio: '1:1',
    mode: 'edit',
    editInstruction: 'Add warm golden rim lighting on the mountain peak',
  });
  assert.ok(edit.includes('Add warm golden rim lighting on the mountain peak'));
  assert.ok(edit.includes('preserving') || edit.includes('original subject identity'));
});

test('containsDevanagariScript detects Hindi prompts cleanly', () => {
  assert.equal(containsDevanagariScript('हिमालय पर्वत का सूर्योदय'), true);
  assert.equal(containsDevanagariScript('Sunrise over Himalayan peaks'), false);
});

test('getDefaultProviderCapabilities never marks unconfigured providers as enabled', () => {
  const caps = getDefaultProviderCapabilities({
    huggingFaceConfigured: false,
    geminiImageConfigured: false,
    openaiConfigured: false,
    stabilityConfigured: false,
    activeProviderId: 'huggingface_free',
  });
  assert.equal(caps.length, 4);
  assert.equal(caps[0].providerId, 'huggingface_free');
  assert.equal(caps[0].tier, 'free');
  assert.equal(caps.every((c) => c.configured === false && c.enabled === false), true);
});
