import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDeckMasteryStats,
  generateOfflineFlashcardsFromSource,
  parseGeminiFlashcardPayload,
  sanitizeFlashcardItems,
} from './flashcardUtils.ts';

test('parseGeminiFlashcardPayload parses structured JSON and strips duplicates', () => {
  const raw = JSON.stringify({
    deckTitle: 'Electrostatics Key Deck',
    cards: [
      { front: 'What is Gauss Law?', back: 'Total electric flux equals q_enclosed / epsilon_0.', hint: 'Integral form' },
      { front: 'What is Gauss Law?', back: 'Duplicate question should be removed' },
      { front: 'Unit of Electric Flux?', back: 'N m^2 C^-1 or V m' },
    ],
  });

  const parsed = parseGeminiFlashcardPayload(raw);
  assert.equal(parsed.deckTitle, 'Electrostatics Key Deck');
  assert.equal(parsed.cards.length, 2);
  assert.equal(parsed.cards[0].mastery, 'new');
  assert.equal(parsed.cards[0].hint, 'Integral form');
});

test('generateOfflineFlashcardsFromSource builds Q&A cards from uploaded notes & formulas', () => {
  const result = generateOfflineFlashcardsFromSource({
    sourceType: 'notes',
    subjectLabel: 'Physics',
    chapterTitle: 'Force & Pressure',
    notesText: [
      'Pressure: Force acting perpendicularly per unit area of a surface.',
      'SI Unit of Pressure: Pascal (Pa) = 1 N/m^2.',
      'Thrust = Force acting normal to a surface',
      'Atmospheric pressure decreases with increase in altitude.',
    ].join('\n'),
    formulaSheet: ['Pressure = Thrust / Area'],
    cardCount: 6,
  });

  assert.ok(result.cards.length >= 4);
  assert.ok(result.cards.some((c) => c.back.includes('Pascal')));
  assert.ok(result.deckTitle.includes('Force & Pressure'));
});

test('computeDeckMasteryStats tracks mastered/learning/new counts accurately', () => {
  const cards = sanitizeFlashcardItems([
    { front: 'Q1 term?', back: 'A1 answer', mastery: 'mastered' },
    { front: 'Q2 term?', back: 'A2 answer', mastery: 'learning' },
    { front: 'Q3 term?', back: 'A3 answer', mastery: 'new' },
    { front: 'Q4 term?', back: 'A4 answer', mastery: 'mastered' },
  ]);

  const stats = computeDeckMasteryStats({ cards });
  assert.equal(stats.total, 4);
  assert.equal(stats.mastered, 2);
  assert.equal(stats.learning, 1);
  assert.equal(stats.unseen, 1);
  assert.equal(stats.masteryPercent, 50);
});
