import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProceduralEducationalSvg,
  resolveSvgDimensionsForAspectRatio,
  sanitizeAndNormalizeVisualSvg,
} from './freeVisualGenerator.ts';

describe('resolveSvgDimensionsForAspectRatio', () => {
  it('maps 16:9, 9:16, 4:3, and 1:1 to exact canvas dimensions', () => {
    assert.deepEqual(resolveSvgDimensionsForAspectRatio('16:9'), { width: 1280, height: 720 });
    assert.deepEqual(resolveSvgDimensionsForAspectRatio('9:16'), { width: 720, height: 1280 });
    assert.deepEqual(resolveSvgDimensionsForAspectRatio('4:3'), { width: 1024, height: 768 });
    assert.deepEqual(resolveSvgDimensionsForAspectRatio('1:1'), { width: 1024, height: 1024 });
  });
});

describe('sanitizeAndNormalizeVisualSvg', () => {
  it('strips markdown fences, scripts, foreignObject, event handlers, and adds xmlns/viewBox', () => {
    const unsafe =
      '```svg\n<svg onload="evil()"><script>alert(1)</script><foreignObject><b>x</b></foreignObject><circle cx="50" cy="50" r="20" onclick="hack()"/></svg>\n```';
    const clean = sanitizeAndNormalizeVisualSvg(unsafe, '16:9');
    assert.ok(clean.startsWith('<svg'));
    assert.ok(clean.endsWith('</svg>'));
    assert.ok(clean.includes('viewBox="0 0 1280 720"'));
    assert.ok(clean.includes('xmlns="http://www.w3.org/2000/svg"'));
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('foreignObject'), false);
    assert.equal(clean.includes('onload'), false);
    assert.equal(clean.includes('onclick'), false);
  });

  it('returns empty string for non-SVG text', () => {
    assert.equal(sanitizeAndNormalizeVisualSvg('not svg at all'), '');
  });
});

describe('buildProceduralEducationalSvg', () => {
  it('builds valid XML-escaped SVG diagrams for STEM topics and aspect ratios', () => {
    const volcanoSvg = buildProceduralEducationalSvg({
      prompt: 'Cross-section of a glowing volcano & magma chamber',
      style: 'educational',
      aspectRatio: '16:9',
    });
    assert.ok(volcanoSvg.includes('viewBox="0 0 1280 720"'));
    assert.ok(volcanoSvg.includes('Magma Chamber'));
    assert.ok(volcanoSvg.includes('&amp;'));

    const atomSvg = buildProceduralEducationalSvg({
      prompt: 'Bohr atom model with orbiting electrons',
      style: '3d',
      aspectRatio: '9:16',
    });
    assert.ok(atomSvg.includes('viewBox="0 0 720 1280"'));
    assert.ok(atomSvg.includes('Atomic Orbitals'));
  });
});
