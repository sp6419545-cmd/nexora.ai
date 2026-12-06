import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampWorkspaceFlashcardCount,
  layoutMindMapTree,
  normalizeMindMapTree,
  normalizeWorkspaceQuestionCount,
  normalizeWorkspaceQuestions,
  questionsToMarkdownAndKey,
  WORKSPACE_FLASHCARD_COUNTS,
  WORKSPACE_QUESTION_COUNTS,
} from './workspaceHelpers.ts';
import {
  buildMultiPageStudyPdfBytes,
  parseMarkdownIntoPdfSections,
} from './chatExportUtils.ts';
import { normalizeThemePreference } from './settingsUtils.ts';
import {
  deriveThemePreferenceFromStudio,
  deriveThemeStudioFromPreference,
} from './themeStudioUtils.ts';

test('flashcard count defaults to 10 and supports 5, 10, 15, 20', () => {
  assert.deepEqual([...WORKSPACE_FLASHCARD_COUNTS], [5, 10, 15, 20]);
  assert.equal(clampWorkspaceFlashcardCount(undefined), 10);
  assert.equal(clampWorkspaceFlashcardCount(0), 10);
  assert.equal(clampWorkspaceFlashcardCount(5), 5);
  assert.equal(clampWorkspaceFlashcardCount(15), 15);
  assert.equal(clampWorkspaceFlashcardCount(25), 20);
});

test('question generator count defaults to 5 and enforces 5/10/15/20 + separate answer key', () => {
  assert.deepEqual([...WORKSPACE_QUESTION_COUNTS], [5, 10, 15, 20]);
  assert.equal(normalizeWorkspaceQuestionCount(undefined), 5);
  assert.equal(normalizeWorkspaceQuestionCount(5), 5);
  assert.equal(normalizeWorkspaceQuestionCount(10), 10);
  assert.equal(normalizeWorkspaceQuestionCount(15), 15);
  assert.equal(normalizeWorkspaceQuestionCount(20), 20);

  const items = normalizeWorkspaceQuestions([
    { type: 'mcq', question: 'What is SI unit of force?', options: ['N', 'J', 'W', 'Pa'], answer: 'A) N', explanation: 'Force = mass x acceleration' },
    { type: 'short', question: 'Define inertia.', answer: 'Tendency to resist state change' },
    { type: 'numerical', question: 'Find F when m=2 kg, a=5 m/s^2.', answer: '10 N' },
  ]);
  assert.equal(items.length, 3);
  const { markdown, answerKey } = questionsToMarkdownAndKey('Laws of Motion', items);
  assert.equal(answerKey.length, 3);
  assert.ok(markdown.includes('## Answer Key'));
  assert.ok(markdown.includes('Q1. [MCQ]'));
});

test('mind map layout produces zero overlapping node bounding boxes', () => {
  const tree = normalizeMindMapTree(
    {
      label: 'Optics',
      children: [
        {
          label: 'Reflection',
          summary: 'Laws of mirrors',
          children: [
            { label: 'Plane Mirror', summary: 'Virtual & erect' },
            { label: 'Concave Mirror', summary: 'Converging mirror' },
          ],
        },
        {
          label: 'Refraction',
          summary: 'Snell law n1 sin i = n2 sin r',
          children: [
            { label: 'Prism', summary: 'Dispersion of light' },
            { label: 'Lenses', summary: 'Power in dioptre' },
          ],
        },
      ],
    },
    'Optics'
  );

  const layout = layoutMindMapTree(tree);
  assert.ok(layout.nodes.length >= 7);
  assert.ok(layout.edges.length >= 6);

  for (let i = 0; i < layout.nodes.length; i += 1) {
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
      const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
      assert.equal(
        overlapX && overlapY,
        false,
        `Mind map nodes ${a.id} and ${b.id} must not overlap`
      );
    }
  }
});

test('all four app themes (light, dark, midnight_aurora, ocean) map cleanly', () => {
  assert.equal(normalizeThemePreference('light'), 'light');
  assert.equal(normalizeThemePreference('dark'), 'dark');
  assert.equal(normalizeThemePreference('midnight_aurora'), 'midnight_aurora');
  assert.equal(normalizeThemePreference('ocean'), 'ocean');
  assert.equal(normalizeThemePreference('aurora'), 'midnight_aurora');

  const oceanStudio = deriveThemeStudioFromPreference('ocean');
  assert.equal(oceanStudio.presetId, 'ocean_blue');
  assert.equal(deriveThemePreferenceFromStudio(oceanStudio), 'ocean');
});

test('multi-page PDF generator renders Markdown tables and embedded JPEG XObject images', () => {
  const sections = parseMarkdownIntoPdfSections(
    `# Series vs Parallel Circuits

## Comparison Table
| Property | Series Circuit | Parallel Circuit |
| --- | --- | --- |
| Current | Same through all | Divides across branches |
| Voltage | Divides across loads | Equal across branches |

## Key Formula
- Total series resistance: R = R1 + R2`,
    'Circuits'
  );
  assert.ok(sections.some((s) => s.table && s.table.headers.length === 3 && s.table.rows.length === 2));

  // Minimal valid-length dummy JPEG bytes header for XObject PDF verification
  const fakeJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 0xaa), Buffer.from([0xff, 0xd9])]);
  const bytes = buildMultiPageStudyPdfBytes({
    title: 'Circuits Study Pack',
    subtitle: 'ICSE Physics Comparison Sheet',
    sections,
    embeddedImage: {
      dataUrlOrBase64: `data:image/jpeg;base64,${fakeJpeg.toString('base64')}`,
      width: 600,
      height: 360,
      caption: 'Mind Map Snapshot',
    },
  });

  const pdfStr = Buffer.from(bytes).toString('latin1');
  assert.ok(pdfStr.startsWith('%PDF-1.4\n'));
  assert.ok(pdfStr.includes('/Type /Page'));
  assert.ok(pdfStr.includes('/Subtype /Image'));
  assert.ok(pdfStr.includes('/Filter /DCTDecode'));
  assert.ok(pdfStr.includes('Page 1 of '));
  assert.ok(pdfStr.trimEnd().endsWith('%%EOF'));
});
