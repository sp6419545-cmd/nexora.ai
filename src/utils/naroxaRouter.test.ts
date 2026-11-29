import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyNaroxaQuery } from './naroxaRouter.ts';

test('classifyNaroxaQuery routes deterministic math & chemistry balancing locally', () => {
  const math = classifyNaroxaQuery({ query: '2x + 5 = 15' });
  assert.equal(math.route, 'local_math');
  assert.equal(math.useLocalSolver, true);
  assert.equal(math.localResult?.finalAnswer, 'x = 5');

  const chem = classifyNaroxaQuery({ query: 'H2 + O2 -> H2O' });
  assert.equal(chem.route, 'local_math');
  assert.equal(chem.localResult?.finalAnswer, '2H2 + O2 -> 2H2O');
});

test('classifyNaroxaQuery routes attachments, proofs, coding, images, and curriculum queries accurately', () => {
  const imgAttach = classifyNaroxaQuery({ query: '2 + 2', hasAttachment: true });
  assert.equal(imgAttach.useLocalSolver, false);
  assert.equal(imgAttach.route, 'homework_class');

  const imgGen = classifyNaroxaQuery({ query: 'generate image of a solar system' });
  assert.equal(imgGen.route, 'image_request');

  const proof = classifyNaroxaQuery({ query: 'Derive Euler-Lagrange equation using variational calculus' });
  assert.equal(proof.route, 'complex_math');

  const code = classifyNaroxaQuery({ query: 'Write a binary search function in TypeScript' });
  assert.equal(code.route, 'coding');

  const icse = classifyNaroxaQuery({ query: 'Class 10 ICSE Physics Ohm Law syllabus notes' });
  assert.equal(icse.route, 'homework_class');
});
