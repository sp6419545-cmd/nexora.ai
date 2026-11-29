import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConversationMarkdownExport,
  buildExportFileName,
  buildMultiPageStudyPdfBytes,
  buildTopicStudyPdfPrompt,
  conversationToPdfSections,
  parseMarkdownIntoPdfSections,
} from './chatExportUtils';
import type { ChatMessage } from '../types';

test('buildExportFileName sanitizes titles and avoids double extensions', () => {
  assert.equal(
    buildExportFileName("Newton's Laws: Force & Motion.pdf", 'pdf'),
    'newton-s-laws-force-motion-study-notes.pdf'
  );
  assert.equal(
    buildExportFileName('Photosynthesis Notes', 'md'),
    'photosynthesis-notes-study-notes.md'
  );
  assert.equal(
    buildExportFileName('प्रकाश संश्लेषण', 'pdf', ''),
    'nexora-chat.pdf'
  );
});

test('buildConversationMarkdownExport formats metadata and excludes error messages', () => {
  const messages: ChatMessage[] = [
    {
      id: 'm-1',
      sender: 'assistant',
      content: 'Welcome! Ask any Science question.',
      timestamp: '10:00 AM',
    },
    {
      id: 'u-1',
      sender: 'user',
      content: "State Newton's Second Law.",
      timestamp: '10:01 AM',
    },
    {
      id: 'err-1',
      sender: 'assistant',
      content: 'Temporary timeout error',
      timestamp: '10:01 AM',
      isError: true,
    },
    {
      id: 'b-1',
      sender: 'assistant',
      content: 'Formula: $$F = m \\times a$$',
      timestamp: '10:02 AM',
    },
  ];

  const md = buildConversationMarkdownExport({
    title: 'Newton Laws Session',
    messages,
    academicLevelLabel: 'Class 9 (ICSE)',
    subjectLabel: 'Physics',
    studentName: 'Aarav',
    exportedAt: new Date('2026-11-26T10:05:00Z'),
  });

  assert.match(md, /^# Newton Laws Session/m);
  assert.match(md, /\*\*Student:\*\* Aarav/);
  assert.match(md, /\*\*Track \/ Class:\*\* Class 9 \(ICSE\)/);
  assert.match(md, /## Student Question \(10:01 AM\)/);
  assert.match(md, /## NEXORA AI Tutor \(10:02 AM\)/);
  assert.match(md, /\$\$F = m \\times a\$\$/);
  assert.equal(md.includes('Temporary timeout error'), false);
});

test('parseMarkdownIntoPdfSections extracts headings, bullets, and highlights cleanly', () => {
  const md = `# Solar System
## 1. Inner Planets
- **Mercury**: Closest planet
- Venus: Hottest atmosphere
Formula: F = G*m1*m2 / r^2`;

  const sections = parseMarkdownIntoPdfSections(md, 'Overview');
  assert.equal(sections.length, 2);
  assert.equal(sections[0].heading, 'Solar System');
  assert.equal(sections[1].heading, '1. Inner Planets');
  assert.equal(sections[1].lines[0].isBullet, true);
  assert.equal(sections[1].lines[0].text, 'Mercury: Closest planet');
  assert.equal(sections[1].lines[2].isHighlight, true);
});

test('buildMultiPageStudyPdfBytes generates valid multi-page PDF-1.4 bytes for long study notes', () => {
  const longMessages: ChatMessage[] = Array.from({ length: 16 }, (_, idx) => ({
    id: `m-${idx}`,
    sender: idx % 2 === 0 ? 'user' : 'assistant',
    content: `Section ${idx + 1}: Explain detailed physics & chemistry concepts including F = m \\times a, \\frac{a}{b}, and v^2 = u^2 + 2as. `.repeat(
      6
    ),
    timestamp: `10:${String(idx).padStart(2, '0')} AM`,
  }));

  const sections = conversationToPdfSections(longMessages);
  const bytes = buildMultiPageStudyPdfBytes({
    title: 'Long Physics Revision Session',
    subtitle: 'Class 10 (ICSE) Study Export',
    badge: 'CONVERSATION NOTES',
    metaLine: 'Student: Riya | 16 messages',
    sections,
  });

  const text = new TextDecoder().decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'Must begin with %PDF-1.4 header');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'Must end with %%EOF trailer');
  assert.match(text, /\/Count [2-9]\d*/, 'Long conversation should span multiple PDF pages');
  assert.match(text, /Page 1 of /);
  assert.match(text, /Page 2 of /);
});

test('buildTopicStudyPdfPrompt includes topic, level, and structured section instructions', () => {
  const prompt = buildTopicStudyPdfPrompt({
    topic: 'Electromagnetic Induction',
    academicLevelLabel: 'Class 10 (ICSE)',
    subjectLabel: 'Physics',
    language: 'en',
  });
  assert.match(prompt, /Electromagnetic Induction/);
  assert.match(prompt, /Class 10 \(ICSE\)/);
  assert.match(prompt, /Key Formulas/);
});
