import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQuizScore,
  computeQuizDetailedAnalysis,
  solveQuadratic,
  calculateProjectileMotion,
  calculateMolecularWeight,
  evaluateSafeMath,
  evaluateScientificExpression,
  formatCalculatorResult,
  compileSafeGraphExpression,
  solveLinearEquation,
  solveLinearSystem2x2,
  calculateGeometryShape,
  calculatePercentage,
  convertMeasurementUnit,
  MATH_FORMULA_LIBRARY,
} from './mathUtils';
import { Question } from '../types';

test('calculateQuizScore handles correct, incorrect and unattempted with negative marking', () => {
  const sampleQuestions: Question[] = [
    {
      id: 'q1',
      text: 'What is the unit of Force?',
      options: ['Joule', 'Newton', 'Watt', 'Pascal'],
      correctAnswer: '1',
      type: 'mcq',
      marks: 4,
      explanation: 'Newton is unit of force.',
      difficulty: 'Basic',
      subjectId: 'physics',
      chapterTitle: 'Laws of Motion',
    },
    {
      id: 'q2',
      text: 'What is the pH of pure water at 25°C?',
      options: ['5', '7', '9', '14'],
      correctAnswer: '1',
      type: 'mcq',
      marks: 4,
      explanation: 'Neutral water is pH 7.',
      difficulty: 'Basic',
      subjectId: 'chemistry',
      chapterTitle: 'Acids and Bases',
    },
    {
      id: 'q3',
      text: 'Derivative of sin(x)?',
      options: ['-cos(x)', 'cos(x)', 'tan(x)', 'sec(x)'],
      correctAnswer: '1',
      type: 'mcq',
      marks: 4,
      explanation: 'd/dx(sin x) = cos x',
      difficulty: 'Basic',
      subjectId: 'mathematics',
      chapterTitle: 'Calculus',
    },
  ];

  // q1 correct (+4), q2 incorrect (-1), q3 unattempted (0)
  const answers = {
    q1: '1',
    q2: '0',
  };

  const result = calculateQuizScore(sampleQuestions, answers, true);
  assert.equal(result.totalQuestions, 3);
  assert.equal(result.attempted, 2);
  assert.equal(result.correct, 1);
  assert.equal(result.incorrect, 1);
  assert.equal(result.unattempted, 1);
  assert.equal(result.score, 3); // 4 - 1 = 3
  assert.equal(result.maxScore, 12);
  assert.equal(result.percentage, 25); // 3 / 12 = 25%
  assert.equal(result.accuracy, 50); // 1 out of 2 = 50%

  const detailed = computeQuizDetailedAnalysis(sampleQuestions, answers, 95, [
    {
      id: 'prev1',
      quizId: 'qz1',
      quizTitle: 'Prev Quiz',
      score: 6,
      totalMarks: 12,
      accuracy: 50,
      percentage: 50,
      timeTakenSeconds: 110,
      date: '2026-11-20',
      answers: {},
    },
  ]);
  assert.equal(detailed.reviews.length, 3);
  assert.equal(detailed.reviews[0].status, 'correct');
  assert.equal(detailed.reviews[1].status, 'incorrect');
  assert.equal(detailed.reviews[2].status, 'unattempted');
  assert.equal(detailed.subjectBreakdown.length, 3);
  assert.equal(detailed.previousComparison.previousPercentage, 50);
  assert.equal(detailed.previousComparison.deltaPercentage, -25);
  assert.equal(detailed.previousComparison.recentSeries.length, 2);
});

test('solveQuadratic computes real roots accurately', () => {
  // x^2 - 5x + 6 = 0 -> roots are 3 and 2
  const sol = solveQuadratic(1, -5, 6);
  assert.equal(sol.rootType, 'real_distinct');
  assert.equal(sol.discriminant, 1);
  assert.deepEqual(sol.roots, ['3.000', '2.000']);
});

test('calculateProjectileMotion computes range and apex correctly', () => {
  // 45 deg, 20 m/s, g = 9.8
  const res = calculateProjectileMotion(20, 45, 9.8);
  assert(res.timeOfFlight > 2.8 && res.timeOfFlight < 3.0);
  assert(res.range > 40 && res.range < 41);
  assert(res.maxHeight > 10 && res.maxHeight < 11);
  assert.equal(res.trajectoryPoints.length, 41);
});

test('calculateMolecularWeight calculates formula mass of water (H2O)', () => {
  const res = calculateMolecularWeight('H2O');
  // 2 * 1.008 + 15.999 = 18.015
  assert.equal(res.weight, 18.015);
  assert.equal(res.breakdown['H'].count, 2);
  assert.equal(res.breakdown['O'].count, 1);
});

test('evaluateSafeMath evaluates basic arithmetic, BODMAS, powers, decimals, and negatives', () => {
  assert.equal(evaluateSafeMath('10 + 5 * 2'), 20);
  assert.equal(evaluateSafeMath('(20 - 4) ÷ 4 × 3'), 12);
  assert.equal(evaluateSafeMath('2^3^2'), 512);
  assert.equal(evaluateSafeMath('-2^2'), -4);
  assert.equal(evaluateSafeMath('(-2)^2'), 4);
  assert.equal(evaluateSafeMath('0.1 + 0.2'), 0.3);
  assert.equal(evaluateSafeMath('200 × 15%'), 30);
  assert.equal(evaluateSafeMath('5^2 + 3^3'), 52);
  assert.equal(evaluateSafeMath('√(144) + ∛(-27)'), 9);
});

test('evaluateScientificExpression computes exact standard trigonometry in DEG mode', () => {
  const approxEq = (a: number, b: number, eps = 1e-8) => Math.abs(a - b) < eps;

  assert.equal(evaluateScientificExpression('sin(0)', 'DEG'), 0);
  assert.equal(evaluateScientificExpression('sin(30)', 'DEG'), 0.5);
  assert(approxEq(evaluateScientificExpression('sin(45)', 'DEG'), 0.70710678));
  assert(approxEq(evaluateScientificExpression('sin(60)', 'DEG'), 0.86602540));
  assert.equal(evaluateScientificExpression('sin(90)', 'DEG'), 1);

  assert.equal(evaluateScientificExpression('cos(0)', 'DEG'), 1);
  assert(approxEq(evaluateScientificExpression('cos(30)', 'DEG'), 0.86602540));
  assert.equal(evaluateScientificExpression('cos(60)', 'DEG'), 0.5);
  assert.equal(evaluateScientificExpression('cos(90)', 'DEG'), 0);

  assert.equal(evaluateScientificExpression('tan(0)', 'DEG'), 0);
  assert.equal(evaluateScientificExpression('tan(45)', 'DEG'), 1);
  assert(approxEq(evaluateScientificExpression('tan(60)', 'DEG'), 1.73205081));
});

test('evaluateScientificExpression handles RAD mode and inverse trig accurately', () => {
  assert.equal(evaluateScientificExpression('sin(π/6)', 'RAD'), 0.5);
  assert.equal(evaluateScientificExpression('cos(π/3)', 'RAD'), 0.5);
  assert.equal(evaluateScientificExpression('tan(π/4)', 'RAD'), 1);
  assert.equal(evaluateScientificExpression('sin(π)', 'RAD'), 0);

  assert.equal(evaluateScientificExpression('sin⁻¹(0.5)', 'DEG'), 30);
  assert.equal(evaluateScientificExpression('cos⁻¹(0.5)', 'DEG'), 60);
  assert.equal(evaluateScientificExpression('tan⁻¹(1)', 'DEG'), 45);
  assert(Math.abs(evaluateScientificExpression('asin(1)', 'RAD') - Math.PI / 2) < 1e-8);
});

test('evaluateScientificExpression supports log, ln, 10^x, e^x, factorial, abs, mod, 1/x, Ans, and implicit multiplication', () => {
  assert.equal(evaluateScientificExpression('log(1000)', 'DEG'), 3);
  assert.equal(evaluateScientificExpression('ln(e)', 'DEG'), 1);
  assert.equal(evaluateScientificExpression('10^3 + e^0', 'DEG'), 1001);
  assert.equal(evaluateScientificExpression('5!', 'DEG'), 120);
  assert.equal(evaluateScientificExpression('0!', 'DEG'), 1);
  assert.equal(evaluateScientificExpression('abs(-42)', 'DEG'), 42);
  assert.equal(evaluateScientificExpression('|-12.5| * 2', 'DEG'), 25);
  assert.equal(evaluateScientificExpression('17 mod 5', 'DEG'), 2);
  assert.equal(evaluateScientificExpression('1/4', 'DEG'), 0.25);
  assert.equal(evaluateScientificExpression('2sin(30) + 3Ans', 'DEG', 10), 31);
  assert.equal(formatCalculatorResult(0.7071067811865475), '0.7071067812');
});

test('evaluateScientificExpression throws clear error messages on mathematical errors', () => {
  assert.throws(() => evaluateScientificExpression('5 / 0', 'DEG'), /division by zero/i);
  assert.throws(() => evaluateScientificExpression('10 mod 0', 'DEG'), /divide by zero/i);
  assert.throws(() => evaluateScientificExpression('sqrt(-9)', 'DEG'), /negative/i);
  assert.throws(() => evaluateScientificExpression('log(0)', 'DEG'), /undefined/i);
  assert.throws(() => evaluateScientificExpression('ln(-2)', 'DEG'), /undefined/i);
  assert.throws(() => evaluateScientificExpression('tan(90)', 'DEG'), /undefined/i);
  assert.throws(() => evaluateScientificExpression('tan(π/2)', 'RAD'), /undefined/i);
  assert.throws(() => evaluateScientificExpression('asin(2)', 'DEG'), /domain error/i);
  assert.throws(() => evaluateScientificExpression('(-1)!', 'DEG'), /factorial/i);
  assert.throws(() => evaluateScientificExpression('3.5!', 'DEG'), /factorial/i);
  assert.throws(() => evaluateScientificExpression('(2 + 3', 'DEG'), /parenthesis/i);
});

test('compileSafeGraphExpression evaluates valid polynomials/trig and rejects bad syntax cleanly', () => {
  const quad = compileSafeGraphExpression('2x^2 - 3x + 1');
  assert.equal(quad.error, undefined);
  assert.ok(quad.fn);
  assert.equal(quad.fn(2), 3); // 2*4 - 6 + 1 = 3

  const trig = compileSafeGraphExpression('sin(x) + |x|');
  assert.ok(trig.fn);
  assert.ok(Math.abs(trig.fn(0) - 0) < 1e-9);
  assert.ok(Math.abs(trig.fn(-Math.PI / 2) - (Math.PI / 2 - 1)) < 1e-6);

  const bad = compileSafeGraphExpression('sin(x');
  assert.equal(bad.fn, undefined);
  assert.ok(bad.error && bad.error.length > 0);
});

test('solveLinearEquation and solveLinearSystem2x2 solve unique, infinite, and inconsistent cases', () => {
  const lin = solveLinearEquation(3, -6, 9);
  assert.equal(lin.status, 'unique');
  assert.equal(lin.x, 5);

  assert.equal(solveLinearEquation(0, 4, 4).status, 'infinite');
  assert.equal(solveLinearEquation(0, 4, 5).status, 'no_solution');

  const sys = solveLinearSystem2x2(2, 3, 13, 1, -1, -1);
  assert.equal(sys.status, 'unique');
  assert.equal(sys.x, 2);
  assert.equal(sys.y, 3);

  assert.equal(solveLinearSystem2x2(1, 2, 3, 2, 4, 6).status, 'infinite');
  assert.equal(solveLinearSystem2x2(1, 2, 3, 2, 4, 8).status, 'no_solution');
});

test('calculateGeometryShape, calculatePercentage, convertMeasurementUnit, and formula library work accurately', () => {
  const rect = calculateGeometryShape('rectangle', { length: 6, width: 4 });
  assert.equal(rect.area, 24);
  assert.equal(rect.perimeter, 20);

  const cyl = calculateGeometryShape('cylinder', { radius: 7, height: 10 });
  assert.ok(cyl.volume && Math.abs(cyl.volume - Math.PI * 490) < 1e-6);

  assert.throws(() => calculateGeometryShape('circle', { radius: -2 }), /greater than 0/i);

  assert.equal(calculatePercentage('percent_of', 15, 200).value, 30);
  assert.equal(calculatePercentage('what_percent', 45, 90).value, 50);
  assert.equal(calculatePercentage('percent_change', 80, 100).value, 25);

  assert.equal(convertMeasurementUnit('length', 5, 'km', 'm').value, 5000);
  assert.equal(convertMeasurementUnit('temperature', 100, 'C', 'F').value, 212);
  assert.equal(convertMeasurementUnit('temperature', 0, 'C', 'K').value, 273.15);
  assert.ok(MATH_FORMULA_LIBRARY.length >= 15);
});

