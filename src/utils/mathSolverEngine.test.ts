import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSafeMathExpression,
  solveMathOrScienceQuery,
} from './mathSolverEngine.ts';

test('evaluateSafeMathExpression handles BODMAS, powers, roots, and trig safely', () => {
  const r1 = evaluateSafeMathExpression('(12 + 8) * 3 / 5');
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.value, 12);

  const r2 = evaluateSafeMathExpression('2^5 + sqrt(81) - 3!');
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.value, 32 + 9 - 6);

  const r3 = evaluateSafeMathExpression('log10(1000) + sind(30)');
  assert.equal(r3.ok, true);
  if (r3.ok) assert.ok(Math.abs(r3.value - 3.5) < 1e-9);

  // Security: rejects arbitrary JS payloads
  const rBad = evaluateSafeMathExpression('process.exit(1)');
  assert.equal(rBad.ok, false);
});

test('solveMathOrScienceQuery solves percentages, ratios, and fractions accurately', () => {
  const pct = solveMathOrScienceQuery('What is 25% of 480?');
  assert.equal(pct.handled, true);
  assert.equal(pct.finalAnswer, '120');

  const ratio = solveMathOrScienceQuery('simplify ratio 24:36');
  assert.equal(ratio.handled, true);
  assert.equal(ratio.finalAnswer, '2:3');

  const frac = solveMathOrScienceQuery('3/4 + 5/6');
  assert.equal(frac.handled, true);
  assert.ok(frac.finalAnswer.startsWith('19/12'));
});

test('solveMathOrScienceQuery solves linear, simultaneous, and quadratic equations', () => {
  const lin = solveMathOrScienceQuery('solve 2x + 5 = 15');
  assert.equal(lin.handled, true);
  assert.equal(lin.finalAnswer, 'x = 5');

  const sim = solveMathOrScienceQuery('2x + y = 10, x - y = 2');
  assert.equal(sim.handled, true);
  assert.equal(sim.finalAnswer, 'x = 4, y = 2');

  const quad = solveMathOrScienceQuery('x^2 - 5x + 6 = 0');
  assert.equal(quad.handled, true);
  assert.equal(quad.finalAnswer, 'x = 3, 2');
});

test('solveMathOrScienceQuery solves geometry, calculus derivatives, unit conversions, and physics', () => {
  const circle = solveMathOrScienceQuery('area of circle with radius = 7');
  assert.equal(circle.handled, true);
  assert.ok(circle.finalAnswer.includes('153.938'));

  const deriv = solveMathOrScienceQuery('d/dx (3x^3 + 2x^2 - 5x + 1)');
  assert.equal(deriv.handled, true);
  assert.equal(deriv.finalAnswer, '9x^2 + 4x - 5');

  const conv = solveMathOrScienceQuery('convert 72 km/h to m/s');
  assert.equal(conv.handled, true);
  assert.equal(conv.finalAnswer, '20 m/s');

  const ke = solveMathOrScienceQuery('Find kinetic energy when mass = 10 kg and velocity = 4 m/s');
  assert.equal(ke.handled, true);
  assert.equal(ke.finalAnswer, '80 J');
});

test('solveMathOrScienceQuery balances chemical equations and computes molar mass & moles', () => {
  const bal1 = solveMathOrScienceQuery('balance H2 + O2 -> H2O');
  assert.equal(bal1.handled, true);
  assert.equal(bal1.finalAnswer, '2H2 + O2 -> 2H2O');

  const bal2 = solveMathOrScienceQuery('Fe + O2 -> Fe2O3');
  assert.equal(bal2.handled, true);
  assert.equal(bal2.finalAnswer, '4Fe + 3O2 -> 2Fe2O3');

  const mass = solveMathOrScienceQuery('molar mass of H2SO4');
  assert.equal(mass.handled, true);
  assert.ok(mass.finalAnswer.startsWith('98.0'));

  const moles = solveMathOrScienceQuery('moles in 36g of H2O');
  assert.equal(moles.handled, true);
  assert.ok(moles.finalAnswer.startsWith('1.99'));
});
