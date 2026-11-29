import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_QUESTION_BANK } from '../data/questionBank';
import {
  shuffleArray,
  shuffleQuestionOptions,
  selectDynamicQuizQuestions,
} from './quizEngine';
import { Question } from '../types';

test('selectDynamicQuizQuestions returns 8 unique questions on first attempt', () => {
  const result = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], { count: 8 });
  assert.equal(result.questions.length, 8);
  assert.equal(result.poolExhaustedReset, false);

  const uniqueIds = new Set(result.questions.map((q) => q.id));
  assert.equal(uniqueIds.size, 8);
  assert.equal(result.nextUsedIds.length, 8);
});

test('strict standard isolation keeps Class 8 ICSE quizzes 100% free of JEE or higher-class questions', () => {
  const class8Quiz = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
    count: 8,
    level: '8',
    subjectId: 'all',
  });
  assert.equal(class8Quiz.questions.length, 8);
  assert.ok(class8Quiz.questions.every((q) => q.classLevel === '8'));
  assert.ok(class8Quiz.questions.every((q) => q.examType === 'ICSE Board'));

  // Requesting Class 8 Physics must stay 100% inside Class 8 AND strictly inside Physics (never mixing other subjects)
  const class8Physics = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
    count: 8,
    level: '8',
    subjectId: 'physics',
  });
  assert.equal(class8Physics.questions.length, 8);
  assert.ok(
    class8Physics.questions.every((q) => q.classLevel === '8' && q.subjectId === 'physics'),
    'Class 8 physics quiz leaked non-Class-8 or non-Physics questions'
  );
});

test('consecutive quiz attempts do not repeat used questions until pool is exhausted', () => {
  const attempt1 = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], { count: 8 });
  const ids1 = new Set(attempt1.questions.map((q) => q.id));
  assert.equal(attempt1.poolExhaustedReset, false);

  const attempt2 = selectDynamicQuizQuestions(
    CURATED_QUESTION_BANK,
    attempt1.nextUsedIds,
    { count: 8 }
  );
  const ids2 = new Set(attempt2.questions.map((q) => q.id));
  assert.equal(attempt2.poolExhaustedReset, false);

  for (const id of ids2) {
    assert.equal(ids1.has(id), false, `Question ${id} repeated prematurely in attempt 2`);
  }

  const attempt3 = selectDynamicQuizQuestions(
    CURATED_QUESTION_BANK,
    attempt2.nextUsedIds,
    { count: 8 }
  );
  assert.equal(attempt3.poolExhaustedReset, false);
  for (const q of attempt3.questions) {
    assert.equal(ids1.has(q.id), false);
    assert.equal(ids2.has(q.id), false);
  }
});

test('pool exhaustion resets used tracker cleanly while delivering 8 unique questions', () => {
  const splitIdx = CURATED_QUESTION_BANK.length - 4;
  const usedMost = CURATED_QUESTION_BANK.slice(0, splitIdx).map((q) => q.id);
  const attempt4 = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, usedMost, { count: 8 });

  assert.equal(attempt4.questions.length, 8);
  assert.equal(attempt4.poolExhaustedReset, true);

  const expectedUnused = new Set(CURATED_QUESTION_BANK.slice(splitIdx).map((q) => q.id));
  const pickedIds = new Set(attempt4.questions.map((q) => q.id));
  assert.equal(pickedIds.size, 8);
  for (const uid of expectedUnused) {
    assert.equal(pickedIds.has(uid), true);
  }
  assert.equal(attempt4.nextUsedIds.length, 8);
});

test('shuffleQuestionOptions preserves correctAnswer text mapping after shuffling options', () => {
  const sample: Question = {
    id: 'test-q',
    text: 'What is $2 + 2$?',
    options: ['Four', 'Three', 'Five', 'Six'],
    correctAnswer: '0',
    type: 'mcq',
    marks: 4,
    explanation: '2+2=4',
    difficulty: 'Basic',
    subjectId: 'mathematics',
    chapterTitle: 'Arithmetic',
  };

  const reversed = shuffleQuestionOptions(sample, () => 0.1);
  const newCorrectIdx = Number(reversed.correctAnswer);
  assert.equal(reversed.options![newCorrectIdx], 'Four');
  assert.equal(reversed.options!.length, 4);

  assert.equal(sample.correctAnswer, '0');
  assert.deepEqual(sample.options, ['Four', 'Three', 'Five', 'Six']);
});

test('subject filter selects matching subject questions cleanly', () => {
  const phy1 = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
    count: 8,
    subjectId: 'physics',
  });
  assert.equal(phy1.questions.length, 8);
  assert.ok(phy1.questions.every((q) => q.subjectId === 'physics'));
  assert.equal(phy1.exactMatchCount >= 8, true);
});

test('shuffleArray returns a permutation of all elements without mutation', () => {
  const original = [1, 2, 3, 4, 5, 6, 7, 8];
  const shuffled = shuffleArray(original);
  assert.equal(shuffled.length, original.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), original);
  assert.deepEqual(original, [1, 2, 3, 4, 5, 6, 7, 8]);
});
