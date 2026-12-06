import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_QUESTION_BANK } from '../data/questionBank';
import { buildChunksFromPages } from './bookIntelligence';
import {
  detectQuestionType,
  NEXORA_INSUFFICIENT_INFO_FALLBACK,
  NEXORA_MODULES,
  runNexoraIntelligenceEngine,
} from './nexoraIntelligenceEngine';
import {
  computeChemicalMolarMass,
  solveChemistryStructured,
  solveMathStructured,
  solvePhysicsStructured,
} from './nexoraSolvers';
import { solveBiologyQuery } from './biologyTutorEngine';

test('CURATED_QUESTION_BANK meets 300+ verified question counts and per-subject minimums', () => {
  assert.ok(
    CURATED_QUESTION_BANK.length >= 300,
    `Expected >= 300 questions, got ${CURATED_QUESTION_BANK.length}`
  );

  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  for (const q of CURATED_QUESTION_BANK) {
    assert.ok(q.id && !ids.has(q.id), `Duplicate or empty question ID: ${q.id}`);
    ids.add(q.id);
    assert.ok(q.text && q.text.trim().length > 5, `Invalid text on question ${q.id}`);
    assert.ok(
      q.correctAnswer !== undefined && String(q.correctAnswer).trim().length > 0,
      `Missing correctAnswer on ${q.id}`
    );
    assert.ok(q.explanation && q.explanation.trim().length > 5, `Missing explanation on ${q.id}`);
    counts[q.subjectId] = (counts[q.subjectId] || 0) + 1;
  }

  assert.ok((counts.mathematics || 0) >= 60, `Mathematics count ${counts.mathematics} < 60`);
  assert.ok((counts.physics || 0) >= 50, `Physics count ${counts.physics} < 50`);
  assert.ok((counts.chemistry || 0) >= 50, `Chemistry count ${counts.chemistry} < 50`);
  assert.ok((counts.biology || 0) >= 40, `Biology count ${counts.biology} < 40`);
  assert.ok((counts.english || 0) >= 30, `English count ${counts.english} < 30`);
  assert.ok((counts.history_civics || 0) >= 25, `History/Civics count ${counts.history_civics} < 25`);
  assert.ok((counts.geography || 0) >= 25, `Geography count ${counts.geography} < 25`);
  assert.ok(
    (counts.computer_science || 0) >= 20,
    `Computer Science count ${counts.computer_science} < 20`
  );
});

test('NEXORA_MODULES contains all 10 unified intelligence modules', () => {
  const ids = NEXORA_MODULES.map((m) => m.id);
  assert.equal(ids.length, 10);
  for (const expected of [
    'ai_tutor',
    'ai_pro',
    'jee_tutor',
    'image_pro',
    'book_intelligence',
    'question_solver',
    'revision_assistant',
    'practice_generator',
    'doubt_solver',
    'knowledge_library',
  ]) {
    assert.ok(ids.includes(expected as any), `Missing module ${expected}`);
  }
});

test('Math solver produces exact 6-step structure and correct roots/solutions', () => {
  const quad = solveMathStructured('Solve 2x^2 - 5x + 2 = 0');
  assert.ok(quad, 'Quadratic should be solved');
  assert.match(quad!.answer, /1\.\s*Given information/i);
  assert.match(quad!.answer, /2\.\s*Required result/i);
  assert.match(quad!.answer, /3\.\s*Relevant formula/i);
  assert.match(quad!.answer, /4\.\s*Step-by-step solution/i);
  assert.match(quad!.answer, /5\.\s*Final answer/i);
  assert.match(quad!.answer, /6\.\s*Verification/i);
  assert.match(quad!.answer, /2/);
  assert.match(quad!.answer, /0\.5/);

  const lin = solveMathStructured('Solve 3x - 7 = 14');
  assert.ok(lin, 'Linear equation should be solved');
  assert.match(lin!.answer, /x = 7/);
  assert.match(lin!.answer, /6\.\s*Verification/i);

  const arith = solveMathStructured('Evaluate (18 + 6) / 3 * 2');
  assert.ok(arith, 'Arithmetic expression should be solved');
  assert.match(arith!.answer, /16/);
});

test('Physics solver produces exact 5-step numerical structure with units', () => {
  const forceRes = solvePhysicsStructured('A force of 20 N acts on a 4 kg mass. Calculate acceleration.');
  assert.ok(forceRes, 'Physics force/acceleration numerical should be solved');
  assert.match(forceRes!.answer, /1\.\s*Given values/i);
  assert.match(forceRes!.answer, /2\.\s*Formula/i);
  assert.match(forceRes!.answer, /3\.\s*Substitution/i);
  assert.match(forceRes!.answer, /4\.\s*Calculation/i);
  assert.match(forceRes!.answer, /5\.\s*Final answer with units/i);
  assert.match(forceRes!.answer, /5\s*m\/s²/);

  const keRes = solvePhysicsStructured('Calculate kinetic energy of 4 kg mass moving at 5 m/s');
  assert.ok(keRes, 'Kinetic energy numerical should be solved');
  assert.match(keRes!.answer, /50\s*J/);
});

test('Chemistry solver balances equations accurately and calculates molar mass', () => {
  const balanced = solveChemistryStructured('Balance Fe + O2 -> Fe2O3');
  assert.ok(balanced, 'Chemistry equation should be balanced');
  assert.match(balanced!.answer, /4\s*Fe\s*\+\s*3\s*O2\s*→\s*2\s*Fe2O3/);

  const molar = computeChemicalMolarMass('H2SO4');
  assert.ok(molar, 'H2SO4 molar mass should resolve');
  assert.equal(Math.round(molar!.mass), 98);
});

test('Biology tutor returns structured explanation and valid inline SVG diagram', () => {
  const bio = solveBiologyQuery('Explain Photosynthesis with diagram');
  assert.ok(bio, 'Biology topic should match Photosynthesis');
  assert.ok(bio!.diagram, 'Biology photosynthesis diagram should be generated');
  assert.match(bio!.diagram!.svgMarkup, /<svg[\s\S]*<\/svg>/);
  assert.match(bio!.diagram!.svgMarkup, /Chloroplast/i);
});

test('bookIntelligence preserves verified page numbers and never fabricates pages for unpaginated text', () => {
  const { metadata: pdfMeta, chunks: pdfChunks } = buildChunksFromPages(
    'book-1',
    'ICSE Selina Physics 10',
    [
      {
        pageNumber: 42,
        text: 'Chapter 4: Refraction of Light\nSnell law states that ratio of sine of angle of incidence to sine of angle of refraction is constant refractive index n = sin i / sin r.',
      },
    ],
    {
      classLevel: '10',
      subjectId: 'physics',
      fileName: 'selina_physics.pdf',
      sizeBytes: 2400,
    }
  );
  assert.equal(pdfMeta.chunkCount, 1);
  assert.equal(pdfChunks[0].pageNumber, 42);

  const res = runNexoraIntelligenceEngine({
    prompt: 'What does Snell law state about refractive index?',
    moduleId: 'book_intelligence',
    books: [pdfMeta],
    bookChunks: pdfChunks,
  });
  assert.equal(res.foundReliableSource, true);
  assert.match(res.answer, /ICSE Selina Physics 10/);
  assert.match(res.answer, /Page 42/);

  const { chunks: txtChunks } = buildChunksFromPages(
    'book-2',
    'Custom Revision Notes',
    [
      {
        pageNumber: null,
        text: 'Chapter 1: Cell Biology\nLysosomes contain hydrolytic digestive enzymes and are known as suicidal bags of the cell.',
      },
    ],
    {
      classLevel: '8',
      subjectId: 'biology',
      fileName: 'notes.txt',
      sizeBytes: 300,
    }
  );
  assert.equal(txtChunks[0].pageNumber, null);

  const txtRes = runNexoraIntelligenceEngine({
    prompt: 'What do lysosomes contain?',
    moduleId: 'book_intelligence',
    bookChunks: txtChunks,
  });
  assert.equal(txtRes.foundReliableSource, true);
  assert.doesNotMatch(txtRes.answer, /Page \d+/);
  assert.match(txtRes.answer, /Unpaginated/i);
});

test('Unknown out-of-scope query returns exact honest fallback without hallucination', () => {
  const res = runNexoraIntelligenceEngine({
    prompt: 'What is the secret passkey of Atlantis sector 99?',
    moduleId: 'ai_tutor',
    bookChunks: [],
  });
  assert.equal(res.foundReliableSource, false);
  assert.equal(res.answer, NEXORA_INSUFFICIENT_INFO_FALLBACK);
});

test('NEXORA AI Pro surfaces honest offline disclosure', () => {
  const res = runNexoraIntelligenceEngine({
    prompt: 'Solve 2x^2 - 5x + 2 = 0',
    moduleId: 'ai_pro',
  });
  assert.ok(res.honestDisclosure);
  assert.match(res.honestDisclosure!, /Offline Verified Mode/i);
});

test('detectQuestionType identifies question formats accurately', () => {
  assert.equal(detectQuestionType('Assertion (A): Acceleration due to gravity is constant. Reason (R): Earth is flat.'), 'assertion_reason');
  assert.equal(detectQuestionType('State True or False: Mitochondria produce ATP.'), 'true_false');
  assert.equal(detectQuestionType('Fill in the blank: Ohm law relates V and ____.'), 'fill_blank');
  assert.equal(detectQuestionType('Draw a labelled diagram of human heart.'), 'diagram');
  assert.equal(detectQuestionType('JEE Main 2023 PYQ on electrostatics'), 'pyq');
  assert.equal(detectQuestionType('Calculate force for mass 5 kg moving at 2 m/s^2'), 'numerical');
});

test('Offline engine explains Newton laws cleanly in both Fast and Deep Answer modes', () => {
  const fastRes = runNexoraIntelligenceEngine({
    prompt: "Explain Newton's laws",
    moduleId: 'ai_tutor',
    subjectId: 'physics',
    classLevel: '8',
    answerMode: 'fast',
  });
  assert.equal(fastRes.foundReliableSource, true);
  assert.match(fastRes.answer, /Newton/i);

  const deepRes = runNexoraIntelligenceEngine({
    prompt: "Explain Newton's laws",
    moduleId: 'ai_tutor',
    subjectId: 'physics',
    classLevel: '9',
    answerMode: 'deep',
  });
  assert.equal(deepRes.foundReliableSource, true);
  assert.match(deepRes.answer, /Newton/i);
  assert.ok(deepRes.answer.length >= fastRes.answer.length);
});
