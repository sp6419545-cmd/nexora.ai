import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWebSpeechTtsSupported,
  prepareSpeechText,
  resolveSpeechLangTag,
  selectPreferredSpeechVoice,
  splitSpeechChunks,
} from './speechUtils';

test('prepareSpeechText strips markdown formatting and converts LaTeX math into spoken phrases', () => {
  const input = `### Newton's Second Law

**Formula:** $$F = m \\times a$$ and $v^2 = u^2 + 2as$, plus \\frac{F}{m} = a.
- Check [NCERT Guide](https://example.com/physics)
- \`console.log(F)\``;

  const clean = prepareSpeechText(input);
  assert.equal(clean.includes('**'), false);
  assert.equal(clean.includes('$$'), false);
  assert.equal(clean.includes('###'), false);
  assert.equal(clean.includes('https://example.com'), false);
  assert.match(clean, /Newton's Second Law/i);
  assert.match(clean, /m times a/i);
  assert.match(clean, /F over m/i);
  assert.match(clean, /squared/i);
  assert.match(clean, /NCERT Guide/i);
});

test('splitSpeechChunks keeps every chunk within maxChunkLen without losing text', () => {
  const longText =
    'Photosynthesis happens inside chloroplasts of green leaves. ' +
    'Chlorophyll captures sunlight energy and splits water molecules into hydrogen and oxygen. ' +
    'Carbon dioxide then combines with hydrogen through the Calvin cycle to form glucose molecules used by the plant for growth and respiration. ' +
    'Oxygen is released cleanly into the atmosphere as a vital by-product for all living organisms.';

  const chunks = splitSpeechChunks(longText, 140);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 140, `Chunk too long (${chunk.length}): ${chunk}`);
  }
  const rejoined = chunks.join(' ');
  assert.ok(rejoined.includes('Photosynthesis'));
  assert.ok(rejoined.includes('living organisms'));
});

test('resolveSpeechLangTag selects hi-IN for Hindi UI or Devanagari responses and en-US otherwise', () => {
  assert.equal(resolveSpeechLangTag('hi', 'Hello'), 'hi-IN');
  assert.equal(resolveSpeechLangTag('en', 'प्रकाश संश्लेषण पौधों में भोजन बनाने की प्रक्रिया है।'), 'hi-IN');
  assert.equal(resolveSpeechLangTag('en', 'Force equals mass times acceleration.'), 'en-US');
});

test('selectPreferredSpeechVoice prioritizes matching locale and natural voices', () => {
  const voices = [
    { name: 'Default English', lang: 'en-GB', default: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
  ];

  const enVoice = selectPreferredSpeechVoice(voices, 'en-US');
  assert.equal(enVoice?.name, 'Google US English');

  const hiVoice = selectPreferredSpeechVoice(voices, 'hi-IN');
  assert.equal(hiVoice?.name, 'Google हिन्दी');

  assert.equal(selectPreferredSpeechVoice([], 'en-US'), undefined);
});

test('isWebSpeechTtsSupported returns false gracefully when window or speechSynthesis is absent', () => {
  assert.equal(isWebSpeechTtsSupported(undefined), false);
  assert.equal(isWebSpeechTtsSupported({} as typeof window), false);
  assert.equal(
    isWebSpeechTtsSupported({
      speechSynthesis: {} as SpeechSynthesis,
      SpeechSynthesisUtterance: function FakeUtterance() {},
    } as unknown as typeof window),
    true
  );
});
