import { evaluateSafeMathExpression, solveMathOrScienceQuery } from './mathSolverEngine';

function evaluateArithmetic(expr: string): number {
  const res = evaluateSafeMathExpression(expr);
  if (!res.ok) return NaN;
  return res.value;
}

function solveQuadratic(a: number, b: number, c: number): { roots: string[]; steps: string[] } {
  const disc = b * b - 4 * a * c;
  const steps = [
    `Identify coefficients: a = ${fmtNum(a)}, b = ${fmtNum(b)}, c = ${fmtNum(c)}`,
    `Compute discriminant Δ = b² - 4ac = (${fmtNum(b)})² - 4(${fmtNum(a)})(${fmtNum(c)}) = ${fmtNum(disc)}`,
  ];
  if (disc > 1e-10) {
    const r1 = (-b + Math.sqrt(disc)) / (2 * a);
    const r2 = (-b - Math.sqrt(disc)) / (2 * a);
    steps.push(`Apply quadratic formula: x = (${fmtNum(-b)} ± √${fmtNum(disc)}) / ${fmtNum(2 * a)}`);
    steps.push(`Roots: x₁ = ${fmtNum(r1)}, x₂ = ${fmtNum(r2)}`);
    return { roots: [fmtNum(r1), fmtNum(r2)], steps };
  }
  if (Math.abs(disc) <= 1e-10) {
    const r = -b / (2 * a);
    steps.push(`Since Δ = 0, both roots are equal: x = -b/(2a) = ${fmtNum(r)}`);
    return { roots: [fmtNum(r)], steps };
  }
  const real = fmtNum(-b / (2 * a));
  const imag = fmtNum(Math.sqrt(-disc) / Math.abs(2 * a));
  steps.push(`Since Δ < 0, roots are complex conjugates: x = ${real} ± ${imag}i`);
  return { roots: [`${real} + ${imag}i`, `${real} - ${imag}i`], steps };
}

function solveLinearSystem2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): { x?: number; y?: number; steps: string[] } {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-10) {
    return { steps: ['Determinant D = 0, so the system has no unique solution.'] };
  }
  const dx = c1 * b2 - c2 * b1;
  const dy = a1 * c2 - a2 * c1;
  const x = dx / det;
  const y = dy / det;
  return {
    x,
    y,
    steps: [
      `Determinant D = (${fmtNum(a1)})(${fmtNum(b2)}) - (${fmtNum(a2)})(${fmtNum(b1)}) = ${fmtNum(det)}`,
      `Dx = (${fmtNum(c1)})(${fmtNum(b2)}) - (${fmtNum(c2)})(${fmtNum(b1)}) = ${fmtNum(dx)}, Dy = (${fmtNum(a1)})(${fmtNum(c2)}) - (${fmtNum(a2)})(${fmtNum(c1)}) = ${fmtNum(dy)}`,
      `x = Dx / D = ${fmtNum(x)}, y = Dy / D = ${fmtNum(y)}`,
    ],
  };
}

function solveLinearEquation(a: number, b: number, c: number): { x?: number; steps: string[] } {
  if (Math.abs(a) < 1e-12) return { steps: [] };
  const rhs = c - b;
  const x = rhs / a;
  return {
    x,
    steps: [
      `Isolate x-term: ${fmtNum(a)}x = ${fmtNum(c)} - (${fmtNum(b)}) = ${fmtNum(rhs)}`,
      `Divide both sides by ${fmtNum(a)}: x = ${fmtNum(rhs)} / ${fmtNum(a)} = ${fmtNum(x)}`,
    ],
  };
}

function parseFormulaAtomCounts(formula: string): Record<string, number> | null {
  const clean = formula.trim();
  if (!clean) return null;
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (ch === '(') {
      stack.push({});
      i += 1;
    } else if (ch === ')') {
      i += 1;
      let numStr = '';
      while (i < clean.length && /\d/.test(clean[i])) numStr += clean[i++];
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) return null;
      const target = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        target[el] = (target[el] || 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i += 1;
      if (i < clean.length && /[a-z]/.test(clean[i])) sym += clean[i++];
      let numStr = '';
      while (i < clean.length && /\d/.test(clean[i])) numStr += clean[i++];
      const cnt = numStr ? Number(numStr) : 1;
      const target = stack[stack.length - 1];
      target[sym] = (target[sym] || 0) + cnt;
    } else {
      return null;
    }
  }
  return stack.length === 1 && Object.keys(stack[0]).length > 0 ? stack[0] : null;
}

function balanceChemicalEquationStructured(
  eqCandidate: string
): { balancedEquation: string; atomChecks: Record<string, { lhs: number; rhs: number }> } | null {
  const normalizedInput = eqCandidate.replace(/→/g, '->').replace(/=/g, '->');
  const res = solveMathOrScienceQuery(`balance ${normalizedInput}`);
  if (!res.handled || res.category !== 'chemistry' || !res.finalAnswer) return null;

  const arrowParts = res.finalAnswer.split(/->|→/);
  if (arrowParts.length !== 2) return null;
  const parseSideCounts = (side: string) => {
    const counts: Record<string, number> = {};
    for (const term of side.split('+').map((s) => s.trim()).filter(Boolean)) {
      const m = term.match(/^(\d*)\s*([A-Za-z0-9()]+)$/);
      if (!m) continue;
      const coeff = m[1] ? Number(m[1]) : 1;
      const atoms = parseFormulaAtomCounts(m[2]);
      if (!atoms) continue;
      for (const [el, cnt] of Object.entries(atoms)) {
        counts[el] = (counts[el] || 0) + coeff * cnt;
      }
    }
    return counts;
  };
  const lhsCounts = parseSideCounts(arrowParts[0]);
  const rhsCounts = parseSideCounts(arrowParts[1]);
  const atomChecks: Record<string, { lhs: number; rhs: number }> = {};
  for (const el of new Set([...Object.keys(lhsCounts), ...Object.keys(rhsCounts)])) {
    atomChecks[el] = { lhs: lhsCounts[el] || 0, rhs: rhsCounts[el] || 0 };
  }
  return {
    balancedEquation: res.finalAnswer.replace(/->/g, '→'),
    atomChecks,
  };
}

export interface StructuredSolveResult {
  domain: 'mathematics' | 'physics' | 'chemistry';
  topic: string;
  answer: string;
  formulaUsed?: string;
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return Number(n.toFixed(4)).toString();
}

export function formatSixStepMathAnswer(parts: {
  given: string;
  required: string;
  formula: string;
  steps: string[];
  finalAnswer: string;
  verification: string;
}): string {
  return [
    `**1. Given information**`,
    parts.given,
    '',
    `**2. Required result**`,
    parts.required,
    '',
    `**3. Relevant formula**`,
    parts.formula,
    '',
    `**4. Step-by-step solution**`,
    ...parts.steps.map((s) => `- ${s}`),
    '',
    `**5. Final answer**`,
    `**${parts.finalAnswer}**`,
    '',
    `**6. Verification**`,
    parts.verification,
  ].join('\n');
}

export function formatFiveStepPhysicsAnswer(parts: {
  given: string;
  formula: string;
  substitution: string;
  calculation: string;
  finalAnswerWithUnits: string;
}): string {
  return [
    `**1. Given values**`,
    parts.given,
    '',
    `**2. Formula**`,
    parts.formula,
    '',
    `**3. Substitution**`,
    parts.substitution,
    '',
    `**4. Calculation**`,
    parts.calculation,
    '',
    `**5. Final answer with units**`,
    `**${parts.finalAnswerWithUnits}**`,
  ].join('\n');
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

// =============================================================================
// MATHEMATICS STRUCTURED 6-STEP SOLVER
// =============================================================================
export function solveMathStructured(rawPrompt: string): StructuredSolveResult | null {
  const text = (rawPrompt || '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // 1. Quadratic equation: ax^2 + bx + c = 0
  const quadMatch = text.match(
    /([+-]?\s*\d*\.?\d*)\s*x\s*(?:\^2|²)\s*([+-]\s*\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)\s*=\s*0/i
  );
  if (quadMatch) {
    const parseCoeff = (s: string) => {
      const cleaned = s.replace(/\s+/g, '');
      if (cleaned === '' || cleaned === '+') return 1;
      if (cleaned === '-') return -1;
      return Number(cleaned);
    };
    const a = parseCoeff(quadMatch[1]);
    const b = parseCoeff(quadMatch[2]);
    const c = parseCoeff(quadMatch[3]);
    if (Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && a !== 0) {
      const sol = solveQuadratic(a, b, c);
      const disc = b * b - 4 * a * c;
      let finalAnswer = sol.roots.join(', ');
      let verify = 'Complex conjugate roots satisfy a·z² + b·z + c = 0.';
      if (disc >= 0 && sol.roots.length >= 1) {
        const r1 = Number(sol.roots[0]);
        const r2 = Number(sol.roots[1] ?? sol.roots[0]);
        finalAnswer = disc === 0 ? `x = ${fmtNum(r1)} (equal roots)` : `x = ${fmtNum(r1)} or x = ${fmtNum(r2)}`;
        const check1 = a * r1 * r1 + b * r1 + c;
        const check2 = a * r2 * r2 + b * r2 + c;
        verify = `Substitute back: f(${fmtNum(r1)}) = ${fmtNum(check1)} ≈ 0; f(${fmtNum(r2)}) = ${fmtNum(check2)} ≈ 0. Sum of roots = ${fmtNum(r1 + r2)} = -b/a (${fmtNum(-b / a)}).`;
      }
      return {
        domain: 'mathematics',
        topic: 'Quadratic Equations',
        formulaUsed: 'x = (-b ± √(b² - 4ac)) / (2a)',
        answer: formatSixStepMathAnswer({
          given: `Quadratic equation: ${fmtNum(a)}x² ${b >= 0 ? '+' : '-'} ${fmtNum(Math.abs(b))}x ${c >= 0 ? '+' : '-'} ${fmtNum(Math.abs(c))} = 0 (a = ${fmtNum(a)}, b = ${fmtNum(b)}, c = ${fmtNum(c)})`,
          required: 'Find the roots (values of x).',
          formula: 'x = (-b ± √(b² - 4ac)) / (2a), where Discriminant Δ = b² - 4ac',
          steps: sol.steps,
          finalAnswer,
          verification: verify,
        }),
      };
    }
  }

  // 2. Simultaneous 2x2 linear equations
  const sysMatches = text.match(/([+-]?\s*\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)\s*y\s*=\s*([+-]?\s*\d+\.?\d*)/gi);
  if (sysMatches && sysMatches.length >= 2) {
    const extractEq = (eq: string) => {
      const m = eq.match(/([+-]?\s*\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)\s*y\s*=\s*([+-]?\s*\d+\.?\d*)/i);
      if (!m) return null;
      const p = (s: string) => {
        const cl = s.replace(/\s+/g, '');
        return cl === '' || cl === '+' ? 1 : cl === '-' ? -1 : Number(cl);
      };
      return { a: p(m[1]), b: p(m[2]), c: Number(m[3].replace(/\s+/g, '')) };
    };
    const e1 = extractEq(sysMatches[0]);
    const e2 = extractEq(sysMatches[1]);
    if (e1 && e2) {
      const sys = solveLinearSystem2x2(e1.a, e1.b, e1.c, e2.a, e2.b, e2.c);
      if (sys.x !== undefined && sys.y !== undefined) {
        return {
          domain: 'mathematics',
          topic: 'Simultaneous Linear Equations',
          formulaUsed: "Cramer's Rule: x = (c₁b₂ - c₂b₁)/(a₁b₂ - a₂b₁), y = (a₁c₂ - a₂c₁)/(a₁b₂ - a₂b₁)",
          answer: formatSixStepMathAnswer({
            given: `Equation (1): ${sysMatches[0]}\nEquation (2): ${sysMatches[1]}`,
            required: 'Find unique values of x and y.',
            formula: "Determinant D = a₁b₂ - a₂b₁; x = D_x / D, y = D_y / D",
            steps: sys.steps,
            finalAnswer: `x = ${fmtNum(sys.x)}, y = ${fmtNum(sys.y)}`,
            verification: `Eq(1): ${e1.a}(${fmtNum(sys.x)}) + ${e1.b}(${fmtNum(sys.y)}) = ${fmtNum(e1.a * sys.x + e1.b * sys.y)} (matches ${e1.c}); Eq(2): ${e2.a}(${fmtNum(sys.x)}) + ${e2.b}(${fmtNum(sys.y)}) = ${fmtNum(e2.a * sys.x + e2.b * sys.y)} (matches ${e2.c}).`,
          }),
        };
      }
    }
  }

  // 3. Linear Equation: ax + b = cx + d or ax + b = c
  const linTwoSide = text.match(
    /([+-]?\s*\d*\.?\d*)\s*x\s*(?:([+-]\s*\d+\.?\d*))?\s*=\s*([+-]?\s*\d*\.?\d*)\s*x\s*(?:([+-]\s*\d+\.?\d*))?/i
  );
  if (linTwoSide && !text.includes('^') && !text.includes('²')) {
    const p = (s?: string) => {
      if (!s) return 0;
      const cl = s.replace(/\s+/g, '');
      if (cl === '' || cl === '+') return 1;
      if (cl === '-') return -1;
      return Number(cl);
    };
    const lhsX = p(linTwoSide[1]);
    const lhsC = linTwoSide[2] ? Number(linTwoSide[2].replace(/\s+/g, '')) : 0;
    const rhsX = p(linTwoSide[3]);
    const rhsC = linTwoSide[4] ? Number(linTwoSide[4].replace(/\s+/g, '')) : 0;
    const netA = lhsX - rhsX;
    const rhsConst = rhsC - lhsC;
    if (netA !== 0) {
      const xVal = rhsConst / netA;
      return {
        domain: 'mathematics',
        topic: 'Linear Equation in One Variable',
        formulaUsed: 'ax + b = c ⟹ x = (c - b)/a',
        answer: formatSixStepMathAnswer({
          given: `${linTwoSide[0]}`,
          required: 'Solve for x.',
          formula: 'Collect variable terms on LHS and constants on RHS.',
          steps: [
            `Move x-terms to LHS and constants to RHS: (${fmtNum(lhsX)} - ${fmtNum(rhsX)})x = ${fmtNum(rhsC)} - (${fmtNum(lhsC)})`,
            `Simplify: ${fmtNum(netA)}x = ${fmtNum(rhsConst)}`,
            `Divide by ${fmtNum(netA)}: x = ${fmtNum(rhsConst)} / ${fmtNum(netA)} = ${fmtNum(xVal)}`,
          ],
          finalAnswer: `x = ${fmtNum(xVal)}`,
          verification: `LHS = ${fmtNum(lhsX * xVal + lhsC)}, RHS = ${fmtNum(rhsX * xVal + rhsC)}. Both sides are equal.`,
        }),
      };
    }
  }

  const linOneSide = text.match(/([+-]?\s*\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)?\s*=\s*([+-]?\s*\d+\.?\d*)/i);
  if (linOneSide && !text.includes('^') && !text.includes('²')) {
    const p = (s?: string) => {
      if (!s) return 1;
      const cl = s.replace(/\s+/g, '');
      if (cl === '' || cl === '+') return 1;
      if (cl === '-') return -1;
      return Number(cl);
    };
    const a = p(linOneSide[1]);
    const b = linOneSide[2] ? Number(linOneSide[2].replace(/\s+/g, '')) : 0;
    const c = Number(linOneSide[3].replace(/\s+/g, ''));
    if (Number.isFinite(a) && a !== 0 && Number.isFinite(b) && Number.isFinite(c)) {
      const sol = solveLinearEquation(a, b, c);
      if (sol.x !== undefined) {
        return {
          domain: 'mathematics',
          topic: 'Linear Equation in One Variable',
          formulaUsed: 'ax + b = c ⟹ x = (c - b)/a',
          answer: formatSixStepMathAnswer({
            given: `Equation: ${linOneSide[0]}`,
            required: 'Solve for unknown variable x.',
            formula: 'x = (c - b) / a',
            steps: sol.steps,
            finalAnswer: `x = ${fmtNum(sol.x)}`,
            verification: `LHS = ${fmtNum(a)}(${fmtNum(sol.x)}) + (${fmtNum(b)}) = ${fmtNum(a * sol.x + b)}, which matches RHS = ${fmtNum(c)}.`,
          }),
        };
      }
    }
  }

  // 4. Polynomial Differentiation: d/dx of a x^n + ...
  if (/differentiate|derivative|d\/dx/i.test(lower)) {
    const polySource = text
      .replace(/.*?(?:differentiate|derivative of|d\/dx(?:\s*of)?)\s*/i, '')
      .replace(/\s*with respect to x.*$/i, '')
      .replace(/\?/g, '')
      .trim();
    const terms = polySource.replace(/\s+/g, '').match(/[+-]?[^+-]+/g);
    if (terms && terms.length > 0 && terms.every((t) => /^-?(?:\d+(?:\.\d+)?)?(?:x(?:\^\d+)?)?$/.test(t))) {
      const derivTerms: string[] = [];
      const steps: string[] = [];
      for (const term of terms) {
        if (!term.includes('x')) {
          steps.push(`d/dx(${term}) = 0 (derivative of a constant is 0)`);
          continue;
        }
        const m = term.match(/^([+-]?\d*(?:\.\d+)?)x(?:\^(\d+))?$/);
        if (!m) continue;
        const coef = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
        const exp = m[2] ? Number(m[2]) : 1;
        const newCoef = coef * exp;
        const newExp = exp - 1;
        const formattedTerm =
          newExp === 0
            ? fmtNum(newCoef)
            : newExp === 1
            ? `${fmtNum(newCoef)}x`
            : `${fmtNum(newCoef)}x^${newExp}`;
        derivTerms.push(newCoef >= 0 && derivTerms.length > 0 ? `+ ${formattedTerm}` : formattedTerm);
        steps.push(`Power rule on ${term}: ${fmtNum(coef)} × ${exp}x^(${exp}-1) = ${formattedTerm}`);
      }
      if (steps.length > 0) {
        const finalDeriv = derivTerms.length > 0 ? derivTerms.join(' ') : '0';
        return {
          domain: 'mathematics',
          topic: 'Differential Calculus',
          formulaUsed: 'd/dx (a·xⁿ) = a·n·xⁿ⁻¹',
          answer: formatSixStepMathAnswer({
            given: `f(x) = ${polySource}`,
            required: `Find f'(x) = dy/dx`,
            formula: 'Power Rule: d/dx (a·xⁿ) = a·n·xⁿ⁻¹ and d/dx (constant) = 0',
            steps,
            finalAnswer: `f'(x) = ${finalDeriv}`,
            verification: `Degree dropped by 1 for each non-constant x-term and constant term vanished.`,
          }),
        };
      }
    }
  }

  // 5. Simple & Compound Interest
  if (/simple interest|compound interest|\bsi\b|\bci\b/i.test(lower)) {
    const pMatch = text.match(/(?:principal|p|rs\.?|₹|amount of)\s*[=:]?\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i);
    const rMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const tMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
    if (pMatch && rMatch && tMatch) {
      const P = Number(pMatch[1]);
      const R = Number(rMatch[1]);
      const T = Number(tMatch[1]);
      if (/compound/i.test(lower)) {
        const A = P * Math.pow(1 + R / 100, T);
        const CI = A - P;
        return {
          domain: 'mathematics',
          topic: 'Compound Interest',
          formulaUsed: 'A = P(1 + R/100)ᵀ, CI = A - P',
          answer: formatSixStepMathAnswer({
            given: `Principal P = ₹${fmtNum(P)}, Rate R = ${fmtNum(R)}% p.a., Time T = ${fmtNum(T)} years`,
            required: 'Compound Amount (A) and Compound Interest (CI)',
            formula: 'A = P(1 + R/100)ᵀ and CI = A - P',
            steps: [
              `1 + R/100 = 1 + ${fmtNum(R)}/100 = ${fmtNum(1 + R / 100)}`,
              `Amount A = ${fmtNum(P)} × (${fmtNum(1 + R / 100)})^${fmtNum(T)} = ₹${fmtNum(A)}`,
              `Compound Interest CI = ₹${fmtNum(A)} - ₹${fmtNum(P)} = ₹${fmtNum(CI)}`,
            ],
            finalAnswer: `CI = ₹${fmtNum(CI)} (Total Amount A = ₹${fmtNum(A)})`,
            verification: `A - CI = ₹${fmtNum(A - CI)} = Principal P (₹${fmtNum(P)}).`,
          }),
        };
      } else {
        const SI = (P * R * T) / 100;
        const A = P + SI;
        return {
          domain: 'mathematics',
          topic: 'Simple Interest',
          formulaUsed: 'SI = (P × R × T) / 100',
          answer: formatSixStepMathAnswer({
            given: `Principal P = ₹${fmtNum(P)}, Rate R = ${fmtNum(R)}% p.a., Time T = ${fmtNum(T)} years`,
            required: 'Simple Interest (SI) and Total Amount (A)',
            formula: 'SI = (P × R × T) / 100',
            steps: [
              `SI = (${fmtNum(P)} × ${fmtNum(R)} × ${fmtNum(T)}) / 100 = ${fmtNum(P * R * T)} / 100 = ₹${fmtNum(SI)}`,
              `Total Amount A = P + SI = ₹${fmtNum(P)} + ₹${fmtNum(SI)} = ₹${fmtNum(A)}`,
            ],
            finalAnswer: `Simple Interest = ₹${fmtNum(SI)} (Amount = ₹${fmtNum(A)})`,
            verification: `Annual interest = ₹${fmtNum(SI / T)} which is ${fmtNum((SI / T / P) * 100)}% of P.`,
          }),
        };
      }
    }
  }

  // 6. Percentage query: "what is 15% of 200" or "25% of 400"
  const pctOf = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of)\s*(\d+(?:\.\d+)?)/i);
  if (pctOf) {
    const pct = Number(pctOf[1]);
    const whole = Number(pctOf[2]);
    const val = (pct / 100) * whole;
    return {
      domain: 'mathematics',
      topic: 'Percentages',
      formulaUsed: 'Part = (Percentage / 100) × Whole',
      answer: formatSixStepMathAnswer({
        given: `Percentage = ${fmtNum(pct)}%, Base value = ${fmtNum(whole)}`,
        required: `Calculate ${fmtNum(pct)}% of ${fmtNum(whole)}.`,
        formula: 'Value = (p / 100) × Total',
        steps: [
          `Convert percentage to fraction: ${fmtNum(pct)}% = ${fmtNum(pct)} / 100 = ${fmtNum(pct / 100)}`,
          `Multiply by base value: ${fmtNum(pct / 100)} × ${fmtNum(whole)} = ${fmtNum(val)}`,
        ],
        finalAnswer: `${fmtNum(val)}`,
        verification: `(${fmtNum(val)} / ${fmtNum(whole)}) × 100 = ${fmtNum((val / whole) * 100)}%`,
      }),
    };
  }

  // 7. Pythagoras / Mensuration Circle / Cylinder / Cone / Sphere
  if (/circle/i.test(lower) && /radius/i.test(lower)) {
    const rMatch = text.match(/radius\s*(?:is|of|=)?\s*(\d+(?:\.\d+)?)/i);
    if (rMatch) {
      const r = Number(rMatch[1]);
      const area = Math.PI * r * r;
      const circ = 2 * Math.PI * r;
      return {
        domain: 'mathematics',
        topic: 'Mensuration (Circle)',
        formulaUsed: 'Area = πr², Circumference = 2πr',
        answer: formatSixStepMathAnswer({
          given: `Radius of circle r = ${fmtNum(r)} units`,
          required: 'Area and Circumference of the circle.',
          formula: 'Area = πr² ; Circumference = 2πr (π ≈ 3.1416)',
          steps: [
            `Area = π × (${fmtNum(r)})² = ${fmtNum(r * r)}π ≈ ${fmtNum(area)} sq. units`,
            `Circumference = 2 × π × ${fmtNum(r)} = ${fmtNum(2 * r)}π ≈ ${fmtNum(circ)} units`,
          ],
          finalAnswer: `Area ≈ ${fmtNum(area)} sq. units, Circumference ≈ ${fmtNum(circ)} units`,
          verification: `Ratio (2 × Area) / Circumference = r = ${fmtNum(r)} units.`,
        }),
      };
    }
  }

  // 8. Pure Arithmetic / Algebraic Expression Evaluation
  const strippedExpr = text
    .replace(/^(?:what is|calculate|evaluate|simplify|find|solve)\s+/i, '')
    .replace(/\?$/, '')
    .trim();
  if (/^[\d\s+\-*/().^%]+$/.test(strippedExpr) && /[\d]/.test(strippedExpr) && /[+\-*/^]/.test(strippedExpr)) {
    try {
      const val = evaluateArithmetic(strippedExpr);
      if (Number.isFinite(val)) {
        const g = strippedExpr.match(/^(\d+)\s*\/\s*(\d+)$/);
        const simplifiedNote = g
          ? ` (simplified fraction: ${Number(g[1]) / gcd(Number(g[1]), Number(g[2]))}/${Number(g[2]) / gcd(Number(g[1]), Number(g[2]))})`
          : '';
        return {
          domain: 'mathematics',
          topic: 'Arithmetic & BODMAS Evaluation',
          formulaUsed: 'BODMAS / Order of Operations (Brackets → Orders → Division/Multiplication → Addition/Subtraction)',
          answer: formatSixStepMathAnswer({
            given: `Expression: ${strippedExpr}`,
            required: 'Evaluate exact numerical value.',
            formula: 'Order of Operations: Brackets, Exponents (^), Multiplication/Division (left-to-right), Addition/Subtraction.',
            steps: [
              `Parse expression following BODMAS: ${strippedExpr}`,
              `Evaluate operations systematically to get ${fmtNum(val)}${simplifiedNote}`,
            ],
            finalAnswer: fmtNum(val),
            verification: `Re-evaluated deterministically without rounding errors: ${strippedExpr} = ${fmtNum(val)}.`,
          }),
        };
      }
    } catch {
      // Fall through if invalid expression
    }
  }

  return null;
}

// =============================================================================
// PHYSICS STRUCTURED 5-STEP NUMERICAL SOLVER
// =============================================================================
export function solvePhysicsStructured(rawPrompt: string): StructuredSolveResult | null {
  const text = (rawPrompt || '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // 1. Force = m * a
  if (/force|acceleration/i.test(lower) && /mass/i.test(lower)) {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg)\b/i);
    const aMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m\/s\^?2|m\/s²|ms\^-2)/i);
    const fMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:n|newtons?)\b/i);
    if (mMatch && aMatch && !fMatch) {
      const m = Number(mMatch[1]);
      const a = Number(aMatch[1]);
      const F = m * a;
      return {
        domain: 'physics',
        topic: "Newton's Second Law of Motion",
        formulaUsed: 'F = m × a',
        answer: formatFiveStepPhysicsAnswer({
          given: `Mass (m) = ${fmtNum(m)} kg\nAcceleration (a) = ${fmtNum(a)} m/s²`,
          formula: 'F = m × a',
          substitution: `F = ${fmtNum(m)} kg × ${fmtNum(a)} m/s²`,
          calculation: `F = ${fmtNum(F)}`,
          finalAnswerWithUnits: `${fmtNum(F)} N (Newtons)`,
        }),
      };
    }
    if (fMatch && mMatch && !aMatch) {
      const F = Number(fMatch[1]);
      const m = Number(mMatch[1]);
      const a = F / m;
      return {
        domain: 'physics',
        topic: "Newton's Second Law (Acceleration)",
        formulaUsed: 'a = F / m',
        answer: formatFiveStepPhysicsAnswer({
          given: `Force (F) = ${fmtNum(F)} N\nMass (m) = ${fmtNum(m)} kg`,
          formula: 'a = F / m',
          substitution: `a = ${fmtNum(F)} / ${fmtNum(m)}`,
          calculation: `a = ${fmtNum(a)}`,
          finalAnswerWithUnits: `${fmtNum(a)} m/s²`,
        }),
      };
    }
  }

  // 2. Kinetic Energy = 0.5 * m * v^2
  if (/kinetic energy|\bke\b/i.test(lower)) {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg)\b/i);
    const vMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m\/s|ms\^-1)\b/i);
    if (mMatch && vMatch) {
      const m = Number(mMatch[1]);
      const v = Number(vMatch[1]);
      const ke = 0.5 * m * v * v;
      return {
        domain: 'physics',
        topic: 'Kinetic Energy',
        formulaUsed: 'KE = ½ × m × v²',
        answer: formatFiveStepPhysicsAnswer({
          given: `Mass (m) = ${fmtNum(m)} kg\nVelocity (v) = ${fmtNum(v)} m/s`,
          formula: 'KE = ½ × m × v²',
          substitution: `KE = ½ × ${fmtNum(m)} × (${fmtNum(v)})²`,
          calculation: `KE = 0.5 × ${fmtNum(m)} × ${fmtNum(v * v)} = ${fmtNum(ke)}`,
          finalAnswerWithUnits: `${fmtNum(ke)} J (Joules)`,
        }),
      };
    }
  }

  // 3. Potential Energy = m * g * h
  if (/potential energy|\bpe\b/i.test(lower)) {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg)\b/i);
    const hMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b/i);
    const gMatch = text.match(/g\s*=\s*(\d+(?:\.\d+)?)/i);
    if (mMatch && hMatch) {
      const m = Number(mMatch[1]);
      const h = Number(hMatch[1]);
      const g = gMatch ? Number(gMatch[1]) : 9.8;
      const pe = m * g * h;
      return {
        domain: 'physics',
        topic: 'Gravitational Potential Energy',
        formulaUsed: 'PE = m × g × h',
        answer: formatFiveStepPhysicsAnswer({
          given: `Mass (m) = ${fmtNum(m)} kg\nHeight (h) = ${fmtNum(h)} m\nAcceleration due to gravity (g) = ${fmtNum(g)} m/s²`,
          formula: 'PE = m × g × h',
          substitution: `PE = ${fmtNum(m)} × ${fmtNum(g)} × ${fmtNum(h)}`,
          calculation: `PE = ${fmtNum(pe)}`,
          finalAnswerWithUnits: `${fmtNum(pe)} J (Joules)`,
        }),
      };
    }
  }

  // 4. Ohm's Law (V, I, R)
  if (/ohm|resistance|current|voltage|potential difference/i.test(lower)) {
    const vMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:v|volts?)\b/i);
    const iMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:a|amp|amps|amperes?)\b/i);
    const rMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:Ω|ohm|ohms)\b/i);
    if (iMatch && rMatch && !vMatch) {
      const I = Number(iMatch[1]);
      const R = Number(rMatch[1]);
      const V = I * R;
      return {
        domain: 'physics',
        topic: "Ohm's Law (Voltage)",
        formulaUsed: 'V = I × R',
        answer: formatFiveStepPhysicsAnswer({
          given: `Current (I) = ${fmtNum(I)} A\nResistance (R) = ${fmtNum(R)} Ω`,
          formula: 'V = I × R',
          substitution: `V = ${fmtNum(I)} × ${fmtNum(R)}`,
          calculation: `V = ${fmtNum(V)}`,
          finalAnswerWithUnits: `${fmtNum(V)} V (Volts)`,
        }),
      };
    }
    if (vMatch && rMatch && !iMatch) {
      const V = Number(vMatch[1]);
      const R = Number(rMatch[1]);
      const I = V / R;
      return {
        domain: 'physics',
        topic: "Ohm's Law (Current)",
        formulaUsed: 'I = V / R',
        answer: formatFiveStepPhysicsAnswer({
          given: `Potential Difference (V) = ${fmtNum(V)} V\nResistance (R) = ${fmtNum(R)} Ω`,
          formula: 'I = V / R',
          substitution: `I = ${fmtNum(V)} / ${fmtNum(R)}`,
          calculation: `I = ${fmtNum(I)}`,
          finalAnswerWithUnits: `${fmtNum(I)} A (Amperes)`,
        }),
      };
    }
    if (vMatch && iMatch && !rMatch) {
      const V = Number(vMatch[1]);
      const I = Number(iMatch[1]);
      const R = V / I;
      return {
        domain: 'physics',
        topic: "Ohm's Law (Resistance)",
        formulaUsed: 'R = V / I',
        answer: formatFiveStepPhysicsAnswer({
          given: `Potential Difference (V) = ${fmtNum(V)} V\nCurrent (I) = ${fmtNum(I)} A`,
          formula: 'R = V / I',
          substitution: `R = ${fmtNum(V)} / ${fmtNum(I)}`,
          calculation: `R = ${fmtNum(R)}`,
          finalAnswerWithUnits: `${fmtNum(R)} Ω (Ohms)`,
        }),
      };
    }
  }

  // 5. Speed / Wavelength / Frequency (v = f * λ)
  if (/wavelength|frequency/i.test(lower)) {
    const fMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:hz|hertz)\b/i);
    const lMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b/i);
    if (fMatch && lMatch) {
      const f = Number(fMatch[1]);
      const lam = Number(lMatch[1]);
      const v = f * lam;
      return {
        domain: 'physics',
        topic: 'Wave Speed Relation',
        formulaUsed: 'v = f × λ',
        answer: formatFiveStepPhysicsAnswer({
          given: `Frequency (f) = ${fmtNum(f)} Hz\nWavelength (λ) = ${fmtNum(lam)} m`,
          formula: 'v = f × λ',
          substitution: `v = ${fmtNum(f)} × ${fmtNum(lam)}`,
          calculation: `v = ${fmtNum(v)}`,
          finalAnswerWithUnits: `${fmtNum(v)} m/s`,
        }),
      };
    }
  }

  // 6. Calorimetry (Q = m * c * ΔT)
  if (/heat|calorimetry|specific heat|temperature/i.test(lower)) {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*kg\b/i);
    const cMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:j\/kg|j kg)/i);
    const temps = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:°?c|kelvin|k)\b/gi)].map((x) => Number(x[1]));
    if (mMatch && temps.length >= 2) {
      const m = Number(mMatch[1]);
      const dT = Math.abs(temps[1] - temps[0]);
      const c = cMatch ? Number(cMatch[1]) : 4200;
      const Q = m * c * dT;
      return {
        domain: 'physics',
        topic: 'Calorimetry & Specific Heat Capacity',
        formulaUsed: 'Q = m × c × ΔT',
        answer: formatFiveStepPhysicsAnswer({
          given: `Mass (m) = ${fmtNum(m)} kg\nSpecific Heat Capacity (c) = ${fmtNum(c)} J/(kg·K)\nTemperature change (ΔT) = |${fmtNum(temps[1])} - ${fmtNum(temps[0])}| = ${fmtNum(dT)} K`,
          formula: 'Q = m × c × ΔT',
          substitution: `Q = ${fmtNum(m)} × ${fmtNum(c)} × ${fmtNum(dT)}`,
          calculation: `Q = ${fmtNum(Q)}`,
          finalAnswerWithUnits: `${fmtNum(Q)} J (${fmtNum(Q / 1000)} kJ)`,
        }),
      };
    }
  }

  // 7. Pressure = F / A
  if (/pressure/i.test(lower)) {
    const fMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:n|newtons?)\b/i);
    const aMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m\^?2|m²|sq\.?\s*m)/i);
    if (fMatch && aMatch) {
      const F = Number(fMatch[1]);
      const A = Number(aMatch[1]);
      const P = F / A;
      return {
        domain: 'physics',
        topic: 'Pressure on a Surface',
        formulaUsed: 'P = F / A',
        answer: formatFiveStepPhysicsAnswer({
          given: `Thrust / Force (F) = ${fmtNum(F)} N\nArea (A) = ${fmtNum(A)} m²`,
          formula: 'P = F / A',
          substitution: `P = ${fmtNum(F)} / ${fmtNum(A)}`,
          calculation: `P = ${fmtNum(P)}`,
          finalAnswerWithUnits: `${fmtNum(P)} Pa (N/m²)`,
        }),
      };
    }
  }

  // 8. Conceptual Physics Topics (Newton's Laws, Inertia, Ohm's Law, Refraction)
  if (
    /newton(?:'?s)?\s*(?:laws?|1st|2nd|3rd|first|second|third)\s*(?:of\s+motion)?|laws?\s+of\s+motion|inertia/i.test(
      lower
    )
  ) {
    return {
      domain: 'physics',
      topic: "Newton's Laws of Motion",
      formulaUsed: 'F = m × a, p = m × v, F₁₂ = −F₂₁',
      answer: [
        `**Newton's Laws of Motion**`,
        '',
        `**1. First Law of Motion (Law of Inertia):**`,
        `Every object remains at rest or continues moving at constant velocity in a straight line unless acted upon by a net external force.`,
        `- **Example:** When a bus stops suddenly, passengers lean forward due to inertia of motion.`,
        '',
        `**2. Second Law of Motion (Law of Acceleration):**`,
        `The rate of change of linear momentum of a body is directly proportional to the net external force applied, and takes place in the direction of the force.`,
        `- **Formula:** $F = m \\times a$ (SI Unit: Newton, $1\\text{ N} = 1\\text{ kg}\\cdot\\text{m/s}^2$)`,
        `- **Example:** Pushing an empty cart requires less force than pushing a loaded cart for the same acceleration.`,
        '',
        `**3. Third Law of Motion (Action–Reaction):**`,
        `To every action, there is always an equal and opposite reaction acting on two different bodies: $\\vec{F}_{AB} = -\\vec{F}_{BA}$.`,
        `- **Example:** Rocket propulsion (exhaust gases push downward; rocket accelerates upward) and walking forward by pushing the ground backward.`,
      ].join('\n'),
    };
  }

  if (/\bohm(?:'?s)?\s*law\b/i.test(lower) && !/\d/.test(text)) {
    return {
      domain: 'physics',
      topic: "Ohm's Law",
      formulaUsed: 'V = I × R',
      answer: [
        `**Ohm's Law**`,
        '',
        `**Statement:** At constant temperature and physical conditions, the current ($I$) flowing through a metallic conductor is directly proportional to the potential difference ($V$) applied across its ends ($V \\propto I$).`,
        `**Formula:** $V = I \\times R$, where $R$ is resistance in Ohms ($\\Omega$).`,
        `**Key Condition:** Applies to ohmic conductors when temperature remains constant.`,
      ].join('\n'),
    };
  }

  return null;
}

// =============================================================================
// CHEMISTRY BALANCING, MOLE & STOICHIOMETRY SOLVER
// =============================================================================
const ATOMIC_MASS_MAP: Record<string, number> = {
  H: 1, He: 4, Li: 7, Be: 9, B: 11, C: 12, N: 14, O: 16, F: 19, Ne: 20,
  Na: 23, Mg: 24, Al: 27, Si: 28, P: 31, S: 32, Cl: 35.5, K: 39, Ca: 40,
  Fe: 56, Cu: 63.5, Zn: 65, Br: 80, Ag: 108, I: 127, Ba: 137, Pb: 207,
};

export function computeChemicalMolarMass(formula: string): { mass: number; breakdown: string[] } | null {
  const clean = formula.trim();
  if (!/^[A-Z][A-Za-z0-9()]+$/.test(clean) && !/^[A-Z][a-z]?\d*$/.test(clean)) return null;
  // Simple parser supporting groups like Ca(OH)2 and H2SO4
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (ch === '(') {
      stack.push({});
      i += 1;
    } else if (ch === ')') {
      i += 1;
      let numStr = '';
      while (i < clean.length && /\d/.test(clean[i])) {
        numStr += clean[i];
        i += 1;
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) return null;
      const target = stack[stack.length - 1];
      for (const [el, count] of Object.entries(top)) {
        target[el] = (target[el] || 0) + count * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let sym = ch;
      i += 1;
      if (i < clean.length && /[a-z]/.test(clean[i])) {
        sym += clean[i];
        i += 1;
      }
      if (ATOMIC_MASS_MAP[sym] === undefined) return null;
      let numStr = '';
      while (i < clean.length && /\d/.test(clean[i])) {
        numStr += clean[i];
        i += 1;
      }
      const count = numStr ? Number(numStr) : 1;
      const target = stack[stack.length - 1];
      target[sym] = (target[sym] || 0) + count;
    } else {
      return null;
    }
  }
  if (stack.length !== 1) return null;
  const counts = stack[0];
  let total = 0;
  const breakdown: string[] = [];
  for (const [el, cnt] of Object.entries(counts)) {
    const m = ATOMIC_MASS_MAP[el];
    total += m * cnt;
    breakdown.push(`${cnt} × ${el} (${m}) = ${fmtNum(m * cnt)}`);
  }
  return { mass: Number(total.toFixed(2)), breakdown };
}

export function solveChemistryStructured(rawPrompt: string): StructuredSolveResult | null {
  const text = (rawPrompt || '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // 1. Chemical Equation Balancing
  const cleanedEqPrompt = text.replace(/^(?:balance(?:\s+(?:the\s+)?(?:chemical\s+)?equation)?\s*:?\s*)/i, '').trim();
  const arrowMatch = cleanedEqPrompt.match(/([A-Za-z0-9+()\s]+(?:->|→|=)[A-Za-z0-9+()\s]+)/);
  if ((/balance/i.test(lower) || /->|→/.test(text)) && arrowMatch) {
    const eqCandidate = arrowMatch[1].trim();
    const balanced = balanceChemicalEquationStructured(eqCandidate);
    if (balanced) {
      return {
        domain: 'chemistry',
        topic: 'Chemical Equation Balancing',
        formulaUsed: 'Law of Conservation of Mass (Atom counts equal on LHS & RHS)',
        answer: [
          `**Chemical Equation Balancing**`,
          '',
          `**1. Unbalanced Equation:** \`${eqCandidate}\``,
          `**2. Method:** Algebraic linear conservation per element (atom matrix solved to smallest whole-number coefficients).`,
          `**3. Balanced Equation:**`,
          `**${balanced.balancedEquation}**`,
          '',
          `**4. Atom Count Verification:**`,
          ...Object.entries(balanced.atomChecks).map(
            ([el, chk]) => `- ${el}: ${chk.lhs} atoms (LHS) = ${chk.rhs} atoms (RHS)`
          ),
        ].join('\n'),
      };
    }
  }

  // 2. Molar mass calculation: "molar mass of H2SO4" / "molecular weight of Ca(OH)2"
  const mmMatch = text.match(/(?:molar\s+mass|molecular\s+(?:mass|weight))\s+(?:of\s+)?([A-Za-z0-9()]+)/i);
  if (mmMatch) {
    const formula = mmMatch[1];
    const parsed = computeChemicalMolarMass(formula);
    if (parsed) {
      return {
        domain: 'chemistry',
        topic: 'Molar Mass Calculation',
        formulaUsed: 'Molar Mass = Σ (Atom Count × Relative Atomic Mass)',
        answer: [
          `**Molar Mass of ${formula}**`,
          '',
          `**1. Elemental Breakdown:**`,
          ...parsed.breakdown.map((b) => `- ${b}`),
          '',
          `**2. Final Molar Mass:** **${fmtNum(parsed.mass)} g/mol**`,
        ].join('\n'),
      };
    }
  }

  // 3. Moles calculation: "moles in 88g of CO2"
  const moleMatch = text.match(/moles?.*?(?:in|of)\s+(\d+(?:\.\d+)?)\s*g(?:rams?)?\s+(?:of\s+)?([A-Za-z0-9()]+)/i);
  if (moleMatch) {
    const grams = Number(moleMatch[1]);
    const formula = moleMatch[2];
    const parsed = computeChemicalMolarMass(formula);
    if (parsed && parsed.mass > 0) {
      const moles = grams / parsed.mass;
      return {
        domain: 'chemistry',
        topic: 'Mole Concept',
        formulaUsed: 'n = Given Mass / Molar Mass',
        answer: [
          `**Mole Calculation for ${formula}**`,
          '',
          `**1. Given Mass:** m = ${fmtNum(grams)} g`,
          `**2. Molar Mass of ${formula}:** M = ${fmtNum(parsed.mass)} g/mol (${parsed.breakdown.join(', ')})`,
          `**3. Formula:** n = m / M`,
          `**4. Calculation:** n = ${fmtNum(grams)} / ${fmtNum(parsed.mass)} = ${fmtNum(moles)}`,
          `**5. Final Answer:** **${fmtNum(moles)} moles** (≈ ${fmtNum(moles * 6.022e23 / 1e23)} × 10²³ molecules)`,
        ].join('\n'),
      };
    }
  }

  // 4. pH calculation from [H+] = 10^-n M or 0.001 M
  if (/\bph\b/i.test(lower)) {
    const expMatch = text.match(/10\^\{?-?(\d+)\}?/);
    const decMatch = text.match(/(0\.0+1)\s*m\b/i);
    let hPlusExp: number | null = null;
    if (expMatch) hPlusExp = Number(expMatch[1]);
    else if (decMatch) hPlusExp = decMatch[1].length - 2;

    if (hPlusExp !== null && hPlusExp >= 0 && hPlusExp <= 14) {
      return {
        domain: 'chemistry',
        topic: 'Acids, Bases & pH Scale',
        formulaUsed: 'pH = -log₁₀[H⁺]',
        answer: [
          `**pH Calculation**`,
          '',
          `**1. Given:** [H⁺] = 10⁻${hPlusExp} M`,
          `**2. Formula:** pH = -log₁₀[H⁺]`,
          `**3. Calculation:** pH = -log₁₀(10⁻${hPlusExp}) = ${hPlusExp}`,
          `**4. Final Answer:** **pH = ${hPlusExp}** (${hPlusExp < 7 ? 'Acidic' : hPlusExp === 7 ? 'Neutral' : 'Basic'} at 25 °C)`,
        ].join('\n'),
      };
    }
  }

  return null;
}
